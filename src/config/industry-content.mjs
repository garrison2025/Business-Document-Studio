import {v14IndustrySamples} from "./v14-industry-content.mjs";
import {intentContent} from "./intent-content.mjs";
import {remainingSamples} from "./industry-content-remaining.mjs";
import {profiles,industryRoutes} from "../core/industry-config.mjs";
import {compileIndustry,industryRows} from "../core/industry.mjs";
const day="2026-12-01",target="2026-12-31";
const line=(category,description,quantity,price,source="manual")=>({category,description,quantity,price,taxRate:"0",source});
const samples={
 ...remainingSamples,
 construction:{fields:{site:"Fictional project site",contract:"EXAMPLE-CONTRACT",phase:"Phase 1",scope:"Site preparation and installation",alternates:"Optional finish excluded"},scope:"Site preparation and agreed first-phase installation; optional finish excluded.",lines:[line("labor","Site labor","16","65"),line("materials","Installation materials","1","460"),line("equipment","Equipment hire","2","95")],rule:"Itemize labor, materials, equipment and phases. Keep approved changes distinct from unaccepted alternatives.",check:"Do not bill an alternate that the customer has not selected; reconcile any progress billing with previous gross invoices and retained amounts.",question:"Can I account for progress billing and retainage?",answer:"The construction invoice editor has a separate progress mode for adjusted contract value, completion, prior gross billing, retainage and releases. Enter prior figures from actual project records; this is not an automatically reconciled multi-period contract ledger.",quote:"Specify the agreed proposed phase, exclusions and optional alternates; do not count unaccepted alternates in the proposed total.",invoice:"Reconcile the billed phase to the contract. For a progress invoice, enter the contract, approved change, completion and prior billing details."},
 consulting:{fields:{project:"Fictional process review",period:"November 2026",hours:"6",deliverables:"Review and recommendations",reference:"EXAMPLE-ENGAGEMENT"},scope:"Process review and recommendations.",lines:[line("consulting","Consulting time","1","120","profile"),line("expense","Approved expense","1","45")],rule:"Use approved time, a retainer or a milestone according to the engagement. Separate reimbursable expenses.",check:"Do not add hourly fees for work already included in a flat milestone or retainer.",question:"Should a consulting invoice include a timesheet?",answer:"Reference the billing period and deliverable. When billing by time, retain the underlying approved hours and agreed rate; use milestone or retainer items when those are the agreed pricing basis.",invoice:"Match the engagement reference and actual billable period to the approved time or milestone."},
 electrical:{fields:{site:"Fictional service address",circuits:"Lighting circuit",permit:"Reference not applicable in example",scope:"Replace fixture and test circuit"},scope:"Lighting fixture replacement and circuit testing; excludes additional circuit work.",lines:[line("labor","Electrical labor","3","85"),line("materials","Fixture and fittings","1","110")],rule:"Separate labor, equipment, materials and any actual permit fees. Use a permit reference only when relevant.",check:"Identify the included circuit and fixture scope; an invoice or quote is not proof of a permit or inspection.",question:"How should electrical labor and parts be listed?",answer:"List billable hours at the agreed rate, fixtures or materials at their agreed prices, and applicable fees as separate items. Do not imply regulatory approval from a document template.",estimate:"State circuit and equipment assumptions, accessibility and excluded repairs before pricing.",quote:"Specify the proposed fixtures, circuits, labor and exclusions; identify permit responsibilities separately.",invoice:"Record the work actually billed and approved additional materials against the service address."},
 plumbing:{fields:{site:"Fictional service address",fault:"Leaking fixture",scope:"Replace valve and test",urgency:"Scheduled service"},scope:"Replace leaking fixture valve and test; hidden pipe damage excluded.",lines:[line("call","Call-out","1","65"),line("labor","Repair labor","2","85"),line("parts","Valve and fittings","1","48")],rule:"Separate call-out, repair labor, replacement parts and agreed emergency surcharges.",check:"Do not add an emergency surcharge for scheduled work or count a call-out already included in the labor price.",question:"How do I show a plumbing service call?",answer:"List the agreed call-out or diagnosis fee separately from labor and materials unless that fee is included. Identify the fixture or fault so the customer can understand the bill.",estimate:"Describe the visible fault and estimated repair scope; identify concealed damage or further investigation as exclusions.",invoice:"Use the actual service date, repaired fixture and authorized charges."},
 roofing:{fields:{site:"Fictional roof address",area:"1000",waste:"10",material:"Example roofing material",scope:"Tear-off and installation"},scope:"Install new roofing over measured 1,000 sq ft; ten percent material waste allowance.",lines:[line("material","Roof material","1","2.50","roof-area"),line("labor","Installation","1000","1.75"),line("disposal","Debris disposal","1","180")],rule:"Calculate material quantity from measured roof area plus waste allowance. Use measured or agreed quantities independently for labor and tear-off.",check:"A 10% waste allowance on 1,000 sq ft produces 1,100 sq ft of material, not 1,100 sq ft of installed roof.",question:"Does the waste allowance increase labor?",answer:"No. The roof-area quantity source is for the material line only. Enter the agreed labor and tear-off quantities separately.",estimate:"Record the measured area, assumed material and waste, and excluded hidden damage.",quote:"State the material specification, tear-off, disposal, measured area and exclusions in the proposed scope.",invoice:"Reconcile material and installation quantities with the actual agreed job scope."},
 "lawn-care":{fields:{site:"Fictional lawn",area:"2500",cycle:"November 2026; four visits",visits:"4"},scope:"Four mowing visits; one agreed additional service.",lines:[line("mow","Mowing visits","1","45","profile"),line("extra","Leaf collection","1","35")],rule:"Choose per-visit or area-based pricing according to the agreement. Use the visit count for matching maintenance charges.",check:"Distinguish planned visits from completed billable visits, and keep additional service separate from included mowing.",question:"How do I invoice recurring lawn maintenance?",answer:"State the service period and number of completed billable visits. Multiply visits by the agreed price, adding only approved extras; no recurring invoice is sent automatically.",estimate:"State the planned visits, lawn area and included services; distinguish recurring and one-off work.",invoice:"Enter the completed billable visits in the service period and any agreed additional service."},
 hourly:{fields:{project:"Fictional support project",period:"November 2026",hours:"8",overtime:"2",reference:"EXAMPLE-TIMESHEET"},scope:"Approved regular and additional hours.",lines:[line("regular","Regular hours","1","60","profile"),line("overtime","Agreed overtime","1","90","profile")],rule:"Use separate regular and overtime quantities and agreed rates. Overtime is not calculated from a universal statutory multiplier.",check:"Compare the billing period and hours to the approved timesheet; do not include already billed hours.",question:"How do I invoice hourly work with overtime?",answer:"Enter regular and agreed overtime hours in the matching fields, then assign their agreed rates. The editor multiplies quantities by rates and does not determine labor-law entitlements.",invoice:"Record the approved timesheet reference and actual billed regular and additional hours."}
};

