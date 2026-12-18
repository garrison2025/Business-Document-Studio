const picker=document.getElementById('stationery-kind');
const create=document.getElementById('stationery-create');
function update(){
 const opt=picker.selectedOptions[0];
 if(!opt)return;
 create.href=opt.value;
 create.firstChild.textContent='Create '+opt.textContent.toLowerCase()+' ';
}
if(picker&&create){picker.addEventListener('change',update);update();}

// Progressive enhancement: the full static directory stays usable without JS.
const search=document.querySelector('.directory-search');
if(search){
 const query=search.querySelector('input'),clear=search.querySelector('button'),status=search.querySelector('[role=status]');
 const groups=[...document.querySelectorAll('#tool-directory .directory-group')];
 const cards=groups.flatMap(group=>[...group.querySelectorAll('a.tool')]);
 const quick=[...document.querySelectorAll('#tool-directory > .group:not(.directory-group)')];
 const clean=value=>value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,' ').trim();
 const update=()=>{
  const terms=clean(query.value).split(' ').filter(Boolean);
  let count=0;
  for(const group of groups){
   let visible=0;
   for(const card of group.querySelectorAll('a.tool')){
    const haystack=clean(card.textContent+' '+card.getAttribute('href'));
    card.hidden=!terms.every(term=>haystack.includes(term));
    if(!card.hidden)visible++;
   }
   group.hidden=visible===0;count+=visible;
  }
  for(const entry of quick)entry.hidden=terms.length>0;
  status.textContent=terms.length?(count?count+' matching tools':'No matching tools. Try a different search or clear the filter.'):cards.length+' tools available';
  clear.disabled=!query.value;
 };
 query.addEventListener('input',update);
 clear.addEventListener('click',()=>{query.value='';update();query.focus()});
 query.addEventListener('keydown',event=>{if(event.key==='Escape'&&query.value){event.preventDefault();query.value='';update()}});
 search.hidden=false;update();
}
