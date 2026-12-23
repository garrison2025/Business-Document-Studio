// V13 section 08 internal-link contract, using only frozen approved paths.
export function plannedLinks(path,paths){
 const parts=path.split("/"),base="/invoice-generator/",directory="/invoice-templates/",tracker="/invoice-tracker/";
 let targets;
 if(path===directory)targets=[base,"/invoice-templates/word/","/invoice-templates/excel/","/invoice/auto-repair/"];
 else if(path.startsWith(directory))targets=[directory,base,...["word","excel","pdf","google-docs","google-sheets"].map(x=>directory+x+"/")];
 else if(["invoice","estimate","quote"].includes(parts[1])&&parts[2])targets=[parts[1]==="invoice"?directory:"/"+parts[1]+"-generator/",base,...["invoice","estimate","quote"].map(x=>"/"+x+"/"+parts[2]+"/")];
 else if(path.includes("calculator"))targets=[base,"/estimate-generator/",tracker];
 else if(path===tracker)targets=[directory,base];
 else targets=[directory,base,tracker];
 const bol="/bill-of-lading-generator/",shipping=["/invoice/trucking/","/invoice/commercial-invoice/","/delivery-note/",directory];
 if(path===bol)targets=shipping;
 if(shipping.includes(path))targets.push(bol);
 return [...new Set(targets)].filter(x=>x!==path&&paths.includes(x));
}
