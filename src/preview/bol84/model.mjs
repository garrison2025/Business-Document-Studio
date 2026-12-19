export const packages=['carton','pallet','crate','drum','bag','bundle','piece'];
export const metadata={reference:'Your BOL reference',date:'Preparation date',shipper:'Shipper',consignee:'Consignee',carrier:'Carrier as entered',origin:'Pickup location',destination:'Destination',freight:'Freight agreement',otherReference:'Related reference',dispatch:'Planned dispatch',receipt:'Planned receiving',notes:'Handling instructions'};
export const freightTerms=['not specified','prepaid','collect'];
export function fresh(){return {kind:'bol',revision:1,example:false,mode:'short',...Object.fromEntries(Object.keys(metadata).map(k=>[k,''])),freight:'not specified',cargoLines:[line()]}}
export function line(){return {description:'',pack:'carton',count:'',basis:'each',weight:'',unit:'lb',detail:''}}
export function example(){return {...fresh(),example:true,reference:'SAMPLE-84',date:'2026-12-19',shipper:'Example Mill',consignee:'Example Joinery',carrier:'Example Road Carrier',origin:'Fictional loading dock A',destination:'Fictional receiving dock B',freight:'prepaid',cargoLines:[{...line(),description:'Cabinet brackets',count:'4',weight:'50'},{...line(),description:'Hinge sets',count:'3',weight:'30'}]}}
function fail(m){throw Error(m)}
const text=(v,n=180)=>typeof v==='string'&&v.length<=n&&!/[\x00-\x08\x0a-\x1f\x7f]/.test(v)&&!/[\ud800-\udfff]/u.test(v);
const day=v=>/^\d{4}-\d{2}-\d{2}$/.test(v)&&/^\d{4}/.test(v)&&Number(v.slice(0,4))>=1000&&!Number.isNaN(Date.parse(v+'T00:00:00Z'))&&new Date(v+'T00:00:00Z').toISOString().slice(0,10)===v;
const decimal=v=>String(v/1000n)+(v%1000n?'.'+String(v%1000n).padStart(3,'0').replace(/0+$/,''):'');
export function calculate(d){
 if(d?.kind!=='bol'||!['short','detailed'].includes(d.mode)||!Number.isSafeInteger(d.revision)||d.revision<1)fail('Invalid transport document.');
 for(const k of Object.keys(metadata)){if(!text(d[k],k==='notes'?900:180))fail('Invalid '+metadata[k]);if(['reference','date','shipper','consignee','carrier','origin','destination'].includes(k)&&!d[k].trim())fail('Enter '+metadata[k]+'.');}
 for(const k of ['date','dispatch','receipt'])if(d[k]&&!day(d[k]))fail('Invalid '+metadata[k]+'.');
 if(!freightTerms.includes(d.freight))fail('Unknown freight agreement.');
 if(!Array.isArray(d.cargoLines)||!d.cargoLines.length||d.cargoLines.length>200)fail('Enter 1–200 cargo lines.');
 const counts=new Map(),weights=new Map(),lines=d.cargoLines.map((l,i)=>{
 const err=m=>fail('Cargo line '+(i+1)+': '+m);if(!l||!text(l.description,400)||!l.description.trim()||!text(l.detail))err('enter a description or shorten the text.');
 if(!packages.includes(l.pack)||!['lb','kg'].includes(l.unit)||!['each','line'].includes(l.basis))err('unknown packaging, weight unit or basis.');
 if(typeof l.count!=='string'||!/^[1-9]\d{0,4}$/.test(l.count))err('enter a whole count between 1 and 99,999.');
 if(typeof l.weight!=='string'||!/^(?:0|[1-9]\d{0,4})(?:\.\d{1,3})?$/.test(l.weight))err('enter a positive weight below 100,000, with up to three decimal places.');
 const [w,f='']=l.weight.split('.'),raw=BigInt(w)*1000n+BigInt(f.padEnd(3,'0'));if(raw<=0n)err('weight must exceed zero.');
 const subtotal=l.basis==='each'?raw*BigInt(l.count):raw;
 counts.set(l.pack,(counts.get(l.pack)||0)+Number(l.count));weights.set(l.unit,(weights.get(l.unit)||0n)+subtotal);if(weights.get(l.unit)>999999999999999n)err('combined weight exceeds the exact workbook range.');
 return {...l,total:decimal(subtotal)};
 });return {lines,counts:Object.fromEntries(counts),weights:Object.fromEntries([...weights].map(([k,v])=>[k,decimal(v)]))};
}
export function rows(d,blank=false){const a=blank?{counts:{},weights:{},lines:[line(),line(),line()]}:calculate(d);
 return {rows:[['Document','STRAIGHT BILL OF LADING'],['Status',blank?'Blank worksheet':d.example?'Fictional training example':'Prepared by user; not carrier-issued'],...Object.entries(metadata).filter(([k])=>k!=='notes'&&(blank||d[k])).map(([k,v])=>[v,blank?'':d[k]])],items:[['Cargo / reference','Packages','Weight entry','Line weight'],...a.lines.map(l=>blank?['','','','']:[l.description+(l.detail?' / '+l.detail:''),l.count+' '+l.pack,l.weight+' '+l.unit+' ('+(l.basis==='each'?'each':'whole line')+')',l.total+' '+l.unit])],totals:[...Object.entries(a.counts).map(([k,v])=>['Package count ('+k+')',String(v)]),...Object.entries(a.weights).map(([k,v])=>['Shipment weight ('+k+')',v+' '+k])],notes:blank?'':d.notes,notice:'Freight agreement only; no receipt of payment, signature, or carrier acceptance is recorded.'};}
