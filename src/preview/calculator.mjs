import {invoiceCalculator,dateCalculator,markupCalculator} from "./core/calculators.mjs";
const $=id=>document.getElementById(id),v=id=>$(id).value,tool=document.body.dataset.tool;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
let result=[];
function showCalculatorError(message,field=""){
 const alert=$("calcError");
 // Input and change can report the same error. Keep one live announcement.
 if(alert.textContent!==message)alert.textContent=message;
 if(tool==="markup-calculator"){markCalculatorFields(["cost","rate","sale"],message?field:"",alert);return;}
 if(tool!=="invoice-due-date-calculator")return;
 const custom=v("terms")==="custom";
 // The date control returns empty or a browser ISO date. With a four-digit date,
 // the shared "Invalid date or terms" error on a custom term is a days-limit error.
 const daysError=custom&&(message==="Enter whole calendar days"||
  message==="Invalid date or terms"&&/^\d{4}-\d{2}-\d{2}$/.test(v("date")));
 markCalculatorFields(["date","days"],message?(daysError?"days":"date"):"",alert);
}
function markCalculatorFields(ids,invalid,alert){
 for(const id of ids){
  const field=$(id),describedBy=field.getAttribute("aria-describedby");
  const refs=(describedBy||"").split(/\s+/).filter(x=>x&&x!==alert.id);
  const marked=field.getAttribute("aria-invalid");
  if(id===invalid){if(marked!=="true")field.setAttribute("aria-invalid","true");refs.push(alert.id);}
  else if(marked!==null)field.removeAttribute("aria-invalid");
  const next=refs.length?refs.join(" "):null;
  if(next!==describedBy){if(next===null)field.removeAttribute("aria-describedby");else field.setAttribute("aria-describedby",next);}
 }
}
function focusQuantity(row){
 const field=row?.querySelector('[data-key="quantity"]');
 if(!field)return;
 field.focus({preventScroll:true});
 const {top,bottom}=field.getBoundingClientRect();
 if(top<0||bottom>innerHeight)field.scrollIntoView({block:"center",inline:"nearest"});
}
function add(){
 const lines=$("calcLines");
 if(lines.children.length>=100)return;
 const row=el("div");row.className="calc-line";
 for(const [label,key,value] of [["Quantity","quantity","1"],["Unit price","price","0"],["Tax %","taxRate","0"]]){
  const l=el("label",label),i=el("input");i.inputMode="decimal";i.maxLength=25;i.dataset.key=key;i.value=value;
  l.append(i);row.append(l);
 }
 const b=el("button","×");b.type="button";b.setAttribute("aria-label","Remove item");
 b.onclick=event=>{
  const keyboard=event.detail===0&&document.activeElement===b;
  const neighbor=keyboard?(row.nextElementSibling||row.previousElementSibling):null;
  row.remove();
  if(!lines.children.length)add();
  render();
  if(keyboard)focusQuantity(neighbor||lines.firstElementChild);
 };
 row.append(b);lines.append(row);return row;
}
function render(){result=[];$("calcResults").replaceChildren();$("calcStatus").textContent="";try{
 if(tool==="invoice-calculator"){const a=invoiceCalculator({currency:v("currency"),lines:[...$("calcLines").children].map(r=>Object.fromEntries([...r.querySelectorAll("input")].map(i=>[i.dataset.key,i.value]))),discount:v("discount"),shipping:v("shipping"),shippingRate:v("shippingRate"),inclusive:$("inclusive").checked,credit:v("credit"),paid:v("paid"),refund:v("refund")});result=[["Subtotal",a.subtotal],["Tax"+($("inclusive").checked?" included":""),a.tax],["Invoice total",a.total],["Balance due",a.due],["Overpayment",a.overpayment]].map(([k,x])=>[k,a.currency+" "+x])}
 else if(tool==="invoice-due-date-calculator"){$("customWrap").hidden=v("terms")!=="custom";const a=dateCalculator({date:v("date"),days:v("terms")==="custom"?v("days"):v("terms")});result=[["Payment due",a.date],["Day of week",a.weekday],["Calendar days",String(a.days)]]}
 else{
 const mode=v("mode"),compare=mode==="sale";
 $("rateWrap").hidden=compare;$("rate").disabled=compare;
 $("saleWrap").hidden=!compare;$("sale").disabled=!compare;
 $("rateLabel").textContent=mode==="markup"?"Markup %":"Target gross margin %";
 const a=markupCalculator({cost:v("cost"),sale:v("sale"),rate:v("rate"),mode,currency:v("currency")});result=[["Cost",a.currency+" "+a.cost],["Selling price",a.currency+" "+a.sale],["Gross profit",a.currency+" "+a.profit],["Actual markup",a.actualMarkup===null?"Not defined":a.actualMarkup+"%"],["Actual gross margin",a.actualMargin===null?"Not defined":a.actualMargin+"%"]]}
 for(const [k,x] of result){const row=el("div");row.append(el("dt",k),el("dd",x));$("calcResults").append(row)}showCalculatorError("");
 }catch(e){showCalculatorError(e.message||"Check your inputs",e.field)}$("copyResult").disabled=!result.length}
function reset(){if(tool==="invoice-calculator"){$("calcLines").replaceChildren();add();for(const id of ["discount","shipping","shippingRate","credit","paid","refund"])$(id).value="0";$("currency").value="USD";$("inclusive").checked=false}else if(tool==="invoice-due-date-calculator"){$("date").value=today();$("terms").value="30";$("days").value="30"}else{$("currency").value="USD";$("cost").value="80";$("mode").value="markup";$("rate").value="25";$("sale").value="100"}render()}
if($("addLine"))$("addLine").onclick=event=>{
 const keyboard=event.detail===0&&document.activeElement===$("addLine"), row=add();
 render();
 if(keyboard)focusQuantity(row);
};for(const event of ["input","change"])$("calcEditor").addEventListener(event,render);$("calcReset").onclick=reset;$("copyResult").onclick=async()=>{
 const current=result;if(!current.length)return;
 let message;
 try{await navigator.clipboard.writeText(current.map(r=>r.join(": ")).join("\n"));message="Results copied."}
 catch{message="Clipboard unavailable. Select the results to copy manually."}
 if(result===current)$("calcStatus").textContent=message;
};reset();

if($("addLine"))$("addLine").disabled=false;
