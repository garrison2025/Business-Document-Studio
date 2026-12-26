// Keep the generated React island intact. Store catalog identifiers only.
export function mountShelf(entries){
 const root=document.querySelector('#bds-library-island');
 if(!root)return;
 const key='bds.catalog.v1',items=new Map(entries.map(e=>[e.id,e]));
 const byEditor=new Map(entries.map(e=>[e.editor,e]));
 const valid=list=>Array.isArray(list)?[...new Set(list.filter(id=>items.has(id)))]:[];
 let state={};
 try{state=JSON.parse(localStorage.getItem(key))||{}}catch{}
 let stars=valid(state.stars),recent=valid(state.recent).slice(0,5);
 const shelf=document.createElement('details');
 shelf.className='library-shelf';
 shelf.innerHTML='<summary>Favorites &amp; recently used</summary><div></div><button type="button">Clear history</button><p role="status"></p>';
 root.before(shelf);
 const list=shelf.querySelector('div'),status=shelf.querySelector('p');
 function show(){
  list.replaceChildren();
  for(const [heading,ids] of [['Favorites',stars],['Recently used',recent]]){
   const title=document.createElement('strong');title.textContent=heading;list.append(title);
   if(!ids.length)list.append('Nothing saved yet.');
   for(const id of ids){
    const item=items.get(id),row=document.createElement('div'),a=document.createElement('a');
    a.href=item.editor;a.textContent=item.title;row.append(a);
    a.onclick=()=>remember(id);
    if(ids===stars){
     const remove=document.createElement('button');remove.type='button';remove.textContent='Remove';
     remove.setAttribute('aria-label','Remove '+item.title);
     remove.onclick=()=>toggle(id);row.append(remove);
    }
    list.append(row);
   }
  }
 }
 function save(){
  try{localStorage.setItem(key,JSON.stringify({stars,recent}));status.textContent=''}
  catch{status.textContent='Browser storage unavailable. Changes last until you leave this page.';shelf.open=true}
  show();sync();
 }
 function remember(id){recent=[id,...recent.filter(x=>x!==id)].slice(0,5);save()}
 function toggle(id){stars=stars.includes(id)?stars.filter(x=>x!==id):[id,...stars];save()}
 shelf.querySelector('button').onclick=()=>{recent=[];save()};
 const current=()=>byEditor.get(root.querySelector('.bds-file-primary')?.getAttribute('href'));
 const star=document.createElement('button');star.type='button';star.className='save-template';
 shelf.querySelector('summary').after(star);
 star.onclick=()=>{const entry=current();if(entry)toggle(entry.id)};
 function sync(){
  const entry=current();star.hidden=!entry;
  if(!entry)return;
  const on=stars.includes(entry.id),label=(on?'★ Saved · ':'☆ Save ')+entry.title;
  if(star.textContent!==label)star.textContent=label;
  star.setAttribute('aria-pressed',String(on));

 }
 root.addEventListener('click',e=>{
  if(e.target.closest('.bds-file-actions a,.bds-file-paper a')&&current())remember(current().id);
 });
 const facets=['library-kind','library-format','library-industry'];
 const filters=document.createElement('button');filters.type='button';filters.textContent='Restore last filters';
 status.before(filters);
 function lastFilters(){
  try{return JSON.parse(sessionStorage.getItem(key))}catch{return null}
 }
 filters.disabled=!lastFilters();
 root.addEventListener('change',e=>{
  if(!facets.includes(e.target.id))return;
  try{
   sessionStorage.setItem(key,JSON.stringify(facets.map(id=>document.getElementById(id).value)));
   filters.disabled=false;
  }catch{filters.disabled=true}
 });
 filters.onclick=()=>{
  const values=lastFilters();
  if(!Array.isArray(values))return;
  facets.forEach((id,i)=>{
   const select=document.getElementById(id);
   if(select&&Array.from(select.options).some(o=>o.value===values[i])){
    select.value=values[i];select.dispatchEvent(new Event('change',{bubbles:true}));
   }
  });
 };
 show();sync();
 new MutationObserver(sync).observe(root,{childList:true,subtree:true,characterData:true,attributes:true,attributeFilter:["href"]});
}
