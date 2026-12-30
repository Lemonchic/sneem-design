/* No upload endpoint. Preview and output use the very same canvas. */
(() => {
  'use strict';
  const { $,all,pressed,notice,copy }=window.Club;
  const { preset,render,exportPNG,lines }=window.Letterpress;
  const { walks }=window.Sneem;
  const form=$('form'), artwork=$('.sheet canvas'), big=$('.full');
  const save=$('#png'), sample=$('#walk'), file=$('#file'), issue=$('.issue');
  const options=all('[data-size]'), picks=all('[data-scene]'), gear=all('[data-gear]');
  const fields=all('.text-fields input');
  let epoch=0,chosen=0,photo=null,photoURL='', waiting=false,queued=0,values;
  const starting=new URLSearchParams(location.search);
  const supported=slug=>Object.hasOwn(walks,slug);
  function message(text){
    issue.hidden=!text;
    issue.textContent=text;
  }
  async function draft(){
    const id=++epoch;
    waiting=true;
    save.disabled=$('.sheet').disabled=true;
    const target=document.createElement('canvas');
    const settings={...values};
    try{
      await render(target,settings,photo);
      if(id!==epoch)return;
      artwork.width=target.width;artwork.height=target.height;
      artwork.getContext('2d',{alpha:false}).drawImage(target,0,0);
      artwork.setAttribute('aria-label',lines(settings));
      $('.bench').dataset.aspect=settings.format;
      $('#dimensions').textContent=target.width+' × '+target.height;
      $('#enlarge').disabled=save.disabled=false;
      message('');
    }catch(error){
      if(id===epoch)message('Could not load the artwork. Check the connection or choose a different picture.');
    }finally{
      if(id===epoch)waiting=false;
    }
  }
  function change(){
    epoch++;
    waiting=true;save.disabled=true;
    cancelAnimationFrame(queued);
    queued=requestAnimationFrame(draft);
  }
  function sync(){
    fields.forEach(input=>input.value=values[input.name]);
    pressed(options,options.find(b=>b.dataset.size===values.format));
    pressed(picks,picks.find(b=>b.dataset.scene===values.scene));
    pressed(gear,gear.find(b=>b.dataset.gear===values.gear));
    $('#palette').value=values.palette;
    $('#mark').value=values.mark;
    $('#letter-size').value=values.size;
    $('#highlight').checked=values.under;
    change();
  }
  function clearPhoto(){
    if(photoURL)URL.revokeObjectURL(photoURL);
    photo=photoURL=null;
    file.value='';
    $('#file-note').hidden=true;
    $('#mine').removeAttribute('aria-pressed');
  }
  function restore(key,format){
    ++chosen;
    sample.value=key;
    clearPhoto();
    values=preset(key);
    values.format=format==='story'?'story':'post';
    sync();
  }
  function remember(){
    const u=new URL(location.href);
    u.searchParams.set('walk',sample.value);
    u.searchParams.set('format',values.format);
    try{history.replaceState(null,'',u.href)}catch{}
  }
  $('#restart').onclick=()=>{restore(sample.value,values.format);notice('Original walk design restored')};
  sample.onchange=()=>{restore(sample.value,values.format);remember()};
  options.forEach(b=>b.onclick=()=>{
    values.format=b.dataset.size;
    pressed(options,b);remember();change();
  });
  form.onsubmit=e=>e.preventDefault();
  fields.forEach(input=>input.oninput=()=>{values[input.name]=input.value.trim();change()});
  $('#palette').onchange=e=>{values.palette=e.target.value;change()};
  $('#mark').onchange=e=>{values.mark=e.target.value;change()};
  $('#letter-size').oninput=e=>{values.size=+e.target.value;change()};
  $('#highlight').onchange=e=>{values.under=e.target.checked;change()};
  picks.forEach(b=>b.onclick=()=>{
    ++chosen;
    clearPhoto();
    values.scene=b.dataset.scene;
    pressed(picks,b);
    change();
  });
  gear.forEach(b=>b.onclick=()=>{values.gear=b.dataset.gear;pressed(gear,b);change()});
  $('#choose-photo').onclick=$('#mine').onclick=()=>file.click();
  file.onchange=async()=>{
    const data=file.files?.[0];
    if(!data)return;
    const id=++chosen;
    const note=$('#file-note');
    note.hidden=false;
    file.value='';
    if(!['image/jpeg','image/webp','image/png'].includes(data.type)||data.size>32*1024*1024){
      note.textContent='Choose a JPEG, PNG or WebP under 32 MB.';
      return;
    }
    const url=URL.createObjectURL(data);
    try{
      note.textContent='Opening photo…';
      const img=new Image();
      img.src=url;
      await img.decode();
      if(id!==chosen){URL.revokeObjectURL(url);return}
      if(img.naturalWidth*img.naturalHeight>64000000)throw new Error('large');
      clearPhoto();
      photo=img;photoURL=url;
      note.hidden=false;
      note.textContent='Whole photograph fitted. Pick a landscape to remove it.';
      pressed(picks,null);$('#mine').setAttribute('aria-pressed','true');
      change();
    }catch{
      URL.revokeObjectURL(url);
      if(id===chosen)note.textContent='That photo could not be opened. Try a smaller JPEG or PNG.';
    }
  };
  $('#caption').onclick=()=>copy(lines(values));
  save.onclick=async()=>{
    if(waiting)return;
    save.disabled=true;
    const stem=values.title.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-z0-9]+/gi,'-').replace(/^-|-$/g,'')||'Walk';
    try{await exportPNG(artwork,'Sneem-'+stem+'-'+values.format)}
    catch{message('To save a poster, open the online version of the maker and try again.')}
    finally{if(!waiting)save.disabled=false}
  };
  $('#enlarge').onclick=$('.mini-open').onclick=$('#look').onclick=()=>{
    if(waiting)return;
    const canvas=$('canvas',big);
    canvas.width=artwork.width;canvas.height=artwork.height;
    canvas.setAttribute('aria-label',lines(values));
    canvas.getContext('2d').drawImage(artwork,0,0);
    big.showModal();
  };
  big.onclick=()=>big.close();
  big.addEventListener('close',()=>{$('canvas',big).width=1});
  restore(supported(starting.get('walk'))?starting.get('walk'):'beara',starting.get('format'));
})();
