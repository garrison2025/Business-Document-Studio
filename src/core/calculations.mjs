// Exact decimal reference implementation. Values are strings; no floating-point money arithmetic.
const SCALE=1000000n, PERCENT=100n*SCALE, MAX=999999999999n;
function parse(value,signed=false){
  if(typeof value!=="string"||value.length>25||!/^[-]?(?:\d+\.?\d{0,6}|\.\d{1,6})$/.test(value)||(!signed&&value.startsWith("-")))throw new RangeError("Invalid decimal");
  const negative=value.startsWith("-");const [whole,frac=""]=value.replace(/^-/,"").split(".");
  const n=BigInt(whole||"0")*SCALE+BigInt(frac.padEnd(6,"0"));
  if(n>9999999999999999n)throw new RangeError("Input limit exceeded");return negative?-n:n;
}

function halfUp(n,d){if(n<0n||d<=0n)throw new RangeError("Invalid rounding arguments");return (n*2n+d)/(2n*d);}

function factor(dp){if(![0,2,3].includes(dp))throw new RangeError("Unsupported currency precision");return 10n**BigInt(dp);}

function minor(v,dp){const n=parse(v);const f=factor(dp);const rounded=halfUp(n*f,SCALE);if(rounded*100n>MAX*f)throw new RangeError("Amount limit exceeded");return rounded;}

function pct(v){const n=parse(v);if(n>PERCENT)throw new RangeError("Percentage exceeds 100");return n;}

function format(n,dp){const f=factor(dp);const negative=n<0n;const a=negative?-n:n;return (negative?"-":"")+(a/f).toString()+(dp?"."+(a%f).toString().padStart(dp,"0"):"");}

function allocate(amount,values,ids){
  const sum=values.reduce((a,b)=>a+b,0n);if(amount>sum)throw new RangeError("Discount exceeds subtotal");
  if(sum===0n)return values.map(()=>0n);
  const a=values.map(v=>amount*v/sum);
  const order=values.map((v,i)=>({i,r:amount*v%sum,id:ids[i]})).sort((x,y)=>x.r===y.r?(x.id<y.id?-1:x.id>y.id?1:0):x.r>y.r?-1:1);
  let remaining=amount-a.reduce((x,y)=>x+y,0n);for(const {i} of order){if(remaining===0n)break;a[i]++;remaining--;}return a;
}

function invoice({lines,discount="0",shipping="0",shipping_rate="0",inclusive=false,dp=2,details=false}){
  const f=factor(dp);
  if(!Array.isArray(lines)||lines.length>1000||typeof inclusive!=="boolean")throw new RangeError("Invalid invoice");
  const rows=lines.map((row,i)=>{
    const {id=String(i).padStart(4,"0"),quantity,price,taxRate="0",lineDiscount="0",discountPercent}=Array.isArray(row)?{quantity:row[0],price:row[1],taxRate:row[2]}:row;
    if(typeof id!=="string"||!id)throw new RangeError("Invalid line id");
    const gross=halfUp(parse(quantity)*parse(price)*f,SCALE*SCALE);
    if(gross*100n>MAX*f)throw new RangeError("Line amount limit exceeded");
    if(discountPercent!==undefined&&lineDiscount!=="0")throw new RangeError("Choose one line discount type");
    const d=discountPercent===undefined?minor(lineDiscount,dp):halfUp(gross*pct(discountPercent),PERCENT);
    if(d>gross)throw new RangeError("Line discount exceeds gross");
    return {id,gross,base:gross-d,rate:pct(taxRate)};
  });
  if(new Set(rows.map(r=>r.id)).size!==rows.length)throw new RangeError("Duplicate line id");
  const subtotal=rows.reduce((s,r)=>s+r.gross,0n);
  const discount_allocations=allocate(minor(discount,dp),rows.map(r=>r.base),rows.map(r=>r.id));
  const net=rows.reduce((s,r,i)=>s+r.base-discount_allocations[i],0n);
  const ship=minor(shipping,dp);
  const taxFor=(n,rate)=>halfUp(n*rate,inclusive?PERCENT+rate:PERCENT);
  const tax=rows.reduce((s,r,i)=>s+taxFor(r.base-discount_allocations[i],r.rate),taxFor(ship,pct(shipping_rate)));
  const total=net+ship+(inclusive?0n:tax);
  if(subtotal*100n>MAX*f||total*100n>MAX*f)throw new RangeError("Document amount limit exceeded");
  return {subtotal:format(subtotal,dp),tax:format(tax,dp),total:format(total,dp),discount_allocations:discount_allocations.map(n=>format(n,dp)),...(details?{gross:rows.map(r=>format(r.gross,dp)),line_discounts:rows.map(r=>format(r.gross-r.base,dp)),line_discount_total:format(rows.reduce((n,r)=>n+r.gross-r.base,0n),dp),after_line_discount:format(rows.reduce((n,r)=>n+r.base,0n),dp),line_net:rows.map((r,i)=>format(r.base-discount_allocations[i],dp)),line_tax:rows.map((r,i)=>format(taxFor(r.base-discount_allocations[i],r.rate),dp)),document_discount:format(minor(discount,dp),dp),shipping:format(ship,dp)}:{})};
}

