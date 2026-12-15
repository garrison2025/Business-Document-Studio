import {receiptContent,receiptDocument} from "./receipt-content.mjs";
import {industryContent,industryContentDocument} from "./industry-content.mjs";
import {additionalContent,additionalDocument} from "./additional-content.mjs";
import {invoice} from "../core/calculations.mjs";
import {templateRows} from "../core/templates.mjs";
export const priorityContent={
 ...additionalContent,
 ...industryContent,
 ...receiptContent,
  "/invoice/auto-repair/": {
    "title": "Auto repair invoice template and generator",
    "fields": [
      "Invoice number",
      "Issue date",
      "Due date",
      "Repair shop",
      "Customer",
      "Vehicle / model",
      "VIN (optional)",
      "Odometer (mi)",
      "Repair order",
      "Diagnosis / repairs"
    ],
    "example": [
      "EXAMPLE-003",
      "2026-12-01",
      "2026-12-31",
      "Example repair shop",
      "Example customer",
      "Fictional vehicle",
      "Omitted",
      "48000",
      "EXAMPLE-RO",
      "Brake inspection and repair"
    ],
    "charges": [
      [
        "Diagnostic fee",
        "1",
        "65",
        "0"
      ],
      [
        "Labor (hours)",
        "2",
        "85",
        "0"
      ],
      [
        "Parts",
        "1",
        "120",
        "0"
      ]
    ],
    "steps": [
      "Record vehicle information and repair order; omit unnecessary identifiers.",
      "Separate diagnostic fees, labor hours and replacement parts. Enter applicable taxes by line.",
      "Review the repair scope and total; use the auto repair estimate tool for proposed work."
    ],
    "faq": [
      [
        "What should a mechanic invoice include?",
        "Shop and customer information, repair order, vehicle details, repair description, labor hours, parts, taxes and payment terms."
      ],
      [
        "Can I use this for a repair estimate?",
        "Use the auto repair estimate tool for work that has not yet been agreed or billed. Save a valid estimate, then use its linked conversion when the corresponding invoice tool is available."
      ]
    ],
    "links": [
      [
        "Auto repair estimate",
        "/estimate/auto-repair/"
      ]
    ]
  },
  "/invoice/contractor/": {
    "title": "Contractor invoice template and generator",
    "fields": [
      "Invoice number",
      "Issue date",
      "Due date",
      "Contractor",
      "Customer",
      "Project site",
      "Work scope",
      "Project phase",
      "Subcontractor / trade",
      "Deposit / installment terms"
    ],
    "example": [
      "EXAMPLE-004",
      "2026-12-01",
      "2026-12-31",
      "Example contractor",
      "Example client",
      "Fictional project site",
      "Site preparation",
      "Phase 1",
      "None",
      "Net 30; no deposit recorded"
    ],
    "charges": [
      [
        "Labor (hours)",
        "8",
        "65",
        "0"
      ],
      [
        "Materials",
        "1",
        "280",
        "0"
      ],
      [
        "Equipment (days)",
        "1",
        "95",
        "0"
      ]
    ],
    "steps": [
      "Record the project, work phase and agreed scope.",
      "Separate labor, materials, equipment and subcontractor costs.",
      "State payment terms; use the tracker for confirmed payments and credits."
    ],
    "faq": [
      [
        "How should I invoice labor and materials?",
        "List them separately with quantities and agreed unit prices, then enter applicable tax rates."
      ],
      [
        "Can I bill for construction progress?",
        "The construction invoice tool includes progress billing and retainage. The contractor editor uses itemized charges."
      ],
      [
        "Does a deposit note reduce the total?",
        "A note is not a recorded payment. Record a confirmed deposit or other payment in the tracker when appropriate."
      ]
    ],
    "links": [
      [
        "Construction progress invoice",
        "/invoice/construction/"
      ],
      [
        "Invoice tracker",
        "/invoice-tracker/"
      ]
    ]
  },
  "/estimate-generator/": {
    "title": "Free estimate template and estimate maker",
    "fields": [
      "Estimate number",
      "Date",
      "Valid until",
      "Business",
      "Customer",
      "Work scope",
      "Assumptions / exclusions"
    ],
    "example": [
      "EXAMPLE-005",
      "2026-12-01",
      "2026-12-31",
      "Example contractor",
      "Example client",
      "Proposed installation",
      "Excludes additional repairs"
    ],
    "charges": [
      [
        "Estimated labor (hours)",
        "4",
        "75",
        "0"
      ],
      [
        "Estimated materials",
        "1",
        "180",
        "0"
      ]
    ],
    "steps": [
      "Describe proposed work, quantities and assumptions.",
      "Enter estimated rates, discounts and taxes as applicable.",
      "Set the validity date and review the estimate before discussing it with the customer."
    ],
    "faq": [
      [
        "What is a work estimate?",
        "A work estimate gives an anticipated cost based on current information. State assumptions and exclusions; it is not proof of an agreed final price."
      ],
      [
        "Can I convert an estimate into a quotation?",
        "Use the quotation tool for the agreed scope and proposed price. Save the estimate and create a linked quotation draft in the local document library."
      ],
      [
        "Can I download an editable estimate?",
        "The blank Word template is editable; the local estimate maker also exports Word and Excel snapshots."
      ]
    ],
    "links": [
      [
        "Quotation maker",
        "/quote-generator/"
      ]
    ]
  },
  "/quote-generator/": {
    "title": "Quotation maker and quote template",
    "fields": [
      "Quote number",
      "Date",
      "Valid until",
      "Business",
      "Customer",
      "Scope of work",
      "Terms / excluded alternatives"
    ],
    "example": [
      "EXAMPLE-006",
      "2026-12-01",
      "2026-12-31",
      "Example supplier",
      "Example client",
      "Proposed installation",
      "Alternatives excluded"
    ],
    "charges": [
      [
        "Proposed service",
        "1",
        "450",
        "0"
      ],
      [
        "Materials",
        "2",
        "85",
        "0"
      ]
    ],
    "steps": [
      "Define the proposed scope, customer and validity period.",
      "Enter the agreed proposed rates and any exclusions. Do not include unselected optional items in the total.",
      "Review the quote and seek acceptance separately. In the local library, record the actual issuance and acceptance only after they occur."
    ],
    "faq": [
      [
        "What is the difference between a quote and an estimate?",
        "A quote sets out a proposed price and scope, while an estimate is an approximation. Neither document alone records payment."
      ],
      [
        "Can I make a company quotation in Word?",
        "Use the blank DOCX or generate an itemized quotation in the editor."
      ],
      [
        "Does exporting a quote mean it was accepted?",
        "No. Acceptance must be obtained separately."
      ]
    ],
    "links": [
      [
        "Estimate maker",
        "/estimate-generator/"
      ]
    ]
  },
  "/invoice-generator/": {
    "title": "Online invoice generator and itemized invoice template",
    "fields": [
      "Invoice number",
      "Issue date",
      "Due date",
      "Business",
      "Customer",
      "Payment terms / reference"
    ],
    "example": [
      "EXAMPLE-007",
      "2026-12-01",
      "2026-12-31",
      "Example Studio",
      "Example client",
      "Net 30"
    ],
    "charges": [
      [
        "Consulting (hours)",
        "3",
        "60",
        "0"
      ],
      [
        "Project materials",
        "1",
        "40",
        "0"
      ]
    ],
    "steps": [
      "Enter your business, customer and invoice dates.",
      "Add each service or product, quantities, prices, tax and applicable discounts or shipping.",
      "Check the total and export. Add a genuinely issued invoice to the tracker if you want to record payments."
    ],
    "faq": [
      [
        "How do I make an itemized invoice?",
        "Separate each product or service into its own line with quantity, unit price and applicable tax."
      ],
      [
        "Can I make an invoice without signing up?",
        "Yes. The editor and blank downloads do not require an account."
      ],
      [
        "How do I track partial payments?",
        "After issuing an invoice, add it to the tracker and record confirmed payments, credits and refunds."
      ]
    ],
    "links": [
      [
        "Invoice calculator",
        "/invoice-calculator/"
      ],
      [
        "Invoice tracker",
        "/invoice-tracker/"
      ]
    ]
  },
  "/invoice-templates/google-docs/": {
    "title": "Invoice template for Google Docs",
    "template": true,
    "steps": [
      "Download the blank DOCX invoice from this page.",
      "Upload it to Google Drive and open it using Google Docs. Save your own editable copy.",
      "Replace the blank fields, adjust the item rows and verify totals and pagination before issuing."
    ],
    "faq": [
      [
        "Is this a native Google Docs template link?",
        "No. It is a genuine editable Word document intended for import into Google Docs. The layout must be checked after import."
      ],
      [
        "Will amounts recalculate automatically in Google Docs?",
        "This document is a text template. Use the invoice calculator or an editable spreadsheet to calculate totals."
      ],
      [
        "Do I need to share my Google account with this website?",
        "No. The blank file is downloaded without Google authorization."
      ]
    ],
    "links": [
      [
        "Google Sheets invoice template",
        "/invoice-templates/google-sheets/"
      ],
      [
        "Invoice calculator",
        "/invoice-calculator/"
      ]
    ]
  },
  "/invoice-templates/": {
    "title": "Free invoice templates and examples",
    "template": true,
    "steps": [
      "Choose an invoice design based on document density and business needs.",
      "Download a blank file or open the template gallery to select from twelve designs and five format pages.",
      "Fill in the details and check calculations, file compatibility and print layout before issuing."
    ],
    "faq": [
      [
        "Which file format should I choose?",
        "DOCX is intended for text editing, XLSX for formula-based calculations, and PDF for printing. Google Docs and Sheets use compatible imported files."
      ],
      [
        "Can I customize the invoice template?",
        "The DOCX has editable fields and rows. The gallery also has different preview and Word designs."
      ],
      [
        "Are the sample invoice details real?",
        "No. Examples are fictional and must not be issued as actual commercial documents."
      ]
    ],
    "links": [
      [
        "PDF templates",
        "/invoice-templates/pdf/"
      ],
      [
        "Word templates",
        "/invoice-templates/word/"
      ],
      [
        "Excel templates",
        "/invoice-templates/excel/"
      ],
      [
        "Google Docs templates",
        "/invoice-templates/google-docs/"
      ],
      [
        "Google Sheets templates",
        "/invoice-templates/google-sheets/"
      ]
    ]
  },
  "/invoice/cleaning/": {
    "title": "Cleaning service invoice template and generator",
    "fields": [
      "Invoice number",
      "Issue date",
      "Due date",
      "Cleaning business",
      "Customer",
      "Service address",
      "Service cycle",
      "Rooms",
      "Area (sq ft)",
      "Scope / add-ons"
    ],
    "example": [
      "EXAMPLE-008",
      "2026-12-01",
      "2026-12-31",
      "Example cleaners",
      "Example customer",
      "Fictional property",
      "One-time service",
      "3",
      "500",
      "Room and window cleaning"
    ],
    "charges": [
      [
        "Room cleaning",
        "3",
        "45",
        "0"
      ],
      [
        "Window cleaning",
        "4",
        "12",
        "0"
      ]
    ],
    "steps": [
      "Specify the service address, cycle and scope.",
      "Choose room-based, area-based, window or carpet cleaning charges; use matching quantities where supported.",
      "Review add-ons and taxes. Do not bill the same work twice under different charge types."
    ],
    "faq": [
      [
        "Can I use this as a window cleaning invoice?",
        "Yes. Use the window cleaning charge and enter the number of windows and agreed price."
      ],
      [
        "Can I create a carpet cleaning estimate?",
        "Use the cleaning estimate tool for proposed work; area-based carpet cleaning can be entered there."
      ],
      [
        "How do I invoice recurring cleaning?",
        "State the service period or frequency and list the work actually billed. Automatic recurring invoice issuance is not provided."
      ]
    ],
    "links": [
      [
        "Cleaning estimate",
        "/estimate/cleaning/"
      ]
    ]
  }
};
export function priorityDocument(path,example=false){
 const p=priorityContent[path];if(!p)throw Error("Unknown priority page");
 if(receiptContent[path])return receiptDocument(path,example);
 if(additionalContent[path])return additionalDocument(path,example);
 if(industryContent[path])return industryContentDocument(path,example);
 if(p.template)return templateRows("classic",example);
 const rows=[["Document",p.title.replace(/ template and generator| maker and blank template| template and estimate maker| and quote template| and itemized invoice template/g,"")],...p.fields.map((field,i)=>[field,example?p.example[i]:""])];
 let items=[],totals=[];
 if(p.charges){items=[["Description","Qty","Unit price","Tax %","Gross"]];if(example){const gross=p.charges.map(r=>invoice({lines:[[r[1],r[2],"0"]]}).total);const result=invoice({lines:p.charges.map(r=>r.slice(1))});items.push(...p.charges.map((r,i)=>[...r,gross[i]]));totals=[["Subtotal",result.subtotal],["Tax",result.tax],["Total","USD "+result.total]];}else{items.push(...Array.from({length:5},()=>["","","","",""]));totals=[["Subtotal",""],["Tax",""],["Total",""]];}}
 return {rows,items,totals,notes:"",notice:example?"FICTIONAL EXAMPLE - NOT A REAL TRANSACTION":"Blank template only. Complete and verify before issuing; not evidence of a transaction."};
}
