import {choose,locale,labels} from './receipt.mjs';
import {linkedView,snapshot} from './link-core.mjs';
import {choices,confirmSelection,saveBookmark,reopenBookmark,readBookmarks,key} from './link-source.mjs';
import {pdfView,docxView,xlsxView} from './files.mjs';
const $=id=>document.getElementById(id), ui=()=>locale($('ui').value),output=()=>locale($('file').value);
const msg={
 linkTitle:['Receipt from an existing payment','Recibo de un pago ya registrado'],linkHelp:['Choose an invoice and one confirmed payment in this local workspace. The tracker stays unchanged. A saved shortcut remembers the reference on this device, not a new receipt transaction, and is not included in backups. For refunds and adjustments, use the tracker; this view will not print affected payments.','Elige una factura y un pago confirmado de este espacio local. El registro no cambia. Si guardas un acceso, queda en este dispositivo, no crea otro pago ni se incluye en las copias. Para reembolsos y ajustes, usa el registro; aquí se bloquea la impresión del pago afectado.'],loadPayments:['Find existing payments locally','Buscar pagos ya registrados'],findInvoice:['Issued invoice','Factura emitida'],findPayment:['Confirmed payment','Pago confirmado'],selectPayment:['Use this confirmed payment','Usar este pago confirmado'],saveLink:['Save local shortcut','Guardar acceso local'],bookmarkLabel:['Saved shortcuts','Accesos guardados'],openLink:['Reopen shortcut','Volver a abrir acceso'],linkPrint:['Print linked receipt','Imprimir recibo vinculado'],none:['No selection','Sin selección'],pick:['Choose a saved invoice and a confirmed payment.','Elige una factura guardada y un pago confirmado.'],noChoices:['No eligible payments in this device’s tracker.','No hay pagos válidos en el registro de este dispositivo.'],ready:['Source checked. No payment was added.','Origen comprobado. No se añadió ningún pago.'],saved:['Shortcut saved. No receipt transaction or payment added.','Acceso guardado. No se añadió ningún pago ni transacción.'],STALE_LINK:['The source changed. Nothing was saved or downloaded. Refresh the list and choose the current payment again.','Cambió el origen. No se guardó ni descargó nada. Actualiza la lista y vuelve a elegir el pago.'],VOID_LINK:['This invoice is no longer active. Nothing was saved or downloaded.','Esta factura ya no está activa. No se guardó ni descargó nada.'],MISSING_LINK:['The selected invoice or confirmed payment is missing. Nothing was saved or downloaded.','Falta la factura o el pago confirmado. No se guardó ni descargó nada.'],REVERSED_LINK:['This payment has a refund in the tracker. Use the tracker to review it. Nothing was saved or downloaded.','El pago tiene un reembolso en el registro. Revísalo allí. No se guardó ni descargó nada.'],NO_TRACKER:['No existing invoice tracker data is available on this device.','No hay un registro de facturas existente en este dispositivo.'],BOOKMARK_LIMIT:['Local shortcut limit reached.','Se alcanzó el límite de accesos guardados.'],EXCEPTION:['The local action failed. Nothing was added to the invoice tracker.','Falló la operación local. No se añadió nada al registro de facturas.']};
const fixed=['linkTitle','linkHelp','loadPayments','findInvoice','findPayment','selectPayment','saveLink','bookmarkLabel','openLink','linkPrint'],
 action=['saveLink','linkPDF','linkDOCX','linkXLSX','linkPrint'],t=k=>choose(ui(),msg[k]||msg.EXCEPTION);
