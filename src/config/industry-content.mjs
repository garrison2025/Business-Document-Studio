import {intentContent} from "./intent-content.mjs";
import {remainingSamples} from "./industry-content-remaining.mjs";
import {profiles,industryRoutes} from "../core/industry-config.mjs";
import {compileIndustry,industryRows} from "../core/industry.mjs";
const day="2026-12-01",target="2026-12-31";
const line=(category,description,quantity,price,source="manual")=>({category,description,quantity,price,taxRate:"0",source});
const samples={
 ...remainingSamples,
 construction:{fields:{site:"Fictional project site",contract:"EXAMPLE-CONTRACT",phase:"Phase 1",scope:"Site preparation and installation",alternates:"Optional finish excluded"},scope:"Site preparation and agreed first-phase installation; optional finish excluded.",lines:[line("labor","Site labor","16","65"),line("materials","Installation materials","1","460"),line("equipment","Equipment hire","2","95")],rule:"Itemize labor, materials, equipment and phases. Keep approved changes distinct from unaccepted alternatives.",check:"Do not bill an alternate that the customer has not selected; reconcile any progress billing with previous gross invoices and retained amounts.",question:"Can I account for progress billing and retainage?",answer:"The construction invoice editor has a separate progress mode for adjusted contract value, completion, prior gross billing, retainage and releases. Enter prior figures from actual project records; this is not an automatically reconciled multi-period contract ledger.",quote:"Specify the agreed proposed phase, exclusions and optional alternates; do not count unaccepted alternates in the proposed total.",invoice:"Reconcile the billed phase to the contract. For a progress invoice, enter the contract, approved change, completion and prior billing details."},
 consulting:{fields:{project:"Fictional community cinema booking review",period:"November 2026",hours:"6",deliverables:"Delivered booking workflow memo and handoff",reference:"EXAMPLE-SOW-CINEMA"},scope:"Delivered a booking workflow review under a six-hour billable cap. The consultant logged eight hours, but two were spent on internal onboarding and were not billable. The client approved a separate $45 interview transcription expense.",lines:[line("consulting","Approved booking workflow review hours","1","120","profile"),line("expense","Approved interview transcription reimbursement","1","45")],rule:"Bill only the six approved hours at $120. Show the $45 reimbursement separately and retain the receipt and approval with the engagement records.",check:"Do not include the two internal onboarding hours or record payment on this draft.",question:"Do I bill all eight hours on the timesheet?",answer:"No. This engagement caps billing at six hours, and two of the eight logged hours were internal onboarding. Keep the full time record for reconciliation, but invoice only six hours plus the approved transcription expense.",invoice:"Match the memo delivery, approved time and receipt to the engagement reference before issuing."},
 electrical:{fields:{site:"Fictional service address",circuits:"Lighting circuit",permit:"Reference not applicable in example",scope:"Replace fixture and test circuit"},scope:"Lighting fixture replacement and circuit testing; excludes additional circuit work.",lines:[line("labor","Electrical labor","3","85"),line("materials","Fixture and fittings","1","110")],rule:"Separate labor, equipment, materials and any actual permit fees. Use a permit reference only when relevant.",check:"Identify the included circuit and fixture scope; an invoice or quote is not proof of a permit or inspection.",question:"How should electrical labor and parts be listed?",answer:"List billable hours at the agreed rate, fixtures or materials at their agreed prices, and applicable fees as separate items. Do not imply regulatory approval from a document template.",estimate:"State circuit and equipment assumptions, accessibility and excluded repairs before pricing.",quote:"Specify the proposed fixtures, circuits, labor and exclusions; identify permit responsibilities separately.",invoice:"Record the work actually billed and approved additional materials against the service address."},
 plumbing:{fields:{site:"Fictional service address",fault:"Leaking fixture",scope:"Replace valve and test",urgency:"Scheduled service"},scope:"Replace leaking fixture valve and test; hidden pipe damage excluded.",lines:[line("call","Call-out","1","65"),line("labor","Repair labor","2","85"),line("parts","Valve and fittings","1","48")],rule:"Separate call-out, repair labor, replacement parts and agreed emergency surcharges.",check:"Do not add an emergency surcharge for scheduled work or count a call-out already included in the labor price.",question:"How do I show a plumbing service call?",answer:"List the agreed call-out or diagnosis fee separately from labor and materials unless that fee is included. Identify the fixture or fault so the customer can understand the bill.",estimate:"Describe the visible fault and estimated repair scope; identify concealed damage or further investigation as exclusions.",invoice:"Use the actual service date, repaired fixture and authorized charges."},
 roofing:{fields:{site:"Fictional roof address",area:"1000",waste:"10",material:"Example roofing material",scope:"Tear-off and installation"},scope:"Install new roofing over measured 1,000 sq ft; ten percent material waste allowance.",lines:[line("material","Roof material","1","2.50","roof-area"),line("labor","Installation","1000","1.75"),line("disposal","Debris disposal","1","180")],rule:"Calculate material quantity from measured roof area plus waste allowance. Use measured or agreed quantities independently for labor and tear-off.",check:"A 10% waste allowance on 1,000 sq ft produces 1,100 sq ft of material, not 1,100 sq ft of installed roof.",question:"Does the waste allowance increase labor?",answer:"No. The roof-area quantity source is for the material line only. Enter the agreed labor and tear-off quantities separately.",estimate:"Record the measured area, assumed material and waste, and excluded hidden damage.",quote:"State the material specification, tear-off, disposal, measured area and exclusions in the proposed scope.",invoice:"Reconcile material and installation quantities with the actual agreed job scope."},
 "lawn-care":{fields:{site:"Fictional lawn",area:"2500",cycle:"November 2026; four visits",visits:"4"},scope:"Four mowing visits; one agreed additional service.",lines:[line("mow","Mowing visits","1","45","profile"),line("extra","Leaf collection","1","35")],rule:"Choose per-visit or area-based pricing according to the agreement. Use the visit count for matching maintenance charges.",check:"Distinguish planned visits from completed billable visits, and keep additional service separate from included mowing.",question:"How do I invoice recurring lawn maintenance?",answer:"State the service period and number of completed billable visits. Multiply visits by the agreed price, adding only approved extras; no recurring invoice is sent automatically.",estimate:"State the planned visits, lawn area and included services; distinguish recurring and one-off work.",invoice:"Enter the completed billable visits in the service period and any agreed additional service."},
 hourly:{fields:{project:"Fictional support project",period:"November 2026",hours:"8",overtime:"2",reference:"EXAMPLE-TIMESHEET"},scope:"Approved regular and additional hours.",lines:[line("regular","Regular hours","1","60","profile"),line("overtime","Agreed overtime","1","90","profile")],rule:"Use separate regular and overtime quantities and agreed rates. Overtime is not calculated from a universal statutory multiplier.",check:"Compare the billing period and hours to the approved timesheet; do not include already billed hours.",question:"How do I invoice hourly work with overtime?",answer:"Enter regular and agreed overtime hours in the matching fields, then assign their agreed rates. The editor multiplies quantities by rates and does not determine labor-law entitlements.",invoice:"Record the approved timesheet reference and actual billed regular and additional hours."}
};

