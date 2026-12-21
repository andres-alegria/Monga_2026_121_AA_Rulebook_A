#!/usr/bin/env python3
"""Build the world geometry for the Deforestation rulebook interactive.

Reads the UN CartoTile schematic world map (~/Documents/_GIS/CartoTile/cartotile_*.shp)
and writes SVG path strings in a 1000-unit-wide map space to interactive/data/map.js:

  countries      one filled shape per CartoTile feature, tagged with its jurisdiction
  boundaries     international boundaries by UN line type: solid, dashed, dotted
  jurisdictions  per jurisdiction: zoom box, label point and direction, selection outline

About the projection. CartoTile is tagged EPSG:4326 but stores its design canvas pushed
through inverse Web Mercator, so that Mapbox GL shows it upright. Undoing that (x = stored
longitude, y = Web Mercator y of the stored latitude, both in degrees) gives the canvas
back, and the canvas is ALREADY a Robinson projection centred near 11°E: fitted against
Natural Earth, 137 country centroids land within 0.35 canvas degrees with the same scale on
both axes. So the canvas is drawn as it is. Do not use the *_geo / *_robinson files in that
folder: they treat the canvas as plate carree and project it to Robinson a second time,
which squashes the high latitudes.

The schematic is generalised, so boxes and label points are derived from the shapes,
never from lon/lat.

Run:  python3 build/build_map.py
It re-runs itself under QGIS's Python, the only interpreter here with geopandas.
"""
import json
import os
import sys

QGIS_PY = "/Applications/QGIS.app/Contents/MacOS/python"
QGIS_RES = "/Applications/QGIS.app/Contents/Resources/qgis"

try:
    import geopandas as gpd
    import numpy as np
    import shapely
    from shapely.geometry import LineString
except ImportError:
    if os.environ.get("_RULEBOOK_REEXEC") or not os.path.exists(QGIS_PY):
        sys.exit("geopandas and shapely >= 2 are needed (QGIS's Python has them).")
    env = dict(os.environ, _RULEBOOK_REEXEC="1",
               PROJ_DATA=os.path.join(QGIS_RES, "proj"),
               GDAL_DATA=os.path.join(QGIS_RES, "gdal"))
    os.execve(QGIS_PY, [QGIS_PY, os.path.abspath(__file__)] + sys.argv[1:], env)

HERE = os.path.dirname(os.path.abspath(__file__))
CARTOTILE = os.path.expanduser("~/Documents/_GIS/CartoTile")
COUNTRIES = os.path.join(CARTOTILE, "cartotile_countries.shp")
BOUNDARIES = os.path.join(CARTOTILE, "cartotile_boundaries.shp")
OUT = os.path.join(HERE, "..", "interactive", "data", "map.js")

# ---- map frame -------------------------------------------------------------------
MAP_WIDTH = 1000.0       # map units across the frame
MARGIN = 0.012           # ocean around the outermost land, as a share of the width
MIN_PART_OUTLINE = 5.0   # the selection outline skips island squares smaller than this, units²
SKIP = {"ATA"}           # Antarctica is cropped

# UN boundary line types in cartotile_boundaries (0 is coastline, not drawn)
LINE_TYPES = {1: "solid", 3: "dashed", 4: "dotted"}

EU = ["AUT", "BEL", "BGR", "HRV", "CYP", "CZE", "DNK", "EST", "FIN", "ALA", "FRA", "DEU",
      "GRC", "HUN", "IRL", "ITA", "LVA", "LTU", "LUX", "MLT", "NLD", "POL", "PRT", "ROU",
      "SVK", "SVN", "ESP", "SWE"]   # ALA = Åland, a separate CartoTile feature
# French outermost regions: inside the EU, so drawn in its colour, but left out of the
# zoom box and the outline. Any code CartoTile does not carry is ignored.
EU_OVERSEAS = ["GUF", "GLP", "MTQ", "REU", "MYT", "MAF"]

