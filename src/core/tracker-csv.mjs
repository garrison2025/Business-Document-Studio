import {createTrackedInvoice} from "./tracker.mjs";
const csvFields=[["number","Invoice number"],["business","Business"],["customer","Customer"],["currency","Currency"],["total","Total"],["issueDate","Issue date"],["dueDate","Due date"]];
const maxBytes=2*1024*1024,maxRows=1000,maxCols=80;
const normalize=s=>s.normalize("NFKC").trim().toLowerCase();
const invoiceKey=r=>JSON.stringify([normalize(r.business),normalize(r.number)]);
function parseTrackerCsv(raw){
 if(typeof raw!=="string"||new TextEncoder().encode(raw).length>maxBytes)throw Error("CSV exceeds 2 MB.");
 const text=raw.replace(/^\uFEFF/,""),rows=[];
 let row=[],field="",state=0,line=1,first=1;
 function push(){if(row.length>=maxCols)throw Error("Too many columns at line "+line+".");row.push(field);field="";state=0;}
 function end(){push();if(row.some(v=>v!=="")){if(rows.length>=maxRows+1)throw Error("CSV exceeds 1000 data rows.");rows.push({row,line:first});}row=[];first=line+1;}
 for(let i=0;i<text.length;i++){
  const c=text[i];
  if(c==='\0')throw Error("NUL byte at line "+line+".");
  if(state===2){if(c==='"'){if(text[i+1]==='"'){field+='"';i++}else state=3}else{field+=c;if(c==='\n'||c==='\r'&&text[i+1]!=='\n')line++}continue}
  if(c===','){push();continue}
  if(c==='\r'||c==='\n'){end();if(c==='\r'&&text[i+1]==='\n')i++;line++;continue}
  if(state===3||c==='"'&&state===1)throw Error("Invalid CSV quotation at line "+line+".");
  if(c==='"')state=2;else{state=1;field+=c}
 }
 if(state===2)throw Error("Unclosed CSV quotation starting at line "+first+".");
 if(row.length||field||state)end();
 if(!rows.length)throw Error("CSV has no header row.");
 const header=rows.shift().row;if(header.some(v=>!v.trim()))throw Error("Every CSV column must have a nonblank header.");
 return {header,rows};
}
function guessedMapping(header){
 const names=header.map(normalize),result={};
 for(const [key,label] of csvFields){const values=[normalize(key),normalize(label)],matches=names.map((h,i)=>values.includes(h)?i:-1).filter(i=>i>=0);result[key]=matches.length===1?matches[0]:-1}
 return result;
}
function analyzeTrackerCsv(parsed,mapping,existing,asOf){
 const indices=csvFields.map(([key])=>mapping[key]);
 if(indices.some(i=>!Number.isInteger(i)||i<0||i>=parsed.header.length)||new Set(indices).size!==indices.length)throw Error("Choose a distinct column for every required field.");
 const known=new Set(existing.map(invoiceKey)),valid=[],issues=[],header=parsed.header.map(normalize);
 const index=key=>header.indexOf(key),status=index("status"),transactions=header.flatMap((field,i)=>["transaction count","bds transaction count"].includes(field)?[i]:[]);
 const encoding=index("text encoding")>=0?index("text encoding"):index("bds text encoding");
 for(const {row,line} of parsed.rows){
  try{
   if(row.length!==parsed.header.length)throw Error("Column count does not match the header.");
   if(status>=0&&normalize(row[status])!=="issued")throw Error("Only already-issued invoices may be imported.");
   if(transactions.some(i=>row[i].trim()!=="0"))throw Error("This invoice contains transactions. Use JSON backup to preserve them.");
   const tagged=encoding>=0&&row[encoding]==="apostrophe-v1";
   const candidate={kind:"invoice",confirmed:true};
   for(const [[key],i] of csvFields.map((entry,k)=>[entry,indices[k]])){
    let v=row[i]; if(tagged&&["number","business","customer"].includes(key)&&v.startsWith("'"))v=v.slice(1);
    candidate[key]=v.trim();
   }
   candidate.currency=candidate.currency.toUpperCase();
   const checked=createTrackedInvoice(candidate,"csv-"+line,asOf),k=invoiceKey(checked);
   if(known.has(k))throw Error("Duplicate invoice for this business (existing or another CSV row).");
   known.add(k);valid.push(candidate);
  }catch(e){issues.push({line,message:e.message})}
 }
 return {valid,issues};
}
function writeTrackerCsv(invoices){
 const header=csvFields.map(([,v])=>v).concat("Status","Transaction count","Text encoding");
 const protectedText=s=>/^[\p{White_Space}\p{Cf}\p{Cc}]*[=+@\-]|^[\t\r\n']/u.test(s.normalize("NFKC"))?"'"+s:s;
 const quote=s=>'"'+String(s).replaceAll('"','""')+'"';
 return "\uFEFF"+[header.map(quote).join(","),...invoices.map(r=>csvFields.map(([k])=>k==="total"&&/^\d+(?:\.\d+)?$/.test(r[k])?r[k]:quote(["number","business","customer"].includes(k)?protectedText(r[k]):r[k])).concat(quote(r.status),String(r.events.length),quote("apostrophe-v1")).join(","))].join("\r\n")+"\r\n";
}
export {parseTrackerCsv,guessedMapping,analyzeTrackerCsv,writeTrackerCsv,invoiceKey,csvFields,maxBytes};
