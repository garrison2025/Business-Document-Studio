// Load one external print sheet before interactivity. Switching named page
// rules changes no resource, even with an explicitly disabled HTTP cache.
let installed=false;
export async function loadPrintPaper(){
 if(installed)throw Error("Print sheet already initialized.");
 installed=true;selectPrintPaper("letter");
 await new Promise((ok,no)=>{
  const link=Object.assign(document.createElement("link"),{
   rel:"stylesheet",href:new URL("paper.css",import.meta.url),media:"print"
  });
  link.addEventListener("load",ok,{once:true});
  link.addEventListener("error",()=>no(Error("Local print sheet did not load.")),{once:true});
  document.head.append(link);
 });
}
export function selectPrintPaper(value){
 document.documentElement.dataset.v15Paper=value==="a4"?"a4":"letter";
}
