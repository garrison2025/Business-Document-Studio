export function secureReceiptES(location=globalThis.location){
 if(!location||!globalThis.isSecureContext||location.pathname!=="/workspace/receipt-generator/")return false;
 const p=new URLSearchParams(location.search);
 return p.getAll("lang").length===1&&p.get("lang")==="es-US";
}
export function requireReceiptES(){
 if(!secureReceiptES())throw Error("RECEIPT_WORKSPACE");
}
