import {fresh,line,example,rows,calculate,metadata,packages,freightTerms} from './model.mjs';
import * as lib from './store.mjs';
import {docx,xlsx,pdf} from './files.mjs';
const $=s=>document.getElementById(s),el=t=>document.createElement(t), txt=(t,s)=>Object.assign(el(t),{textContent:s});
let d=fresh(),active=null,saved=JSON.stringify(d);const op={pdf,docx,xlsx};
function button(parent,title,fn){const b=txt('button',title);b.onclick=fn;parent.append(b);return b;}
function field(parent,name,v,save,choices,id,type){const l=txt('label',name),input=el(choices?'select':'input');if(id)input.id=id;if(type)input.type=type;if(choices)for(const item of choices){const [val,label]=Array.isArray(item)?item:[item,item];input.append(Object.assign(el('option'),{value:val,textContent:label}));}
 input.value=v;input.oninput=()=>{save(input.value);preview()};l.append(input);parent.append(l);return input;}
function draw(){const g=$('fields');g.replaceChildren();$('mode').value=d.mode;
 for(const [k,label] of Object.entries(metadata)){if(d.mode==='short'&&['otherReference','dispatch','receipt','notes'].includes(k)&&!d[k])continue;field(g,label,d[k],v=>d[k]=v,k==='freight'?freightTerms:null,k,['date','dispatch','receipt'].includes(k)?'date':undefined);}
 const pane=$('lines');pane.replaceChildren();for(const [i,s] of d.cargoLines.entries()){const card=el('div');card.className='card';card.append(txt('h3','Cargo line '+(i+1)));const grid=el('div');grid.className='grid';card.append(grid);
 for(const [k,name,options] of [['description','Cargo description'],['count','Package count'],['pack','Packaging',packages],['basis','Weight basis',[['each','Each package'],['line','Whole line']]],['weight','Weight entered'],['unit','Weight unit',['lb','kg']],['detail','Dimensions / reference']]){if(k==='detail'&&d.mode==='short'&&!s.detail)continue;field(grid,name,s[k],v=>s[k]=v,options,k+i);}
 const b=button(card,'Remove line '+(i+1),()=>{d.cargoLines.splice(i,1);draw();$('add').focus()});b.disabled=d.cargoLines.length===1;pane.append(card);}preview();}
function preview(){const p=$('report');try{const a=rows(d);p.textContent=[...a.rows.map(x=>x.join(': ')),...a.items.map(x=>x.join(' · ')),...a.totals.map(x=>x.join(': ')),a.notes,a.notice].filter(Boolean).join('\n');$('status').textContent='Ready for download.';for(const b of $('filled').children)b.disabled=false;}catch(e){p.textContent='Preview will appear after required shipment details are complete.';$('status').textContent=e.message;for(const b of $('filled').children)b.disabled=true;}}
function save(k,blank){try{const bytes=op[k](d,blank);const url=URL.createObjectURL(new Blob([bytes],{type:{pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}[k]}));const a=Object.assign(el('a'),{href:url,download:'BDS-road-shipment'+(blank?'-blank':d.example?'-example':'')+'.'+k});a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}catch(e){$('status').textContent=e.message;}}
for(const k of Object.keys(op)){button($('filled'),k.toUpperCase(),()=>save(k,false));button($('blank'),'Blank '+k.toUpperCase(),()=>save(k,true));}button($('filled'),'Print / Save PDF',()=>{calculate(d);window.print()});
$('sample').onclick=()=>{if(d!==undefined&&JSON.stringify(d)!==JSON.stringify(fresh())&&!confirm('Replace the current unsaved shipment with fictional practice data?'))return;d=example();active=null;refresh();draw()};$('add').onclick=()=>{if(d.cargoLines.length>=200)return;d.cargoLines.push(line());draw();$('description'+(d.cargoLines.length-1)).focus()};$('mode').onchange=e=>{d.mode=e.target.value;draw()};draw();
function choice(e,label,value){e.append(Object.assign(el('option'),{textContent:label,value}));}
const dirty=()=>JSON.stringify(d)!==saved;
async function refresh(){const all=await lib.list();const sel=$('drafts');sel.replaceChildren();choice(sel,'Choose a draft','');for(const r of all){const v=r.revisions.at(-1);choice(sel,(v.reference||'Unnumbered shipment')+' · r'+v.revision,r.id);}if(active)sel.value=active.id;const rev=$('revisions');rev.replaceChildren();const a=all.find(r=>r.id===active?.id);if(a)for(const item of a.revisions)choice(rev,'Revision '+item.revision,String(item.revision));if(active)rev.value=String(active.revision);$('duplicate').disabled=!active;$('restore').disabled=!active;}
async function choose(a){const r=await lib.read(a.id);d=structuredClone(r.revisions.at(-1));active={id:r.id,revision:d.revision};saved=JSON.stringify(d);draw();await refresh();}
function handle(id,fn){$(id).onclick=async()=>{try{await fn();}catch(e){$('storageStatus').textContent=e.message;}};}
handle('saveDraft',async()=>{const slot=await lib.save(d,active);await choose(slot);$('storageStatus').textContent='Saved revision '+slot.revision+' on this device.';});
handle('openDraft',async()=>{const id=$('drafts').value;if(!id)throw Error('Choose a saved draft first.');if(dirty()&&!confirm('Discard unsaved changes and reopen the selected saved draft?'))return;await choose({id});$('storageStatus').textContent='Opened saved draft.';});
handle('duplicate',async()=>{if(dirty()&&!confirm('Copy the saved version and discard unsaved changes?'))return;await choose(await lib.duplicate(active));$('storageStatus').textContent='New draft created. Supply its own BOL reference.';});
handle('restore',async()=>{if(!confirm('Restore this saved revision as a new version? Unsaved edits will be lost.'))return;await choose(await lib.restore(active,Number($('revisions').value)));$('storageStatus').textContent='Restored. Earlier saved versions remain unchanged.';});
handle('backup',async()=>{const text=await lib.backup(),url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=Object.assign(el('a'),{href:url,download:'BDS-P84-local-backup.json'});a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);$('storageStatus').textContent='Backup prepared. Keep it somewhere private.';});