function balance({total,credit="0",paid="0",refund="0",dp=2}){
  const t=minor(total,dp),c=minor(credit,dp),p=minor(paid,dp),r=minor(refund,dp);
  if(c>t||r>p)throw new RangeError("Invalid credit or refund");
  const due=t-c-p+r;
  return {due:format(due>0n?due:0n,dp),overpayment:format(due<0n?-due:0n,dp)};
}

function progress({contract,approved_change="0",completion_percent,prior_gross="0",retainage_percent="0",prior_held="0",release="0",rounding="",carry="0",align="0",dp=2,details=false}){
  const f=factor(dp);const c=minor(contract,dp);const change=parse(approved_change,true);
  const ch=change<0n?-halfUp(-change*f,SCALE):halfUp(change*f,SCALE);
  const adjusted=c+ch;
  if(adjusted<0n||adjusted*100n>MAX*f)throw new RangeError("Invalid adjusted contract");
  const cumulative=halfUp(adjusted*pct(completion_percent),PERCENT), prior=minor(prior_gross,dp);
  if(prior>cumulative)throw new RangeError("Cumulative billing cannot decrease");
  const gross=cumulative-prior, heldBefore=minor(prior_held,dp);
  if(heldBefore>prior)throw new RangeError("Invalid prior retention");
  const raw=gross*pct(retainage_percent),period=halfUp(raw,PERCENT),released=minor(release,dp);
  let retained=period,roundingInfo={};
  if(rounding){
   if(!["period","cumulative"].includes(rounding)||!/^[-]?[0-9]{1,16}$/.test(carry)||!["0","1"].includes(align))throw Error("Invalid retention method.");
   const remainder=BigInt(carry);
   if(rounding==="cumulative"&&(remainder< -PERCENT/2n||remainder>=PERCENT/2n))throw Error("Invalid rounding carry.");
   if(align==="1"&&(rounding!=="period"||cumulative!==adjusted))throw Error("Only the last per-period bill can include a rounding adjustment.");
   // Remainder is measured in hundred-millionths of a currency minor unit.
   // Releases affect the outstanding balance only, never this accumulator.
   const exact=remainder+raw,aligned=exact>=0n?halfUp(exact,PERCENT):-((-exact+PERCENT/2n-1n)/PERCENT);
   const delta=aligned-period;
   retained=rounding==="cumulative"||align==="1"?aligned:period;
   if(heldBefore+retained<0n||retained>gross+released)throw Error("Review the final retainage adjustment.");
   roundingInfo={rounding,carry:String(exact-retained*PERCENT),period_amount:format(period,dp),alignment_difference:format(delta,dp),adjustment:format(align==="1"?delta:0n,dp)};
  }
  if(released>heldBefore+retained)throw new RangeError("Excess retention release");
  return {...roundingInfo,gross:format(gross,dp),new_retainage:format(retained,dp),net:format(gross-retained+released,dp),held:format(heldBefore+retained-released,dp),...(details?{prior_gross:format(prior,dp),cumulative_gross:format(cumulative,dp),prior_held:format(heldBefore,dp),retention_released:format(released,dp)}:{})};
}

function dueDate({date,net_days}){
  if(typeof date!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isSafeInteger(net_days)||net_days<0||net_days>36500)throw new RangeError("Invalid date or terms");
  const d=new Date(date+"T00:00:00Z");
  if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==date)throw new RangeError("Invalid calendar date");
  d.setUTCDate(d.getUTCDate()+net_days);const out=d.toISOString().slice(0,10);if(!/^\d{4}-\d{2}-\d{2}$/.test(out))throw new RangeError("Date out of range");return out;
}

function markup({cost,markup_percent,margin_percent,dp=2}){
  const c=minor(cost,dp);
  if((markup_percent===undefined)===(margin_percent===undefined))throw new RangeError("Choose markup or margin");
  if(margin_percent!==undefined){const m=pct(margin_percent);if(m===PERCENT)throw new RangeError("Margin must be less than 100");const sale=halfUp(c*PERCENT,PERCENT-m);if(sale*100n>MAX*factor(dp))throw new RangeError("Amount limit exceeded");return format(sale,dp);}
  const m=parse(markup_percent), sale=halfUp(c*(PERCENT+m),PERCENT);
  if(sale*100n>MAX*factor(dp))throw new RangeError("Amount limit exceeded");
  return {sale:format(sale,dp),margin_percent:sale===0n?null:format(halfUp((sale-c)*10000n,sale),2)};
}
export {format as formatMinor,invoice,balance,progress,dueDate,markup};
