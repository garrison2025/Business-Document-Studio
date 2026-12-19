// Selected from original V13 page-level format demand. No new routes or private keyword data.
export const pdfPaths=["/invoice/contractor/","/invoice/cleaning/","/invoice/electrical/","/quote-generator/","/invoice-generator/","/rent-receipt/","/receipt-generator/","/estimate-generator/","/estimate/hvac/","/invoice/hvac/","/invoice/auto-repair/","/invoice/construction/","/invoice/landscaping/","/invoice/lawn-care/","/invoice/musician/","/invoice/rental/","/invoice/towing/","/invoice/trucking/"];
export const xlsxPaths=["/proforma-invoice/","/invoice/car-rental/","/invoice/consulting/","/invoice/contractor/"];

// New V14 candidate industry pages: static blank PDF and editable manual XLSX.
import {v14IndustrySamples} from "./v14-industry-content.mjs";
for(const path of Object.keys(v14IndustrySamples)){pdfPaths.push(path);xlsxPaths.push(path)}
