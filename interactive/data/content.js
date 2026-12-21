// Every word the reader sees lives in this file, so a translation only has to replace it.
// Ids ("eu", "market" …) tie the text to the map geometry and the colours: leave them as they are.
//
// Per jurisdiction:
//   label     the name as set on the map (country names are the only capitals on a map)
//   proposed  true draws the jurisdiction hatched, on the map and in its card: a measure that is
//             proposed or not yet defined
//   status    leave "" where the reporting gives none; the status block is then left out
window.RULEBOOK_CONTENT = {
  lang: "en",
  title: "Deforestation rulebook: A fragmented global map",
  deck: "Rules to keep deforestation out of commodity trade differ across the world. Explore some examples below.",
  source: "Sources: Mongabay reporting; United Nations Geospatial (Carto Tile base map).",
  // Optional note shown under the source line; "" shows nothing.
  note: "",

  ui: {
    logoAlt: "Mongabay",
    keyLabel: "Jurisdictions by type of measure",
    proposed: "Proposed or not yet defined",
    prompt: "Select a jurisdiction on the map or by name to read what its measure covers.",
    status: "Status",
    worldView: "World view",
    previous: "Previous",
    next: "Next",
    scrollLabel: "Description, scrollable",
    count: "{n} of {total}"
  },

  categories: [
    { id: "market", name: "Product- and market-based measures" },
    { id: "agenda", name: "Green agenda" },
    { id: "national", name: "National laws or initiatives" }
  ],

  jurisdictions: [
    {
      id: "eu",
      category: "market",
      name: "European Union",
      label: "EUROPEAN UNION",
      measure: "EU Deforestation Regulation (EUDR)",
      description: "Products must be deforestation-free (produced on land not deforested after Dec. 31, 2020), legal under the producing country’s laws, and covered by a due diligence statement filed in the EU’s information system. Seven commodities — cattle, cocoa, coffee, palm oil, rubber, soy and wood — plus derived products like leather, chocolate, tires and furniture are covered.",
      status: "Applies from Dec. 30, 2026, for large and medium operators, and from June 30, 2027, for small operators.",
      proposed: false
    },
    {
      id: "uk",
      category: "market",
      name: "United Kingdom",
      label: "UNITED KINGDOM",
      measure: "UK Environment Act",
      description: "Designed to remove deforestation risk from Britain’s imports, it is similar to the EUDR in scope but differs in the type of forest loss covered, as it is legality-based.",
      status: "The law was passed in 2021, but still requires a secondary regulation called Schedule 17 to be implemented. It is under consultation until January.",
      proposed: false
    },
    {
      id: "us",
      category: "market",
      name: "United States",
      label: "UNITED STATES",
      measure: "US FOREST Act",
      description: "Under the act, imports of palm oil, soy, cattle products, cocoa and rubber would be banned unless importers can certify that they were not sourced from illegally cleared land.",
      status: "Proposals stalled in Congress.",
      proposed: true
    },
    {
      id: "cn",
      category: "agenda",
      name: "China",
      label: "CHINA",
      measure: "15th Five-Year Plan",
      description: "Green-trade agenda under the 15th Five-Year Plan.",
      status: "No details about what this means for imports yet.",
      proposed: true
    },
    {
      id: "co",
      category: "national",
      name: "Colombia",
      label: "COLOMBIA",
      measure: "Traceability initiative",
      description: "Law 2585 of 2026: Livestock traceability law.",
      status: "",
      proposed: false
    },
    {
      id: "id",
      category: "national",
      name: "Indonesia",
      label: "INDONESIA",
      measure: "Traceability initiative",
      description: "SVLK timber legality system upgrade; palm oil traceability.",
      status: "",
      proposed: false
    },
    {
      id: "ci",
      category: "national",
      name: "Ivory Coast",
      label: "IVORY COAST",
      measure: "Traceability initiative",
      description: "National cocoa traceability system with farmer ID and forest monitoring.",
      status: "",
      proposed: false
    },
    {
      id: "gh",
      category: "national",
      name: "Ghana",
      label: "GHANA",
      measure: "Traceability initiative",
      description: "Cocoa Traceability System (GCTS), farm-to-port QR tagging.",
      status: "",
      proposed: false
    },
    {
      id: "br",
      category: "national",
      name: "Brazil",
      label: "BRAZIL",
      measure: "Traceability initiative",
      description: "Brazil’s cattle traceability and anti-deforestation measures.",
      status: "Delayed to 2027–2032.",
      proposed: false
    },
    {
      id: "ar",
      category: "national",
      name: "Argentina",
      label: "ARGENTINA",
      measure: "Traceability initiative",
      description: "Soy traceability system (VISEC) to comply with the EUDR.",
      status: "",
      proposed: false
    }
  ]
};