const routeSamples={
 "/invoice/staffing-agency/":{
  guide:"Match each shift to the client’s purchase order. Use worker codes so the billing copy can travel without payroll details.",
  fields:{"start":"2026-11-23","end":"2026-11-29","po":"PO-42","staff":"W17 and W23","shift":"Shift A, batch 8"},
  scope:"Two approved shifts at one distribution site.",
  lines:[{"category":"labor","description":"W17 regular shift","quantity":"8","price":"25","taxRate":"0","source":"manual"},{"category":"labor","description":"W23 regular shift","quantity":"8","price":"25","taxRate":"0","source":"manual"},{"category":"fee","description":"Placement coordination","quantity":"1","price":"100","taxRate":"0","source":"manual"}],
  invoice:"Enter the assignment dates and time sheet batch, then give each worker a separate row with approved hours.",
  rule:"Two eight-hour shifts at $25 yield $400. The $100 coordination fee applies once to the assignment.",
  check:"Check whether the bill rate already includes your agency margin. Payroll and withholding are outside this invoice.",
  question:"How do I bill a replacement partway through a shift?",
  answer:"Split the time at handover. If W17 worked three hours and W23 covered the remaining five, enter 3 and 5 against their codes. Keep a flat placement fee on one row."
 },
 "/invoice/property-management/":{
  guide:"Give the owner a trail from unit code to work order to supplier receipt. Keep rent collections and escrow movements off the fee invoice.",
  fields:{"property":"BLD-4 / 2B","start":"2026-11-01","end":"2026-11-30","order":"WO-19","voucher":"R-31"},
  scope:"Monthly management and one unit repair.",
  lines:[{"category":"management","description":"November management","quantity":"1","price":"300","taxRate":"0","source":"manual"},{"category":"repair","description":"Door adjustment WO-19","quantity":"1","price":"150","taxRate":"0","source":"manual"},{"category":"expense","description":"Replacement hardware R-31","quantity":"1","price":"40","taxRate":"0","source":"manual"}],
  invoice:"Identify the managed property and statement month. Match every repair to its authorization and any recoverable purchase to its receipt.",
  rule:"The $150 repair covers labor only. Hardware bought for $40 is recoverable separately alongside the $300 management fee.",
  check:"If an owner paid the supplier directly, remove that outlay before sending the bill.",
  question:"Does a maintenance reserve reduce this invoice?",
  answer:"A reserve balance alone says nothing about which bill it covered. Reconcile the owner statement first and record only a confirmed payment against this invoice."
 },
 "/invoice/bookkeeper/":{
  guide:"Draw a boundary between the regular close and older catch-up work. Label each line with the month of the books it covers.",
  fields:{"start":"2026-11-01","end":"2026-11-30","package":"Two bank reconciliations","cleanup":"Prior month coding","hours":"3"},
  scope:"November close with a separate October cleanup.",
  lines:[{"category":"monthly","description":"November close","quantity":"1","price":"250","taxRate":"0","source":"manual"},{"category":"cleanup","description":"October uncategorized entries","quantity":"1","price":"40","taxRate":"0","source":"profile"}],
  invoice:"Set the service period for recurring work and list the accounts covered by the package. Enter only extra hours in the cleanup field.",
  rule:"A $250 close plus three prior-period hours at $40 gives $370. Choose the profile quantity for cleanup to reuse those hours.",
  check:"Remove any reconciliation already covered by the monthly fee. No audit or tax filing is performed here.",
  question:"How should I show two months of backlog?",
  answer:"Use manual quantities on separate dated rows for each month. A shared three-hour field repeated on both lines would charge six hours."
 },
 "/invoice/law-firm/":{
  guide:"Use a matter code and short task labels for a billing copy. Leave privileged narrative and private case files out of the export.",
  fields:{"matter":"M-108","period":"November 2026","role":"Associate","reference":"RC-15"},
  scope:"Document review and an agreed copying expense.",
  lines:[{"category":"time","description":"M-108 document review","quantity":"2.5","price":"160","taxRate":"0","source":"manual"},{"category":"cost","description":"Copy service RC-15","quantity":"1","price":"30","taxRate":"0","source":"manual"}],
  invoice:"Identify the matter, billing period and timekeeper role. Enter hours as decimals and cite the vendor reference on the cost line.",
  rule:"Two hours and thirty minutes is 2.5 hours. At $160 per hour the time charge is $400 before the $30 disbursement.",
  check:"Reconcile actual payments separately. This tool does not administer trust funds or determine whether fees are earned.",
  question:"Where does a retainer appear?",
  answer:"Do not subtract a retainer balance as a discount. Keep the fee calculation intact and record a payment only after the amount applied to this bill is confirmed."
 },
 "/invoice/commercial-invoice/":{
  guide:"Prepare an editable commercial invoice for a shipment. Copy classification and origin from verified shipping records. The editor does not classify goods, file declarations or certify documents.",
  fields:{"origin":"Canada","hs":"0901.21","terms":"FCA Example Depot","packages":"2","net":"10","gross":"11","reference":"SHIP-8"},
  scope:"Two cartons containing ten bags in total.",
  lines:[{"category":"goods","description":"Roasted coffee, 1 kg bags","quantity":"10","price":"20","taxRate":"0","source":"manual"},{"category":"freight","description":"Agreed freight","quantity":"1","price":"25","taxRate":"0","source":"manual"}],
  invoice:"Record the named place with the agreed trade term. Use the package count for cartons and the item quantity for the units sold.",
  rule:"Ten bags at $20 plus $25 freight total $225. Packaging explains the difference between 10 kg net and 11 kg gross.",
  check:"Check who bears freight under the agreement. For mixed origins or codes, identify each on its own goods row and avoid a misleading shared header.",
  question:"Can I edit the commercial invoice in Word?",
  answer:"Download the blank DOCX and edit the shipment fields and goods table directly. Use a pro forma document for a preliminary offer. Verify the final quantities and charges against the packed shipment."
 },
 "/invoice/veterinarian/":{
  guide:"Pair each completed service with a visit reference. Use a pet code when a billing copy needs no detailed medical history.",
  fields:{"patient":"PET-42","visit":"2026-11-27","ref":"V-09","goods":"PK-2"},
  scope:"One completed visit and two supply packs.",
  lines:[{"category":"service","description":"Completed visit V-09","quantity":"1","price":"80","taxRate":"0","source":"manual"},{"category":"product","description":"Care supplies PK-2","quantity":"2","price":"30","taxRate":"0","source":"manual"}],
  invoice:"Enter the visit date and pet code. Separate services from goods so the owner can see which quantities were supplied.",
  rule:"The $80 visit is charged once. Two $30 packs bring the invoice to $140 before any confirmed payment.",
  check:"Check the quantity actually handed over and exclude proposed visits. This billing record provides no diagnosis or insurance filing.",
  question:"Can the owner use the invoice as a payment receipt?",
  answer:"An unpaid invoice only lists charges. Record the amount actually received and issue a separate receipt for that amount, especially when the balance is only partly paid."
 },
 "/invoice/computer-repair/":{
  guide:"Link a device code to the repair ticket without entering passwords, recovery keys or private file names. Copy only agreed coverage into the warranty field.",
  fields:{"device":"PC-12","ticket":"T-84","work":"Fan replaced and tested","hours":"2","warranty":"See signed parts terms T-84"},
  scope:"Cooling fan replacement after thermal inspection.",
  lines:[{"category":"diagnostic","description":"Thermal inspection","quantity":"1","price":"40","taxRate":"0","source":"manual"},{"category":"part","description":"Replacement fan","quantity":"1","price":"65","taxRate":"0","source":"manual"},{"category":"labor","description":"Installation and load test","quantity":"1","price":"45","taxRate":"0","source":"profile"}],
  invoice:"Describe the completed fix and test. Match replacement parts to the job and enter billable bench time separately.",
  rule:"A $40 inspection, $65 fan and two hours at $45 total $195 when the inspection is separately billable.",
  check:"If the diagnostic fee is waived on repair, remove it. Recheck the ticket before describing any warranty.",
  question:"What if the inspection was already paid?",
  answer:"If the inspection belongs on this invoice, keep the charge and record the confirmed payment once. If it was billed on a separate settled ticket, leave it off this one."
 },
 "/invoice/event-planner/":{
  guide:"Reconcile the planning fee, vendor receipts and client payments before issuing a final event bill. Keep supplier spending separate from money received from the client.",
  fields:{"event":"2026-11-28","phase":"Final coordination","venue":"Example Hall","vendor":"AV-17","change":"CH-2"},
  scope:"Final coordination with approved projector hire.",
  lines:[{"category":"planning","description":"Final coordination","quantity":"1","price":"400","taxRate":"0","source":"manual"},{"category":"vendor","description":"Projector hire AV-17","quantity":"1","price":"100","taxRate":"0","source":"manual"}],
  invoice:"Set the event date and stage, attach a receipt reference to each recoverable cost and identify any approved changes.",
  rule:"A $400 fee and $100 hire produce a $500 invoice. A confirmed $150 deposit leaves $350 due without changing the fee.",
  check:"Save the draft before recording a deposit. Check its reference and avoid entering it again as a discount or tracker payment.",
  question:"Should I charge for a vendor the client paid directly?",
  answer:"Leave the vendor amount off the bill when the client paid it directly. List only your agreed coordination fee and any costs you actually advanced."
 },
 "/invoice/pressure-washing/":{
  guide:"Invoice the area actually washed. Compare it with the estimate and note any surface the crew skipped before calculating the final charge.",
  fields:{"site":"Example courtyard","area":"500","surface":"Concrete","scope":"Completed courtyard wash"},
  scope:"Completed courtyard wash with separately agreed equipment.",
  lines:[{"category":"wash","description":"Completed concrete wash","quantity":"1","price":"0.30","taxRate":"0","source":"profile"},{"category":"equipment","description":"Surface cleaner rental","quantity":"1","price":"50","taxRate":"0","source":"manual"}],
  invoice:"Enter the service address, finished surface and measured square footage. Use the area quantity on the wash line.",
  rule:"At $0.30 per square foot, 500 square feet costs $150. A separately approved $50 equipment fee brings the bill to $200.",
  check:"Do not carry the estimate total into the invoice as another charge. Exclude equipment already built into the area rate.",
  question:"What if part of a driveway was inaccessible?",
  answer:"Use the completed area for area-based billing. For example, if 100 of 600 square feet were blocked, enter 500 and explain the excluded section in the scope."
 },
 "/invoice/interior-design/":{
  guide:"Tie the phase fee to a room and a delivered milestone. Keep purchases traceable to supplier references so a client can reconcile them against a procurement schedule.",
  fields:{"phase":"Concept","room":"Reading room","milestone":"Layout approved","purchase":"SW-9","hours":"2"},
  scope:"Approved reading room layout and additional sourcing.",
  lines:[{"category":"design","description":"Reading room concept","quantity":"1","price":"500","taxRate":"0","source":"manual"},{"category":"purchase","description":"Sample boards SW-9","quantity":"1","price":"120","taxRate":"0","source":"manual"},{"category":"time","description":"Additional sourcing","quantity":"1","price":"90","taxRate":"0","source":"profile"}],
  invoice:"Name the room, record the milestone and describe what the phase price includes. Add client-authorized purchases on separate rows.",
  rule:"A $500 concept, $120 in boards and two extra hours at $90 total $800. Only time outside the phase scope belongs on the hourly row.",
  check:"Review supplier credits and returns before passing through a purchase. Exclude items paid for by the client directly.",
  question:"How do I split work across rooms?",
  answer:"Put the room name in each design row and identify the shared milestone in the header. Allocate a single delivery fee once unless the supplier actually billed separate trips."
 },
 // FTC home-improvement consumer guidance distinguishes work description, materials, schedule and price.
 "/quote/construction/":{
  fields:{site:"Fictional community workshop",contract:"EXAMPLE-THRESHOLD-QUOTE",phase:"Proposed entry threshold replacement",scope:"One entry threshold and debris removal",alternates:"Decorative coating may be priced separately; excluded from base quote"},
  scope:"Propose removing one worn entry threshold and installing a replacement at the community workshop before the agreed reopening date. The base quote includes the replacement assembly and removal debris. Decorative coating is not included. Hidden substrate repairs require a revised scope and price before approval.",
  lines:[line("labor","Proposed threshold removal and installation","12","90"),line("materials","Replacement threshold assembly","1","460"),line("equipment","Proposed one-day equipment hire","1","150")],
  guide:"Put the included installation, selected material, access window and exclusions next to the price. The proposal is not an approved change or a progress invoice.",
  rule:"The base price is 12 labor hours at $90, one $460 assembly and $150 equipment hire. No optional coating is included.",
  check:"If damage is revealed during removal, describe and price that work separately before it is approved.",
  question:"Does the base quote include the optional decorative coating?",
  answer:"No. Show the optional coating separately as an unaccepted alternate. Update the proposed scope and total only if the customer decides to include it.",
  quote:"Before acceptance, check the proposed work, material, access window and exclusions against what the customer expects."
 },
 // Washington L&I separates permit purchase and inspection from a contractor's proposed scope.
 "/quote/electrical/":{
  fields:{site:"Fictional record shop stockroom",circuits:"Existing stockroom lighting circuit only",permit:"Confirm requirements and responsibility before scheduling",scope:"Proposed replacement of two fixtures; no new circuit"},
  scope:"Offer replacement of two stockroom light fixtures on the existing lighting circuit during an agreed after-hours window. Include the two fixtures and a function check. Exclude relocating switches, new wiring, or repair of faults discovered beyond the stated scope.",
  lines:[line("labor","Proposed after-hours fixture replacement","2","95"),line("materials","Specified stockroom fixtures","2","87.50")],
  guide:"Use this quote to agree what the contractor will replace, what is excluded, and who will confirm local permit requirements before work is scheduled.",
  rule:"Price two labor hours at $95 and two fixtures at $87.50. Keep optional rewiring out of the proposed total.",
  check:"The quote does not record completed work, acceptance, payment or official approval.",
  question:"Does this quote include a new circuit if the existing wiring has a fault?",
  answer:"No. It covers replacement on the existing lighting circuit only. If inspection reveals another fault or a new circuit is needed, describe and price that work in an updated quote before acceptance.",
  quote:"Confirm the fixture specification, access window and scope exclusions before the customer accepts."
 },
 // GAF sample estimates distinguish measured area, material allowance, and excluded deck work.
 "/invoice/roofing/":{
  fields:{site:"Fictional bookshop annex",area:"1000",waste:"10",material:"Installed architectural shingles",scope:"Completed replacement and agreed haul-away"},
  scope:"Replaced 1,000 sq ft of roof over the bookshop annex. The agreement billed material with a 10% allowance and installation on measured area. The agreed haul-away was completed; no deck repair was performed.",
  lines:[line("material","Agreed shingle supply with cutting allowance","1","2.50","roof-area"),line("labor","Completed roof installation","1000","1.75"),line("disposal","Completed haul-away","1","180")],
  guide:"Reconcile the invoice against the agreed material quantity, the area actually installed and the completed haul-away.",
  rule:"Bill 1,100 sq ft of supply but only 1,000 sq ft of installation.",
  check:"Do not add unperformed deck repair. This draft records no payment.",
  question:"Which quantity goes on the installed labor line?",
  answer:"Use the 1,000 sq ft installed under this agreement. The separate material line uses 1,100 sq ft after the cutting allowance.",
  invoice:"Reconcile all billed lines with the completed work and approved scope."
 },
 "/estimate/roofing/":{
  fields:{site:"Fictional detached reading room",area:"900",waste:"10",material:"Proposed composition shingles",scope:"Budget estimate pending tear-off inspection"},
  scope:"Budget for 900 measured sq ft of replacement and one debris load. The estimate excludes uncovered deck deterioration; inspect after removal and price any repair separately for approval.",
  lines:[line("material","Budgeted shingles including cutting allowance","1","3","roof-area"),line("labor","Budgeted installation","900","1.70"),line("disposal","Estimated one-load disposal","1","180")],
  guide:"State what could change after inspection. Separate the material takeoff from estimated installation and disposal.",
  rule:"Apply the 10% allowance to 900 sq ft of material only: 990 sq ft. The labor estimate covers 900 sq ft.",
  check:"Hidden deterioration is excluded and no amount is due.",
  question:"Is concealed damage part of this budget?",
  answer:"No. Note the exclusion before sharing the estimate. If damaged decking is found after removal, document it and obtain approval for separately priced repair.",
  estimate:"Disclose what was measured, what is assumed, and what would require a revised estimate."
 },
 "/quote/roofing/":{
  fields:{site:"Fictional workshop roof",area:"1200",waste:"5",material:"Quoted shingle assembly",scope:"Fixed proposed scope; gutter work excluded"},
  scope:"Offer one specified roof assembly for 1,200 measured sq ft, including installation and a contained haul-away. Gutter work is excluded; the customer has not accepted this quote.",
  lines:[line("material","Specified shingle assembly","1","2","roof-area"),line("labor","Proposed installation as specified","1200","1.65"),line("disposal","Specified contained haul-away","1","180")],
  guide:"Describe the proposed assembly and the exclusions before the customer compares or accepts the quote.",
  rule:"Quote 1,260 sq ft of supply after 5% allowance and 1,200 sq ft of installation; include one haul-away charge.",
  check:"Do not count excluded gutters as included work. No approval or payment is recorded.",
  question:"Does the quoted price cover gutter work?",
  answer:"No. This quote includes the specified roof assembly, installation and contained haul-away. Price gutter work separately if requested.",
  quote:"State the included assembly and excluded services before requesting acceptance."
 },
 // Scope references: Sherwin-Williams Bid Guide and Paint Calculator distinguish paintable area, coats and preparation.
 "/invoice/painting/":{
  fields:{site:"Fictional rehearsal studio",area:"320",coats:"2",surface:"Completed wall repaint; approved patch repair",paint:"Customer-approved interior eggshell"},
  scope:"Repainted 320 sq ft of rehearsal-room walls with two coats. The agreed wall rate includes both coats. The customer separately approved patching damaged anchor holes; ceiling and trim were not painted.",
  lines:[line("painting","Completed wall repaint, two coats included","1","3.50","profile"),line("labor","Approved repair of anchor holes","1","80")],
  guide:"Use the completed wall area and the approved repair record. Show the patching separately so the customer can reconcile the extra charge with the agreed wall rate.",
  rule:"Bill 320 sq ft at $3.50 once because that rate includes both coats. The separately approved one-hour repair adds $80.",
  check:"Do not bill the ceiling or trim. This sample records no payment.",
  question:"The wall rate covers two coats. Do I double the billable area?",
  answer:"No. Apply the agreed rate once to the 320 sq ft of completed wall area. Record two coats under the finish specification and list the approved repair separately.",
  invoice:"Reconcile the completed wall area and the approved repair against the job record."
 },
 "/estimate/painting/":{
  fields:{site:"Fictional gallery lobby",area:"480",coats:"2",surface:"Proposed wall prep; ceiling, trim and door frames excluded",paint:"Proposed washable matte wall finish"},
  scope:"Propose repainting gallery lobby walls: 540 sq ft gross wall area minus 60 sq ft of unpainted openings. Two finish coats and light preparation are included; significant substrate repairs are excluded pending inspection.",
  lines:[line("painting","Proposed two-coat wall finish","1","2.10","profile"),line("prep","Light preparation of paintable walls","1","0.40","profile")],
  guide:"Subtract unpainted openings from the wall area. In the editor, choose Use paintable area on the Painting line and enter one price per square foot for all coats. In Word, copy the net area into Qty and calculate each line by hand. Describe the preparation included and list any repairs that need a separate quote.",
  rule:"Two coats at $1.05 per sq ft each give a combined rate of $2.10. Apply it once to 480 sq ft for $1,008. Light preparation adds 480 × $0.40 = $192, bringing the estimate to $1,200 before tax.",
  check:"If inspection reveals significant repairs, revise this proposal before approval. No work is approved and no payment is due.",
  question:"Why do both proposed lines use 480 sq ft?",
  answer:"This estimate excludes 60 sq ft of unpainted openings from the gross 540 sq ft. The remaining 480 sq ft is the area both prepared and painted. Paint purchases are a separate coverage calculation using the actual product and surface condition.",
  estimate:"Document the opening deduction, finish specification and excluded repairs before sharing."
 },

 // Scope reference: Moroni City's public grounds-maintenance RFP differentiates service-period pricing from the work covered.
 "/invoice/lawn-care/":{
  fields:{site:"Fictional library courtyard lawn",area:"2500",cycle:"November service period; four completed visits",visits:"4"},
  scope:"Bill four completed November mowing visits. An additional visit was moved into December and is not on this bill. One separately approved branch collection was completed in November.",
  lines:[line("mow","Completed courtyard mowing visits","1","45","profile"),line("extra","Approved branch collection","1","35")],
  guide:"Start with the completed visit log for the period. Bill the four November visits and the separately agreed collection; leave the postponed visit off this invoice.",
  rule:"Use completed visits for a per-visit agreement. This invoice shows four visits at $45 and one approved collection at $35.",
  check:"Do not include a visit that moved outside the billed period. No payment has been recorded.",
  question:"Five mowings were planned but only four took place in November. What do I bill?",
  answer:"This example is priced per completed visit, so bill four in November. A visit moved to another period is not billed here. If your agreement uses a flat period fee instead, check those terms before adjusting the invoice.",
  invoice:"Match the bill to the completed visit log. Keep the postponed visit out of this period and show the approved collection on its own line."
 },
 "/estimate/lawn-care/":{
  fields:{site:"Fictional reading-room garden entrance",area:"1800",cycle:"Proposed spring startup service period, April 1–30",visits:"3"},
  scope:"Propose a fixed April package covering up to three mowing and edging visits on the front lawn, plus one opening cleanup of the entrance path. The rear lot and future months are not included. No work has been approved.",
  lines:[line("extra","Fixed April front-lawn package (up to three visits)","1","185"),line("extra","One-time entrance-path cleanup","1","30")],
  exampleValidUntil:"2027-01-15",
  guide:"Help the customer compare the fixed period price with a per-visit offer: list the dates, the part of the property covered and how many visits are included before agreeing to extra work.",
  rule:"Use one manually priced line for the $185 period package and another for the $30 startup cleanup. The planned visit count describes the scope; do not multiply the package fee by that count.",
  check:"Keep the rear lot and later months out of this estimate. Valid until is the deadline to review the offered price, not a payment due date.",
  question:"Should I multiply a fixed April package by the three planned visits?",
  answer:"No. This example prices the whole April package once. Use the visit count as the quantity only for a per-visit row. If the customer wants the rear lot or more visits, revise the scope and price before agreement.",
  estimate:"Specify what the fixed period covers, which cleanup is separate, and what would need a revised estimate."
 },
 // Scope reference: Adobe's graphic design invoice guide separates the delivery date from invoice terms; all rates here are fictional.
 "/invoice/graphic-design/":{
  fields:{project:"Fictional community center wayfinding signs",deliverables:"Two approved sign layouts delivered as print PDFs on November 30.",concepts:"2",revisions:"1",rights:"Agreed use: signs at this center only. Editable files and printing were not part of the job."},
  scope:"Bill the two delivered layouts and the separate, approved round to update the directory after the center supplied new room names. The first review was included in the layout price.",
  lines:[line("concept","Delivered directory sign layouts","1","150","profile"),line("revision","Approved directory update after the first review","1","60","profile")],
  guide:"Match the invoice to the delivered print files and the approved directory update. Use the delivery date in the description and the invoice date and due date for billing.",
  rule:"List the $60 revision only because it was separately approved and completed outside the included first review.",
  check:"The revised print PDFs were delivered; physical printing and editable source files are not on this bill. No payment has been recorded.",
  question:"Should I bill the first round of feedback as an extra revision?",
  answer:"Not for this job. The first review was part of the layout price. Only the later directory update was separately approved, completed and listed on the invoice.",
  invoice:"Record the final sign layouts and delivery date, then reconcile the extra directory update against the customer's approval."
 },
 // Scope reference: Adobe Illustrator's design brief guide recommends setting scope, deliverables and review rounds before work starts.
 "/quote/graphic-design/":{
  fields:{project:"Fictional museum evening exhibition poster",deliverables:"Two directions to review, then one selected design as a print PDF and a web PNG.",concepts:"2",revisions:"0",rights:"Proposed use: promotion of this exhibition. Editable artwork, printing and adapting the unselected design are excluded."},
  scope:"Offer two poster concepts at $115 each. The $130 final-file package covers one selected concept and one consolidated review round. No design has been chosen, and the quote has not been accepted.",
  lines:[line("concept","Proposed exhibition poster directions","1","115","profile"),line("project","Final-file package for one selected design","1","130")],
  exampleValidUntil:"2026-12-18",
  guide:"Show what the museum can agree to now: two directions to compare, one to develop, and the final print PDF and web PNG. The validity date is for reviewing the offer, not paying a bill.",
  rule:"The price includes one round of feedback on the selected design. No additional review or editable artwork is priced in this offer.",
  check:"Do not imply that the second concept will be delivered as finished artwork. Show any additional design, format or use in a revised quote before acceptance.",
  question:"What if the museum wants both poster directions finished?",
  answer:"This offer includes final files for one chosen direction. If both need to be prepared for use, list the additional deliverables and price in a revised quote before acceptance.",
  quote:"Define which designs are for review, which files will be delivered, and what happens if the customer asks to finish both."
 },
 // Stage research: Square Support, Create and send invoice estimates (US); example prices are fictional.
 "/estimate/electrical/":{
  fields:{site:"Fictional rehearsal-room renovation",circuits:"One proposed practice-room supply run",permit:"$40 entered as a proposed fee for this example; not verified",scope:"The proposed route assumes access through the open renovation area. No inspection, approval or completed work is recorded."},
  scope:"Estimate only: 20 units of cable, two labor hours and a separately entered $40 permit allowance. If access is blocked or the route changes, revise the estimate before agreement. Wall repair and further work are excluded.",
  lines:[line("materials","Proposed cable allowance","20","3"),line("labor","Proposed labor","2","75"),line("permit","User-entered permit allowance","1","40")],
  exampleValidUntil:"2026-12-15",
  guide:"Show what the customer can review before work: the proposed route, access assumptions, planned quantities, excluded wall repairs and the price-validity date.",
  rule:"In this fictional estimate, 20 units at $3, two hours at $75 and a manually entered $40 allowance total $250 before tax.",
  check:"Valid until is the day to recheck the proposed price, not a payment deadline. An allowance does not confirm a permit requirement or approval.",
  question:"What if the planned route is not accessible when the job is reviewed?",
  answer:"Revise the scope and price before agreement instead of treating a changed route or wall repair as already included. A downloadable estimate does not authorize work or make payment due.",
  estimate:"Record the assumed access, proposed quantities and validity date before the customer decides."
 },
 // Content research: FTC written-estimate guidance and Portland Water Bureau's leak-identification guide.
 "/invoice/plumbing/":{
  fields:{site:"Fictional library staff laundry room",fault:"Leaking exposed laundry shutoff connection",scope:"Scheduled service completed November 30: replaced two accessible supply fittings and checked both connections.",urgency:"Scheduled service; no emergency service billed."},
  scope:"Bill only the completed laundry-room repair: one agreed visit, two installed fittings and two technician hours. Other fixtures were not part of the service.",
  lines:[line("call","Agreed scheduled service visit","1","50"),line("parts","Installed supply fittings","2","30"),line("labor","Completed fitting replacement and check","2","65")],
  guide:"Reconcile the technician's completed service record to the authorized visit, installed parts and billable labor. Keep any unperformed work off the invoice.",
  rule:"Show a visit fee only when it was agreed separately. List the fittings actually installed rather than all the materials carried for the visit.",
  check:"This was scheduled work with no after-hours charge. For a different job, list an agreed emergency fee separately if applicable; the service label itself does not add a fee.",
  question:"Can the visit fee be listed separately from the repair?",
  answer:"Yes, if it was agreed as a separate charge. If the visit was included in the labor price, do not bill it again. Use the completed job record to check the quantities actually charged.",
  invoice:"Record the completed service date, the repaired connection, two installed fittings and the agreed labor hours."
 },
 "/estimate/plumbing/":{
  fields:{site:"Fictional duplex common utility room",fault:"Unexplained water-use alert; source not confirmed",scope:"Proposed diagnostic visit and up to 1.5 additional hours checking accessible fixtures and piping. Concealed repairs, replacement parts and restoration are excluded.",urgency:"Proposed daytime investigation; no emergency visit assumed."},
  scope:"Price the proposed investigation only. The water-use alert does not identify the source. Any repair or access behind a wall needs a separate estimate and approval; no work has been approved or performed.",
  lines:[line("call","Proposed diagnostic visit","1","95"),line("labor","Proposed additional investigation time","1.5","110")],
  exampleValidUntil:"2026-12-15",
  guide:"Separate the cost of investigating an unexplained water-use alert from the cost of a repair whose source and scope are not yet known.",
  rule:"State which accessible areas will be checked, the number of additional hours included and the total proposed price. Do not include repair parts that have not been identified.",
  check:"Flag concealed access, repair and restoration as excluded. Valid until tells the customer when to recheck the estimate, not when money is due.",
  question:"How do I estimate a leak investigation when the source is unknown?",
  answer:"Estimate the diagnostic visit and the included investigation time separately. If the source is found or access outside the quoted scope is needed, price that work separately before it is approved.",
  estimate:"Write down what is known, what the visit will investigate, the time included and which work is excluded."
 },
 // For examples only: IRS, What kind of records should I keep? (supporting sales records).
 "/invoice/catering/":{
  fields:{venue:"Fictional repair-workshop training room",event:"2026-11-30",guests:"32",menu:"32 boxed lunches delivered; iced tea was included in the meal price.",service:"One completed drop-off and 1.5 separately authorized staff-hours for room setup.",terms:"Bill the 32 boxes accepted at delivery and the approved setup. No payment has been recorded."},
  scope:"Bill the completed workshop drop-off: accepted boxed meals, one delivery trip and the approved setup. The included iced tea is not a separate charge.",
  lines:[line("meal","Delivered boxed lunches","1","17","profile"),line("delivery","Completed workshop delivery","1","48"),line("staff","Approved workroom setup","1.5","28")],
  guide:"Bill the boxed meals delivered under the order, not the number of people who happened to attend. Compare the signed delivery count and any authorized add-on before you issue the invoice.",
  rule:"Keep the delivery count and approval for extra setup with the invoice. List a separate delivery trip only if it was not already included in the meal price.",
  check:"Do not charge again for the tea included with each lunch. Record money actually received separately after issuance.",
  question:"Only 29 people attended. Do I bill 29 or the 32 boxes delivered?",
  answer:"This order bills the 32 boxes the customer accepted at delivery, even if only 29 people attended. Use the agreed billing basis and delivery record for the real job, not this example's attendance count.",
  invoice:"Use the completed event date, agreed billable boxes and documented onsite setup to reconcile the invoice to the accepted order."
 },
 // Tufts Catering, Order Confirmation and Payment: public example of a provider's own guest-count deadline.
 "/quote/catering/":{
  fields:{venue:"Fictional museum benefit room",event:"2026-12-27",guests:"54",menu:"Proposed seated two-course dinner; bar service is excluded.",service:"Two servers for three hours each, plus two rented serving stations.",terms:"Proposed count confirmation: December 23 at noon. Confirm menu and headcount with the organizer; a change needs a revised quote before acceptance."},
  scope:"Propose a seated museum benefit for 54 guests, six total server-hours and two serving stations. Neither bar service nor extra staffing is included. The offer has not been accepted.",
  lines:[line("meal","Proposed two-course dinner","1","24","profile"),line("staff","Proposed server time","6","32"),line("equipment","Proposed serving-station rental","2","45")],
  exampleValidUntil:"2026-12-20",
  guide:"Before booking, quote the menu, planned covers, total server-hours and quoted rentals. State when the offered price expires and separately when the organizer must confirm the final count.",
  rule:"The proposed staffing is two servers for three hours, or six staff-hours. Keep the excluded bar service out of this total.",
  check:"A planned count is not a completed delivery. Reviewing or downloading the proposed quote does not confirm the event or collect payment.",
  question:"What if the organizer asks for six more seats before accepting?",
  answer:"Update the meal count, confirm whether the staffing or equipment needs to change, and show the organizer a revised total before acceptance. Use the count deadline in your own written terms.",
  quote:"Show what the customer can approve now: dinner for 54, six staff-hours and two serving stations, with bar service excluded."
 },
 "/invoice/hvac/":{
  fields:{site:"Fictional service address",model:"Demo air handler AH-7",serial:"DEMO-SERIAL-4821",scope:"Service performed 2026-11-30: cleared the blocked condensate drain, replaced the authorized float switch and checked drainage.",options:"Further plumbing work was not performed or billed."},
  scope:"This invoice covers only the completed drain repair and float switch. The earlier diagnostic visit was invoiced separately.",
  lines:[line("labor","Completed drain repair and flow check","2.5","120"),line("parts","Installed replacement float switch","1","124")],
  guide:"Bill the work performed on the identified unit. Record the service date, equipment model and serial or service reference, and keep charges already invoiced on a separate document off this bill.",
  rule:"List the approved work completed at the service visit and the parts actually installed.",
  check:"Do not add the previously invoiced diagnostic visit again. Invoice issuance and any payment are separate events.",
  question:"Where does the service date go if the invoice was issued later?",
  answer:"Put the actual visit date in Installation / repair scope with the work completed and the equipment reference. Date is the invoice issue date; Due date is the payment deadline.",
  invoice:"Enter the equipment model or reference and the date the technician completed the listed work."
 },
 "/estimate/hvac/":{
  fields:{site:"Fictional service address",model:"Demo heat pump HP-12",serial:"",scope:"A technician identified a fault in the indoor blower control. This estimate prices the board repair only.",options:"Separate alternative: a whole-system replacement estimate after the site survey."},
  scope:"Proposed board repair only. Whole-system replacement, duct changes and unrelated faults are outside this estimate. No work has been approved or started.",
  lines:[line("labor","Proposed blower control repair labor","2","120"),line("parts","Proposed replacement blower control board","1","184")],
  exampleValidUntil:"2026-12-15",
  guide:"Describe what the technician found, which remedy you are pricing, what is excluded and how long the price is valid. Show a different remedy as an alternative, not a second charge in the same total.",
  rule:"Price only the proposed board repair here. Keep full-system replacement as a separate estimate when its survey and scope are ready.",
  check:"Use Valid until to tell the customer when to recheck this estimate, not when to pay. Sharing or saving an estimate does not approve the work.",
  question:"How do I compare repair and replacement without adding both to the total?",
  answer:"Use the alternatives field to identify the other remedy without charging for it here. If both are priced, prepare one estimate for each option so the customer can compare included work, exclusions and validity.",
  estimate:"A technician has identified the failed control. Describe the repair being priced and the alternative that needs a separate survey."
 },
 "/invoice/photography/":{
  fields:{venue:"Fictional community archive",event:"2026-11-28",hours:"5",images:"18",deliverables:"18 commissioned portraits delivered November 30; the signed brief covers use inside the archive's exhibit."},
  scope:"Bill the completed portrait sitting, the delivered and separately priced edits, and the agreed travel. Do not add a fee for a usage extension that was not agreed.",
  lines:[line("shoot","Completed archive portrait coverage","1","70","profile"),line("edit","Delivered finished portraits","1","10","profile"),line("travel","Agreed archive visit travel","1","35")],
  guide:"After delivery, compare the hours and finished image count to the signed brief. Bill only agreed work actually completed, then keep payment information separate from the charges.",
  rule:"Use the actual shoot date and delivered image count. If the agreed package already includes edits, do not bill the same edits again.",
  check:"Record any payment actually received in the tracker after issuance. Do not put a booking payment on a negative line simply to make the invoice look paid.",
  question:"The client received 18 finished portraits, but asked about more edits. What belongs on this invoice?",
  answer:"This job bills 18 delivered, separately priced portraits. A request for more edits is not completed work; leave it out unless it becomes an agreed, performed charge.",
  invoice:"Check the delivery record against the scope the client agreed to before closing the assignment."
 },
 "/quote/photography/":{
  fields:{venue:"Fictional bakery test kitchen",event:"2026-12-22",hours:"2",images:"15",deliverables:"Offer 15 finished menu photos for the bakery's website and printed counter menus; paid ads and raw files excluded."},
  scope:"Propose one two-hour kitchen session and 15 finished photos. Additional shoot time or broader image use needs a revised offer before acceptance.",
  lines:[line("shoot","Proposed kitchen photography","1","150","profile"),line("edit","Proposed 15 finished menu edits","1","15","profile"),line("travel","Proposed location travel","1","40")],
  exampleValidUntil:"2026-12-20",
  guide:"Before booking, show what the customer is deciding: the proposed session, the number and intended use of finished images, and how long the offer is valid.",
  rule:"State included time, deliverables and where the images may be used. Specify what is not offered; do not pre-bill optional hours or an expanded license.",
  check:"Valid until is not a payment due date. Downloading this blank Word template or printing a completed quote does not accept it or collect a booking payment.",
  question:"What if the bakery wants to use the same menu photos in paid ads?",
  answer:"Paid ads are outside this offer. Clarify where the images would run and for how long, then give the customer revised scope and pricing before recording acceptance.",
  quote:"Ask the customer to choose the proposed session and planned image use before treating either as agreed."
 },
 "/invoice/landscaping/":{
  fields:{site:"Fictional mail-center courtyard",area:"260",plants:"Four shade shrubs installed",scope:"Work completed November 30: prepared 260 sq ft of courtyard bed and installed four shrubs. One debris load was separately approved and hauled."},
  scope:"Bill the completed one-time courtyard improvements. A drip line discussed on site was not approved or installed, so it is not billed. No recurring lawn maintenance.",
  lines:[line("plants","Four installed shade shrubs","4","48"),line("area","Completed courtyard bed preparation","1","2.55","profile"),line("haul","Authorized debris haul","1","63")],
  guide:"Bill the actual plants installed and area prepared on this completed job. Keep an approved haul separate from planting labor, and leave any unapproved or unfinished add-on off the invoice.",
  rule:"Itemize the four plants installed, the 260 sq ft worked, and the one separately approved haul.",
  check:"Do not bill a proposed drip line or recurring mowing. Date is the invoice issue date; Due date is for payment.",
  question:"Should I charge for the drip line mentioned during the job?",
  answer:"Not in this example. It was neither approved nor installed. List approved completed work and include hauling once, only when it is not already part of the agreed installation charge.",
  invoice:"Use the completed project area and the final list of installed plants, not the quantities you first proposed."
 },
 "/quote/landscaping/":{
  fields:{site:"Fictional reading-room entrance",area:"220",plants:"Eight compact shrubs; confirm the quoted size and availability before acceptance",scope:"Proposed entrance-bed installation, including 220 sq ft of preparation, eight shrubs and one haul. Not yet accepted."},
  scope:"New drip irrigation and weekly lawn care are excluded. If the specified plants become unavailable, present an updated substitution and price for review before acceptance.",
  lines:[line("plants","Eight proposed compact shrubs","8","32"),line("area","Proposed entrance-bed preparation","1","2.80","profile"),line("haul","Proposed installation debris haul","1","46")],
  exampleValidUntil:"2026-12-20",
  guide:"Give the customer a scope to approve: measured bed area, plant specifications, what is included, what is excluded and when the offered price expires. A separate option is not a quoted charge.",
  rule:"Say what the one-time job includes before the customer accepts. The public download is a blank Word template; use the workspace editor to calculate and print the filled quotation.",
  check:"Keep irrigation and recurring care out of this scope. Valid until is not an invoice due date, and downloading the quote does not record acceptance.",
  question:"What if the specified shrubs are unavailable before the customer accepts?",
  answer:"Describe the proposed substitution and any price or scope change in an updated quote before acceptance. Keep an optional irrigation add-on out of the quoted total if it has not been included.",
  quote:"Record the proposed work area, plant count and specifications before the customer decides."
 }
};
export const scopedIndustryGuidance={
 ...Object.fromEntries(Object.entries(routeSamples).map(([path,entry])=>[path,entry.guide])),
 "/estimate/auto-repair/":"What can the customer approve today? In this example, ask for the $95 brake inspection first. List the proposed pad replacement separately and use Assumptions / exclusions to explain why rotors are outside this estimate.",
 "/invoice/auto-repair/":"Check the repair order before charging the diagnostic fee. The example bills it separately, bringing $170 of labor and $120 of parts to $355. If the shop waived the $65 fee with the repair, leave it off and check that the subtotal is $290.",
 "/estimate/cleaning/":"Show the customer what changes if they skip spot treatment. At $0.35 per square foot, 500 sq ft of carpet costs $175. A separate $25 treatment brings the estimate to $200. List furniture moving under exclusions if the customer will handle it.",
 "/invoice/cleaning/":"Reconcile the visit against the work log. Three rooms at $45 and four windows at $12 total $183. If the crew cleaned only three windows, change the window quantity to 3 and check for a $171 subtotal before sending."
};
const sampleFor=r=>routeSamples[r.path]??samples[r.industry];

