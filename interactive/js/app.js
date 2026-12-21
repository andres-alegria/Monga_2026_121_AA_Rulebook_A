/* Deforestation rulebook: A fragmented global map
   Draws the world from data/map.js, the text from data/content.js, and keeps the map,
   its labels, the list of names and the detail card in step with one selection. */
(function () {
  "use strict";

  var MAP = window.RULEBOOK_MAP;
  var TXT = window.RULEBOOK_CONTENT;
  var root = document.getElementById("rulebook");
  if (!MAP || !TXT || !root) return;

  // ---- behaviour: adjust here ----
  var NARROW = 560;          // px: below this the map is cropped to the jurisdictions and labels only the selected one
  var MAX_ZOOM = 5;          // closest the map flies in, as a multiple of the world view
  var MIN_ZOOM = 1.6;        // even the largest jurisdiction zooms in at least this much
  var BOX_PAD = 1.55;        // room around a jurisdiction when it is selected (1 = edge to edge)
  var FLY_MIN = 450;         // ms: shortest map flight
  var FLY_MAX = 900;         // ms: longest map flight

  var SVG_NS = "http://www.w3.org/2000/svg";
  var reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  var byId = {};
  TXT.jurisdictions.forEach(function (j) { byId[j.id] = j; });
  var categoryName = {};
  TXT.categories.forEach(function (c) { categoryName[c.id] = c.name; });

  // ---- small helpers ----
  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function svgEl(tag, attrs) {
    var node = document.createElementNS(SVG_NS, tag);
    for (var k in attrs) node.setAttribute(k, attrs[k]);
    return node;
  }
  function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
  function fillClass(j) { return "rb-f--" + j.category + (j.proposed ? "-proposed" : ""); }

  document.documentElement.lang = TXT.lang || "en";
  // Inside an iframe the graphic fills the frame's fixed height and the detail card takes
  // what is left, scrolling its own text. Opened on its own, the page simply grows.
  var embedded = window.parent !== window;
  document.documentElement.classList.add(embedded ? "is-embedded" : "is-standalone");
  document.title = TXT.title;
  root.textContent = "";

  // ---- title and deck ----
  var head = el("header", "rb-head");
  var headText = el("div", "rb-head-text");
  headText.appendChild(el("h1", "rb-title", TXT.title));
  headText.appendChild(el("p", "rb-deck", TXT.deck));
  head.appendChild(headText);
  var logo = el("img", "rb-logo");               // the lizard mark, top right as on the static graphics
  logo.src = "img/mongabay-logomark-pine-green.svg";
  logo.alt = TXT.ui.logoAlt;
  head.appendChild(logo);
  root.appendChild(head);

  // ---- legend, which is also the list of jurisdictions ----
  var key = el("nav", "rb-key");
  key.setAttribute("aria-label", TXT.ui.keyLabel);
  var nameButtons = {};
  TXT.categories.forEach(function (cat) {
    var group = el("div", "rb-key-group");
    var label = el("p", "rb-key-cat");
    label.appendChild(el("span", "rb-swatch rb-swatch--" + cat.id));
    label.appendChild(el("span", null, cat.name));
    group.appendChild(label);
    var list = el("ul", "rb-key-names");
    TXT.jurisdictions.forEach(function (j) {
      if (j.category !== cat.id) return;
      var item = el("li");
      var button = el("button", "rb-name", j.name);
      button.type = "button";
      button.setAttribute("aria-pressed", "false");
      button.addEventListener("click", function () { select(selected === j.id ? null : j.id); });
      nameButtons[j.id] = button;
      item.appendChild(button);
      list.appendChild(item);
    });
    group.appendChild(list);
    key.appendChild(group);
  });
  root.appendChild(key);

  // ---- map ----
  var mapBox = el("div", "rb-map");
  mapBox.style.setProperty("--map-aspect", MAP.width + " / " + MAP.height);   // the frame follows the map data
  var svg = svgEl("svg", { "class": "rb-svg", "aria-hidden": "true", focusable: "false" });

  // Hatch for measures that are proposed or not yet defined: light lines over the category
  // colour. Spacing comes from --hatch-gap in css/style.css, so the map and the card swatch agree.
  var hatchGap = parseFloat(getComputedStyle(root).getPropertyValue("--hatch-gap")) || 5;
  var defs = svgEl("defs", {});
  var patterns = TXT.categories.map(function (cat) {
    var pattern = svgEl("pattern", {
      id: "rb-hatch-" + cat.id, patternUnits: "userSpaceOnUse", width: hatchGap, height: hatchGap
    });
    pattern.appendChild(svgEl("rect", { "class": "rb-hatch-bg--" + cat.id, width: hatchGap, height: hatchGap }));
    pattern.appendChild(svgEl("line", {
      "class": "rb-hatch-line", x1: hatchGap / 2, y1: 0, x2: hatchGap / 2, y2: hatchGap
    }));
    defs.appendChild(pattern);
    return pattern;
  });
  svg.appendChild(defs);

  var world = svgEl("g", {});
  var land = [], focus = [], outlines = [];
  MAP.countries.forEach(function (c) {
    var j = byId[c[1]];
    if (j) focus.push('<path class="rb-c ' + fillClass(j) + '" data-j="' + j.id + '" d="' + c[2] + '"/>');
    else land.push('<path class="rb-c" d="' + c[2] + '"/>');
  });
  TXT.jurisdictions.forEach(function (j) {
    // a light casing under the dark line keeps the outline readable on dark and light fills alike
    var d = MAP.jurisdictions[j.id].outline;
    outlines.push('<g class="rb-outline" data-outline="' + j.id + '">' +
      '<path class="rb-outline-case" d="' + d + '"/><path class="rb-outline-line" d="' + d + '"/></g>');
  });
  // international boundaries follow the UN line types: solid, dashed and dotted
  var borders = ["solid", "dashed", "dotted"].map(function (kind) {
    return '<path class="rb-b rb-b--' + kind + '" d="' + MAP.boundaries[kind] + '"/>';
  });
  world.innerHTML = land.join("") + focus.join("") + borders.join("") + outlines.join("");
  svg.appendChild(world);
  mapBox.appendChild(svg);

  var outlineOf = {};
  Array.prototype.forEach.call(world.querySelectorAll("[data-outline]"), function (p) {
    outlineOf[p.getAttribute("data-outline")] = p;
  });

  // labels sit in screen space above the map, so their type never scales with the zoom
  var labelLayer = el("div", "rb-labels");
  var labels = TXT.jurisdictions.map(function (j) {
    var geo = MAP.jurisdictions[j.id];
    var wrap = el("div", "rb-label");
    wrap.setAttribute("data-dir", geo.dir);
    wrap.appendChild(el("span", "rb-leader"));
    var chip = el("button", "rb-chip", j.label);
    chip.type = "button";
    chip.tabIndex = -1;                       // the named buttons above are the keyboard path
    chip.setAttribute("aria-hidden", "true");
    chip.addEventListener("click", function (e) { e.stopPropagation(); select(j.id); });
    chip.addEventListener("pointerenter", function () { hover(j.id); });
    chip.addEventListener("pointerleave", function () { hover(null); });
    wrap.appendChild(chip);
    labelLayer.appendChild(wrap);
    return { id: j.id, el: wrap, x: geo.label[0], y: geo.label[1] };
  });
  mapBox.appendChild(labelLayer);

  var reset = el("button", "rb-reset", TXT.ui.worldView);
  reset.type = "button";
  reset.tabIndex = -1;
  reset.addEventListener("click", function (e) { e.stopPropagation(); select(null); });
  mapBox.appendChild(reset);
  root.appendChild(mapBox);

  // a click on a jurisdiction selects it; a click anywhere else returns to the world view
  mapBox.addEventListener("click", function (e) {
    var id = e.target.getAttribute && e.target.getAttribute("data-j");
    select(id || null);
  });
  svg.addEventListener("pointerover", function (e) {
    hover(e.pointerType === "mouse" ? e.target.getAttribute("data-j") : null);
  });
  svg.addEventListener("pointerleave", function () { hover(null); });

  // ---- detail card ----
  var card = el("section", "rb-card");
  card.setAttribute("aria-live", "polite");
  var prompt = el("p", "rb-card-prompt", TXT.ui.prompt);
  var body = el("div", "rb-card-body");
  var cardMain = el("div", "rb-card-main");
  var cardCat = el("p", "rb-card-cat");
  var cardSwatch = el("span", "rb-swatch");
  var cardCatName = el("span");
  cardCat.appendChild(cardSwatch);
  cardCat.appendChild(cardCatName);
  var cardName = el("h2", "rb-card-name");
  var cardMeasure = el("p", "rb-card-measure");
  cardMain.appendChild(cardCat);
  cardMain.appendChild(cardName);
  cardMain.appendChild(cardMeasure);
  var cardText = el("div", "rb-card-text");
  var cardDesc = el("p", "rb-card-desc");
  var cardStatus = el("div", "rb-card-status");
  cardStatus.appendChild(el("p", "rb-card-status-label", TXT.ui.status));
  var cardStatusText = el("p", "rb-card-status-text");
  cardStatus.appendChild(cardStatusText);
  cardText.appendChild(cardDesc);
  cardText.appendChild(cardStatus);
  var cardNav = el("div", "rb-card-nav");
  var prev = el("button", "rb-step", TXT.ui.previous);
  var next = el("button", "rb-step", TXT.ui.next);
  prev.type = next.type = "button";
  var count = el("span", "rb-card-count");
  prev.addEventListener("click", function () { step(-1); });
  next.addEventListener("click", function () { step(1); });
  cardNav.appendChild(prev);
  cardNav.appendChild(count);
  cardNav.appendChild(next);
  var cardScroll = el("div", "rb-card-scroll");   // the part that scrolls when the frame is short
  cardScroll.appendChild(cardMain);
  cardScroll.appendChild(cardText);
  body.appendChild(cardScroll);
  body.appendChild(cardNav);
  card.appendChild(prompt);
  card.appendChild(body);
  root.appendChild(card);

  root.appendChild(el("p", "rb-source", TXT.source));
  if (TXT.note) root.appendChild(el("p", "rb-source rb-note", TXT.note));

  // ---- state ----
  var selected = null;
  var width = 0, height = 0;   // map frame, px
  var view = null;             // [centre x, centre y, visible width], map units
  var frame = 0;

  function renderCard() {
    var j = selected && byId[selected];
    prompt.hidden = !!j;
    body.hidden = !j;
    if (!j) return;
    cardSwatch.className = "rb-swatch rb-swatch--" + j.category + (j.proposed ? " is-proposed" : "");
    cardCatName.textContent = categoryName[j.category] + (j.proposed ? " · " + TXT.ui.proposed : "");
    cardName.textContent = j.name;
    cardMeasure.textContent = j.measure;
    cardDesc.textContent = j.description;
    cardStatus.hidden = !j.status;
    cardStatusText.textContent = j.status || "";
    cardScroll.scrollTop = 0;
    count.textContent = TXT.ui.count
      .replace("{n}", TXT.jurisdictions.indexOf(j) + 1)
      .replace("{total}", TXT.jurisdictions.length);
    body.classList.remove("is-fresh");
    void body.offsetWidth;                    // restart the fade for the new text
    body.classList.add("is-fresh");
    syncScroll();
  }

  // The card scrolls its own text when the frame is too short for it: fade the edge that
  // hides more, and let the keyboard reach it only while there is something to scroll.
  function syncScroll() {
    var over = cardScroll.scrollHeight - cardScroll.clientHeight > 1;
    var top = cardScroll.scrollTop;
    cardScroll.classList.toggle("has-above", over && top > 1);
    cardScroll.classList.toggle("has-below", over && top + cardScroll.clientHeight < cardScroll.scrollHeight - 1);
    if (over) {
      cardScroll.tabIndex = 0;
      cardScroll.setAttribute("role", "group");
      cardScroll.setAttribute("aria-label", TXT.ui.scrollLabel || "");
    } else {
      cardScroll.removeAttribute("tabindex");
      cardScroll.removeAttribute("role");
      cardScroll.removeAttribute("aria-label");
    }
  }
  cardScroll.addEventListener("scroll", syncScroll, { passive: true });

  function step(delta) {
    var list = TXT.jurisdictions;
    var i = list.indexOf(byId[selected]);
    select(list[(i + delta + list.length) % list.length].id);
  }

  function hover(id) {
    for (var k in outlineOf) outlineOf[k].classList.toggle("is-hovered", k === id);
  }

  function select(id) {
    if (id === selected) return;
    selected = id;
    TXT.jurisdictions.forEach(function (j) {
      var on = j.id === id;
      nameButtons[j.id].setAttribute("aria-pressed", on ? "true" : "false");
      outlineOf[j.id].classList.toggle("is-selected", on);
    });
    labels.forEach(function (l) { l.el.classList.toggle("is-selected", l.id === id); });
    reset.classList.toggle("is-on", !!id);
    renderCard();
    flyTo(id ? jurisdictionView(id) : homeView());
  }

  // ---- views ----
  function fit(box, pad) {
    var w = Math.max((box[2] - box[0]) * pad, (box[3] - box[1]) * pad * width / height);
    return [(box[0] + box[2]) / 2, (box[1] + box[3]) / 2, w];
  }

  var allBox = TXT.jurisdictions.reduce(function (b, j) {
    var jb = MAP.jurisdictions[j.id].box;
    return [Math.min(b[0], jb[0]), Math.min(b[1], jb[1]), Math.max(b[2], jb[2]), Math.max(b[3], jb[3])];
  }, [Infinity, Infinity, -Infinity, -Infinity]);

  function homeView() {
    // wide: the whole world; narrow: just the span of the ten jurisdictions
    return width < NARROW ? fit(allBox, 1.04) : fit([0, 0, MAP.width, MAP.height], 1);
  }

  function jurisdictionView(id) {
    var home = homeView();
    var v = fit(MAP.jurisdictions[id].box, BOX_PAD);
    v[2] = clamp(v[2], home[2] / MAX_ZOOM, home[2] / MIN_ZOOM);
    var halfW = v[2] / 2, halfH = halfW * height / width;
    v[0] = clamp(v[0], halfW, MAP.width - halfW);         // never fly past the edge of the world
    v[1] = clamp(v[1], Math.min(halfH, home[1]), Math.max(MAP.height - halfH, home[1]));
    return v;
  }

  function render() {
    var k = width / view[2];
    var tx = width / 2 - view[0] * k, ty = height / 2 - view[1] * k;
    world.setAttribute("transform", "translate(" + tx + "," + ty + ") scale(" + k + ")");
    var hatch = "scale(" + 1 / k + ") rotate(45)";
    patterns.forEach(function (p) { p.setAttribute("patternTransform", hatch); });
    labels.forEach(function (l) {
      l.el.style.transform = "translate(" + (l.x * k + tx).toFixed(1) + "px," + (l.y * k + ty).toFixed(1) + "px)";
    });
  }

  // Smooth zoom-and-pan between two views: van Wijk and Nuij, "Smooth and efficient
  // zooming and panning" (2003), the same path d3.interpolateZoom follows.
  function zoomPath(a, b) {
    var rho = Math.SQRT2, rho2 = 2, rho4 = 4;
    var dx = b[0] - a[0], dy = b[1] - a[1], d2 = dx * dx + dy * dy, S, at;
    if (d2 < 1e-9) {
      S = Math.log(b[2] / a[2]) / rho;
      at = function (t) { return [a[0] + t * dx, a[1] + t * dy, a[2] * Math.exp(rho * t * S)]; };
    } else {
      var d1 = Math.sqrt(d2);
      var b0 = (b[2] * b[2] - a[2] * a[2] + rho4 * d2) / (2 * a[2] * rho2 * d1);
      var b1 = (b[2] * b[2] - a[2] * a[2] - rho4 * d2) / (2 * b[2] * rho2 * d1);
      var r0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0);
      var r1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1);
      S = (r1 - r0) / rho;
      at = function (t) {
        var s = t * S, cosh0 = Math.cosh(r0);
        var u = a[2] / (rho2 * d1) * (cosh0 * Math.tanh(rho * s + r0) - Math.sinh(r0));
        return [a[0] + u * dx, a[1] + u * dy, a[2] * cosh0 / Math.cosh(rho * s + r0)];
      };
    }
    at.span = Math.abs(S);   // how far the flight travels, in zoom-path units
    return at;
  }

  function easeInOut(t) { return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }

  function flyTo(target) {
    cancelAnimationFrame(frame);
    if (!width) return;
    if (reducedMotion.matches || !view) { view = target; render(); return; }
    var path = zoomPath(view, target);        // starts from wherever an interrupted flight left the map
    var duration = clamp(path.span * 330, FLY_MIN, FLY_MAX);
    var start = performance.now();
    (function tick(now) {
      var t = clamp((now - start) / duration, 0, 1);
      view = t < 1 ? path(easeInOut(t)) : target;
      render();
      if (t < 1) frame = requestAnimationFrame(tick);
    })(start);
  }

  // ---- size ----
  function measure() {
    var w = mapBox.clientWidth, h = mapBox.clientHeight;
    if (!w || !h || (w === width && h === height)) return;
    width = w;
    height = h;
    svg.setAttribute("viewBox", "0 0 " + w + " " + h);
    cancelAnimationFrame(frame);
    view = selected ? jurisdictionView(selected) : homeView();
    render();
  }

  if ("ResizeObserver" in window) {
    new ResizeObserver(measure).observe(mapBox);
    new ResizeObserver(syncScroll).observe(cardScroll);
  } else {
    window.addEventListener("resize", function () { measure(); syncScroll(); });
  }

  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape" && selected) select(null);
  });

  renderCard();
  measure();
})();