# id -> member features (CartoTile iso3cd)
#   also       further features drawn in the jurisdiction's colour only
#   box_share  the zoom box covers every part at least this share of the largest part
#   label      (direction, position): "center" sits on the main part; "left" / "right" hang
#              the label off the coast at `position` of the way down from the north edge;
#              "down" / "up" at `position` of the way across from the west edge
JURISDICTIONS = {
    "eu": dict(members=EU, also=EU_OVERSEAS, box_share=0.01, label=("left", 0.68)),
    "uk": dict(members=["GBR"], box_share=0.05, label=("left", 0.2)),
    "us": dict(members=["USA"], box_share=0.5, label=("center", None)),
    "cn": dict(members=["CHN"], box_share=0.5, label=("center", None)),
    "co": dict(members=["COL"], box_share=0.5, label=("left", 0.45)),
    "id": dict(members=["IDN"], box_share=0.05, label=("down", 0.36)),
    "ci": dict(members=["CIV"], box_share=0.5, label=("down", 0.5)),
    "gh": dict(members=["GHA"], box_share=0.5, label=("right", 0.4)),
    "br": dict(members=["BRA"], box_share=0.5, label=("center", None)),
    "ar": dict(members=["ARG"], box_share=0.5, label=("right", 0.48)),
}


def polygons_only(geom):
    """make_valid can leave stray lines and points behind; keep the polygonal parts."""
    geom = shapely.make_valid(geom)
    if geom.geom_type in ("Polygon", "MultiPolygon"):
        return geom
    parts = [g for g in getattr(geom, "geoms", []) if g.geom_type in ("Polygon", "MultiPolygon")]
    return shapely.union_all(parts) if parts else shapely.Polygon()


def to_canvas(coords):
    """Stored CartoTile coordinates -> the design canvas (Robinson), in canvas degrees."""
    lat = np.radians(np.clip(coords[:, 1], -89.999, 89.999))
    return np.column_stack([coords[:, 0], np.degrees(np.log(np.tan(np.pi / 4 + lat / 2)))])


def parts_of(geom):
    return [p for p in getattr(geom, "geoms", [geom]) if not p.is_empty]


def fmt(v):
    s = f"{v:.2f}".rstrip("0").rstrip(".")
    return "0" if s in ("-0", "") else s


def line_path(coords, close):
    """Relative path commands from positions rounded to 0.01 unit (no drift: the deltas
    are taken between rounded absolute positions)."""
    pts = np.round(np.asarray(coords)[:, :2], 2)
    if close:
        pts = pts[:-1]
    keep = [pts[0]]
    for p in pts[1:]:
        if p[0] != keep[-1][0] or p[1] != keep[-1][1]:
            keep.append(p)
    if len(keep) < (3 if close else 2):
        return ""
    steps = " ".join(f"{fmt(b[0] - a[0])},{fmt(b[1] - a[1])}" for a, b in zip(keep, keep[1:]))
    return f"M{fmt(keep[0][0])},{fmt(keep[0][1])}l{steps}" + ("z" if close else "")


def polygon_path(geom, min_area=0.0):
    out = []
    for p in parts_of(geom):
        if p.area < min_area:
            continue
        for ring in [p.exterior, *p.interiors]:
            out.append(line_path(ring.coords, close=True))
    return "".join(out)


def label_point(core, direction, position):
    """Where a label attaches: on the main part, or on the coast it hangs off."""
    x0, y0, x1, y1 = core.bounds
    if direction == "center":
        main = max(parts_of(core), key=lambda p: p.area)
        pt = main.centroid if main.contains(main.centroid) else main.representative_point()
        return [round(pt.x, 2), round(pt.y, 2)]
    if direction in ("left", "right"):
        y = y0 + position * (y1 - y0)
        hit = core.intersection(LineString([(x0 - 1, y), (x1 + 1, y)])).bounds
        return [round(hit[0] if direction == "left" else hit[2], 2), round(y, 2)]
    x = x0 + position * (x1 - x0)
    hit = core.intersection(LineString([(x, y0 - 1), (x, y1 + 1)])).bounds
    return [round(x, 2), round(hit[3] if direction == "down" else hit[1], 2)]


