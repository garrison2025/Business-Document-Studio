import {makeDocx,makeXlsx,zip} from "./exports.mjs";
import {makePdf} from "./pdf.mjs";
function makeDocumentZip(document,snapshot,{logoPixels=null,outputLocale="en-US",paper="letter"}={}){
 if(document.example)throw Error("Example data cannot be exported.");
 const files={
  "document.docx":makeDocx(document,snapshot,{outputLocale}),
  "document.xlsx":makeXlsx(document,snapshot,{outputLocale}),
  "document.pdf":makePdf(document,snapshot,{logoPixels,outputLocale,paper})
 };
 if(Object.values(files).reduce((n,b)=>n+b.byteLength,0)>20*1024*1024)throw Error("ZIP would exceed 20 MB. Download the formats individually.");
 // Static relative entry names; user input and private fields never enter archive paths.
 return zip(files);
}
export {makeDocumentZip};
