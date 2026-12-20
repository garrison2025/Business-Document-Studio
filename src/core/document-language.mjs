// US Spanish labels are presentation only. Never translate customer-entered text.
const es={
 "INVOICE":"FACTURA","ESTIMATE":"ESTIMACIÓN","QUOTE":"COTIZACIÓN","From":"De","To":"Para","Issued":"Fecha de emisión","Issue date":"Fecha de emisión","Due":"Vencimiento","Due date":"Fecha de vencimiento","Valid until":"Válida hasta","Currency":"Moneda","Description":"Descripción","Quantity":"Cantidad","Qty":"Cant.","Unit price":"Precio unitario","Rate":"Precio","Tax %":"Impuesto %","Gross":"Importe","Subtotal":"Subtotal","Line discounts":"Descuentos por partida","Line discount":"Descuento por partida","amount":"importe","Document discount":"Descuento de factura","Shipping":"Envío","Shipping tax %":"Impuesto de envío %","Shipping tax rate":"Tasa de impuesto de envío","Tax (included)":"Impuesto incluido","Tax (additional)":"Impuesto adicional","Tax included":"Impuesto incluido","Tax":"Impuesto","Total tax":"Impuesto total","Total":"Total","TOTAL":"TOTAL","Notes":"Notas","Notes / terms":"Notas y condiciones","Business address":"Dirección del negocio","Business contact":"Contacto del negocio","Customer address":"Dirección del cliente","Customer contact":"Contacto del cliente","Purchase order / reference":"Orden de compra / referencia","Document":"Documento","Document number: see first page":"Número de factura: consulte la primera página","Page":"Página","CONTINUED":"CONTINUACIÓN","ITEM / DESCRIPTION":"PARTIDA / DESCRIPCIÓN","ITEM":"PARTIDA","Qty / unit price / tax rate / line gross":"Cant. / precio unitario / impuesto / importe","Allocated discount":"Descuento asignado","Net":"Neto","Gross minor":"Importe (centavos)","Floor":"Base entera","Remainder":"Resto","Rank":"Orden","Scaled product":"Producto escalado","Document discount input":"Descuento de factura","Shipping input":"Costo de envío","Shipping rounded":"Envío redondeado","Editable document":"Factura editable","Document sheet":"Factura"
};
export function documentLanguage(d){return d?.language==="es-US"?"es-US":"en-US"}
export function label(d,key){return documentLanguage(d)==="es-US"?(es[key]??key):key}
export const localDetails=(d,rows)=>rows.map(([k,v])=>[label(d,k),v]);
export function formulaInstructions(d,limit){
 return documentLanguage(d)==="es-US"?[
 "Edite cantidad, precio, impuesto, descuento y envío. El descuento se reparte por resto mayor; los empates siguen el orden de las partidas.",
 "Límites: 4 decimales para cantidad y precio; 6 para impuesto y ajustes. Subtotal más envío <= "+limit+". Ciertas combinaciones tienen un límite menor. Para valores mayores use la copia de valores. #N/A indica una entrada fuera del rango.",
 "Excel y Sheets usan aritmética de hoja de cálculo. Verifique los importes recalculados antes de emitir. No modifique fórmulas ni inserte o elimine filas."
 ]:null;
}