def main():
    countries = gpd.read_file(COUNTRIES, columns=["iso3cd"])
    countries = countries[~countries["iso3cd"].isin(SKIP)].reset_index(drop=True)
    countries["geometry"] = [polygons_only(shapely.transform(g, to_canvas)) for g in countries.geometry]
    have = set(countries["iso3cd"])

    member_of = {}
    for jid, j in JURISDICTIONS.items():
        missing = sorted(set(j["members"]) - have)
        if missing:
            sys.exit(f"Not in CartoTile: {missing}")
        for code in j["members"] + [c for c in j.get("also", []) if c in have]:
            member_of[code] = jid

    # canvas degrees -> map units, north up, with a margin of ocean; one scale for both axes
    x0, y0, x1, y1 = countries.total_bounds
    pad = MARGIN * (x1 - x0)
    scale = MAP_WIDTH / (x1 - x0 + 2 * pad)
    map_height = (y1 - y0 + 2 * pad) * scale

    def to_units(coords):
        return np.column_stack([(coords[:, 0] - x0 + pad) * scale, (y1 + pad - coords[:, 1]) * scale])

    geoms = [shapely.transform(g, to_units) for g in countries.geometry]
    by_code = dict(zip(countries["iso3cd"], geoms))
    country_rows = [[code, member_of.get(code, ""), polygon_path(g)]
                    for code, g in zip(countries["iso3cd"], geoms)]

    lines = gpd.read_file(BOUNDARIES)
    lines = lines[~lines["iso3cd"].isin(SKIP)]
    boundaries = {name: "" for name in LINE_TYPES.values()}
    for kind, geom in zip(lines["bdytyp"], lines.geometry):
        if kind not in LINE_TYPES or geom is None or geom.is_empty:
            continue
        for part in parts_of(shapely.transform(shapely.transform(geom, to_canvas), to_units)):
            boundaries[LINE_TYPES[kind]] += line_path(part.coords, close=False)

    jurisdictions = {}
    for jid, j in JURISDICTIONS.items():
        merged = polygons_only(shapely.union_all([by_code[c] for c in j["members"]]))
        parts = parts_of(merged)
        biggest = max(p.area for p in parts)
        core = shapely.union_all([p for p in parts if p.area >= j["box_share"] * biggest])
        direction, position = j["label"]
        jurisdictions[jid] = dict(
            box=[round(float(v), 2) for v in core.bounds],
            label=label_point(core, direction, position),
            dir=direction,
            outline=polygon_path(merged, MIN_PART_OUTLINE))

    data = dict(width=MAP_WIDTH, height=round(map_height, 2), countries=country_rows,
                boundaries=boundaries, jurisdictions=jurisdictions)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    with open(OUT, "w", encoding="utf-8") as f:
        f.write("// Generated by build/build_map.py from the UN CartoTile schematic world map "
                "(its own Robinson canvas). Do not edit by hand.\n")
        f.write("window.RULEBOOK_MAP = ")
        json.dump(data, f, separators=(",", ":"), ensure_ascii=False)
        f.write(";\n")

    print(f"map space {MAP_WIDTH:.0f} x {map_height:.1f} units")
    print(f"{len(country_rows)} features, {len(member_of)} in a jurisdiction")
    for jid, j in jurisdictions.items():
        print(f"  {jid}: box {j['box']}  label {j['label']} {j['dir']}")
    print(f"wrote {os.path.relpath(OUT)}  {os.path.getsize(OUT) / 1024:.0f} KB")


if __name__ == "__main__":
    main()