refresh().catch(e=>{$('storageStatus').textContent=e.message;});
const importInput=$('importBackup'),importPanel=$('backupReview'),approveImport=$('confirmBackupImport'),cancelImport=$('cancelBackupImport'),importStatus=$('storageStatus');
let reviewedBackup=null,selectionId=0,restoringBackup=false;
function discardBackupReview(){
 selectionId++;
 if(reviewedBackup)lib.cancelBackupImport(reviewedBackup);
 reviewedBackup=null;importPanel.hidden=true;approveImport.disabled=true;
}
importInput.onchange=async e=>{
 if(restoringBackup)return;
 const file=e.target.files[0];
 discardBackupReview();
 const selected=selectionId;importInput.value='';
 if(!file)return;
 try{
  if(file.size>lib.LIMIT)throw Error('Backup exceeds 12 MiB. Nothing was restored.');
  const raw=await file.text();
  if(selected!==selectionId)return;
  const review=await lib.previewBackupImport(raw);
  if(selected!==selectionId){lib.cancelBackupImport(review);return;}
  reviewedBackup=review;
  $('backupReviewSummary').textContent='Shipment drafts to add: '+review.added+'. Identical drafts skipped: '+review.unchanged+'. This does not restore your invoice workspace.';
  importPanel.hidden=false;approveImport.disabled=false;
  importStatus.textContent='Review ready. Nothing has been restored.';
  approveImport.focus();
 }catch(e){if(selected===selectionId)importStatus.textContent=e.message;}
};
cancelImport.onclick=()=>{if(restoringBackup)return;discardBackupReview();importStatus.textContent='Restore cancelled. No library changes.';importInput.focus();};
approveImport.onclick=async()=>{
 if(restoringBackup||!reviewedBackup)return;
 const review=reviewedBackup;reviewedBackup=null;restoringBackup=true;
 importInput.disabled=true;approveImport.disabled=true;cancelImport.disabled=true;
 try{
  const {added,unchanged}=await lib.confirmBackupImport(review);
  await refresh();
  importStatus.textContent='Restored '+added+' shipment drafts; identical drafts skipped: '+unchanged+'.';
 }catch(e){importStatus.textContent=e.message;}
 finally{discardBackupReview();restoringBackup=false;importInput.disabled=false;cancelImport.disabled=false;importInput.focus();}
};
