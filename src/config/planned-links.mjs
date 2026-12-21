// V13 section 08 internal-link contract, using only frozen approved paths.
export function plannedLinks(path,paths){
 const parts=path.split("/"),base="/invoice-generator/",directory="/invoice-templates/",tracker="/invoice-tracker/";
 let targets;
 if(path===base)targets=[directory,tracker,"/es/generador-de-facturas/"];
 else if(path==="/bill-of-lading-generator/")targets=["/delivery-note/","/invoice/commercial-invoice/","/purchase-order/"];
 else if(path==="/es/plantillas-de-facturas/")targets=[directory,"/es/generador-de-facturas/","/es/generador-de-recibos/"];
 else if(path==="/es/generador-de-recibos/")targets=["/receipt-generator/",tracker,"/es/generador-de-facturas/"];
 else if(path==="/receipt-generator/")targets=[directory,base,tracker,"/es/generador-de-recibos/"];
 else if(path===directory)targets=["/es/plantillas-de-facturas/",base,"/invoice-templates/word/","/invoice-templates/excel/","/invoice/auto-repair/"];
 else if(path.startsWith(directory))targets=[directory,base,...["word","excel","pdf","google-docs","google-sheets"].map(x=>directory+x+"/")];
 else if(["invoice","estimate","quote"].includes(parts[1])&&parts[2])targets=[parts[1]==="invoice"?directory:"/"+parts[1]+"-generator/",base,...["invoice","estimate","quote"].map(x=>"/"+x+"/"+parts[2]+"/")];
 else if(path.includes("calculator"))targets=[base,"/estimate-generator/",tracker];
 else if(path===tracker)targets=[directory,base];
 else targets=[directory,base,tracker];
 return [...new Set(targets)].filter(x=>x!==path&&paths.includes(x));
}
