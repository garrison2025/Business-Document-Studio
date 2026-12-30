// Each row follows the actual field list, charge choices and worked document on its route.
// A blank lead keeps the existing custom explanation. A blank closing title means no checklist.
const guides = `
invoice/appliance-repair|Was the diagnostic visit credited?|Appliance, serial number and reported fault|Visit, repair time and parts|Match the replacement part to the service ticket
invoice/auto-repair|Does the repair order include diagnostics?|Vehicle and repair order identifiers|Shop time, parts and supplies|Check the approved repair against the final bill
invoice/car-rental|What belongs on the rental bill?|Vehicle and handover records|Rental days and excess mileage|Reconcile pickup and return readings
invoice/catering|Who pays for unclaimed meals?|Event date, venue and guest count|Meals, drinks and staffing|Confirm the billable headcount
invoice/cleaning||Property and visit schedule|Rooms, area and individual windows|Check the service log against the invoice
invoice/construction||Job site and authorized changes|Crew, materials and equipment|Choose between itemized work and a progress draw
invoice/consulting|Does the retainer cover these hours?|Engagement and service period|Time, retainers and milestones|Match the fee to the agreed deliverable
invoice/contractor||Site, phase and subcontractors|Direct work and subcontracted costs|Check payments against the contract
invoice/daycare|Which days belong to this care period?|Family reference and attendance|Daily, weekly and extended care|Reconcile attendance with the family account
invoice/dj|Where does the DJ package end?|Venue and performance window|Set time, package and equipment hire|Confirm overtime and travel
invoice/electrical||Circuit and permit records|Labor, materials and permit fees|Verify the completed installation
invoice/freelance|Which revisions can you bill separately?|Brief, billing dates and deliverables|Time, project fees and extra revisions|Tie the final amount to the accepted work
invoice/graphic-design|Which files did the client approve?|Design brief and final formats|Concepts, packages and extra rounds|List the artwork handed over
invoice/handyman|Is travel included in the call-out fee?|Property and completed repairs|Labor, materials and disposal|Check the task list before billing
invoice/hotel|How many room-nights did the guest use?|Booking and stay dates|Room charges, parking and incidentals|
invoice/hourly|Which hours qualify for a different rate?|Timesheet and project references|Regular hours, overtime and expenses|Reconcile time entries with approved hours
invoice/hvac|Which unit did the technician service?|Equipment identification and site|Diagnostics, parts and labor|Check the technician’s completion record
invoice/landscaping||Site area and planting details|Plants, installation and crew time|Bill the area actually installed
invoice/lawn-care|How many mowing visits were completed?|Lawn size and service dates|Visit, area and edging rates|Check the month against the mowing log
invoice/moving-company|Is the rate per mover or per crew?|Move date, addresses and crew|Crew time, mileage and packing|
invoice/musician|Are rehearsals included in the booking?|Venue, performance date and sets|Sets, rehearsal hours and studio sessions|Match extra sessions to the agreement
invoice/painting|Did the job require extra wall repairs?|Painted area, coats and finish|Preparation, coverage and supplies|Verify measured work and approved repairs
invoice/pest-control|Was the return visit included?|Site, pest and follow-up record|Inspection, treatment and materials|Separate the initial service from follow-up work
invoice/photography||Session details and image count|Shoot time, edits and usage|Compare the gallery with the booked package
invoice/plumbing|Which repairs did the customer authorize?|Fixture and service location|Diagnosis, parts and emergency work|Compare the service ticket with the bill
invoice/rental||Asset and agreement dates|Asset-days and periodic rent|Choose the correct rental period
invoice/roofing||Roof dimensions and waste allowance|Materials, tear-off and installation|Reconcile the completed roof area
invoice/towing||Vehicle, pickup and destination|Hook-up, tow distance and storage|Check the dispatch record and release date
invoice/tree-service|Did the crew remove the stumps too?|Tree and stump counts|Tree work, grinding and haul-away|Compare the site tally with the invoice
invoice/trucking||Load number and route|Mileage, flat freight and wait time|Match the invoice to the load record
invoice/videography|Which edits fall outside the production package?|Shoot location, hours and usage terms|Production, editing and equipment days|Verify delivery of the finished cuts
invoice/web-development||Sprint, release and deliverables|Coding, milestones and maintenance|Separate launch work from ongoing support
estimate/auto-repair|What can the driver authorize before diagnosis?|Vehicle history and repair reference|Inspection and provisional repair costs|
estimate/cleaning||Rooms, dimensions and service frequency|Area rates and optional cleaning tasks|Document access and carpet measurements
estimate/electrical|What could change the cable route?|Proposed circuits and site access|Provisional labor and permit costs|List assumptions before opening walls
estimate/fence|Are gate openings part of the fence run?|Proposed length, gates and boundaries|Linear footage, gates and removal|Check gate deductions before pricing
estimate/hvac|What is included in the proposed repair?|Unit details and inspection findings|Diagnosis and replacement options|Identify costs that need further inspection
estimate/lawn-care|How does a seasonal plan compare with visits?|Proposed service area and frequency|Pricing by visit or by area|State what the period price covers
estimate/painting|How much wall area needs paint?|Openings, coats and surface condition|Preparation and finish allowances|Record measurements and finish assumptions
estimate/plumbing|What can an investigation establish?|Reported fault and accessible fixtures|Visit and possible repair charges|Mark repairs that still need approval
estimate/pressure-washing|Which surfaces need pretreatment?|Surface material and measured area|Preparation, washing and treatments|Set out access and surface assumptions
estimate/roofing|What could change after tear-off?|Survey area and material allowance|Removal, coverage and installation costs|Separate measurements from provisional work
quote/catering|What does the price per guest include?|Menu, venue and planned covers|Food, beverage and staffing options|Set the headcount deadline
quote/construction|What will the crew install for this price?|Proposed site and scope references|Materials, labor and subcontracted items|Record access limits and exclusions
quote/electrical|Which fixtures will be replaced?|Proposed equipment and circuit references|Supply, installation and permit allowances|Confirm specifications before acceptance
quote/graphic-design|How many concepts will the client see?|Proposed artwork and file formats|Creative options and revision fees|Distinguish review copies from final files
quote/landscaping|Which plants are included in the offer?|Bed measurements and proposed planting|Plant supply and installation rates|Confirm quantities and substitutions
quote/photography|What does the session reserve?|Proposed shoot and image delivery|Session, editing and licensing options|Define image selection and usage rights
quote/roofing|What roof assembly is being offered?|Proposed roof area and material quantities|Supply, tear-off and fitting rates|Document exclusions before acceptance
invoice/staffing-agency|Which shifts match the purchase order?|Assignment window and order reference|Approved time, extra shifts and agency fees|Verify the timesheet batch
invoice/property-management|Can the owner trace each outlay?|Unit code and management period|Management, maintenance and reimbursements|Match the work order to the supplier receipt
invoice/bookkeeper|Does the monthly close cover prior periods?|Books covered and catch-up period|Monthly close and cleanup hours|Separate recurring work from the backlog
invoice/law-firm|What should appear on the client copy?|Matter code and timekeeper role|Professional time, fees and disbursements|Review task descriptions before sharing
invoice/commercial-invoice|Which shipment records supply the values?|Origin, supplied codes and trade terms|Goods, freight and insurance|Check quantities and the named place
invoice/veterinarian|Which services belong to this visit?|Pet code and visit reference|Consultations, products and lab work|Reconcile items dispensed at the visit
invoice/computer-repair|Which device was returned to the customer?|Device code and repair ticket|Bench time, diagnosis and replacement parts|Document the repair and final test
invoice/event-planner|Which vendors did the client pay directly?|Planning phase, venue and receipts|Coordination time and vendor outlays|Reconcile client payments before billing
invoice/pressure-washing|Did the washed area change on site?|Completed area and surface condition|Washing and additional treatments|Explain the difference from the estimate
invoice/interior-design|What was delivered at this design milestone?|Room, phase and purchase references|Design work and procurement expenses|Match purchases to the approved room plan
`.trim().split("\n").map(line=>line.split("|"));

export const industryHeadings = Object.fromEntries(guides.map(([slug,lead,fields,charges,steps])=>[
 "/"+slug+"/", [lead,steps,fields,charges]
]));
