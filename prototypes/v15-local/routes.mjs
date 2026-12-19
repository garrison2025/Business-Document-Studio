// Approved local proof entries only. This registry is never loaded by a normal build.
export const localEsInvoiceRoutes=Object.freeze([
 Object.freeze({id:"P81",publicPath:"/es/generador-de-facturas/",workspacePath:"/workspace/invoice-generator/",indexable:false,sharedWorkspace:true}),
 Object.freeze({id:"P82",publicPath:"/es/plantillas-de-facturas/",workspacePath:"/workspace/invoice-generator/",indexable:false,sharedWorkspace:true})
]);
export const localRoutePairs=Object.freeze([
 ...localEsInvoiceRoutes,
 Object.freeze({id:"P83",publicPath:"/es/generador-de-recibos/",workspacePath:"/workspace/receipt-generator/",indexable:false,sharedWorkspace:true}),
 Object.freeze({id:"P84",publicPath:"/bill-of-lading-generator/",workspacePath:"/workspace/bill-of-lading-generator/",indexable:false,sharedWorkspace:false})
]);
export function assertLocalV15Build(env=process.env,flag="BDS_LOCAL_V15_ES"){
 if(env[flag]!=="1"||env.CI||env.CF_PAGES||env.CF_PAGES_URL||env.GITHUB_ACTIONS||env.NETLIFY||env.VERCEL)
  throw Error("V15 language trial is only available in an explicit local build, outside CI or hosting.");
}
