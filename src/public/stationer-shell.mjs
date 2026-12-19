// Shared Stationer mark and navigation. Inner tools retain their entire
// working page, names, local inputs, outputs and old routes.
export function stationerMasthead(home=false,links=""){
 return '<header class="stationery-header'+(home?'':' stationery-shell')+'">'+
 '<a class="stationery-brand" href="/" aria-label="Business Document Studio home"><span>BDS.</span><strong>Business<br>Document Studio</strong></a>'+
 '<nav aria-label="Main navigation"><a href="'+(home?'':'/')+'#tool-directory">Document makers</a><a href="/invoice-templates/">Templates</a><a href="/workspace/#savedDocument">My documents</a><a class="stationery-button" href="/workspace/">Create document</a></nav>'+
 (links?'<details class="stationer-tools-menu"><summary>More tools</summary><nav aria-label="Document tool links">'+links+'</nav></details>':'')+
 '</header>';
}
export function stationerInnerPage(html,mode){
 const after=html.replace(/<html(?=[\s>])/,'<html data-stationer="'+mode+'"');
 if(mode==="tool"&&after.includes('class="container brandbar"')){
  const old=after.match(/<header><div class="container brandbar">[\s\S]*?<\/header>/)?.[0];
  const links=old?.match(/<nav[^>]*class="main-nav"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  if(!links)throw Error("Missing authoritative public navigation markup");
  return after.replace(old,stationerMasthead(false,links));
 }
 const skip=/<a class="skip-link" href="#main-content">Skip to main content<\/a>/;
 const inner=after.replace(skip,"");
 return inner.replace(/<body[^>]*>/,body=>body+(inner.includes('id="main-content"')?'<a class="skip-link" href="#main-content">Skip to main content</a>':'')+stationerMasthead());
}
