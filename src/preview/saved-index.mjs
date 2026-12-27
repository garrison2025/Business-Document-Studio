// No customer data or identifiers in URLs. Only preselect the record, never
// replace a form or bypass the destination editor's normal Open checks.
const handoff="bds:library-selection";
export function goToRecord(path,selector,id){
 const target=new URL("/workspace"+path+"#"+selector,location.origin);
 try{
  sessionStorage.setItem(handoff,JSON.stringify({id,path:target.pathname,selector,expires:Date.now()+30000}));
 }catch{alert("This browser cannot preselect a document. Select it in the destination list.")}
 location.assign(target.href);
}
export function selectRequested(select){
 if(location.hash!=="#"+select.id)return;
 try{
  const request=JSON.parse(sessionStorage.getItem(handoff));
  if(!request||request.path!==location.pathname||request.selector!==select.id)return;
  sessionStorage.removeItem(handoff);
  if(request.expires<Date.now())return;
  select.value=request.id;
  select.focus();
 }catch{ /* The native chooser remains usable without tab storage. */ }
}

// Lifecycle events do not change the base storage status of a quote or void invoice.
export function savedStatus(record){
 if(record.voidInfo)return "void";
 return record.kind==="quote" ? record.quoteLifecycle?.state||record.status : record.status;
}

export function makeIndex(rows,freight,recent,industryRoutes,canUseSpanish){
 const times=new Map(recent.map(entry=>[entry.key,entry.time]));
 const list=rows.map(r=>{
  const d=r.document,industry=r.industryInput?.path;
  const spanish=d.language==="es-US"&&canUseSpanish(r);
  const path=industryRoutes.find(route=>route.path===industry)?.path;
  const group=industry?"Industry":spanish?"Español":"Standard";
  const status=savedStatus(r);
  return {group,status,id:r.id,time:times.get("doc:"+r.id)||0,
   path:industry?(path||"/invoice/cleaning/"):spanish?"/es/generador-de-facturas/":null,
   target:industry?"indSaved":spanish?"records":null,
   label:[group,d.kind,d.number||"Unnumbered",d.customer,status].filter(Boolean).join(" · "),
   terms:[d.business,industry?.split("/").join(" ").replaceAll("-"," "),spanish?"factura spanish":""].join(" ")};
 });
 for(const r of freight){
  const d=r.input;
  list.push({id:r.id,time:times.get("bol:"+r.id)||0,group:"Freight",status:"draft",path:"/bill-of-lading-generator/",target:"savedDrafts",
   label:["Freight",d.number||"Unnumbered",d.shipperSnapshot.name,d.consigneeSnapshot.name,"draft"].filter(Boolean).join(" · "),
   terms:["BOL bill of lading",d.carrierSnapshot.name,d.reference].join(" ")});
 }
 return list.sort((a,b)=>b.time-a.time||a.label.localeCompare(b.label));
}
export function matches(item,query,group,status=""){
 if(status&&item.status!==status)return false;
 const norm=s=>s.toLowerCase().normalize("NFD").replace(/\p{M}/gu,"");
 const text=norm(item.label+" "+item.terms);
 return (!group||item.group===group)&&norm(query).trim().split(/\s+/).every(t=>text.includes(t));
}
