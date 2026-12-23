// P81/P82: keep English/default and Spanish documents on the same current
// arithmetic, precision, style, validation and file-generation paths.
import {label,formulaInstructions} from "../core/document-language.mjs";
import {makeDocx as word,makeXlsx as sheet,makeFormulaXlsx as editable} from "./exports.mjs";
import {makePdf as pdf} from "./pdf.mjs";
export {formulaCompatible} from "./exports.mjs";
function view(d){
 if(d.language!=="es-US")return {};
 return {text:k=>k==="Stable line priority"?"Prioridad original de la partida":k==="Gross minor"?"Importe (unidades menores)":label(d,k),
  instructions:(cap,stable)=>{
   const lines=formulaInstructions(d,cap);
   if(stable)lines[0]="Edite cantidad, precio, impuesto, descuento y envío. En caso de empate se usa la identidad original de cada partida. No ordene, reordene ni inserte filas.";
   return lines;
  }};
}
export const makePdf=(d,s,options={})=>pdf(d,s,{...options,...view(d)});
export const makeDocx=(d,s)=>word(d,s,view(d));
export const makeXlsx=(d,s)=>sheet(d,s,view(d));
export const makeFormulaXlsx=(d,s)=>editable(d,s,view(d));
