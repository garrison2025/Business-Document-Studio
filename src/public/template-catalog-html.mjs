const samples=[
 ["Auto Repair Invoice","invoice","/invoice/auto-repair/",["Labor hours","Replacement parts","Vehicle details"]],
 ["Photography Invoice","invoice","/invoice/photography/",["Session","Edited images","Delivery details"]],
 ["Plumbing Estimate","estimate","/estimate/plumbing/",["Scope","Fixture allowance","Labor"]],
 ["Roofing Quote","quote","/quote/roofing/",["Scope of work","Materials","Valid until"]],
 ["Rent Receipt","receipt","/rent-receipt/",["Rent period","Payment method","Amount received"]],
 ["Cleaning Invoice","invoice","/invoice/cleaning/",["Service description","Supplies","Line items"]],
];
const esc=s=>s.replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
export function featuredTemplates(routes,origin){
 const options=[["all","All"],["invoice","Invoice"],["estimate","Estimate"],["quote","Quote"],["receipt","Receipt"]];
 return '<section class="bds-catalog" data-template-catalog aria-labelledby="bds-catalog-title"><div class="bds-catalog-head"><h2 id="bds-catalog-title">Find a template that fits.</h2><p>Pick an industry sample, download a blank Word file, or fill it in online.</p></div><div class="bds-catalog-controls" hidden><label for="bds-catalog-search">Search featured templates<input type="search" id="bds-catalog-search" placeholder="Search, e.g. plumbing or rent"></label><button class="primary" id="bds-catalog-apply" type="button">Search</button><button id="bds-catalog-clear" type="button">Clear</button><div class="bds-catalog-chips" role="group" aria-label="Filter featured templates">'+options.map(([key,name])=>'<button type="button" aria-pressed="'+(key==="all")+'" data-bds-kind="'+key+'">'+name+'</button>').join("")+'<p class="small" role="status">Six featured templates</p></div></div><div class="bds-catalog-grid">'+samples.map(([name,kind,path,fields])=>{
  if(!routes.has(path))throw Error("Missing featured template route: "+path);
  return '<article class="bds-catalog-card" data-bds-template="'+kind+'" data-bds-keywords="'+esc([name,...fields].join(" ").toLowerCase())+'"><div class="bds-card-art" aria-hidden="true"><div class="bds-card-paper"><b>'+esc(name)+'</b>'+fields.map(f=>'<span>'+esc(f)+'</span>').join("")+'</div></div><div class="bds-card-body"><h3><a href="'+path+'">'+esc(name)+'</a></h3><p>Blank DOCX · Online editor</p><div class="bds-card-links"><a class="secondary" download href="'+path+'blank-template.docx" aria-label="Download blank '+esc(name)+' as Word">Download Word</a><a class="primary" href="'+origin+path+'" aria-label="Create '+esc(name)+' online">Create online</a></div></div></article>';
 }).join("")+'</div></section>';
}
