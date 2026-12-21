// User-approved V14 §24.1/24.3, fictional reference calculations R71–R80.
// These are candidate task-specific editorial drafts, not completed SERP or Q09/Q10 reviews.
const l=(category,description,quantity,price,source="manual")=>({category,description,quantity,price,taxRate:"0",source});
export const v14IndustrySamples={
 "/invoice/staffing-agency/":{
 fields:{period:"December 1–7, 2026",assignment:"EXAMPLE-WAREHOUSE",workers:"Worker A; Worker B",purchase:"EXAMPLE-PO-71",terms:"Client-approved eight hours per worker; separate agency fee"},
 scope:"Two approved eight-hour shifts under the client purchase order. Bill approved hours only; the agreed agency fee is separate.",
 lines:[l("labor","Worker A – approved time","8","25"),l("labor","Worker B – approved time","8","25"),l("service","Agreed agency service fee","1","100")],
 guide:"Reconcile the invoice with the client's timesheet and purchase order before issuing. Use worker codes instead of collecting private personnel information.",
 rule:"Separate client-approved hours for each assignment from the agreed service fee.",check:"Do not treat an employee wage or a payroll calculation as the client billing rate.",
 question:"How do I handle a rejected time entry?",answer:"Leave unapproved hours off the invoice until they are reconciled; keep the billed date range and approval reference.",
 invoice:"Record the assignment, approved workers' hours and purchase order. Two eight-hour shifts at $25 plus a $100 contracted service fee produce $500 before tax."
 },
 "/invoice/property-management/":{
 fields:{property:"EXAMPLE-PROPERTY-12",period:"November 2026",agreement:"EXAMPLE-MANAGEMENT",repair:"EXAMPLE-REPAIR-APPROVAL",expense:"EXAMPLE-REIMBURSEMENT"},
 scope:"November management service, authorized maintenance and documented reimbursement; not a rent or trust-account statement.",
 lines:[l("management","Monthly management fee","1","300"),l("repair","Authorized maintenance","1","150"),l("reimbursement","Documented reimbursement","1","40")],
 guide:"Identify the property and period; match each maintenance or expense line to its authorization and supporting record.",
 rule:"Management fees, contractor expenses and reimbursement are different charge types.",check:"Do not present tenant rent or client-held funds as management revenue; this is a billing document, not a trust ledger.",
 question:"Can one invoice cover multiple properties?",answer:"Use a clear reference for each property; separate invoices when costs must be reconciled separately.",
 invoice:"Reconcile the monthly fee ($300), maintenance ($150) and reimbursement ($40) for the named property: $490 before tax."
 },
 "/invoice/bookkeeper/":{
 fields:{period:"November 2026",package:"Monthly reconciliation package",reference:"EXAMPLE-ENGAGEMENT",records:"November transaction records",approval:"Three hours of catch-up work approved"},
 scope:"Agreed monthly bookkeeping package plus separately authorized catch-up hours.",
 lines:[l("package","November bookkeeping package","1","250"),l("cleanup","Additional approved cleanup hours","3","40")],
 guide:"Start with the package agreed for the accounting period, then add only work falling outside that package.",
 rule:"A recurring fixed fee and separately authorized hourly cleanup have different pricing bases.",check:"Do not bill included reconciliation time again or imply that a tax return or audit has been completed.",
 question:"How should catch-up bookkeeping appear?",answer:"Identify the period or records covered and the approved extra hours separately from the routine monthly package.",
 invoice:"Show the $250 package and three additional hours at $40: $370 before tax."
 },
 "/invoice/law-firm/":{
 fields:{matter:"EXAMPLE-MATTER-74",period:"November 2026",agreement:"EXAMPLE-ENGAGEMENT",approval:"EXAMPLE-COST-APPROVAL"},
 scope:"Approved time for a fictional matter and documented expense. No client trust or unearned funds are recorded.",
 lines:[l("labor","Approved matter work","2.5","160"),l("expense","Documented external cost","1","30")],
 guide:"Use the matter code and the actual approved billing period. Describe billable work only as specifically as the client needs, without storing confidential case facts.",
 rule:"Keep fee time and documented costs in separate rows.",check:"Do not use this invoice as a trust-account statement or a determination that funds have been earned.",
 question:"Can an invoice show a retainer balance?",answer:"This tool does not administer client-held or unearned funds. Reconcile those in the appropriate accounting workflow, separately from this bill.",
 invoice:"Record 2.5 approved hours at $160 and $30 documented cost: $430 before tax."
 },
 "/invoice/commercial-invoice/":{
 exampleNumber:"DEMO-CI-075",exampleSeller:"Fictional Stationery Workshop",exampleBuyer:"Example Museum Shop",
 fields:{reference:"EXAMPLE-SHIPMENT-75",origin:"United States (fictional declaration)",hs:"USER-SUPPLIED-CODE",incoterms:"EXAMPLE agreed term and named place",packages:"2",netWeight:"10",grossWeight:"12",weightUnit:"kg"},
 scope:"Two cartons, each holding five clothbound sketchbooks. Freight is billed once for the whole shipment. This example is not a customs declaration.",
 lines:[l("goods","A5 clothbound sketchbooks, 96 blank pages each","10","20"),l("freight","Agreed freight charge","1","25")],
 guide:"Two cartons can contain ten billable units. Enter 2 as the package count and 10 as the goods quantity. Use the shipment fields for a shared origin and HS code, or the individual Goods rows when the contents differ.",
 rule:"List agreed goods and freight independently; record package count and net/gross weights with the same unit.",
 check:"This tool does not determine tariff classification, duty, customs compliance or the appropriate trade term. Unlike a proforma, this document describes actual billed goods; it is not an official shipping declaration.",
 question:"What if goods have different origins?",answer:"Leave the shared origin blank. Choose Goods for each product, then enter its origin and HS code on that line. The numbered details in your preview refer to the same item numbers in the table. Verify all document requirements with the applicable shipping or customs process.",
 invoice:"Ten sketchbooks at $20 plus one $25 freight charge come to $225 before tax. The extra 2 kg of packaging explains the difference between 10 kg net and 12 kg gross."
 },
 "/invoice/veterinarian/":{
 fields:{pet:"EXAMPLE-PET-76",visitDate:"2026-11-30",visit:"EXAMPLE-VISIT",services:"Completed service and supplied products",reference:"EXAMPLE-ACCOUNT"},
 scope:"Completed veterinary service and two supplied fictional products. No clinical or insurer decision is inferred.",
 lines:[l("service","Completed service","1","80"),l("product","Supplied product","2","30")],
 guide:"Match completed service and dispensed products to the visit reference, and use a pet code in place of unnecessary personal details.",
 rule:"Separate service charges from supplied products.",check:"A billing amount is not a diagnosis, medical recommendation, or official insurance claim.",
 question:"How can a receipt be produced?",answer:"After recording a real confirmed payment against the issued invoice, use the linked receipt workflow; do not mark an unpaid visit paid.",
 invoice:"One $80 service and two $30 supplied products total $140 before tax."
 },
 "/invoice/computer-repair/":{
 fields:{device:"EXAMPLE-DEVICE-77",ticket:"EXAMPLE-REPAIR",diagnosis:"Fictional storage issue",repair:"Replacement component and testing",warranty:"Only the agreed replacement part terms"},
 scope:"Diagnostic visit, replacement component and two approved repair hours.",
 lines:[l("diagnosis","Diagnostic charge","1","40"),l("parts","Replacement component","1","65"),l("labor","Repair and testing","2","45")],
 guide:"Keep the repair ticket, a non-sensitive device reference and accepted work order together; do not enter credentials or access codes.",
 rule:"List diagnostics, parts and labor as separate categories.",check:"Do not repeat a diagnostic fee if it was credited against the repair, and do not invent warranty terms.",
 question:"What if the diagnosis revealed additional work?",answer:"Record only approved and completed charges; obtain authorization before billing a change outside the agreed scope.",
 invoice:"The $40 diagnosis, $65 part and two $45 hours total $195 before tax."
 },
 "/invoice/event-planner/":{
 fields:{event:"2026-11-30",project:"EXAMPLE-EVENT-78",phase:"Completed planning",vendor:"EXAMPLE-VENDOR-APPROVAL",scope:"Planning and approved vendor cost"},
 scope:"Completed planning and agreed vendor expense; confirmed deposits are recorded separately from fees.",
 lines:[l("planning","Planning fee","1","400"),l("vendor","Approved supplier expense","1","100")],
 guide:"Reconcile planning milestones and supplier authorizations. Record a pre-issue payment only when actually received, against the saved invoice.",
 rule:"A deposit reduces outstanding balance, not the agreed service fee or expense.",check:"Do not infer payment or acceptance from a vendor quote. Avoid charging vendor costs already included in the planning fee.",
 question:"How is a confirmed $150 deposit handled?",answer:"Link the confirmed deposit once to the saved invoice. Gross charges of $500 remain unchanged; outstanding after the deposit is $350 before any further events.",
 invoice:"The $400 fee and $100 authorized supplier expense total $500 before tax."
 },
 "/invoice/pressure-washing/":{
 fields:{site:"Fictional completed driveway job",area:"500",surface:"Concrete driveway",scope:"Completed wash; separately agreed equipment fee"},
 scope:"Completed 500 sq ft driveway wash and one separately approved equipment charge; not a proposed estimate.",
 lines:[l("wash","Completed concrete wash","1","0.30","profile"),l("extra","Agreed equipment charge","1","50")],
 guide:"Measure and confirm the actual billed area after the job, not the originally estimated area. Reconcile any equipment fees with the agreed scope.",
 rule:"Multiply the completed area by the agreed area rate.",check:"Do not invoice quoted but unperformed treatments, or count the same surface twice.",
 question:"What if the completed area differs from the estimate?",answer:"Use actual authorized billable area and disclose the agreed change. The estimate remains a separate proposed document.",
 invoice:"500 sq ft at $0.30 plus $50 equipment yields $200 before tax."
 },
 "/invoice/interior-design/":{
 fields:{project:"EXAMPLE-DESIGN-80",space:"Living room",phase:"Concept delivery",milestone:"Approved concept package delivered",purchase:"EXAMPLE-PROCUREMENT-APPROVAL"},
 scope:"Delivered design milestone, authorized procurement and separately approved additional time.",
 lines:[l("design","Delivered design phase","1","500"),l("purchase","Approved procurement cost","1","120"),l("labor","Additional design hours","2","90")],
 guide:"Reference the specific room and delivered design stage. Reconcile authorized procurement and separately billed time to the engagement.",
 rule:"Keep design fees, purchases and hours separate.",check:"Do not double-bill time included in the milestone or infer ownership or receipt of an ordered item.",
 question:"How do I bill an approved purchase?",answer:"Reference the purchase authorization and supporting cost; only charge an additional procurement fee if separately agreed.",
 invoice:"A $500 design phase, $120 procurement and two $90 hours total $800 before tax."
 }
};
