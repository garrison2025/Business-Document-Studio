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
 return [...new Set(targets)].filter(x=>x!==path&&paths.includes(x));
}

// Add the next task only when there is a specific connection. Do not pad the list by directory order.
const nextTasks={
 P01:["P09","P11"],P02:["P09","P67"],P03:["P07","P84"],P04:["P08","P69"],
 P05:["P04","P09","P68"],P06:["P75","P07"],P07:["P03","P08"],P08:["P04","P69"],
 P09:["P01","P10","P11"],P10:["P09","P01"],P11:["P09","P02"],P12:["P25"],
 P18:["P31","P77"],P19:["P45"],P20:["P43"],P21:["P78"],P22:["P79"],P23:["P25"],
 P24:["P33","P29"],P25:["P23","P28"],P26:["P09"],P27:["P38","P78"],P28:["P25"],
 P29:["P33","P30"],P30:["P29"],P31:["P25","P39"],P32:["P09"],P33:["P29","P71"],
 P34:["P42"],P35:["P36","P46"],P36:["P35"],P37:["P03","P47"],P38:["P27"],
 P39:["P25"],P40:["P22"],P41:["P48"],P42:["P34"],P43:["P20","P10"],P44:["P25"],
 P45:["P19","P09"],P46:["P35","P36"],P47:["P84","P75","P03"],P48:["P41","P65"],
 P49:["P29","P33"],P51:["P58"],P53:["P64","P25"],P54:["P57"],
 P55:["P64"],P56:["P25"],P57:["P54"],P58:["P51"],P60:["P78"],P61:["P25"],
 P63:["P29"],P64:["P55"],P65:["P48"],P67:["P68","P69"],P68:["P67"],P69:["P08"],
 P70:["P68","P02","P09"],P71:["P33","P07"],P72:["P10","P31"],P73:["P33","P24"],
 P74:["P33","P68"],P75:["P06","P84","P47"],P76:["P09","P11"],P77:["P18","P09"],
 P78:["P21","P60","P27"],P79:["P22"],P80:["P25","P07"]
};
export function relatedPages(page,all){
 const required=plannedLinks(page.path,all.map(x=>x.path));
 const byPath=new Map(all.map(x=>[x.path,x]));
 const byId=new Map(all.map(x=>[x.id,x]));
 const links=new Set(required);
 for(const id of nextTasks[page.id]??[]){
  const target=byId.get(id);
  if(!target||target.path===page.path)throw Error("Invalid related tool "+id+" for "+page.path);
  links.add(target.path);
 }
 return [...links].map(path=>byPath.get(path));
}
