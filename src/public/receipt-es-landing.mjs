export function receiptLanding(crumb,entry){
 return crumb+`<section class="hero"><h1>Generador de recibos de pago</h1>
 <p>Entregue a su cliente una constancia del dinero que recibió. Elija un pago confirmado en este navegador o introduzca los datos del cobro a mano.</p>${entry}</section>
 <section class="group"><h2>El cliente pagó $125 de una factura de $400</h2>
 <p>El 19 de diciembre de 2026 recibió una transferencia de $125.00 por una reparación. Su cliente necesita un comprobante para entregar a su oficina. ¿Qué importe debe figurar en él?</p>
 <div class="sample"><dl><div><dt>Concepto</dt><dd>Abono a la factura R-214</dd></div><div><dt>Fecha de pago</dt><dd>2026-12-19</dd></div><div><dt>Importe recibido</dt><dd>USD 125.00</dd></div></dl></div>
 <p>En este ejemplo ficticio quedan $275.00 por cobrar si no hay otros ajustes. Conserve el número de factura como referencia. No marque la factura como liquidada por el importe del abono.</p></section>
 <section class="group"><h2>Si le piden otra copia</h2>
 <p>Busque el pago por factura, fecha e importe. Si hay dos abonos iguales, compare la referencia de cada transferencia. Al volver a imprimir se conserva el identificador del pago original. Los reembolsos registrados aparecen aparte.</p>
 <p>Un recibo manual no se añade al historial. Guarde el archivo de Word o use la opción de impresión para crear un PDF en papel Carta o A4. Evite incluir números completos de tarjetas o cuentas bancarias.</p>
 <p>¿Aún no ha cobrado? <a href="/es/generador-de-facturas/">Prepare una factura</a>. También puede <a href="/invoice-tracker/">consultar los pagos en inglés</a> o usar el <a href="/receipt-generator/" lang="en">English receipt generator</a>.</p></section>`;
}
