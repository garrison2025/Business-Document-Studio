const root=document.querySelector("[data-template-catalog]");
if(root){
 // The isolated public build stays static and has no form controls.
 // This same-origin script runs only on the single-site catalog.
 const slot=root.querySelector("[data-bds-search-slot]");
 const input=document.createElement("input");
 input.type="search";
 input.id="bds-catalog-search";
 input.placeholder="Search, e.g. plumbing or rent";
 slot.replaceWith(input);
 const clear=root.querySelector("#bds-catalog-clear");
 const controls=root.querySelector(".bds-catalog-controls");
 const cards=[...root.querySelectorAll("[data-bds-template]")];
 const note=root.querySelector("[role=status]");
 const buttons=[...root.querySelectorAll("[data-bds-kind]")];
 let kind="all";
 const find=()=>{
  const terms=input.value.toLowerCase().trim().split(/\s+/).filter(Boolean);
  let total=0;
  for(const card of cards){
   const show=(kind==="all"||kind===card.dataset.bdsTemplate)&&terms.every(q=>card.dataset.bdsKeywords.includes(q));
   card.hidden=!show;
   if(show)total++;
  }
  note.textContent=total===0?"No matching featured templates. Clear filters or browse the full directory below.":total+" featured "+(total===1?"template":"templates");
  for(const button of buttons)button.setAttribute("aria-pressed",String(button.dataset.bdsKind===kind));
 };
 controls.hidden=false;
 input.addEventListener("input",find);
 root.querySelector("#bds-catalog-apply").addEventListener("click",find);
 clear.addEventListener("click",()=>{input.value="";kind="all";find();input.focus()});
 for(const button of buttons)button.addEventListener("click",()=>{kind=button.dataset.bdsKind;find()});
 find();
}
