import {invoiceCalculator,dateCalculator,markupCalculator} from "./core/calculators.mjs";
const $=id=>document.getElementById(id),v=id=>$(id).value,tool=document.body.dataset.tool;
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-")};
function el(tag,text){const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n}
let result=[];
function add(){if($("calcLines").children.length>=100)return;const row=el("div");row.className="calc-line";for(const [label,key,value] of [["Quantity","quantity","1"],["Unit price","price","0"],["Tax %","taxRate","0"]]){const l=el("label",label),i=el("input");i.inputMode="decimal";i.maxLength=25;i.dataset.key=key;i.value=value;l.append(i);row.append(l)}const b=el("button","×");b.type="button";b.setAttribute("aria-label","Remove item");b.onclick=()=>{row.remove();if(!$("calcLines").children.length)add();render()};row.append(b);$("calcLines").append(row)}
function render(){result=[];$("calcResults").replaceChildren();$("calcStatus").textContent="";try{
 if(tool==="invoice-calculator"){const a=invoiceCalculator({currency:v("currency"),lines:[...$("calcLines").children].map(r=>Object.fromEntries([...r.querySelectorAll("input")].map(i=>[i.dataset.key,i.value]))),discount:v("discount"),shipping:v("shipping"),shippingRate:v("shippingRate"),inclusive:$("inclusive").checked,credit:v("credit"),paid:v("paid"),refund:v("refund")});result=[["Subtotal",a.subtotal],["Tax"+($("inclusive").checked?" included":""),a.tax],["Invoice total",a.total],["Balance due",a.due],["Overpayment",a.overpayment]].map(([k,x])=>[k,a.currency+" "+x])}
 else if(tool==="invoice-due-date-calculator"){$("customWrap").hidden=v("terms")!=="custom";const a=dateCalculator({date:v("date"),days:v("terms")==="custom"?v("days"):v("terms")});result=[["Payment due",a.date],["Day of week",a.weekday],["Calendar days",String(a.days)]]}
 else{const mode=v("mode"),known=mode==="known-price";$("rateWrap").hidden=known;$("knownPriceWrap").hidden=!known;$("rateLabel").textContent=mode==="markup"?"Markup %":"Target gross margin %";const a=markupCalculator({cost:v("cost"),rate:v("rate"),price:v("knownPrice"),mode,currency:v("currency")});result=[["Cost",a.currency+" "+a.cost],["Selling price",a.currency+" "+a.sale],["Gross profit",a.currency+" "+a.profit],["Actual markup",a.actualMarkup===null?"Not defined":a.actualMarkup+"%"],["Actual gross margin",a.actualMargin===null?"Not defined":a.actualMargin+"%"]]}
 for(const [k,x] of result){const row=el("div");row.append(el("dt",k),el("dd",x));$("calcResults").append(row)}$("calcError").textContent="";
 }catch(e){$("calcError").textContent=e.message||"Check your inputs"}$("copyResult").disabled=!result.length}
function reset(){if(tool==="invoice-calculator"){$("calcLines").replaceChildren();add();for(const id of ["discount","shipping","shippingRate","credit","paid","refund"])$(id).value="0";$("currency").value="USD";$("inclusive").checked=false}else if(tool==="invoice-due-date-calculator"){$("date").value=today();$("terms").value="30";$("days").value="30"}else{$("currency").value="USD";$("cost").value="80";$("mode").value="markup";$("rate").value="25";$("knownPrice").value="100"}render()}
if($("addLine"))$("addLine").onclick=()=>{add();render()};for(const event of ["input","change"])$("calcEditor").addEventListener(event,render);$("calcReset").onclick=reset;$("copyResult").onclick=async()=>{try{await navigator.clipboard.writeText(result.map(r=>r.join(": ")).join("\n"));$("calcStatus").textContent="Results copied."}catch{$("calcStatus").textContent="Clipboard unavailable. Select the results to copy manually."}};reset();

if($("addLine"))$("addLine").disabled=false;
if($("knownPrice"))$("knownPrice").addEventListener("focus",()=>requestAnimationFrame(()=>{
 const field=$("knownPrice");if(document.activeElement!==field)return;
 const {top,bottom}=field.getBoundingClientRect();
 if(top<0||bottom>innerHeight)field.scrollIntoView({block:"center",inline:"nearest"});
}));
