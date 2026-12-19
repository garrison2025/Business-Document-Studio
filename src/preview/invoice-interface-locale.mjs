import {translator,isoDate} from "./invoice-export-locale.mjs";
import {loadPrintPaper,selectPrintPaper} from "./v15-print-paper.mjs";

const labels=new Map(`Skip to main content|Saltar al contenido principal
Business Document Studio home|Inicio de Business Document Studio
Main navigation|Navegación principal
Document makers|Generadores
Templates|Plantillas
My documents|Mis documentos
Create document|Crear documento
Studio navigation|Navegación del estudio
Create documents|Crear documentos
Create|Crear
Quick create|Creación rápida
Quick Create|Creación rápida
Invoices|Facturas
Quotes|Cotizaciones
Estimates|Presupuestos
Workspace shortcuts|Accesos del espacio de trabajo
Workspace|Espacio de trabajo
Invoice tracker|Registro de facturas
Receipts & credits|Recibos y créditos
Receipts & credit notes|Recibos y notas de crédito
Receipts|Recibos
Industry documents|Documentos por oficio
Orders & deliveries|Pedidos y entregas
Calculators|Calculadoras
Local workspace|Espacio local
Data stays in this browser.|Los datos permanecen en este navegador.
PRIVATE WORKSPACE|ESPACIO PRIVADO
● On-device only|● En este dispositivo
Tracker|Registro
Toggle color theme|Cambiar tema de color
Theme|Tema
Tools|Herramientas
Workspace tools|Herramientas del espacio de trabajo
Public tool directory|Directorio público de herramientas
Back to this tool|Volver a la información de la herramienta
WORKSPACE /|ESPACIO /
Create an invoice|Crear una factura
Create an estimate|Crear un presupuesto
Create a quote|Crear una cotización
Save draft|Guardar borrador
Download PDF|Descargar PDF
No draft saved.|No hay un borrador guardado.
Related workspace tools|Herramientas relacionadas
Invoice, estimate and quote only. No document is sent or marked paid.|Solo facturas, presupuestos y cotizaciones. No se envía ningún documento ni se marca como pagado.
Document type|Tipo de documento
Invoice|Factura
Quote|Cotización
Document style|Estilo del documento
Preview style|Estilo de vista previa
Classic|Clásico
Modern|Moderno
Minimal|Minimalista
Edit|Editar
Preview|Vista previa
Load example|Cargar ejemplo
Clear example|Quitar ejemplo
Document details|Detalles del documento
Document settings|Ajustes del documento
Business & customer|Emisor y cliente
Your business name|Nombre de tu negocio
Bill / quote to|Cliente
Customer name|Nombre del cliente
Document number|Número de documento
Due date|Fecha de vencimiento
Business logo (optional)|Logotipo del negocio (opcional)
Logo (optional)|Logotipo (opcional)
Remove logo|Quitar logotipo
Line items|Partidas
Choose no discount, a fixed amount, or a percentage per item. Line discounts apply before document discount and tax.|Elige sin descuento, un importe fijo o un porcentaje por partida. Los descuentos de partida se aplican antes del descuento general y del impuesto.
＋ Add item|＋ Añadir partida
Adjustments & notes|Ajustes y notas
Prices include tax|Los precios incluyen impuestos
Notes / scope / terms|Notas, alcance y condiciones
Project details or payment terms|Detalles del proyecto o condiciones de pago
Local document library|Biblioteca local de documentos
Save multiple drafts, reopen, copy or convert. A linked conversion keeps its source and starts with a blank number. No documents are sent.|Guarda varios borradores, vuelve a abrirlos, cópialos o conviértelos. La conversión vinculada conserva el original y empieza sin número. No se envían documentos.
Saved document|Documento guardado
Choose a saved document|Elige un documento guardado
Save in document library|Guardar en la biblioteca
Open selected|Abrir selección
New document|Nuevo documento
Independent copy|Copia independiente
Delete unlinked draft|Eliminar borrador no vinculado
Convert to|Convertir a
Create linked draft|Crear borrador vinculado
Automatically save valid changes to this saved draft (after 2 seconds)|Guardar automáticamente los cambios válidos de este borrador (tras 2 segundos)
Automatic saving is off.|El guardado automático está desactivado.
Version history|Historial de versiones
Choose a previous revision|Elige una revisión anterior
No historical version selected.|No se ha elegido una revisión anterior.
Restore as new revision|Restaurar como nueva revisión
Up to 10 previous revisions, limited to 512 KiB per document. Older versions are discarded when the limit is reached. Automatic saving is optional and applies only to the currently open saved draft; wait for the saved confirmation before leaving.|Hasta 10 revisiones anteriores y 512 KiB por documento. Al alcanzar el límite se descartan las más antiguas. El guardado automático es opcional y solo se aplica al borrador guardado abierto. Espera la confirmación antes de salir.
Backup includes saved Quick Create and industry documents, retained history, tracker invoices and payment events, saved orders and deliveries, saved businesses, customers, services and the saved quick draft. Unsaved editor changes are not included. A successful import retains one pre-import recovery snapshot locally; download it before another import replaces it. Close old-version tabs before migration. Original legacy databases are retained. JSON is not encrypted; store it securely.| La copia incluye documentos guardados, su historial disponible, facturas y pagos del registro, pedidos, entregas, negocios, clientes, servicios y el borrador rápido guardado. No incluye cambios sin guardar. Una importación conserva una copia local del estado anterior; descárgala antes de que otra importación la sustituya. Cierra pestañas antiguas antes de migrar. Las bases anteriores se conservan. El JSON no está cifrado; guárdalo en un lugar seguro.
Export library backup|Exportar copia de la biblioteca
Import library backup|Importar copia de la biblioteca
Keep or clear data on this device|Conservar o borrar datos de este dispositivo
Documents, tracker entries, shortcuts, saved drafts, and recovery snapshots live in this browser profile. Clearing site data can permanently erase them.|Los documentos, registros, accesos, borradores y copias de recuperación quedan en este perfil. Borrar datos del sitio puede eliminarlos permanentemente.
Save any open drafts you want to keep. Select|Guarda primero los borradores que quieras conservar. Selecciona
above and check that the JSON file was saved somewhere private.|y comprueba que el JSON quedó en un lugar privado.
Close every open tab for this workspace. In your browser’s site-data settings, remove data for this exact workspace origin only:|Cierra todas las pestañas del espacio. En los ajustes del navegador, borra exclusivamente los datos de este origen:
. Removing site data for the whole domain or clearing all browser data may erase unrelated sites.|. Borrar todo el dominio o todos los datos del navegador puede eliminar también datos ajenos al espacio.
Reopen this workspace to verify that its saved data is empty. Use the exported JSON only if you intentionally want to restore it.|Vuelve a abrir el espacio para comprobar que no queden datos guardados. Solo usa el JSON si quieres restaurar la copia.
This guide does not delete files or change browser settings.|Esta guía no borra archivos ni cambia los ajustes del navegador.
Download pre-import snapshot|Descargar copia anterior a la importación
Record only a quote actually sent or accepted, declined or expired. Confirmation does not send a quote or record a payment. Issued contents are locked; create an independent copy for revised terms.|Registra solo cotizaciones realmente enviadas, aceptadas, rechazadas o vencidas. Confirmar aquí no envía la cotización ni registra un pago. El contenido emitido se bloquea; crea una copia independiente para cambiar términos.
Quote status action|Cambio de estado de cotización
Actual confirmation date|Fecha real de confirmación
Recorded by / confirming person|Quién lo registró o confirmó
Evidence / reference|Evidencia o referencia
Record quote status|Registrar estado de cotización
Work order & approved changes|Orden de trabajo y cambios aprobados
Optional work record from an accepted quote. Approved additions keep the original quote unchanged. The original discount, shipping and tax method apply to the combined invoice. No reductions, billing after completion or electronic signatures.|Registro opcional a partir de una cotización aceptada. Las adiciones aprobadas conservan la cotización original. La factura combinada conserva su descuento, envío y método de impuestos. No incluye rebajas, facturación posterior al cierre ni firmas electrónicas.
Work / change number|Número de trabajo o cambio
Assigned to|Responsable
Work / change scope|Alcance del trabajo o cambio
Additional item|Partida adicional
Actual date|Fecha real
Confirmed by|Confirmado por
Create confirmed work order|Crear orden de trabajo confirmada
Record approved change|Registrar cambio aprobado
Confirm completion|Confirmar finalización
Create linked invoice draft|Crear borrador de factura vinculado
Work order Word|Orden de trabajo en Word
Approved change|Cambio aprobado
Change order Word|Cambio en Word
Draft a linked note correction|Preparar corrección vinculada de una nota
For review only. The issued invoice, its exports, payments, credits and balance stay unchanged. Download this unencrypted file separately before leaving. It is not saved in your workspace backup.|Solo para revisión. No modifica la factura emitida, sus archivos, pagos, créditos ni saldo. Descarga aparte el archivo sin cifrar antes de salir. No se incluye en la copia del espacio.
Proposed replacement note|Nota de sustitución propuesta
Download note draft (JSON)|Descargar borrador de nota (JSON)
Review a saved note draft|Revisar un borrador de nota guardado
Saved business details & services|Datos y servicios guardados
Optional local shortcuts. Choose an entry to reuse it; nothing is saved automatically.|Atajos locales opcionales. Elige una entrada para reutilizarla. No se guarda de forma automática.
Saved business|Negocio guardado
Choose a business|Elige un negocio
Saved customer|Cliente guardado
Choose a customer|Elige un cliente
Save current business|Guardar este negocio
Use selected|Usar selección
Remove selected|Eliminar selección
Save current customer|Guardar este cliente
Saved service (current currency)|Servicio guardado (moneda actual)
Choose a service|Elige un servicio
Save first line as service|Guardar la primera partida como servicio
Add selected service|Añadir servicio seleccionado
Live preview|Vista previa
Document canvas|Vista del documento
US Letter · PDF / Print|Carta (EE. UU.) · PDF o impresión
Business logo|Logotipo del negocio
Your business|Tu negocio
EXAMPLE — NOT A REAL TRANSACTION|EJEMPLO: NO ES UNA TRANSACCIÓN REAL
Amount|Importe
Styles apply to preview and print. Word and Excel snapshot exports preserve calculated values. Excel editable recalculates document discounts, tax and shipping within a limited numeric range (up to 4 decimal places for quantity and price; subtotal plus shipping up to 9,000,000 minor units, e.g. USD 90,000). Line discounts and other unsupported inputs use Excel snapshot (calculated values only).|Los estilos se aplican a vista previa e impresión. Word y Excel de valores conservan los importes calculados. Excel editable recalcula descuentos generales, impuestos y envío hasta 4 decimales en cantidad y precio, con subtotal más envío de hasta 9,000,000 unidades menores (por ejemplo, USD 90,000). Usa Excel de valores para descuentos de partida u otros datos fuera de estos límites.
Add issued invoice to tracker|Añadir factura emitida al registro
Restore|Restaurar
Delete draft|Eliminar borrador
Excel snapshot|Excel de valores
Editable formulas with allocated discount; numeric range limits apply|Fórmulas editables con descuento repartido; se aplican límites numéricos
Excel editable|Excel editable
Contains this document in Word, Excel snapshot and PDF. Save privately.|Incluye Word, Excel de valores y PDF. Guarda el archivo de forma privada.
Download Word + Excel + PDF ZIP|Descargar ZIP: Word, Excel y PDF
Print / Save PDF|Imprimir o guardar PDF
Addresses, contacts & purchase order (optional)|Direcciones, contactos y orden de compra (opcional)
Saved with this document and its exports. The invoice tracker stores names and payment totals; save the full document in the library to retain these details.|Se guarda con el documento y sus archivos. El registro guarda los nombres y totales de pago. Guarda el documento completo en la biblioteca para conservar estos detalles.
Line discount type|Tipo de descuento de partida
Line discount value|Valor del descuento de partida
None|Ninguno
Percent|Porcentaje
Remove line item|Eliminar partida
Choose an entry|Elige una entrada
Enter both parties, a document number and every line description.|Indica el emisor, el cliente, el número y la descripción de cada partida.
Check amounts and dates.|Comprueba importes y fechas.
Due date / validity cannot precede issue date.|El vencimiento no puede ser anterior a la fecha de emisión.
File generated locally. Check your downloads.|Archivo generado en el dispositivo. Revisa tus descargas.
Draft saved.|Borrador guardado.
Draft restored.|Borrador restaurado.
Saved document opened.|Documento guardado abierto.
Document saved on this device.|Documento guardado en este dispositivo.
No saved document open|No hay documento guardado abierto
Unnumbered|Sin número
No customer|Sin cliente
Draft|Borrador
Issued|Emitido
Read-only|Solo lectura
Unsaved changes|Cambios sin guardar
Automatic saving is off for issued documents.|El guardado automático está desactivado en los documentos emitidos.
New unsaved document.|Documento nuevo sin guardar.
Local library updated.|Biblioteca local actualizada.
Saved service added.|Servicio guardado añadido.
Save or reopen the document first.|Guarda o vuelve a abrir el documento primero.
Choose a saved document.|Elige un documento guardado.
Enter a document number.|Indica un número de documento.
Replace the current form with the saved draft?|¿Sustituir el formulario por el borrador guardado?
Delete this unlinked saved draft?|¿Eliminar este borrador guardado sin vínculo?
Confirm that this invoice has actually been issued. This stores a local tracker record; it does not send the invoice.|Confirma que la factura ya fue emitida. Se guarda un registro local; la factura no se envía.
Issued invoice added to tracker.|Factura emitida añadida al registro.
Logo added on this device.|Logotipo añadido en este dispositivo.
Logo removed.|Logotipo eliminado.
Saved company logo applied.|Logotipo guardado aplicado.
Line discounts: use Excel snapshot. Editable formulas do not support this mode.|Usa Excel de valores: las fórmulas editables no admiten descuentos de partida.
Editable formulas with allocated document discount; numeric range limits apply.|Fórmulas editables con descuento general repartido; se aplican límites numéricos.`.split("\n").map(line=>{const breakAt=line.indexOf("|");return [line.slice(0,breakAt),line.slice(breakAt+1).trim()]}));