let listed=[],selected=null,busy=false,status='',bookmarks=[],loadToken=0;
function optionList(list,at){const s=$(list),v=s.value;s.replaceChildren(new Option(t('none'),''));for(const [label,id] of at)s.append(new Option(label,id));s.value=[...s.options].some(x=>x.value===v)?v:'';s.disabled=!at.length;}
function bookmarksMenu(){bookmarks=readBookmarks();optionList('linkedSaved',bookmarks.map((a,i)=>[choose(ui(),['Saved payment ','Pago guardado '])+(i+1),key(a)]));$('openLink').disabled=!bookmarks.length||busy;}
function controls(){for(const id of fixed)$(id).textContent=t(id);$('linkStatus').textContent=status?t(status):'';for(const id of action)$(id).disabled=!selected||busy;$('selectPayment').disabled=!$('linkInvoice').value||!$('linkPayment').value||busy;$('loadPayments').disabled=busy;bookmarksMenu();}
function preview(){const area=$('linkedPreview');area.lang=output();area.replaceChildren();area.hidden=!selected;if(selected){
 const overview=linkedView(selected,output()),h=document.createElement('h2');h.textContent=overview.rows[0][1];area.append(h);
 for(const [label,value] of overview.rows.slice(1)){const r=document.createElement('p');r.textContent=label+': '+value;if(label===choose(output(),labels.amount))r.className='total';area.append(r);}
 const note=document.createElement('p');note.textContent=overview.notice;area.append(note);
 }controls();}
function fail(e){selected=null;status=msg[e?.message]?e.message:'EXCEPTION';preview();}
function setPayments(){const invoice=listed.find(x=>x.id===$('linkInvoice').value);optionList('linkPayment',(invoice?.payments||[]).map(x=>[x.date+' · '+x.currency+' '+x.amount+' · '+x.reference,x.paymentId]));controls();}
$('loadPayments').onclick=async()=>{if(busy)return;const n=++loadToken;busy=true;selected=null;preview();try{listed=await choices();if(n!==loadToken)return;optionList('linkInvoice',listed.map(i=>[i.number+' · '+i.from,i.id]));$('linkInvoice').value='';setPayments();status=listed.length?'pick':'noChoices';}catch(e){listed=[];optionList('linkInvoice',[]);setPayments();fail(e);}finally{busy=false;preview();}};
$('linkInvoice').onchange=()=>{$('linkPayment').value='';selected=null;status='pick';setPayments();preview();};
$('linkPayment').onchange=()=>{selected=null;status='pick';preview();};
$('selectPayment').onclick=async()=>{if(busy)return;const option=listed.find(x=>x.id===$('linkInvoice').value)?.payments.find(x=>x.paymentId===$('linkPayment').value);if(!option)return;busy=true;preview();
 try{selected=await confirmSelection(option,snapshot(option));status='ready';}catch(e){fail(e);}finally{busy=false;preview();}};
$('saveLink').onclick=async()=>{if(busy||!selected)return;busy=true;const v=selected,l=output();preview();
 try{const ref=await saveBookmark(v,l);status='saved';bookmarksMenu();$('linkedSaved').value=key(ref);}catch(e){fail(e);}finally{busy=false;preview();}};
$('openLink').onclick=async()=>{if(busy)return;const r=bookmarks.find(x=>key(x)===$('linkedSaved').value);if(!r)return;busy=true;preview();try{selected=await reopenBookmark(r);$('file').value=r.output;$('file').dispatchEvent(new Event('change'));status='ready';}catch(e){fail(e);}finally{busy=false;preview();}};
function download(kind,bytes,l){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([bytes],{type:{pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}[kind]}));a.href=url;a.download=(l==='es-US'?'Recibo-vinculado':'Linked-receipt')+'.'+kind;a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);}
for(const [kind,exporter] of [['pdf',pdfView],['docx',docxView],['xlsx',xlsxView]])$('link'+kind.toUpperCase()).onclick=async()=>{
 if(busy||!selected)return;const s=selected,l=output(),paper=$('paper').value;busy=true;preview();
 try{const bytes=await confirmSelection(s,snapshot(s),v=>exporter(linkedView(v,l),l,paper));download(kind,bytes,l);}
 catch(e){fail(e);}
 finally{busy=false;preview();}
};
$('linkPrint').onclick=async()=>{if(busy||!selected)return;const s=selected;busy=true;preview();try{
 selected=await confirmSelection(s,snapshot(s));preview();document.body.dataset.printView='linked';
 window.print();
 }catch(e){fail(e);}finally{delete document.body.dataset.printView;busy=false;preview();}};
$('ui').addEventListener('change',preview);$('file').addEventListener('change',preview);preview();