const routeSamples={
 ...v14IndustrySamples,
 "/invoice/lawn-care/":{
  exampleNumber:"DEMO-LAWN-11",exampleSeller:"Example Yard Crew",exampleBuyer:"Fictional Courtyard Association",
  fields:{site:"Shared courtyard (fictional)",area:"2500",cycle:"November 2026 · completed Nov 2, 9, 18 and 23",visits:"4"},
  scope:"The November 16 visit was moved to November 18. One leaf pickup was approved for November 23. Edging is included in each maintenance visit.",
  lines:[line("mow","Courtyard maintenance, including edging","1","45","profile"),line("extra","November 23 leaf pickup","1","35")],
  title:"Lawn care invoice for recurring visits and extras",
  pageDescription:"Turn a crew log into a lawn care invoice. Show the completed dates, explain a rain delay and bill one approved leaf pickup separately.",
  guide:"The November calendar shows five dates, but the crew made four visits. Rain moved the November 16 appointment to November 18. The customer needs to see which date replaced it.",
  steps:[
   "Nov 2 and 9 · Both crew tickets show routine mowing and edging. Count two visits. Edging is included in this customer’s $45 rate.",
   "Nov 16 → 18 · Keep the postponement in the notes and put only Nov 18 on the list of completed visits. The running count is three.",
   "Nov 23 · Count the fourth visit and add one $35 leaf pickup. Four visits cost $180. With the pickup, the invoice comes to $215."
  ],
  faq:[
   ["Why does the invoice show 2,500 sq ft without a charge for it?","The area identifies which lawn the crew serviced. The agreement in this example sets a price per visit. Adding a second mowing charge by area would bill the same work twice."],
   ["A customer disputes the $35 pickup. What should I send?","Pair the dated approval with the crew note for November 23. If the pickup was included in the original service, remove the extra charge before sending the invoice."],
   ["What changes for a flat monthly agreement?","Use the agreed monthly charge once and list the service dates in the notes. A visit count can explain the work without multiplying the monthly price."]
  ]
 },

 "/estimate/painting/":{
  exampleNumber:"DEMO-PAINT-07",exampleSeller:"Example Interior Finishes",exampleBuyer:"Fictional Reading Room",
  fields:{site:"Reading room, east wing (fictional)",area:"400",coats:"2",surface:"Four walls, 8 ft high. Fill small nail holes only.",paint:"Two coats of washable eggshell. Customer to approve color."},
  scope:"Room measures 16 ft by 12 ft. Deduct 48 sq ft for openings. Walls only. Ceiling, trim, water damage and repairs behind shelving excluded.",
  lines:[line("painting","Two-coat wall finish","1","2.25","profile"),line("prep","Nail-hole filling and light sanding","1","0.50","profile"),line("materials","Paint and sundries allowance","1","100")],
  title:"Painting estimate template for interior walls",
  pageDescription:"Price a room from measured wall area. Deduct openings, define what two coats include and separate preparation from the paint allowance.",
  guide:"A 16 × 12 ft room has 192 sq ft of floor space. That figure will understate this wall job. Measure the perimeter and the height, then deduct the openings excluded from your quote.",
  steps:[
   "Sketch the four walls. Two 16 ft walls and two 12 ft walls give a perimeter of 56 ft. At 8 ft high, that makes 448 sq ft before deductions.",
   "Subtract the 21 sq ft doorway and two windows totaling 27 sq ft. Enter 400 in Paintable area. Keep the 192 sq ft ceiling out unless the customer asks for it.",
   "The $2.25 rate here covers both coats. The finish comes to $900. Add $200 for the specified preparation and $100 for supplies to reach $1,200."
  ],
  faq:[
   ["The customer wants the ceiling added. Can I change 400 to 592?","That would also change every preparation line linked to the wall area. If the ceiling has its own finish or prep rate, add a manual painting line for 192 sq ft and name the ceiling in the description."],
   ["How can I compare a bid that already includes paint?","Mark the $100 supplies allowance on this estimate. Ask which product and how many coats the other bid includes. Compare the two totals only after matching those choices and the surfaces covered."],
   ["What if the shelving hides damaged plaster?","Leave that repair out of the initial estimate. Record which wall could not be inspected and arrange a separate price once the shelving is moved."]
  ]
 },

 "/invoice/roofing/":{
  exampleNumber:"DEMO-ROOF-18",exampleSeller:"Example Roof Works",exampleBuyer:"Fictional Garden Club",
  fields:{site:"Clubhouse annex (fictional)",area:"1000",waste:"10",material:"Architectural asphalt shingles",scope:"One existing layer removed. Hauling and disposal included in one load."},
  scope:"Annex reroof completed November 30. Work order A-18 includes a 10% material allowance. The crew left the main clubhouse roof untouched.",
  lines:[line("material","Annex shingles including agreed cut allowance","1","2.50","roof-area"),line("tearoff","Remove one layer from the annex","1000","0.40"),line("labor","Install new shingles on the measured area","1000","1.35"),line("disposal","Haul and disposal, ticket D-18","1","180")],
  guide:"The customer sees 1,100 sq ft of shingles on a 1,000 sq ft roof. Show the agreed allowance on the material line and the area actually worked on each crew line.",
  title:"Roofing invoice template for completed work",
  pageDescription:"Build a roofing invoice from the completed job. Separate shingle quantities from tear-off, installation and disposal, then check the total against the work order.",
  steps:[
   "Start with the signed work order and completion notes. In this example, only the annex was reroofed. The main building stays off the bill.",
   "Match the material line to the agreed pricing basis. Here, 1,000 sq ft plus 10% gives 1,100 sq ft at $2.50, or $2,750. Use manual quantity when billing from a different agreed measure.",
   "Check the crew sheet twice. Removing one layer costs $400 and installing shingles costs $1,350. Each uses the same 1,000 sq ft because the crew did two different jobs on one roof.",
   "Match disposal ticket D-18 to one $180 charge. The four lines total $4,680 before payments. Check any deposit already recorded before requesting the balance."
  ],
  faq:[
   ["Why is my invoice $175 higher than the agreed total?","If both crew lines use 1,100 instead of 1,000 sq ft, the extra 100 sq ft adds $40 for removal and $135 for installation. Correct those quantities and leave the agreed material line alone."],
   ["The supplier took back unused bundles. What should I change?","Check the work order and return slip. If the customer pays for actual materials used, reconcile the returned quantity and its unit with the supplier credit. Do not apply a second waste allowance to a quantity that already includes it."],
   ["Where do I put a second haul?","Check whether the first disposal charge already covered all hauling. For a separately approved trip, enter another disposal line with its own ticket and price. Keep the first ticket visible so the customer can distinguish the trips."]
  ]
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
export const scopedIndustryGuidance=Object.fromEntries(Object.entries(routeSamples).map(([path,entry])=>[path,entry.guide]));
const sampleFor=r=>routeSamples[r.path]??samples[r.industry];

const legacy=new Set(["/invoice/auto-repair/","/invoice/contractor/","/invoice/cleaning/"]);
const routes=industryRoutes.filter(r=>!legacy.has(r.path)&&sampleFor(r));
const kindInfo={invoice:{label:"invoice",date:"Due date",final:"Review the invoice, download the document and record actual payments in the tracker only after issuance."},estimate:{label:"estimate",date:"Valid until",final:"Review assumptions and validity before sharing. Save an estimate and convert it only to an available linked document; it is not a bill."},quote:{label:"quote",date:"Valid until",final:"Review the proposed terms, then record actual issuance and customer acceptance separately in the local library. No acceptance is implied by export."}};
const capital=s=>s[0].toUpperCase()+s.slice(1);
function title(r){const name=profiles[r.industry].name;return r.path==="/invoice/construction/"?"Construction invoice sample and progress billing template":r.path==="/quote/landscaping/"?"Landscaping quotation template and quote maker":capital(name)+" "+r.kind+" template and generator"}
export const industryContent=Object.fromEntries(routes.map(r=>{
 const s=sampleFor(r),name=profiles[r.industry].name,kind=r.kind,k=kindInfo[kind],links=industryRoutes.filter(x=>x.industry===r.industry&&x.path!==r.path).map(x=>[capital(name)+" "+x.kind,x.path]);links.push([kind==="invoice"?"Invoice tracker":kind==="estimate"?"Estimate maker":"Quotation maker",kind==="invoice"?"/invoice-tracker/":kind==="estimate"?"/estimate-generator/":"/quote-generator/"]);
 if(s.steps&&s.faq)return [r.path,{title:s.title,pageDescription:s.pageDescription,steps:s.steps,faq:s.faq,links}];
 const faq=[[s.question,s.answer],[kind==="invoice"?"What should I check before issuing this invoice?":kind==="estimate"?"What should I check before sharing this estimate?":"What should be included in the proposed quotation?",s[kind]+" "+s.check],[capital(name)+" "+kind+" in Word: what can I edit?","The blank DOCX includes the industry fields, editable line-item rows and totals. Complete the relevant fields and calculate and verify amounts before issuing. Use the local editor for automatic calculations."]];
 const focused=intentContent[r.path];return [r.path,focused?{title:focused.title,steps:[...focused.steps,k.final],faq:[...focused.faq,...faq],links:[...new Map([...links,...focused.links].map(x=>[x[1],x])).values()]}:{title:title(r),steps:[s[kind],s.rule+" "+s.check,k.final],faq,links}];
}));
function inputFor(r){
 const s=sampleFor(r);const mode=r.path==="/invoice/construction/"?"progress":"items";
 return {path:r.path,number:s.exampleNumber??"EXAMPLE-"+r.industry.toUpperCase()+"-"+r.kind.toUpperCase(),business:s.exampleSeller??"Example "+profiles[r.industry].name+" business",customer:s.exampleBuyer??"Example customer",date:day,target:s.exampleValidUntil??target,currency:"USD",fields:s.fields,scope:s.scope,notes:"Fictional example; amounts are illustrative, not recommended rates.",mode,discount:"0",inclusive:false,lines:s.lines,progress:{contract:"10000",approved_change:"1000",completion_percent:"60",prior_gross:"3000",retainage_percent:"10",prior_held:"300",release:"0"},progressTax:"0"};
}
export function industryContentDocument(path,example=false){
 const r=routes.find(x=>x.path===path);if(!r)throw Error("Unknown enriched industry page");
 const d=inputFor(r),c=compileIndustry(d),data=industryRows(c);
 if(example)return {...data,notice:"FICTIONAL EXAMPLE - NOT A REAL TRANSACTION. "+data.notice};
 const rows=[["Document",capital(profiles[r.industry].name)+" "+r.kind],["Number",""],["From",""],["To",""],["Date",""],[kindInfo[r.kind].date,""],["Currency",""],...profiles[r.industry].fields.map(([key,label])=>[label,""]),[r.kind==="estimate"?"Assumptions / exclusions":"Scope / terms",""]];
 if(d.mode==="progress")rows.push(...["Original contract","Approved changes","Completion (%)","Prior gross billing","Retainage (%)","Prior held retention","Retention released","Current gross billing","New retainage","Current net billing","Remaining retainage"].map(k=>[k,""]));
 return {rows,items:[data.items[0],...Array.from({length:5},()=>data.items[0].map(()=>""))],totals:data.totals.map(x=>[x[0],""]),notes:"",notice:"Blank template only. Complete and verify before issuing; not evidence of a transaction."};
}
