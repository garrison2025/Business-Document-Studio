const phases=[
 ["estimate","Estimate","Agree on a price","Before the work","Put the scope and price in writing.","List the work, quantities and rates so the customer knows what to expect.","an estimate","EST-001","Estimated total","No price accepted"],
 ["invoice","Invoice","Request payment","When it’s time to bill","Make it clear what the customer owes.","Itemize completed work and show the total due.","an invoice","INV-001","Total due","Nothing issued or paid"],
 ["receipt","Receipt","Record payment","After actual payment","Give the customer a record of payment.","Record the date, payment method and invoice reference after receiving payment.","a receipt","REC-001","Sample payment","No payment recorded"]
];
export function ledgerHome(){
 const radios=phases.map(([id],i)=>`<input class="d1-sr" type="radio" id="d1-${id}" name="d1-kind"${i===0?" checked":""}>`).join("");
 const choices=phases.map(([id,name,use],i)=>`<label for="d1-${id}"><span>0${i+1}</span><span><strong>${name}</strong><small>${use}</small></span></label>`).join("");
 const panels=phases.map(([id,name,use,phase,heading,desc,action,num,total,foot])=>{
 const details=id==="receipt"?[["Payment for","Design services"],["Reference","INV-001"],["Method","Bank transfer"]]:[["Design services × 2","$100.00"],["Discount","−$15.00"],["Tax","$8.50"]];
 return `<div class="d1-panel" id="d1-panel-${id}"><div class="d1-copy"><p class="d1-label">${phase}</p><h2>${heading}</h2><p>${desc}</p><a class="primary" href="/workspace/${id}-generator/">Create ${action} <span aria-hidden="true">→</span></a></div><section class="d1-stage" aria-label="Fictional ${id} example"><article class="d1-paper"><div class="d1-paper-head"><h3>${name}</h3><div><span>Fictional example</span><b>Rowan Studio</b><small>${num}</small></div></div><p class="d1-paper-party">${id==="receipt"?"Received from":"Customer"} <b>Bellfield House</b></p><dl>${details.map(([label,value])=>`<div><dt>${label}</dt><dd>${value}</dd></div>`).join("")}<div class="d1-total"><dt>${total} (USD)</dt><dd>$93.50</dd></div></dl><p class="d1-paper-note">${foot}</p></article></section></div>`;
 }).join("");
 return `<section class="d1-ledger" aria-labelledby="d1-title"><div class="d1-head"><p>Estimate / Invoice / Receipt</p><div><h1 id="d1-title">Free business document tools.</h1><p class="d1-intro">Create invoices, estimates, quotes and receipts. No account required. <a href="/workspace/">Open workspace</a></p></div></div><fieldset class="d1-flow"><legend class="d1-sr">Choose a document</legend>${radios}<div class="d1-choices">${choices}</div><div class="d1-panels">${panels}</div></fieldset></section>`;
}
