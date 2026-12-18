const picker=document.getElementById('stationery-kind');
const create=document.getElementById('stationery-create');
function update(){
 const opt=picker.selectedOptions[0];
 if(!opt)return;
 create.href=opt.value;
 create.firstChild.textContent='Create '+opt.textContent.toLowerCase()+' ';
}
if(picker&&create){picker.addEventListener('change',update);update();}
