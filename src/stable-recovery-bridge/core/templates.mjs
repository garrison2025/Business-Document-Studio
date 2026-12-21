export const templates=[
  {
    "id": "classic",
    "name": "Classic",
    "description": "Traditional general-purpose invoice",
    "ink": "203449",
    "fill": "E8EDF2",
    "align": "left",
    "density": "normal",
    "extras": []
  },
  {
    "id": "modern",
    "name": "Modern",
    "description": "Strong title and contemporary teal accents",
    "ink": "0E766E",
    "fill": "E7F4F0",
    "align": "left",
    "density": "normal",
    "extras": []
  },
  {
    "id": "minimal",
    "name": "Minimal",
    "description": "Simple typography and quiet table",
    "ink": "334155",
    "fill": "FFFFFF",
    "align": "left",
    "density": "normal",
    "extras": []
  },
  {
    "id": "corporate",
    "name": "Corporate",
    "description": "Formal structured business document",
    "ink": "183B63",
    "fill": "E9EEF5",
    "align": "right",
    "density": "normal",
    "extras": []
  },
  {
    "id": "elegant",
    "name": "Elegant",
    "description": "Refined centered title and restrained warm palette",
    "ink": "705847",
    "fill": "F6F0E8",
    "align": "center",
    "density": "airy",
    "extras": []
  },
  {
    "id": "professional",
    "name": "Professional",
    "description": "Detailed business and customer information",
    "ink": "344A62",
    "fill": "E8EEF4",
    "align": "right",
    "density": "normal",
    "extras": [
      [
        "Purchase order / reference",
        ""
      ]
    ]
  },
  {
    "id": "contractor",
    "name": "Contractor",
    "description": "Project reference and job information",
    "ink": "854D0E",
    "fill": "FAF1DF",
    "align": "left",
    "density": "normal",
    "extras": [
      [
        "Project / job reference",
        ""
      ],
      [
        "Work site",
        ""
      ]
    ]
  },
  {
    "id": "service",
    "name": "Service",
    "description": "Service period and work description",
    "ink": "17624E",
    "fill": "E5F2EC",
    "align": "left",
    "density": "airy",
    "extras": [
      [
        "Service period",
        ""
      ],
      [
        "Work reference",
        ""
      ]
    ]
  },
  {
    "id": "compact",
    "name": "Compact",
    "description": "Dense line item layout",
    "ink": "475569",
    "fill": "E8EDF2",
    "align": "left",
    "density": "compact",
    "extras": []
  },
  {
    "id": "letterhead",
    "name": "Letterhead",
    "description": "Business identity emphasized at top",
    "ink": "243B53",
    "fill": "EDF2F7",
    "align": "center",
    "density": "airy",
    "extras": [
      [
        "Business address",
        ""
      ],
      [
        "Contact details",
        ""
      ]
    ]
  },
  {
    "id": "itemized",
    "name": "Itemized",
    "description": "Detailed charge table and reference information",
    "ink": "365C78",
    "fill": "E8F0F6",
    "align": "left",
    "density": "compact",
    "extras": [
      [
        "Order reference",
        ""
      ]
    ]
  },
  {
    "id": "print-friendly",
    "name": "Print-friendly",
    "description": "Monochrome low-ink layout",
    "ink": "202020",
    "fill": "FFFFFF",
    "align": "left",
    "density": "compact",
    "extras": []
  }
];
export function templateById(id){const t=templates.find(t=>t.id===id);if(!t)throw Error("Unknown template");return t}
export function blankInvoice(){return {kind:"invoice",number:"",business:"",customer:"",issueDate:"",dueDate:"",currency:"USD",lines:Array.from({length:5},()=>({description:"",quantity:"0",price:"0",taxRate:"0"})),discount:"0",shipping:"0",shippingRate:"0",inclusive:false,notes:""}}
export function blankSnapshot(){return {gross:Array(5).fill("0.00"),subtotal:"0.00",tax:"0.00",total:"0.00"}}
export function templateRows(id,sample=false){const t=templateById(id),head=[["Document","INVOICE"],["Business",sample?"Example Studio (fictional)":""],["Bill to",sample?"Example Client (fictional)":""],["Invoice number",sample?"EXAMPLE-001":""],["Issue date",sample?"2026-12-01":""],["Due date",sample?"2026-12-31":""],["Currency","USD"],...t.extras];const items=[["Description","Qty","Unit price","Tax %","Gross"],...(sample?[["Illustrative service","2","50.00","0","100.00"],["Illustrative materials","1","25.00","0","25.00"]]:Array.from({length:5},()=>["","","","",""]))];return {rows:head,items,totals:[["Subtotal",sample?"125.00":""],["Discount",sample?"0.00":""],["Tax",sample?"0.00":""],["Total",sample?"USD 125.00":""]],notes:"",notice:sample?"FICTIONAL EXAMPLE - NOT A REAL INVOICE":"Blank invoice template. Complete and verify before issuing."}}