const presets=new Map([
 ["limpieza-residencial","Lavado de ventanas interiores"],
 ["servicios-creativos","Edición de fotografías"]
]);
export function invoiceRoute(location,secure=true){
 const q=new URLSearchParams(location.search);
 if(!secure||location.pathname!=="/workspace/invoice-generator/"||q.getAll("lang").length!==1||q.get("lang")!=="es-US")return null;
 return Object.freeze({starter:q.getAll("template").length===1?(presets.get(q.get("template"))??""):""});
}
export function mountInvoiceInterface(route){
 let ui="es-US",outputLocale="es-US",paper="letter",savedId=null,render=()=>{};
 const preferenceKey=id=>/^[a-zA-Z0-9_-]{1,100}$/.test(id||"")?"bds:presentation:invoice-file-language:1:"+id:null;
 const remember=id=>{const k=preferenceKey(id);if(k)try{localStorage.setItem(k,outputLocale)}catch{}};
 const forget=id=>{const k=preferenceKey(id);if(k)try{localStorage.removeItem(k)}catch{}};
 const useDocument=id=>{
  if(savedId===id)return;
  savedId=id;
  const k=preferenceKey(id);
  outputLocale="es-US";
  if(k){try{outputLocale=localStorage.getItem(k)==="es-US"?"es-US":"en-US"}catch{outputLocale="en-US"}}
  filePick.value=outputLocale; updatePaper();
 };
 const refs=[],main=document.getElementById("main-content"), html=document.documentElement;
 const translate=text=>{
  if(ui!=="es-US")return text;
  const fixed=labels.get(text)??translator(ui)(text);
  if(fixed!==text)return fixed;
  // Only the editor's fixed decimal hints; the field labels come from its own definition.
  const m=/^(Line )?(?:(\d+): )?([a-zA-Z ]+) — (enter a non-negative number with up to 6 decimal places\.|enter a percentage from 0 to 100\.)$/.exec(text);
  if(m){const field={quantity:"cantidad","unit price":"precio unitario","tax rate":"impuesto","discount amount":"importe del descuento","discount percentage":"porcentaje de descuento","Document discount":"Descuento de factura",Shipping:"Envío","Shipping tax rate":"Impuesto de envío"}[m[3]];if(field)return (m[1]?"Partida "+m[2]+": ":"")+field+" — "+(m[4].startsWith("enter a percentage")?"indica un porcentaje de 0 a 100.":"indica un número no negativo de hasta 6 decimales.");}
  return text;
 };
 const outputText=text=>translator(outputLocale)(text);
 // Collect only frozen markup before any draft load. No observation of the editor,
 // persisted names, line descriptions, status from storage or entered text.
 const walker=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT,{acceptNode:node=>node.parentElement?.closest("script,style")?NodeFilter.FILTER_REJECT:NodeFilter.FILTER_ACCEPT});
 for(let node=walker.nextNode();node;node=walker.nextNode()){
  const key=node.nodeValue.trim();
  if(key&&(labels.has(key)||translator("es-US")(key)!==key)){
   const original=node.nodeValue;
   refs.push(es=>{if(node.isConnected)node.nodeValue=es?original.replace(key,()=>translate(key)):original});
  }
 }
 for(const el of document.querySelectorAll("[aria-label],[title],[placeholder],[alt]"))for(const attr of ["aria-label","title","placeholder","alt"]){
  const key=el.getAttribute(attr);
  if(key&&(labels.has(key)||translator("es-US")(key)!==key))refs.push(es=>{if(el.isConnected)el.setAttribute(attr,es?translate(key):key)});
 }
 const pv=document.getElementById("paper"),previewNotice=document.querySelector(".previewhead span");
 const fixedPaper=[...pv.querySelectorAll("th,.paperhead p:not(#pvDate),#pvExample")].map(el=>[el,el.textContent]);
 const updatePaper=()=>{
  for(const [el,key] of fixedPaper)el.textContent=outputText(key);
  if(outputLocale==="es-US"){
   const party=pv.querySelector(".paperhead p:not(#pvDate)");if(party)party.textContent="Cliente";
   document.getElementById("pvExample").textContent="EJEMPLO: NO ES UNA TRANSACCIÓN REAL";
  }
  pv.lang=outputLocale;
  if(previewNotice)previewNotice.textContent=paper==="a4"?"A4 · "+(ui==="es-US"?"PDF o impresión":"PDF / Print"):translate("US Letter · PDF / Print");
 };
 const controls=document.createElement("section");controls.className="toolbar locale-controls";
 function select(id,items,changed){
  const label=document.createElement("label"),caption=document.createElement("span"),el=document.createElement("select");el.id=id;
  el.append(...items.map(([value,text])=>new Option(text,value)));label.append(caption,el);controls.append(label);el.addEventListener("change",()=>changed(el.value));return [caption,el];
 }
 const [uiText,uiPick]=select("invoiceUiLocale",[["es-US","Español"],["en-US","English"]],value=>{ui=value;sync();});
 const [fileText,filePick]=select("invoiceOutputLocale",[["es-US","Español"],["en-US","English"]],value=>{outputLocale=value;remember(savedId);sync();});
 const [paperText,paperPick]=select("invoiceOutputPaper",[["letter","Carta / US Letter"],["a4","A4"]],value=>{paper=value;selectPrintPaper(value);updatePaper();});
 const note=document.createElement("p");note.className="tiny";controls.append(note);
 document.getElementById("desk-kind-title").closest(".heading,.desk-intro,section")?.after(controls);
 if(!controls.isConnected)main.prepend(controls);
 function sync(){
  const es=ui==="es-US";html.lang=ui;html.dataset.invoiceInterfaceLocale=ui;
  document.title=es?"Crear una factura | Business Document Studio":"Create an invoice | Business Document Studio";
  refs.forEach(apply=>apply(es));
  controls.setAttribute("aria-label",es?"Idioma y tamaño de papel":"Languages and paper size");
  uiText.textContent=es?"Idioma del editor":"Editor language";fileText.textContent=es?"Idioma del archivo y la impresión":"File and print language";paperText.textContent=es?"Papel para PDF e impresión":"PDF and print paper";
  note.textContent=es?"El idioma del archivo se recuerda en este navegador para documentos guardados. No se incluye en la copia de seguridad ni cambia los datos de la factura.":"File language is remembered for saved documents in this browser, not in backups. Language changes do not modify invoice data.";
  uiPick.value=ui;filePick.value=outputLocale;paperPick.value=paper;
  updatePaper();render();
 }
 sync();
 const printReady=loadPrintPaper().catch(()=>{paper="letter";paperPick.value=paper;paperPick.disabled=true;updatePaper();});
 return {translate,outputText,fileDate:value=>isoDate(value,outputLocale),settings:()=>({outputLocale,paper}),onSwitch:callback=>{render=callback;},printReady,remember,forget,useDocument,starter:route.starter};
}
