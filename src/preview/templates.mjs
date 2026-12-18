import {templates,templateById,templateRows,blankInvoice,blankSnapshot} from "./core/templates.mjs";
const $=id=>document.getElementById(id),format=document.body.dataset.format;
let selected="classic";
const startInvoice=document.createElement("a");
startInvoice.id="editInvoiceStyle";
startInvoice.className="secondary";
startInvoice.textContent="Create an invoice in this style";
$("templateDescription").after(startInvoice);
const editorPath=location.pathname.startsWith("/workspace/")?"/workspace/invoice-generator/":"/index.html";

function el(tag,t){const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n}
for(const b of $("templateGrid").children)b.onclick=()=>{selected=b.dataset.template;render()};
function render(){startInvoice.href=editorPath+"?design="+encodeURIComponent(selected);const t=templateById(selected),d=templateRows(selected,$("showExample").checked),paper=$("templatePaper");paper.className="template-paper "+t.id;paper.replaceChildren(el("h2","INVOICE"));for(const r of d.rows.slice(1))paper.append(el("p",r.join(": ")));const table=el("table"),h=el("thead"),tr=el("tr");for(const v of d.items[0])tr.append(el("th",v));h.append(tr);table.append(h);const body=el("tbody");for(const row of d.items.slice(1)){const tr=el("tr");for(const v of row)tr.append(el("td",v||" "));body.append(tr)}table.append(body);paper.append(table);const dl=el("dl");for(const [k,v] of d.totals){const row=el("div");row.append(el("dt",k),el("dd",v));dl.append(row)}paper.append(dl,el("p","Notes / terms:"));const notice=el("p",d.notice);notice.className="fictional";paper.append(notice);$("templateName").textContent=t.name;$("templateDescription").textContent=t.description;for(const b of $("templateGrid").children)b.setAttribute("aria-pressed",String(b.dataset.template===selected))}
function save(bytes,type,name){const url=URL.createObjectURL(new Blob([bytes],{type})),a=el("a");a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);$("templateStatus").textContent="Blank file generated locally."}
const choices=format==="all"?["docx","xlsx","pdf","fillable","print"]:["word","google-docs"].includes(format)?["docx"]:["excel","google-sheets"].includes(format)?["xlsx"]:["pdf","fillable","print"];
const names={docx:"Download blank Word",xlsx:"Download blank Excel",pdf:"Download printable PDF",fillable:"Download fillable PDF",print:"Print blank design"};
for(const ext of choices){const b=$("download-"+ext);b.onclick=async()=>{try{if(ext==="print"){$("showExample").checked=false;render();window.print();return}if(ext==="docx"){const {structuredDocx}=await import("./structured-export.mjs");save(structuredDocx(templateRows(selected,false),templateById(selected)),"application/vnd.openxmlformats-officedocument.wordprocessingml.document","invoice-"+selected+".docx");}else if(ext==="xlsx"){const {makeFormulaXlsx}=await import("./exports.mjs");save(makeFormulaXlsx(blankInvoice(),blankSnapshot()),"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet","invoice-template.xlsx");}else {const {makeBlankInvoicePdf}=await import("./pdf.mjs");const paper=$("paperSize").value;save(makeBlankInvoicePdf({paper,interactive:ext==="fillable"}),"application/pdf","invoice-"+(ext==="fillable"?"fillable":"blank")+"-"+paper+".pdf")}}catch(e){$("templateStatus").textContent=e.message}};}
$("showExample").onchange=render;