const legacy=new Set(["/invoice/auto-repair/","/invoice/contractor/","/invoice/cleaning/"]);
const routes=industryRoutes.filter(r=>!legacy.has(r.path)&&sampleFor(r));
const kindInfo={invoice:{label:"invoice",date:"Due date",final:"Review the invoice, download the document and record actual payments in the tracker only after issuance."},estimate:{label:"estimate",date:"Valid until",final:"Review assumptions and validity before sharing. Save an estimate and convert it only to an available linked document; it is not a bill."},quote:{label:"quote",date:"Valid until",final:"Review the proposed terms, then record actual issuance and customer acceptance separately in the local library. No acceptance is implied by export."}};
const capital=s=>s[0].toUpperCase()+s.slice(1);
function title(r){const name=profiles[r.industry].name;return r.path==="/invoice/construction/"?"Construction invoice sample and progress billing template":r.path==="/quote/landscaping/"?"Landscaping quotation template and quote maker":capital(name)+" "+r.kind+" template and generator"}
export const industryContent=Object.fromEntries(routes.map(r=>{
 const s=sampleFor(r),name=profiles[r.industry].name,kind=r.kind,k=kindInfo[kind],links=industryRoutes.filter(x=>x.industry===r.industry&&x.path!==r.path).map(x=>[capital(name)+" "+x.kind,x.path]);links.push([kind==="invoice"?"Invoice tracker":kind==="estimate"?"Estimate maker":"Quotation maker",kind==="invoice"?"/invoice-tracker/":kind==="estimate"?"/estimate-generator/":"/quote-generator/"]);
 const faq=[[s.question,s.answer],[kind==="invoice"?"What should I check before issuing this invoice?":kind==="estimate"?"What should I check before sharing this estimate?":"What should be included in the proposed quotation?",s[kind]+" "+s.check],[capital(name)+" "+kind+" in Word: what can I edit?","The blank DOCX includes the industry fields, editable line-item rows and totals. Complete the relevant fields and calculate and verify amounts before issuing. Use the local editor for automatic calculations."]];
 const focused=intentContent[r.path];return [r.path,focused?{title:focused.title,steps:[...focused.steps,k.final],faq:[...focused.faq,...faq],links:[...new Map([...links,...focused.links].map(x=>[x[1],x])).values()]}:{title:title(r),steps:[s[kind],s.rule+" "+s.check,k.final],faq,links}];
}));
function inputFor(r){
 const s=sampleFor(r);const mode=r.path==="/invoice/construction/"?"progress":"items";
 return {path:r.path,number:"EXAMPLE-"+r.industry.toUpperCase()+"-"+r.kind.toUpperCase(),business:"Example "+profiles[r.industry].name+" business",customer:"Example customer",date:day,target:s.exampleValidUntil??target,currency:"USD",fields:s.fields,scope:s.scope,notes:"Fictional example; amounts are illustrative, not recommended rates.",mode,discount:"0",inclusive:false,lines:s.lines,progress:{contract:"10000",approved_change:"1000",completion_percent:"60",prior_gross:"3000",retainage_percent:"10",prior_held:"300",release:"0"},progressTax:"0"};
}
export function industryContentDocument(path,example=false){
 const r=routes.find(x=>x.path===path);if(!r)throw Error("Unknown enriched industry page");
 const d=inputFor(r),c=compileIndustry(d),data=industryRows(c);
 if(example)return {...data,notice:"FICTIONAL EXAMPLE - NOT A REAL TRANSACTION. "+data.notice};
 const rows=[["Document",capital(profiles[r.industry].name)+" "+r.kind],["Number",""],["From",""],["To",""],["Date",""],[kindInfo[r.kind].date,""],["Currency",""],...profiles[r.industry].fields.map(([key,label])=>[label,""]),[r.kind==="estimate"?"Assumptions / exclusions":"Scope / terms",""]];
 if(d.mode==="progress")rows.push(...["Original contract","Approved changes","Completion (%)","Prior gross billing","Retainage (%)","Prior held retention","Retention released","Current gross billing","New retainage","Current net billing","Remaining retainage"].map(k=>[k,""]));
 return {rows,items:[data.items[0],...Array.from({length:5},()=>data.items[0].map(()=>""))],totals:data.totals.map(x=>[x[0],""]),notes:"",notice:"Blank template only. Complete and verify before issuing; not evidence of a transaction."};
}
