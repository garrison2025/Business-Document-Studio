import {writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {industryRoutes} from '../src/core/industry-config.mjs';
import {priorityDocument} from '../src/config/priority-content.mjs';
import {specialistExample} from '../src/config/intent-content.mjs';
const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;');
function sheet(doc,filled){
 const red='#960e17',ink='#22201f';
 let y=62,art='';
 function line(x,top,w){art+='<path stroke="#c9c0b5" d="M'+x+' '+top+'h'+w+'"/>'}
 function label(x,top,s,size=16,color=ink,bold=false){
  art+='<text x="'+x+'" y="'+top+'" fill="'+color+'" font-weight="'+(bold?700:400)+'" font-size="'+size+'">'+escape(s)+'</text>';
 }
 function lines(value,width){
  const n=Math.max(1,Math.floor((width-16)/10));
  return String(value).split('\n').flatMap(t=>t.match(new RegExp('.{1,'+n+'}(?:\\\\s+|$)|.{1,'+n+'}','g'))||['']);
 }
 function row(values,widths,heading=false){
  const cells=values.map((v,i)=>lines(v,widths[i]));
  let x=42;
  cells.forEach((a,i)=>{a.forEach((s,j)=>label(x,y+j*21,s,16,heading||(!i&&values.length===2)?red:ink,heading));x+=widths[i]});
  y+=Math.max(...cells.map(a=>a.length))*21+16;line(42,y-24,816);
 }
 label(42,y,filled?'WORKED EXAMPLE  /  FICTIONAL DATA':'BLANK FORM  /  FIELD GUIDE',16,red,true);
 y+=54;label(42,y,doc.rows[0][1],30,ink,true);y+=20;line(42,y,816);y+=36;
 for(const r of doc.rows.slice(1))row(r,[290,526]);
 y+=25;
 doc.items.forEach((r,i)=>row(r,[276,...Array(r.length-1).fill(540/(r.length-1))],i===0));
 y+=20;
 for(const r of doc.totals)row(r,[500,316],r[0]==='Total');
 for(const t of [doc.notes,doc.notice].filter(Boolean))for(const s of lines(t,816)){label(42,y,s,15);y+=21}
 return '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="'+(y+35)+'" viewBox="0 0 900 '+(y+35)+'" font-family="monospace"><rect width="100%" height="100%" fill="white"/>'+art+'</svg>';
}
export async function illustrate(stage){
 for(const {path} of industryRoutes){
  const file=join(stage,path,'index.html'),html=await readFile(file,'utf8');
  const cards=[];
  const label=priorityDocument(path,true).rows[0][1];
  for(const filled of [false,true]){
   const doc=filled&&['/estimate/cleaning/','/invoice/rental/'].includes(path)?specialistExample(path):priorityDocument(path,filled);
   const slug=path.split('/').filter(Boolean).reverse().join('-');
   const name=slug+(filled?'-example':'-blank')+'.svg';
   const image=sheet(doc,filled);
   const height=image.match(/height="(\d+)"/)[1];
   await writeFile(join(stage,path,name),image);
   const title=filled?'Worked example':'Blank form';
   cards.push('<a href="'+path+name+'"><img width="900" height="'+height+'" loading="lazy" src="'+path+name+'" alt="'+escape(doc.rows[0][1])+' — '+title+'"><span>'+title+' ↗</span></a>');
  }
  const marker=path==='/invoice/rental/'?'<section class="group specialist-example"':'<section class="priority"';
  if(!html.includes(marker))throw Error(path+' missing sample');
  const panel='<section class="sheet-pair" id="form-previews"><h2>'+escape(label)+' sample and blank form</h2><p><a href="#blank-word">Editable Word template</a> · <a href="/workspace'+path+'">Open editor</a></p><div>'+cards.join('')+'</div></section>';
  await writeFile(file,html.replace(marker,()=>panel+marker));
 }
}
