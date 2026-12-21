// An offline review note, never a document, invoice number or ledger entry.
import {calculate, cleanDocument} from "./documents.mjs";
import {projectLedger} from "./ledger.mjs";

const type = "bds-invoice-note-proposal/1";
export const correctionLimit = 40 * 1024;
const mismatch = "This draft does not match the opened invoice. Check the original workspace backup.";
const invalid = "Choose a valid note correction JSON file. Nothing was changed.";

export function eligibleOriginal(s) {
  return s?.kind === "invoice" && s.status === "issued" && !s.voidInfo &&
    !s.industryInput && !s.priorProgressId && !s.workOrderId && !s.advancePayment &&
    Number.isSafeInteger(s.revision) && s.revision > 0 &&
    [s.id, s.rootId, s.trackerId].every(id => typeof id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(id));
}
function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (v && typeof v === "object") return "{" + Object.keys(v).sort()
    .map(key => JSON.stringify(key) + ":" + canonical(v[key])).join(",") + "}";
  return JSON.stringify(v);
}
async function digest(value) {
  const bytes = new TextEncoder().encode(canonical(value));
  const hash = new Uint8Array(await crypto.subtle.digest("SHA-256", bytes));
  return Array.from(hash, b => b.toString(16).padStart(2, "0")).join("");
}
export async function correctionContext(opened, source, ledger, date) {
  if (!eligibleOriginal(opened) || !eligibleOriginal(source) || canonical(opened) !== canonical(source))
    throw Error("The original changed or is unavailable. Reopen the issued invoice.");
  const d = cleanDocument(source.document);
  if (d.kind !== "invoice" || !d.number.trim() || d.issueDate > date ||
      ledger?.status !== "issued" || ledger.voidInfo || ledger.id !== source.trackerId ||
      ledger.sourceDocumentId !== source.id || ledger.sourceRoot !== source.rootId ||
      !Array.isArray(ledger.events) || ledger.revision !== ledger.events.length ||
      ledger.total !== calculate(d).total ||
      ["number","business","customer","currency","issueDate","dueDate"].some(k => ledger[k] !== d[k].trim()))
    throw Error("The linked tracker record is unavailable or does not match. Reopen the invoice.");
  projectLedger(ledger, ledger.events, date);
  // A later payment must not silently rebind the proposal or invalidate the issued snapshot.
  const [originalHash, eventsHash] = await Promise.all([digest(source), digest(ledger.events)]);
  return {id:source.id, revision:source.revision, trackerId:source.trackerId, originalHash,
    eventsHash, eventsCount:ledger.events.length, originalNote:d.notes};
}
export function createCorrection(ctx, note) {
  if (typeof note !== "string" || note.length > 5000 || !note.trim() ||
      /[\u0000-\u0008\u000b-\u001f\u007f]/.test(note) || note.trim() === ctx.originalNote.trim())
    throw Error("Enter a different proposed note (1 to 5,000 characters).");
  const {id, revision, trackerId, originalHash, eventsHash, eventsCount} = ctx;
  return {type, status:"review-only", id, revision, trackerId, originalHash, eventsHash, eventsCount, note};
}
export function checkCorrection(ctx, raw) {
  if (typeof raw !== "string" || new TextEncoder().encode(raw).byteLength > correctionLimit) throw Error(invalid);
  let file;
  try { file = JSON.parse(raw); } catch { throw Error(invalid); }
  if (!file || file.type !== type || file.status !== "review-only" ||
      !Number.isSafeInteger(file.eventsCount) || file.eventsCount < 0 || file.eventsCount > 10000 ||
      typeof file.eventsHash !== "string" || !/^[a-f0-9]{64}$/.test(file.eventsHash)) throw Error(invalid);
  if (["id","revision","trackerId","originalHash"].some(k => file[k] !== ctx[k])) throw Error(mismatch);
  const expected = createCorrection(ctx, file.note);
  if (Object.keys(file).some(k => !Object.hasOwn(expected,k)) || Object.keys(file).length !== Object.keys(expected).length)
    throw Error(invalid);
  return {note:file.note, ledgerChanged:file.eventsHash !== ctx.eventsHash || file.eventsCount !== ctx.eventsCount};
}
