"use strict";
const controls=document.querySelector(".filters"),type=document.getElementById("industry"),format=document.getElementById("format"),status=document.getElementById("results");
const cards=[...document.querySelectorAll("[data-industry]")];
function filter(){
 let count=0;
 for(const card of cards){
  card.hidden=!!type.value&&card.dataset.industry!==type.value;
  if(card.hidden)continue;
  ++count;
  for(const file of card.querySelectorAll("[data-format]"))file.hidden=!!format.value&&file.dataset.format!==format.value;
 }
 status.textContent=count===1?"1 plantilla disponible":count+" plantillas disponibles";
}
if(controls&&type&&format&&status){
 controls.hidden=false;type.addEventListener("change",filter);format.addEventListener("change",filter);
 document.getElementById("reset").addEventListener("click",()=>{type.value="";format.value="";filter();});
 filter();
}
