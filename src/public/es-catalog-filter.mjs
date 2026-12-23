const sector=document.getElementById("sector"),format=document.getElementById("format");
function apply(){
 for(const card of document.querySelectorAll("[data-sector]"))card.hidden=!!sector.value&&card.dataset.sector!==sector.value;
 for(const a of document.querySelectorAll("a[data-format]"))a.hidden=!!format.value&&a.dataset.format!==format.value;
}
if(sector&&format){sector.addEventListener("change",apply);format.addEventListener("change",apply);apply()}
