export const profiles={
  "auto-repair": {
    "name": "Auto repair",
    "fields": [
      [
        "vehicle",
        "Vehicle / model"
      ],
      [
        "vin",
        "VIN (optional)"
      ],
      [
        "mileage",
        "Odometer (mi)",
        "number"
      ],
      [
        "workOrder",
        "Repair order"
      ],
      [
        "diagnosis",
        "Diagnosis / repairs"
      ]
    ],
    "charges": [
      [
        "diagnostic",
        "Diagnostic fee",
        "visit"
      ],
      [
        "labor",
        "Labor",
        "hour"
      ],
      [
        "parts",
        "Parts",
        "unit"
      ],
      [
        "shop",
        "Shop supplies",
        "unit"
      ]
    ]
  },
  "contractor": {
    "name": "Contractor",
    "fields": [
      [
        "site",
        "Project site"
      ],
      [
        "scope",
        "Work scope"
      ],
      [
        "phase",
        "Project phase"
      ],
      [
        "subcontract",
        "Subcontractor / trade"
      ],
      [
        "terms",
        "Deposit / installment terms"
      ]
    ],
    "charges": [
      [
        "labor",
        "Labor",
        "hour"
      ],
      [
        "materials",
        "Materials",
        "unit"
      ],
      [
        "subcontract",
        "Subcontracted work",
        "job"
      ],
      [
        "equipment",
        "Equipment",
        "day"
      ]
    ]
  },
  "cleaning": {
    "name": "Cleaning",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "cycle",
        "Service cycle"
      ],
      [
        "rooms",
        "Rooms",
        "number"
      ],
      [
        "area",
        "Area (sq ft)",
        "number"
      ],
      [
        "scope",
        "Scope / add-ons"
      ]
    ],
    "charges": [
      [
        "rooms",
        "Room cleaning",
        "room"
      ],
      [
        "area",
        "Area cleaning",
        "sq ft"
      ],
      [
        "windows",
        "Window cleaning",
        "window"
      ],
      [
        "carpet",
        "Carpet cleaning",
        "sq ft"
      ],
      [
        "extra",
        "Other service",
        "visit"
      ]
    ]
  },
  "landscaping": {
    "name": "Landscaping",
    "fields": [
      [
        "site",
        "Project site"
      ],
      [
        "area",
        "Project area (sq ft)",
        "number"
      ],
      [
        "plants",
        "Plant specifications"
      ],
      [
        "scope",
        "Installation / project scope"
      ]
    ],
    "charges": [
      [
        "plants",
        "Plants / materials",
        "unit"
      ],
      [
        "area",
        "Landscape installation",
        "sq ft"
      ],
      [
        "labor",
        "Labor",
        "hour"
      ],
      [
        "equipment",
        "Equipment rental",
        "day"
      ],
      [
        "haul",
        "Hauling / disposal",
        "load"
      ]
    ]
  },
  "lawn-care": {
    "name": "Lawn care",
    "fields": [
      [
        "site",
        "Lawn address"
      ],
      [
        "area",
        "Lawn area (sq ft)",
        "number"
      ],
      [
        "cycle",
        "Service period / frequency"
      ],
      [
        "visits",
        "Planned or completed visits",
        "number"
      ]
    ],
    "charges": [
      [
        "mow",
        "Mowing / maintenance",
        "visit"
      ],
      [
        "area",
        "Area-based lawn service",
        "sq ft"
      ],
      [
        "edge",
        "Edging",
        "visit"
      ],
      [
        "fertilize",
        "Fertilization",
        "visit"
      ],
      [
        "extra",
        "Extra service",
        "unit"
      ]
    ]
  },
  "hvac": {
    "name": "HVAC",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "model",
        "Equipment model"
      ],
      [
        "serial",
        "Equipment serial / reference"
      ],
      [
        "scope",
        "Installation / repair scope"
      ],
      [
        "options",
        "Optional service alternatives (not billed)"
      ]
    ],
    "charges": [
      [
        "diagnostic",
        "Diagnostic visit",
        "visit"
      ],
      [
        "labor",
        "Labor",
        "hour"
      ],
      [
        "parts",
        "Parts",
        "unit"
      ],
      [
        "equipment",
        "Equipment",
        "unit"
      ],
      [
        "permit",
        "Permit fee",
        "unit"
      ]
    ]
  },
  "plumbing": {
    "name": "Plumbing",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "fault",
        "Problem / fixture"
      ],
      [
        "scope",
        "Repair scope"
      ],
      [
        "urgency",
        "Scheduled / emergency service"
      ]
    ],
    "charges": [
      [
        "call",
        "Call-out / diagnosis",
        "visit"
      ],
      [
        "labor",
        "Labor",
        "hour"
      ],
      [
        "parts",
        "Parts",
        "unit"
      ],
      [
        "emergency",
        "Emergency surcharge",
        "unit"
      ]
    ]
  },
  "electrical": {
    "name": "Electrical",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "circuits",
        "Circuits / equipment"
      ],
      [
        "permit",
        "Permit reference"
      ],
      [
        "scope",
        "Installation / repair scope"
      ]
    ],
    "charges": [
      [
        "labor",
        "Labor",
        "hour"
      ],
      [
        "materials",
        "Materials",
        "unit"
      ],
      [
        "equipment",
        "Equipment",
        "unit"
      ],
      [
        "permit",
        "Permit fees",
        "unit"
      ]
    ]
  },
  "roofing": {
    "name": "Roofing",
    "fields": [
      [
        "site",
        "Roof address"
      ],
      [
        "area",
        "Measured roof area (sq ft)",
        "number"
      ],
      [
        "waste",
        "Waste allowance (%)",
        "percent"
      ],
      [
        "material",
        "Roof material"
      ],
      [
        "scope",
        "Tear-off / disposal scope"
      ]
    ],
    "charges": [
      [
        "material",
        "Roof material (adjusted area)",
        "sq ft"
      ],
      [
        "labor",
        "Installation",
        "sq ft"
      ],
      [
        "tearoff",
        "Tear-off",
        "sq ft"
      ],
      [
        "disposal",
        "Disposal",
        "load"
      ]
    ]
  },
  "construction": {
    "name": "Construction",
    "fields": [
      [
        "site",
        "Project location"
      ],
      [
        "contract",
        "Contract / change order reference"
      ],
      [
        "phase",
        "Work phase"
      ],
      [
        "scope",
        "Scope / exclusions"
      ],
      [
        "alternates",
        "Alternates (not billed)"
      ]
    ],
    "charges": [
      [
        "labor",
        "Labor",
        "hour"
      ],
      [
        "materials",
        "Materials",
        "unit"
      ],
      [
        "equipment",
        "Equipment",
        "day"
      ],
      [
        "phase",
        "Work phase",
        "job"
      ]
    ]
  }
};
export const industryRoutes=[
  {
    "path": "/invoice/auto-repair/",
    "kind": "invoice",
    "industry": "auto-repair"
  },
  {
    "path": "/invoice/cleaning/",
    "kind": "invoice",
    "industry": "cleaning"
  },
  {
    "path": "/invoice/construction/",
    "kind": "invoice",
    "industry": "construction"
  },
  {
    "path": "/invoice/contractor/",
    "kind": "invoice",
    "industry": "contractor"
  },
  {
    "path": "/invoice/electrical/",
    "kind": "invoice",
    "industry": "electrical"
  },
  {
    "path": "/invoice/hvac/",
    "kind": "invoice",
    "industry": "hvac"
  },
  {
    "path": "/invoice/landscaping/",
    "kind": "invoice",
    "industry": "landscaping"
  },
  {
    "path": "/invoice/lawn-care/",
    "kind": "invoice",
    "industry": "lawn-care"
  },
  {
    "path": "/invoice/plumbing/",
    "kind": "invoice",
    "industry": "plumbing"
  },
  {
    "path": "/invoice/roofing/",
    "kind": "invoice",
    "industry": "roofing"
  },
  {
    "path": "/estimate/auto-repair/",
    "kind": "estimate",
    "industry": "auto-repair"
  },
  {
    "path": "/estimate/cleaning/",
    "kind": "estimate",
    "industry": "cleaning"
  },
  {
    "path": "/estimate/electrical/",
    "kind": "estimate",
    "industry": "electrical"
  },
  {
    "path": "/estimate/hvac/",
    "kind": "estimate",
    "industry": "hvac"
  },
  {
    "path": "/estimate/lawn-care/",
    "kind": "estimate",
    "industry": "lawn-care"
  },
  {
    "path": "/estimate/plumbing/",
    "kind": "estimate",
    "industry": "plumbing"
  },
  {
    "path": "/estimate/roofing/",
    "kind": "estimate",
    "industry": "roofing"
  },
  {
    "path": "/quote/construction/",
    "kind": "quote",
    "industry": "construction"
  },
  {
    "path": "/quote/electrical/",
    "kind": "quote",
    "industry": "electrical"
  },
  {
    "path": "/quote/landscaping/",
    "kind": "quote",
    "industry": "landscaping"
  },
  {
    "path": "/quote/roofing/",
    "kind": "quote",
    "industry": "roofing"
  }
];
