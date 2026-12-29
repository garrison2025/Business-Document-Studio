// Notes are keyed to one real sample. No fallback copy for other routes.
export const fieldNotes = {
 "/invoice/hotel/": {
  heading:"Two rooms, one car, three nights",
  steps:[
   "Mark the occupied nights on the folio. The guests arrive December 1 and leave December 4, so the room charges fall on December 1, 2 and 3.",
   "Both rooms were occupied on all three nights. At $100 each, the six room-nights come to $600.",
   "The guests shared one car. This booking adds $15 for each night it was parked, bringing the stay to $645. Copying the room quantity into the parking row would overcharge the guests by $45."
  ],
  faq:[["What if one guest leaves a day early?","Check whether the hotel adjusted that room’s booking. If the second room is billed for only two nights, the room total drops to $500. If the car stays all three nights, parking still costs $45."]],
  source:"https://www.hilton.com/en/hotels/oolhihi-hilton-surfers-paradise-hotel-and-residences/",
  label:"Hilton Surfers Paradise · Example of nightly parking terms"
 },
 "/estimate/auto-repair/": {
  heading:"What does the first $95 cover?",
  steps:[
   "The inspection is $95. Label the brake check separately so the driver can authorize it without committing to new pads.",
   "If the pads need replacing, the shop estimates 1.25 hours at $112 per hour, plus $120 for the pad set. Only add this $260 repair to the work order if the driver approves it.",
   "The $355 total assumes both stages go ahead and the inspection fee stays on the bill. If the shop credits that fee toward the repair, show the credit before asking for approval.",
   "Valid until sets the price review date, not a payment deadline. Saving the estimate does not obtain approval."
  ],
  faq:[["What if the inspection finds worn rotors?","Leave the original pad estimate intact. Give the driver a revised option with the rotor parts, extra labor and new total. Keep a record of which work the driver approved and when."]],
  source:"https://consumer.ftc.gov/sites/default/files/articles/pdf/pdf-0078-auto-repair.pdf",
  label:"FTC · Auto Repair Basics, written estimates"
 },
 "/invoice/moving-company/": {
  heading:"Is $90 the rate for one mover or the crew?",
  steps:[
   "The booking sheet in this example quotes $90 for the whole crew. Six billable hours cost $540, even if two movers worked side by side.",
   "The route log shows 30 billable miles. At $1.50 per mile that adds $45. Check the travel terms before adding the line, since a flat trip fee might already cover the drive.",
   "The packing slip accounts for the last $40 in supplies. The customer can now trace the $625 total to the time sheet, route log and packing slip."
  ],
  faq:[["How would a two-hour minimum affect a 75-minute move?","If the agreement sets that minimum at the same crew rate, show 75 minutes on site and a two-hour billing minimum. The labor charge would be $180. A six-hour job already clears the minimum."]],
  source:"https://twomenandatruck.com/frequently-asked-questions",
  label:"Two Men and a Truck · Local moving rates and minimums"
 }
};
