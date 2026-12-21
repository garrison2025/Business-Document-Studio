export const corePages={
  "/es/plantillas-de-facturas/": ["Plantillas de facturas en español","catalog-es.html",null,"Filtre ejemplos de taller, limpieza y diseño por sector y formato. Descargue facturas en blanco y ejemplos en Word, Excel o PDF.","Elija el formato que necesita."],
  "/es/generador-de-recibos/": ["Generador de recibos de pago","receipt-es.html",null,"Prepare un recibo de pago en español, identifique un abono parcial y vuelva a imprimir un cobro confirmado sin duplicarlo.","Compruebe la fecha y el importe recibido."],
  "/es/generador-de-facturas/": [
    "Generador de facturas", "invoice-es.html", null,
    "Cree una factura en español para su negocio en Estados Unidos. Calcule el impuesto y el total en dólares y descargue archivos PDF, Word o Excel.",
    "Revise el vencimiento y el idioma del documento antes de descargarlo."
  ],
  "/bill-of-lading-generator/": [
    "Bill of lading generator",
    "bol.html",
    null,
    "Prepare a straight road freight bill of lading with shipping parties, cargo packaging, separate weight units and user-entered freight terms.",
    "Record shipment parties and the actual cargo count and weight before pickup."
  ],
  "/cash-receipt/": [
    "Cash receipt",
    "settlements.html",
    "cash",
    "Record cash received and change returned, with the actual transaction date and payer.",
    "Enter the amount actually received and the cash tendered. The difference is change, not additional income."
  ],
  "/credit-note/": [
    "Credit note",
    "settlements.html",
    "credit",
    "Prepare a credit memo referencing an original invoice and prior credits.",
    "Enter the original invoice date and total, previous credits and the new credit. A credit adjustment is not evidence of a cash refund."
  ],
  "/delivery-note/": [
    "Delivery note",
    "operations.html",
    "delivery",
    "Record actual dispatched items, previous deliveries and remaining quantities.",
    "Use ordered, previously dispatched and current quantities to check for over-delivery. The document does not record payment or customer acceptance."
  ],
  "/estimate-generator/": [
    "Estimate generator",
    "index.html",
    "estimate",
    "Create a free itemized work estimate online or download Word and printable PDF templates. Include estimated rates, scope, assumptions and validity.",
    "Use an estimate when costs may still change. Record assumptions and exclusions; when scope and price are ready, you can turn the saved estimate into a linked quotation draft."
  ],
  "/invoice-generator/": [
    "Invoice generator",
    "index.html",
    "invoice",
    "Create a free itemized service or product invoice online with discounts, taxes, shipping and due dates. Download Word or printable PDF templates.",
    "Enter the supplier, customer, item quantities and prices. Once actually issued, add the invoice to the local tracker."
  ],
  "/proforma-invoice/": [
    "Proforma invoice",
    "operations.html",
    "proforma",
    "Prepare a provisional invoice with proposed supply, price and validity.",
    "A proforma is not a final tax invoice or proof of payment. State the proposed delivery terms."
  ],
  "/purchase-order/": [
    "Purchase order",
    "operations.html",
    "purchase",
    "Create a purchase request with buyer, supplier, destination and expected delivery.",
    "Check ordered quantities, prices and delivery address with the supplier before sending."
  ],
  "/quote-generator/": [
    "Quote generator",
    "index.html",
    "quote",
    "Create a free business quotation online or download a blank quote template in Word or printable PDF. Set prices, scope, terms and validity.",
    "Use a quotation when you are ready to present a price, scope, terms and expiry. In the saved quotation library, record issuance and customer acceptance separately, only after each actually occurs. The tool does not send a quote or collect a signature."
  ],
  "/receipt-generator/": [
    "Receipt generator",
    "settlements.html",
    "receipt",
    "Create a free payment receipt online or download a blank receipt form in Word or printable PDF. Record actual payment, method, payer and reference.",
    "Record only amounts actually received. Use the tracker for a receipt linked to an existing invoice payment."
  ],
  "/rent-receipt/": [
    "Rent receipt",
    "settlements.html",
    "rent",
    "Download a free rent receipt template in Word or printable PDF, or create a rental receipt for actual rent received, property, rental period and remaining rent.",
    "Enter the rent outstanding before the payment, not automatically the full lease amount. Separate deposits from rent."
  ],
  "/sales-receipt/": [
    "Sales receipt",
    "settlements.html",
    "sales",
    "Record a completed sale with itemized prices, discounts, taxes and actual payment.",
    "The actual payment must equal the calculated sale total. For a partial payment, use a payment receipt instead."
  ],
  "/invoice-templates/": [
    "Invoice templates",
    null,
    null,
    "Browse twelve invoice designs, preview a fictional example and download blank files.",
    "Choose a document design, then select the file format. No registration or personal details are required."
  ],
  "/invoice-templates/excel/": [
    "Excel invoice templates",
    null,
    null,
    "Download a free Excel invoice template (XLSX). Enter quantities, unit prices, tax rates and shipping; built-in formulas calculate the totals.",
    "The fixed-layout XLSX includes document-level discount allocation, tax and shipping formulas. Verify recalculation in your spreadsheet application. Legacy XLS is not provided."
  ],
  "/invoice-templates/google-docs/": [
    "Google Docs invoice templates",
    null,
    null,
    "Download an editable DOCX to import into Google Docs.",
    "Upload the DOCX into Drive and open it with Google Docs. Check layout after import; no native Google document is provided."
  ],
  "/invoice-templates/google-sheets/": [
    "Google Sheets invoice templates",
    null,
    null,
    "Download an XLSX with editable invoice formulas for import into Google Sheets.",
    "Import the XLSX into Sheets, edit inputs and verify recalculation. No native Google spreadsheet is provided."
  ],
  "/invoice-templates/pdf/": [
    "PDF invoice templates",
    null,
    null,
    "Download a blank printable invoice in A4 or US Letter, or print a chosen design.",
    "Choose a printable or fillable PDF in the standard shared layout. Fillable files have 37 fields; amounts are entered manually. Check printing in a compatible PDF reader."
  ],
  "/invoice-templates/word/": [
    "Word invoice templates",
    null,
    null,
    "Choose a design and download an editable DOCX with tables.",
    "Edit the business details and item rows in a compatible word processor and check pagination before issuing."
  ],
  "/invoice-calculator/": [
    "Invoice calculator",
    null,
    null,
    "Calculate item totals, discounts, tax, shipping, payments and remaining balance.",
    "Enter confirmed credits and refunds separately. This calculator does not update the ledger."
  ],
  "/invoice-due-date-calculator/": [
    "Invoice due date calculator",
    null,
    null,
    "Use the Net 30 calculator or Net 60 calculator to find an invoice due date. Net 15, Net 45 and custom calendar-day terms are also supported.",
    "The invoice date plus the number of calendar days determines the due date. Weekends and holidays are not automatically shifted."
  ],
  "/markup-calculator/": [
    "Markup calculator",
    null,
    null,
    "Calculate selling price from cost markup or target gross margin.",
    "Markup divides profit by cost; margin divides profit by selling price. The two percentages are not interchangeable."
  ],
  "/invoice-tracker/": [
    "Invoice tracker",
    "tracker.html",
    null,
    "Track issued invoices, payments, credits, refunds and overdue balances on this device.",
    "Currency totals remain separate. Export JSON backups regularly; this is not a cloud accounting service."
  ]
};
export const industryGuidance={
  "auto-repair": "Separate diagnosis, labor and parts. Include the repair order and vehicle information; do not disclose unnecessary personal information.",
  "contractor": "List labor, materials and subcontracted work separately. Document the agreed scope and payment terms.",
  "cleaning": "Separate recurring cleaning from one-off extras. Room counts and surface area can drive matching charge quantities.",
  "landscaping": "Separate planting, installation, equipment and disposal. Record project area and the agreed materials.",
  "lawn-care": "Distinguish per-visit mowing from area-based work; use actual or planned visits according to document type.",
  "hvac": "Specify equipment model and repair or installation scope; separate optional alternatives from billed items.",
  "plumbing": "Distinguish call-out fees, parts, labor and any agreed emergency surcharge.",
  "electrical": "List equipment, circuits and permit reference without claiming regulatory approval.",
  "roofing": "Measured roof area and material waste allowance can calculate material quantity. Waste does not automatically increase labor.",
  "construction": "Keep contract changes and work phases explicit. Progress invoices support prior gross billing, retainage and release.",
  "appliance-repair": "Describe the appliance and fault, separating diagnosis, replacement parts and repair labor.",
  "car-rental": "Use agreed billable days and excess mileage. Keep refundable security deposits separate from rental charges.",
  "catering": "Use guest counts for meal or beverage packages and list staff and equipment separately.",
  "consulting": "Choose hourly time, retainer or milestone fees according to the engagement; avoid duplicate charging.",
  "daycare": "Use care periods, days and extended hours. Avoid including sensitive child information.",
  "dj": "List performance hours, equipment and travel, and record the event date and venue.",
  "freelance": "Separate time-based work, project fees and additional revisions; reference the agreed deliverables.",
  "graphic-design": "Clarify deliverables, included concepts and chargeable revisions, and usage rights.",
  "handyman": "Describe the work tasks and separate labor, materials and call-out fees.",
  "hotel": "Room nights are check-out minus check-in multiplied by room count. Enter applicable rates and taxes yourself.",
  "hourly": "Record regular and agreed overtime hours separately. Enter agreed rates rather than assuming a statutory multiplier.",
  "moving-company": "Specify pickup and destination, crew hours, mileage and special handling.",
  "musician": "Separate performance sets, rehearsal and recording sessions; note the event agreement.",
  "painting": "Specify paintable area and surface preparation. Coats are descriptive; enter agreed quantities and prices.",
  "pest-control": "Separate inspections, treatment visits and recurring plans, recording the service period.",
  "photography": "Record shoot hours, edited images and usage rights; distinguish packages from extra work.",
  "rental": "Calculate asset-days from asset count and agreed billable days; refundable deposits are not rental income.",
  "towing": "Record billable miles and storage days alongside hook-up and recovery charges.",
  "tree-service": "Separate tree work, stump grinding, crew time and debris disposal.",
  "trucking": "Record load reference, mileage, detention and accessorial charges separately.",
  "videography": "Separate production hours, editing hours and equipment, specifying deliverables.",
  "web-development": "Specify milestones, hours, maintenance and acceptance scope.",
  "fence": "Use linear feet for installation or removal and gate count for gate charges.",
  "pressure-washing": "Specify surface area and type, separating treatment and preparation."
};
