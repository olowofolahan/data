// Keyword rules: CSI MasterFormat division -> keywords.
// Matching is case-insensitive on whole words. When several keywords match,
// the LONGEST keyword wins (so "hollow metal" beats "metal").
// Edit freely: add words to a list, or add a new division.
window.SCOPE_RULES = [
  { div: "02", trade: "Existing Conditions", words: ["demolition", "demo", "remove existing", "abatement", "asbestos"] },
  { div: "03", trade: "Concrete", words: ["concrete", "rebar", "reinforcing", "footing", "footings", "slab on grade", "grade beam", "cast-in-place", "precast", "formwork", "psi", "wwf", "welded wire", "foundation wall"] },
  { div: "04", trade: "Masonry", words: ["masonry", "cmu", "brick", "block wall", "mortar", "grout", "stone veneer"] },
  { div: "05", trade: "Metals", words: ["steel beam", "steel column", "structural steel", "steel joist", "metal deck", "joist", "lintel", "handrail", "guardrail", "steel stair", "miscellaneous metal", "embed plate", "base plate", "hss"] },
  { div: "06", trade: "Wood, Plastics & Composites", words: ["wood framing", "blocking", "plywood", "sheathing", "millwork", "casework", "countertop", "trim", "lumber", "truss", "lvl"] },
  { div: "07", trade: "Thermal & Moisture Protection", words: ["roofing", "roof membrane", "insulation", "vapor barrier", "vapor retarder", "waterproofing", "flashing", "sealant", "firestopping", "air barrier", "tpo", "epdm", "shingles", "gutter"] },
  { div: "08", trade: "Openings", words: ["door", "doors", "door frame", "hollow metal", "door hardware", "hardware", "window", "windows", "storefront", "curtain wall", "glazing", "overhead door", "skylight"] },
  { div: "09", trade: "Finishes", words: ["gypsum board", "gypsum", "drywall", "gwb", "act", "acoustical ceiling", "ceiling tile", "paint", "painting", "carpet", "vct", "lvt", "tile", "flooring", "base", "wall covering", "epoxy floor", "metal stud", "metal studs", "terrazzo"] },
  { div: "10", trade: "Specialties", words: ["toilet partition", "toilet accessories", "grab bar", "signage", "fire extinguisher", "lockers", "corner guard", "mirror"] },
  { div: "11", trade: "Equipment", words: ["appliance", "kitchen equipment", "dock leveler", "projection screen"] },
  { div: "12", trade: "Furnishings", words: ["window blinds", "blinds", "roller shade", "furniture", "entrance mat"] },
  { div: "14", trade: "Conveying Equipment", words: ["elevator", "escalator", "lift", "dumbwaiter"] },
  { div: "21", trade: "Fire Suppression", words: ["sprinkler", "sprinklers", "fire sprinkler", "standpipe", "fire pump", "fdc"] },
  { div: "22", trade: "Plumbing", words: ["plumbing", "water heater", "water closet", "lavatory", "urinal", "sink", "sanitary", "waste line", "vent pipe", "domestic water", "floor drain", "cleanout", "backflow", "hose bibb", "pex", "gas piping", "roof drain", "mop sink"] },
  { div: "23", trade: "HVAC", words: ["hvac", "rooftop unit", "rtu", "ahu", "air handler", "ductwork", "duct", "diffuser", "grille", "exhaust fan", "vav", "split system", "thermostat", "boiler", "chiller", "condensing unit", "mini-split", "refrigerant"] },
  { div: "26", trade: "Electrical", words: ["electrical", "panelboard", "panel", "conduit", "emt", "receptacle", "duplex receptacle", "switch", "light fixture", "lighting", "luminaire", "transformer", "switchgear", "feeder", "circuit", "breaker", "disconnect", "junction box", "generator"] },
  { div: "27", trade: "Communications", words: ["data outlet", "telecom", "cat6", "cat 6", "network cabling", "wireless access point", "av system"] },
  { div: "28", trade: "Electronic Safety & Security", words: ["fire alarm", "smoke detector", "horn strobe", "pull station", "access control", "card reader", "security camera", "cctv"] },
  { div: "31", trade: "Earthwork", words: ["excavation", "backfill", "compaction", "grading", "subgrade", "erosion control", "trenching"] },
  { div: "32", trade: "Exterior Improvements", words: ["asphalt paving", "paving", "curb", "sidewalk", "landscaping", "irrigation", "striping", "fence", "fencing"] },
  { div: "33", trade: "Utilities", words: ["storm sewer", "sanitary sewer", "water main", "manhole", "catch basin", "site utilities"] },
];

// Sheet-number prefix -> division, used only when no keyword matches.
// Architectural (A), structural (S), civil (C) and general (G) sheets cover many
// trades, so they are deliberately NOT mapped: those lines go to Unassigned.
window.SHEET_PREFIX_RULES = {
  FP: "21", FA: "28", P: "22", M: "23", H: "23", E: "26", T: "27", L: "32",
};
