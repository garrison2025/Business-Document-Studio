// Local held stage only: load both print sheets at bootstrap so paper
// selection never causes a fetch, including the first time chosen offline.
const choices=Object.freeze(["letter","a4"]);
const sheets=new Map();
export async function loadPrintPaper(){
 if(sheets.size)throw Error("Local print sheets already initialized.");
 const loaded=choices.map(p=>new Promise((ok,no)=>{
  const link=Object.assign(document.createElement("link"),{
   rel:"stylesheet",href:new URL(p+".css",import.meta.url),
   media:p==="letter"?"print":"not all"
  });
  link.addEventListener("load",ok,{once:true});
  link.addEventListener("error",()=>no(Error("Local "+p+" print sheet did not load.")),{once:true});
  sheets.set(p,link);
  document.head.append(link);
 }));
 await Promise.all(loaded);
}
export function selectPrintPaper(value){
 const selected=value==="a4"?"a4":"letter";
 for(const [p,link] of sheets)link.media=p===selected?"print":"not all";
}
