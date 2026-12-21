export const profiles={
  "staffing-agency": {"name": "Staffing agency", "fields": [["period", "Assignment / billing period"], ["assignment", "Assignment / site reference"], ["workers", "Worker codes (not personal identifiers)"], ["purchase", "Client purchase order"], ["terms", "Agreed fee and time approval"]], "charges": [["labor", "Approved worker hours", "hour"], ["service", "Agency service fee", "job"], ["expenses", "Approved expenses", "item"]]},
  "property-management": {"name": "Property management", "fields": [["property", "Property reference"], ["period", "Billing period"], ["agreement", "Management agreement reference"], ["repair", "Maintenance authorization"], ["expense", "Reimbursement evidence"]], "charges": [["management", "Management fee", "period"], ["repair", "Authorized maintenance", "job"], ["advance", "Approved out-of-pocket cost", "item"], ["reimbursement", "Other reimbursement", "item"]]},
  "bookkeeper": {"name": "Bookkeeping", "fields": [["period", "Service period"], ["package", "Monthly service package"], ["reference", "Engagement reference"], ["records", "Books / records covered"], ["approval", "Additional work authorization"]], "charges": [["package", "Monthly bookkeeping package", "period"], ["cleanup", "Additional records cleanup", "hour"], ["extra", "Approved additional hours", "hour"], ["expense", "Approved expense", "item"]]},
  "law-firm": {"name": "Law firm", "fields": [["matter", "Matter reference (no case details required)"], ["period", "Billing period"], ["agreement", "Engagement reference"], ["approval", "Approved cost reference"]], "charges": [["labor", "Billable legal work", "hour"], ["fixed", "Agreed fixed fee", "job"], ["expense", "Documented out-of-pocket expense", "item"]]},
  "commercial-invoice": {"name": "Commercial", "fields": [["reference", "Shipment / purchase reference"], ["origin", "Declared country of origin (item-specific if mixed)"], ["hs", "User-supplied HS classification (item-specific if mixed)"], ["incoterms", "Agreed Incoterms and named place"], ["packages", "Package count", "number"], ["netWeight", "Net weight (state unit separately)", "number"], ["grossWeight", "Gross weight (same unit)", "number"], ["weightUnit", "Weight unit (kg or lb)"]], "charges": [["goods", "Goods (one classification and origin per line)", "unit"], ["freight", "Agreed freight charge", "shipment"], ["packing", "Agreed packing charge", "shipment"], ["other", "Other agreed charge", "item"]]},
  "veterinarian": {"name": "Veterinary services", "fields": [["pet", "Pet reference / code"], ["visitDate", "Service date", "date"], ["visit", "Visit reference"], ["services", "Services actually provided"], ["reference", "Client account reference"]], "charges": [["service", "Completed veterinary service", "visit"], ["product", "Supplied product", "unit"], ["procedure", "Completed procedure", "item"]]},
  "computer-repair": {"name": "Computer repair", "fields": [["device", "Device reference (no passwords)"], ["ticket", "Repair ticket"], ["diagnosis", "Diagnostic findings"], ["repair", "Completed repair"], ["warranty", "Agreed warranty terms"]], "charges": [["diagnosis", "Diagnostic fee", "visit"], ["parts", "Replacement part", "unit"], ["labor", "Repair labor", "hour"]]},
  "event-planner": {"name": "Event planning", "fields": [["event", "Event date", "date"], ["project", "Event reference"], ["phase", "Planning stage"], ["vendor", "Approved vendor expense reference"], ["scope", "Completed services / approved changes"]], "charges": [["planning", "Planning fee", "job"], ["vendor", "Approved supplier expense", "item"], ["onsite", "Completed onsite services", "hour"], ["change", "Approved change", "job"]]},
  "interior-design": {"name": "Interior design", "fields": [["project", "Project reference"], ["space", "Room / space"], ["phase", "Design phase"], ["milestone", "Delivered milestone"], ["purchase", "Approved procurement reference"]], "charges": [["design", "Agreed design fee", "phase"], ["purchase", "Approved procurement cost", "item"], ["labor", "Additional design hours", "hour"], ["expense", "Other approved reimbursement", "item"]]},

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
    ],
    "sources": {
      "rooms": "rooms",
      "area": "area",
      "carpet": "area"
    }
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
    ],
    "sources": {
      "area": "area"
    }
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
    ],
    "sources": {
      "mow": "visits",
      "area": "area",
      "edge": "visits",
      "fertilize": "visits"
    }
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
  },
  "appliance-repair": {
    "name": "Appliance repair",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "appliance",
        "Appliance type / model"
      ],
      [
        "serial",
        "Serial number"
      ],
      [
        "fault",
        "Fault / diagnosis"
      ],
      [
        "warranty",
        "Warranty terms"
      ]
    ],
    "charges": [
      [
        "diagnosis",
        "Diagnostic visit",
        "visit"
      ],
      [
        "labor",
        "Repair labor",
        "hour"
      ],
      [
        "parts",
        "Replacement parts",
        "unit"
      ],
      [
        "travel",
        "Travel charge",
        "trip"
      ]
    ],
    "sources": {}
  },
  "car-rental": {
    "name": "Car rental",
    "fields": [
      [
        "vehicle",
        "Vehicle / registration"
      ],
      [
        "agreement",
        "Rental agreement"
      ],
      [
        "start",
        "Pickup date",
        "date"
      ],
      [
        "end",
        "Return date",
        "date"
      ],
      [
        "days",
        "Billable rental days (agreed)",
        "number"
      ],
      [
        "distance",
        "Chargeable excess mileage",
        "number"
      ],
      [
        "deposit",
        "Security deposit reference (not billed)"
      ]
    ],
    "charges": [
      [
        "rental",
        "Rental fee",
        "day"
      ],
      [
        "mileage",
        "Excess mileage",
        "mile"
      ],
      [
        "extra",
        "Agreed extras",
        "unit"
      ],
      [
        "fuel",
        "Refueling",
        "unit"
      ]
    ],
    "sources": {
      "rental": "days",
      "mileage": "distance"
    }
  },
  "catering": {
    "name": "Catering",
    "fields": [
      [
        "venue",
        "Event venue"
      ],
      [
        "event",
        "Event date",
        "date"
      ],
      [
        "guests",
        "Guest count",
        "number"
      ],
      [
        "menu",
        "Menu / dietary requirements"
      ],
      [
        "service",
        "Service scope"
      ],
      [
        "terms",
        "Booking / cancellation terms"
      ]
    ],
    "charges": [
      [
        "meal",
        "Meals",
        "guest"
      ],
      [
        "beverage",
        "Beverage package",
        "guest"
      ],
      [
        "staff",
        "Service staff",
        "hour"
      ],
      [
        "equipment",
        "Equipment hire",
        "unit"
      ],
      [
        "delivery",
        "Delivery",
        "trip"
      ]
    ],
    "sources": {
      "meal": "guests",
      "beverage": "guests"
    }
  },
  "consulting": {
    "name": "Consulting",
    "fields": [
      [
        "project",
        "Engagement / project"
      ],
      [
        "period",
        "Billing period"
      ],
      [
        "hours",
        "Billable hours",
        "number"
      ],
      [
        "deliverables",
        "Deliverables"
      ],
      [
        "reference",
        "Contract reference"
      ]
    ],
    "charges": [
      [
        "consulting",
        "Consulting time",
        "hour"
      ],
      [
        "retainer",
        "Retainer fee",
        "period"
      ],
      [
        "milestone",
        "Milestone fee",
        "job"
      ],
      [
        "expense",
        "Approved expenses",
        "unit"
      ]
    ],
    "sources": {
      "consulting": "hours"
    }
  },
  "daycare": {
    "name": "Daycare",
    "fields": [
      [
        "account",
        "Family account reference"
      ],
      [
        "period",
        "Care period"
      ],
      [
        "days",
        "Care days",
        "number"
      ],
      [
        "hours",
        "Extra care hours",
        "number"
      ],
      [
        "terms",
        "Agreed fee terms (avoid sensitive child details)"
      ]
    ],
    "charges": [
      [
        "care",
        "Daily care",
        "day"
      ],
      [
        "weekly",
        "Weekly care",
        "week"
      ],
      [
        "extra",
        "Extended care",
        "hour"
      ],
      [
        "fee",
        "Other agreed fee",
        "unit"
      ]
    ],
    "sources": {
      "care": "days",
      "extra": "hours"
    }
  },
  "dj": {
    "name": "DJ",
    "fields": [
      [
        "venue",
        "Venue"
      ],
      [
        "event",
        "Event date",
        "date"
      ],
      [
        "hours",
        "Performance hours",
        "number"
      ],
      [
        "package",
        "Performance package"
      ],
      [
        "equipment",
        "Sound / lighting requirements"
      ]
    ],
    "charges": [
      [
        "performance",
        "DJ performance",
        "hour"
      ],
      [
        "package",
        "Event package",
        "event"
      ],
      [
        "equipment",
        "Equipment hire",
        "unit"
      ],
      [
        "travel",
        "Travel",
        "trip"
      ]
    ],
    "sources": {
      "performance": "hours"
    }
  },
  "freelance": {
    "name": "Freelance",
    "fields": [
      [
        "project",
        "Project"
      ],
      [
        "period",
        "Billing period"
      ],
      [
        "hours",
        "Billable hours",
        "number"
      ],
      [
        "deliverables",
        "Deliverables / milestone"
      ],
      [
        "reference",
        "Agreement reference"
      ]
    ],
    "charges": [
      [
        "labor",
        "Freelance time",
        "hour"
      ],
      [
        "project",
        "Fixed project fee",
        "job"
      ],
      [
        "revision",
        "Additional revisions",
        "unit"
      ],
      [
        "expense",
        "Approved expenses",
        "unit"
      ]
    ],
    "sources": {
      "labor": "hours"
    }
  },
  "graphic-design": {
    "name": "Graphic design",
    "fields": [
      [
        "project",
        "Design project"
      ],
      [
        "deliverables",
        "Deliverables / file formats"
      ],
      [
        "concepts",
        "Concept count",
        "number"
      ],
      [
        "revisions",
        "Chargeable revision rounds",
        "number"
      ],
      [
        "rights",
        "Usage rights / exclusions"
      ]
    ],
    "charges": [
      [
        "concept",
        "Design concepts",
        "concept"
      ],
      [
        "project",
        "Design package",
        "job"
      ],
      [
        "revision",
        "Additional revision",
        "round"
      ],
      [
        "license",
        "Usage license",
        "unit"
      ]
    ],
    "sources": {
      "concept": "concepts",
      "revision": "revisions"
    }
  },
  "handyman": {
    "name": "Handyman",
    "fields": [
      [
        "site",
        "Job address"
      ],
      [
        "scope",
        "Repair tasks"
      ],
      [
        "hours",
        "Labor hours",
        "number"
      ],
      [
        "materials",
        "Materials supplied"
      ],
      [
        "reference",
        "Job reference"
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
        "callout",
        "Call-out fee",
        "visit"
      ],
      [
        "disposal",
        "Waste removal",
        "load"
      ]
    ],
    "sources": {
      "labor": "hours"
    }
  },
  "hotel": {
    "name": "Hotel",
    "fields": [
      [
        "booking",
        "Booking reference"
      ],
      [
        "room",
        "Room category"
      ],
      [
        "start",
        "Check-in",
        "date"
      ],
      [
        "end",
        "Check-out",
        "date"
      ],
      [
        "rooms",
        "Number of rooms",
        "number"
      ],
      [
        "guest",
        "Guest / account reference (optional)"
      ]
    ],
    "charges": [
      [
        "room",
        "Room charge",
        "room-night"
      ],
      [
        "parking",
        "Parking",
        "night"
      ],
      [
        "food",
        "Food / beverage",
        "unit"
      ],
      [
        "other",
        "Other agreed charges",
        "unit"
      ]
    ],
    "sources": {
      "room": "room-nights",
      "parking": "nights"
    }
  },
  "hourly": {
    "name": "Hourly",
    "fields": [
      [
        "project",
        "Project / task"
      ],
      [
        "period",
        "Timesheet period"
      ],
      [
        "hours",
        "Billable regular hours",
        "number"
      ],
      [
        "overtime",
        "Agreed overtime hours",
        "number"
      ],
      [
        "reference",
        "Timesheet reference"
      ]
    ],
    "charges": [
      [
        "regular",
        "Regular hours",
        "hour"
      ],
      [
        "overtime",
        "Overtime hours",
        "hour"
      ],
      [
        "expense",
        "Approved expenses",
        "unit"
      ]
    ],
    "sources": {
      "regular": "hours",
      "overtime": "overtime"
    }
  },
  "moving-company": {
    "name": "Moving company",
    "fields": [
      [
        "origin",
        "Pickup address"
      ],
      [
        "destination",
        "Delivery address"
      ],
      [
        "moveDate",
        "Move date",
        "date"
      ],
      [
        "hours",
        "Crew hours",
        "number"
      ],
      [
        "miles",
        "Billable mileage",
        "number"
      ],
      [
        "inventory",
        "Inventory / special handling"
      ]
    ],
    "charges": [
      [
        "labor",
        "Moving labor",
        "hour"
      ],
      [
        "mileage",
        "Mileage",
        "mile"
      ],
      [
        "packing",
        "Packing materials",
        "unit"
      ],
      [
        "truck",
        "Truck fee",
        "trip"
      ],
      [
        "special",
        "Special handling",
        "unit"
      ]
    ],
    "sources": {
      "labor": "hours",
      "mileage": "miles"
    }
  },
  "musician": {
    "name": "Musician",
    "fields": [
      [
        "venue",
        "Venue"
      ],
      [
        "event",
        "Performance date",
        "date"
      ],
      [
        "sets",
        "Number of sets",
        "number"
      ],
      [
        "hours",
        "Rehearsal hours",
        "number"
      ],
      [
        "agreement",
        "Performance / recording agreement"
      ]
    ],
    "charges": [
      [
        "performance",
        "Performance set",
        "set"
      ],
      [
        "rehearsal",
        "Rehearsal",
        "hour"
      ],
      [
        "recording",
        "Recording session",
        "session"
      ],
      [
        "travel",
        "Travel",
        "trip"
      ]
    ],
    "sources": {
      "performance": "sets",
      "rehearsal": "hours"
    }
  },
  "painting": {
    "name": "Painting",
    "fields": [
      [
        "site",
        "Property address"
      ],
      [
        "area",
        "Paintable area (sq ft)",
        "number"
      ],
      [
        "coats",
        "Coats",
        "number"
      ],
      [
        "surface",
        "Surface / preparation"
      ],
      [
        "paint",
        "Paint specification"
      ]
    ],
    "charges": [
      [
        "painting",
        "Painting",
        "sq ft"
      ],
      [
        "prep",
        "Surface preparation",
        "sq ft"
      ],
      [
        "materials",
        "Paint / supplies",
        "unit"
      ],
      [
        "labor",
        "Labor",
        "hour"
      ]
    ],
    "sources": {
      "painting": "area",
      "prep": "area"
    }
  },
  "pest-control": {
    "name": "Pest control",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "pest",
        "Target pest"
      ],
      [
        "treatment",
        "Treatment / follow-up plan"
      ],
      [
        "visits",
        "Service visits",
        "number"
      ],
      [
        "period",
        "Service period"
      ]
    ],
    "charges": [
      [
        "visit",
        "Treatment visit",
        "visit"
      ],
      [
        "inspection",
        "Inspection",
        "visit"
      ],
      [
        "materials",
        "Treatment materials",
        "unit"
      ],
      [
        "plan",
        "Service plan",
        "period"
      ]
    ],
    "sources": {
      "visit": "visits"
    }
  },
  "photography": {
    "name": "Photography",
    "fields": [
      [
        "venue",
        "Shoot location"
      ],
      [
        "event",
        "Shoot date",
        "date"
      ],
      [
        "hours",
        "Shoot hours",
        "number"
      ],
      [
        "images",
        "Edited image count",
        "number"
      ],
      [
        "deliverables",
        "Deliverables / usage rights"
      ]
    ],
    "charges": [
      [
        "shoot",
        "Photography time",
        "hour"
      ],
      [
        "edit",
        "Image editing",
        "image"
      ],
      [
        "package",
        "Package",
        "job"
      ],
      [
        "license",
        "Usage license",
        "unit"
      ],
      [
        "travel",
        "Travel",
        "trip"
      ]
    ],
    "sources": {
      "shoot": "hours",
      "edit": "images"
    }
  },
  "rental": {
    "name": "Rental",
    "fields": [
      [
        "asset",
        "Equipment / rental asset"
      ],
      [
        "agreement",
        "Rental agreement"
      ],
      [
        "start",
        "Rental start",
        "date"
      ],
      [
        "end",
        "Rental end",
        "date"
      ],
      [
        "days",
        "Agreed billable days",
        "number"
      ],
      [
        "count",
        "Asset count",
        "number"
      ],
      [
        "deposit",
        "Refundable deposit reference (not billed)"
      ]
    ],
    "charges": [
      [
        "rent",
        "Asset rental",
        "asset-day"
      ],
      [
        "rent-period",
        "Agreed rent per billing period",
        "period"
      ],
      [
        "delivery",
        "Delivery",
        "trip"
      ],
      [
        "cleaning",
        "Cleaning",
        "unit"
      ],
      [
        "damage",
        "Agreed damage charge",
        "unit"
      ]
    ],
    "sources": {
      "rent": "asset-days"
    }
  },
  "towing": {
    "name": "Towing",
    "fields": [
      [
        "vehicle",
        "Vehicle / registration"
      ],
      [
        "origin",
        "Pickup location"
      ],
      [
        "destination",
        "Destination"
      ],
      [
        "miles",
        "Billable tow miles",
        "number"
      ],
      [
        "days",
        "Storage days",
        "number"
      ]
    ],
    "charges": [
      [
        "hook",
        "Hook-up / call-out",
        "job"
      ],
      [
        "mileage",
        "Towing mileage",
        "mile"
      ],
      [
        "storage",
        "Storage",
        "day"
      ],
      [
        "recovery",
        "Recovery service",
        "hour"
      ]
    ],
    "sources": {
      "mileage": "miles",
      "storage": "days"
    }
  },
  "tree-service": {
    "name": "Tree service",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "trees",
        "Trees in scope",
        "number"
      ],
      [
        "stumps",
        "Stumps in scope",
        "number"
      ],
      [
        "scope",
        "Pruning / removal scope"
      ],
      [
        "access",
        "Site access / disposal"
      ]
    ],
    "charges": [
      [
        "tree",
        "Tree work",
        "tree"
      ],
      [
        "stump",
        "Stump grinding",
        "stump"
      ],
      [
        "labor",
        "Crew labor",
        "hour"
      ],
      [
        "haul",
        "Debris hauling",
        "load"
      ]
    ],
    "sources": {
      "tree": "trees",
      "stump": "stumps"
    }
  },
  "trucking": {
    "name": "Trucking",
    "fields": [
      [
        "load",
        "Load / bill of lading reference"
      ],
      [
        "origin",
        "Origin"
      ],
      [
        "destination",
        "Destination"
      ],
      [
        "miles",
        "Billable miles",
        "number"
      ],
      [
        "detention",
        "Detention hours",
        "number"
      ]
    ],
    "charges": [
      [
        "freight",
        "Freight mileage",
        "mile"
      ],
      [
        "flat",
        "Flat freight rate",
        "load"
      ],
      [
        "detention",
        "Detention",
        "hour"
      ],
      [
        "fuel",
        "Fuel surcharge",
        "unit"
      ],
      [
        "toll",
        "Tolls / accessorials",
        "unit"
      ]
    ],
    "sources": {
      "freight": "miles",
      "detention": "detention"
    }
  },
  "videography": {
    "name": "Videography",
    "fields": [
      [
        "project",
        "Production project"
      ],
      [
        "venue",
        "Location"
      ],
      [
        "hours",
        "Shoot hours",
        "number"
      ],
      [
        "editHours",
        "Editing hours",
        "number"
      ],
      [
        "deliverables",
        "Deliverables / usage terms"
      ]
    ],
    "charges": [
      [
        "shoot",
        "Production time",
        "hour"
      ],
      [
        "edit",
        "Editing time",
        "hour"
      ],
      [
        "equipment",
        "Equipment",
        "day"
      ],
      [
        "package",
        "Production package",
        "job"
      ],
      [
        "license",
        "License",
        "unit"
      ]
    ],
    "sources": {
      "shoot": "hours",
      "edit": "editHours"
    }
  },
  "web-development": {
    "name": "Web development",
    "fields": [
      [
        "project",
        "Website / software project"
      ],
      [
        "milestone",
        "Milestone / sprint"
      ],
      [
        "hours",
        "Development hours",
        "number"
      ],
      [
        "deliverables",
        "Deliverables / acceptance scope"
      ],
      [
        "maintenance",
        "Maintenance period"
      ]
    ],
    "charges": [
      [
        "development",
        "Development time",
        "hour"
      ],
      [
        "milestone",
        "Milestone fee",
        "job"
      ],
      [
        "maintenance",
        "Maintenance",
        "period"
      ],
      [
        "expense",
        "Approved expenses",
        "unit"
      ]
    ],
    "sources": {
      "development": "hours"
    }
  },
  "fence": {
    "name": "Fence",
    "fields": [
      [
        "site",
        "Installation address"
      ],
      [
        "length",
        "Fence length (linear ft)",
        "number"
      ],
      [
        "gates",
        "Gate count",
        "number"
      ],
      [
        "material",
        "Fence material / height"
      ],
      [
        "scope",
        "Removal / site preparation"
      ]
    ],
    "charges": [
      [
        "fence",
        "Fence installation",
        "linear ft"
      ],
      [
        "gate",
        "Gate installation",
        "gate"
      ],
      [
        "remove",
        "Old fence removal",
        "linear ft"
      ],
      [
        "labor",
        "Labor",
        "hour"
      ]
    ],
    "sources": {
      "fence": "length",
      "gate": "gates",
      "remove": "length"
    }
  },
  "pressure-washing": {
    "name": "Pressure washing",
    "fields": [
      [
        "site",
        "Service address"
      ],
      [
        "area",
        "Surface area (sq ft)",
        "number"
      ],
      [
        "surface",
        "Surface type"
      ],
      [
        "scope",
        "Treatment / access restrictions"
      ]
    ],
    "charges": [
      [
        "wash",
        "Pressure washing",
        "sq ft"
      ],
      [
        "prep",
        "Surface preparation",
        "sq ft"
      ],
      [
        "extra",
        "Extra treatment",
        "unit"
      ],
      [
        "travel",
        "Travel",
        "trip"
      ]
    ],
    "sources": {
      "wash": "area",
      "prep": "area"
    }
  }
};
export const industryRoutes=[
  {
    "path": "/invoice/appliance-repair/",
    "kind": "invoice",
    "industry": "appliance-repair"
  },
  {
    "path": "/invoice/auto-repair/",
    "kind": "invoice",
    "industry": "auto-repair"
  },
  {
    "path": "/invoice/car-rental/",
    "kind": "invoice",
    "industry": "car-rental"
  },
  {
    "path": "/invoice/catering/",
    "kind": "invoice",
    "industry": "catering"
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
    "path": "/invoice/consulting/",
    "kind": "invoice",
    "industry": "consulting"
  },
  {
    "path": "/invoice/contractor/",
    "kind": "invoice",
    "industry": "contractor"
  },
  {
    "path": "/invoice/daycare/",
    "kind": "invoice",
    "industry": "daycare"
  },
  {
    "path": "/invoice/dj/",
    "kind": "invoice",
    "industry": "dj"
  },
  {
    "path": "/invoice/electrical/",
    "kind": "invoice",
    "industry": "electrical"
  },
  {
    "path": "/invoice/freelance/",
    "kind": "invoice",
    "industry": "freelance"
  },
  {
    "path": "/invoice/graphic-design/",
    "kind": "invoice",
    "industry": "graphic-design"
  },
  {
    "path": "/invoice/handyman/",
    "kind": "invoice",
    "industry": "handyman"
  },
  {
    "path": "/invoice/hotel/",
    "kind": "invoice",
    "industry": "hotel"
  },
  {
    "path": "/invoice/hourly/",
    "kind": "invoice",
    "industry": "hourly"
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
    "path": "/invoice/moving-company/",
    "kind": "invoice",
    "industry": "moving-company"
  },
  {
    "path": "/invoice/musician/",
    "kind": "invoice",
    "industry": "musician"
  },
  {
    "path": "/invoice/painting/",
    "kind": "invoice",
    "industry": "painting"
  },
  {
    "path": "/invoice/pest-control/",
    "kind": "invoice",
    "industry": "pest-control"
  },
  {
    "path": "/invoice/photography/",
    "kind": "invoice",
    "industry": "photography"
  },
  {
    "path": "/invoice/plumbing/",
    "kind": "invoice",
    "industry": "plumbing"
  },
  {
    "path": "/invoice/rental/",
    "kind": "invoice",
    "industry": "rental"
  },
  {
    "path": "/invoice/roofing/",
    "kind": "invoice",
    "industry": "roofing"
  },
  {
    "path": "/invoice/towing/",
    "kind": "invoice",
    "industry": "towing"
  },
  {
    "path": "/invoice/tree-service/",
    "kind": "invoice",
    "industry": "tree-service"
  },
  {
    "path": "/invoice/trucking/",
    "kind": "invoice",
    "industry": "trucking"
  },
  {
    "path": "/invoice/videography/",
    "kind": "invoice",
    "industry": "videography"
  },
  {
    "path": "/invoice/web-development/",
    "kind": "invoice",
    "industry": "web-development"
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
    "path": "/estimate/fence/",
    "kind": "estimate",
    "industry": "fence"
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
    "path": "/estimate/painting/",
    "kind": "estimate",
    "industry": "painting"
  },
  {
    "path": "/estimate/plumbing/",
    "kind": "estimate",
    "industry": "plumbing"
  },
  {
    "path": "/estimate/pressure-washing/",
    "kind": "estimate",
    "industry": "pressure-washing"
  },
  {
    "path": "/estimate/roofing/",
    "kind": "estimate",
    "industry": "roofing"
  },
  {
    "path": "/quote/catering/",
    "kind": "quote",
    "industry": "catering"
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
    "path": "/quote/graphic-design/",
    "kind": "quote",
    "industry": "graphic-design"
  },
  {
    "path": "/quote/landscaping/",
    "kind": "quote",
    "industry": "landscaping"
  },
  {
    "path": "/quote/photography/",
    "kind": "quote",
    "industry": "photography"
  },
  {
    "path": "/quote/roofing/",
    "kind": "quote",
    "industry": "roofing"
  }
,
  {"path": "/invoice/staffing-agency/", "kind": "invoice", "industry": "staffing-agency"},
  {"path": "/invoice/property-management/", "kind": "invoice", "industry": "property-management"},
  {"path": "/invoice/bookkeeper/", "kind": "invoice", "industry": "bookkeeper"},
  {"path": "/invoice/law-firm/", "kind": "invoice", "industry": "law-firm"},
  {"path": "/invoice/commercial-invoice/", "kind": "invoice", "industry": "commercial-invoice"},
  {"path": "/invoice/veterinarian/", "kind": "invoice", "industry": "veterinarian"},
  {"path": "/invoice/computer-repair/", "kind": "invoice", "industry": "computer-repair"},
  {"path": "/invoice/event-planner/", "kind": "invoice", "industry": "event-planner"},
  {"path": "/invoice/pressure-washing/", "kind": "invoice", "industry": "pressure-washing"},
  {"path": "/invoice/interior-design/", "kind": "invoice", "industry": "interior-design"}
];

// This descriptor is an internal document type, not a public or workspace URL.
// It is intentionally absent from industryRoutes (the deployment/SEO inventory).
export const cleaningLinkedQuotePath="/quote/cleaning/";
export const cleaningEstimatePath="/estimate/cleaning/";
const cleaningLinkedQuote=Object.freeze({path:cleaningLinkedQuotePath,kind:"quote",industry:"cleaning"});
export function industryDocumentRoute(path){
 return path===cleaningLinkedQuotePath?cleaningLinkedQuote:industryRoutes.find(r=>r.path===path);
}
export function isCleaningLinkedQuote(input){return input?.path===cleaningLinkedQuotePath;}
