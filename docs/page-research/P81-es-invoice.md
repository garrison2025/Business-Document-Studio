# P81 — Generador de facturas (Estados Unidos)
2026-12-20 · Independent research/editorial draft; not native-reviewed or index-ready.

## User task
A Spanish-speaking US small business wants to prepare a USD invoice for products or services, supply a recognizable invoice number and due date, calculate the entered tax, and share a file without translating its customer's data. Distinguish the document's language from the interface language. No automatic tax determination, invoice delivery, payment collection or fiscal certification is claimed.

## Terminology sources
- IRS Spanish business recordkeeping: https://www.irs.gov/es/businesses/small-businesses-self-employed/how-should-i-record-my-business-transactions — consulted for the context of maintaining business transaction records. No tax or legal advice is reproduced.
- CFPB Spanish educational toolkit: https://files.consumerfinance.gov/f/201407_cfpb_your-money-your-goals_toolkit_spanish.pdf — confirms usage of factura and fecha de vencimiento in US Spanish material. The source concerns consumer budgeting; it is not evidence of invoice legal requirements.
- V14 §24.2: US Spanish scope approved; competitor evidence is not a BDS traffic prediction. No additional keyword metric inferred.

## Original editorial direction
**Generador de facturas para negocios en Estados Unidos.** Si trabaja por su cuenta o administra un negocio pequeño, puede preparar una factura en español y guardar una copia en dólares estadounidenses sin cambiar el nombre, la dirección o la descripción que haya ingresado el cliente. Elija inglés o español para los encabezados del archivo; el idioma del archivo no cambia el cálculo.

**Ejemplo ficticio: tres revisiones a $19.99.** El subtotal es $59.97. Con una tasa de ejemplo del 8.25%, el impuesto redondeado es $4.95 y el total $64.92. La tasa es únicamente un dato de prueba, no una recomendación de impuesto para ninguna ubicación. Para un trabajo real, introduzca la tasa que corresponda a su operación. Use el punto decimal para introducir 19.99.

**Antes de guardar:** compruebe el número, las partes, la fecha de emisión, el vencimiento, las cantidades y el precio. Una factura expresa el importe a cobrar; descargarla no confirma que el cliente pagó. Mantenga una copia de los documentos que emita y anote los pagos únicamente cuando estén confirmados.

## Candidate delivery / remaining checks
- R81 calculation, shared document ID and revision, file-language labels, accented PDF text, Word and formula/snapshot Excel output tested locally.
- Spanish/bilingual editor candidate at /workspace/invoice-es.html; shares the current invoice library. No public paired route yet.
- Native Spanish editorial review, mobile browser run, shared quick autosave/history UI, issue/tracker witness, original public route and downloadable blank/example assets remain outstanding. Other locales not approved.

## Public route review
The paired /es/generador-de-facturas/ entry includes a workshop invoice reconciliation, guidance on sending two language versions without billing twice, and eight distinct downloads. English invoice navigation links back. The template search lists only reusable forms. The four PDFs were parsed locally for accented text and single-page output. Both XLSX packages were opened with openpyxl. Native Office and independent Spanish editorial review remain unverified. The previous editor-only CI passed including confirmation of one unpaid invoice. This paired route requires its own browser run.
