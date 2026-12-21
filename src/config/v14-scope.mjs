// Approved V14 §24 (2026-12-19). Separate approved scope from built routes;
// missing routes must remain visible in acceptance evidence, not silently dropped.
export const v14Additions=Object.freeze([
 ["P71","/invoice/staffing-agency/"],["P72","/invoice/property-management/"],
 ["P73","/invoice/bookkeeper/"],["P74","/invoice/law-firm/"],
 ["P75","/invoice/commercial-invoice/"],["P76","/invoice/veterinarian/"],
 ["P77","/invoice/computer-repair/"],["P78","/invoice/event-planner/"],
 ["P79","/invoice/pressure-washing/"],["P80","/invoice/interior-design/"],
 ["P81","/es/generador-de-facturas/"],["P82","/es/plantillas-de-facturas/"],
 ["P83","/es/generador-de-recibos/"],["P84","/bill-of-lading-generator/"]
].map(([id,path])=>Object.freeze({id,path})));
export function approvedScope(routes){
 const legacy=routes.filter(r=>/^P(?:0[1-9]|[1-6][0-9]|70)$/.test(r.id));
 if(legacy.length!==70||new Set(legacy.map(r=>r.id)).size!==70)throw Error("Original P01–P70 scope incomplete.");
 const all=[...legacy.map(({id,path})=>({id,path})),...v14Additions];
 if(new Set(all.map(r=>r.path)).size!==84||new Set(routes.map(r=>r.path)).size!==routes.length||new Set(routes.map(r=>r.id)).size!==routes.length)throw Error("Duplicate approved or configured route.");
 for(const r of routes)if(!all.some(p=>p.id===r.id&&p.path===r.path))throw Error("Unapproved route or changed approved path: "+r.path);
 return all;
}
