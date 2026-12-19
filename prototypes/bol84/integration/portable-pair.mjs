// Lossless handoff container, NOT a unified DB format and NEVER automatically restored.
import {parseDocumentBackup,assertDocumentBackupSize} from '../../../src/core/document-backup.mjs';
import {decode as inspectBol,LIMIT} from '../store.mjs';
const codec=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}),magic=codec.encode('BDS-P84-PAIR-01\n'),header=magic.length+8;
export function inspectLegacy(finance,asOf){const legacy=parseDocumentBackup(finance,asOf),record=JSON.parse(finance);const known=new Set(['type','schemaVersion','documents','invoices','operations','library','quickDraft','settings']);
 if(Object.keys(record).some(k=>!known.has(k)))throw Error('Unrecognized top-level workspace component: preserve the original file. No import was attempted.');
 return {legacySchema:record.schemaVersion,savedDocuments:legacy.documents.length,financialInvoices:legacy.invoices.length};}
export function inspectTransport(bol){const transport=inspectBol(bol);return {transportDrafts:transport.length,transportRevisions:transport.reduce((n,x)=>n+x.revisions.length,0)};}
function inspect(finance,bol,asOf){return {...inspectLegacy(finance,asOf),...inspectTransport(bol)};}
export function packPair(finance,bol,asOf){if(typeof finance!=='string'||typeof bol!=='string'||finance.length+bol.length+header>LIMIT)throw Error('Combined backup exceeds 12 MiB or invalid input; keep the two originals separately.');const a=codec.encode(finance),b=codec.encode(bol);assertDocumentBackupSize(header+a.length+b.length);inspect(finance,bol,asOf);
 const result=new Uint8Array(header+a.length+b.length),v=new DataView(result.buffer);result.set(magic);v.setUint32(magic.length,a.length);v.setUint32(magic.length+4,b.length);result.set(a,header);result.set(b,header+a.length);return result;}
export function splitPair(bytes){if(!(bytes instanceof Uint8Array)||bytes.length<header)throw Error('Not a transport/workspace pair.');assertDocumentBackupSize(bytes.length);if(!magic.every((x,i)=>bytes[i]===x))throw Error('Unknown pair type.');const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),a=v.getUint32(magic.length),b=v.getUint32(magic.length+4);if(!a||!b||a+b+header!==bytes.length)throw Error('Truncated pair or unexpected trailing data.');
 const finance=decoder.decode(bytes.subarray(header,header+a)),bol=decoder.decode(bytes.subarray(header+a));return {finance,bol};}
export function inspectPair(bytes,asOf){const {finance,bol}=splitPair(bytes);return {summary:inspect(finance,bol,asOf),finance,bol};}
