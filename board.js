/* The club board has a normal reading order. Its optional free canvas
   keeps the same links, text and browser focus order. All changes are local. */
(() => {
  'use strict';
  const { $,all,pad,cycle,pressed,changeHash,returnTo,asset,copy,copyLink,exhibit }=window.Club;
  const { cards,albums,gear,walks }=window.Sneem;
  const groups=all('[data-set]'),modes=all('[data-mode]');
  const frame=$('.frame'),works=$('#works'),query=$('#query'),scroll=$('.navigator');
  const tiles=all('.work');
  const records=Object.fromEntries(cards.map(c=>[c.key,c]));
  const get=id=>records[id];
  const byID=id=>tiles.find(c=>c.dataset.id===id);
  const normal=s=>s.toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu,'').replace(/[\u2019']/g,'');
  const index=new Map(cards.map(c=>[c.key,normal(Object.values(c).join(' '))]));
  const isSet=x=>groups.some(g=>g.dataset.set===x);
  const start=new URLSearchParams(location.search);
  let group=isSet(start.get('set'))?start.get('set'):'all';
  let matches=tiles,free=false,sortRAF=0;
  let transform={x:0,y:0,s:1},grab=null,raise=1,hold=false,clickGuard=false;
  const moved=new Map();
  function paint(){
    const {x,y,s}=transform;
    works.style.transform='translate('+x+'px,'+y+'px) scale('+s+')';
    $('#native').textContent=Math.round(100*s)+'%';
    $('[data-scale="-1"]').disabled=s<=.12;
    $('[data-scale="1"]').disabled=s>=2.8;
  }
  function fit(){
    const x0=Math.min(...matches.map(b=>b.offsetLeft));
    const x1=Math.max(...matches.map(b=>b.offsetLeft+b.offsetWidth));
    const y0=Math.min(...matches.map(b=>b.offsetTop));
    const y1=Math.max(...matches.map(b=>b.offsetTop+b.offsetHeight));
    const factor=Math.min(1.3,(frame.clientWidth-38)/(x1-x0),(frame.clientHeight-38)/(y1-y0));
    const s=Math.max(.12,factor);
    transform={x:(frame.clientWidth-(x1+x0)*s)/2,y:(frame.clientHeight-(y1+y0)*s)/2,s};
    paint();
  }
  function zoom(target,cx=frame.clientWidth/2,cy=frame.clientHeight/2){
    const s=Math.min(2.8,Math.max(.12,target)),r=s/transform.s;
    transform={x:cx-(cx-transform.x)*r,y:cy-(cy-transform.y)*r,s};
    paint();
  }
  function arrange(reset=false){
    cancelAnimationFrame(sortRAF);
    if(!matches.length)return;
    const cols=free?Math.min(matches.length,6):frame.clientWidth<530?2:frame.clientWidth<865?3:frame.clientWidth<1120?4:frame.clientWidth<1570?5:6;
    const gap=free?40:Math.max(14,Math.min(31,frame.clientWidth*.018));
    const span=free?260:(frame.clientWidth+gap)/cols-gap;
    works.style.width=free?(span+gap)*cols-gap+'px':'100%';
    works.style.setProperty('--tile',span+'px');
    works.classList.add('placed');
    const floors=new Array(cols).fill(0);
    const heights=matches.map(b=>b.offsetHeight);
    matches.forEach((card,i)=>{
      const col=floors.indexOf(Math.min(...floors));
      const x=col*(span+gap),y=floors[col];
      const delta=free?moved.get(card):null;
      card.style.left=(x+(delta?.x||0))+'px';
      card.style.top=(y+(delta?.y||0))+'px';
      floors[col]+=heights[i]+gap+(free?17:15);
    });
    works.style.height=Math.ceil(Math.max(...floors))+'px';
    if(free&&reset){
      const s=Math.min(1,(frame.clientWidth-48)/works.offsetWidth);
      transform={x:(frame.clientWidth-works.offsetWidth*s)/2,y:24,s};
      if(s<.53)transform={x:20,y:20,s:.72};
      paint();
    }
  }
  function arrangeSoon(){
    cancelAnimationFrame(sortRAF);
    sortRAF=requestAnimationFrame(()=>arrange());
  }
  function filter(){
    const search=normal(query.value).split(/\s+/).filter(Boolean);
    matches=tiles.filter(t=>{
      const key=t.dataset.id;
      const include=(group==='all'||group===get(key).group)&&search.every(word=>index.get(key).includes(word));
      t.hidden=!include;
      return include;
    });
    $('#matches').textContent=matches.length+' design'+(matches.length===1?'':'s');
    $('#nothing').hidden=!!matches.length;
    works.hidden=!matches.length;
    pressed(groups,groups.find(b=>b.dataset.set===group));
    arrange(true);
  }
  function setGroup(key){
    group=key;
    query.value='';
    filter();
    if(location.protocol==='file:')return;
    const url=new URL(location.href);
    if(key==='all')url.searchParams.delete('set');else url.searchParams.set('set',key);
    history.replaceState(null,'',url);
  }
  query.oninput=filter;
  groups.forEach(b=>b.onclick=()=>setGroup(b.dataset.set));
  $('#clear').onclick=()=>{setGroup('all');query.focus({preventScroll:true})};
  function mode(which){
    const point=which==='canvas';
    if(point===free)return;
    free=point;
    document.body.classList.toggle('free',free);
    scroll.hidden=!free;
    pressed(modes,modes.find(b=>b.dataset.mode===which));
    works.style.transform='';
    if(free){frame.tabIndex=0;frame.setAttribute('aria-describedby','tip')}
    else{frame.removeAttribute('tabindex');frame.removeAttribute('aria-describedby')}
    arrange(true);
    window.scrollTo({top:0,behavior:'instant'});
  }
  modes.forEach(b=>b.onclick=()=>mode(b.dataset.mode));
  $('#fit').onclick=()=>{if(matches.length)fit()};
  $('#native').onclick=()=>zoom(1);
  $('#back-grid').onclick=()=>mode('grid');
  $('#reset').onclick=()=>{moved.clear();tiles.forEach(c=>c.style.zIndex='');arrange(true)};
  all('[data-scale]').forEach(b=>b.onclick=()=>zoom(transform.s*(+b.dataset.scale>0?1.25:.8)));
  frame.addEventListener('wheel',e=>{
    if(!free||e.ctrlKey||e.metaKey||!matches.length)return;
    e.preventDefault();
    const area=frame.getBoundingClientRect();
    zoom(transform.s*Math.exp(-e.deltaY*.0017),e.clientX-area.left,e.clientY-area.top);
  },{passive:false});
  function move(t,x,y){
    const delta=moved.get(t)||{x:0,y:0};
    t.style.left=parseFloat(t.style.left)+x+'px';
    t.style.top=parseFloat(t.style.top)+y+'px';
    moved.set(t,{x:delta.x+x,y:delta.y+y});
  }
  works.addEventListener('dragstart',e=>{if(free)e.preventDefault()});
  frame.addEventListener('pointerdown',e=>{
    if(!free||!matches.length||e.button!==0||grab)return;
    clickGuard=false;
    const piece=!hold&&e.target.closest('.lift')?e.target.closest('.work'):null;
    grab={piece,x:e.clientX,y:e.clientY,id:e.pointerId,active:false};
    if(piece)piece.style.zIndex=String(++raise);
  });
  frame.addEventListener('pointermove',e=>{
    if(!grab||e.pointerId!==grab.id)return;
    const dx=e.clientX-grab.x,dy=e.clientY-grab.y;
    if(!grab.active&&Math.abs(dx)+Math.abs(dy)<5)return;
    if(!grab.active){
      grab.active=true;
      frame.setPointerCapture(grab.id);
      frame.classList.add('grabbing');
    }
    if(grab.piece)move(grab.piece,dx/transform.s,dy/transform.s);
    else{transform.x+=dx;transform.y+=dy;paint()}
    grab.x=e.clientX;grab.y=e.clientY;
  });
  function drop(){
    if(!grab)return;
    clickGuard=grab.active;
    frame.classList.remove('grabbing');
    grab=null;
    setTimeout(()=>{clickGuard=false},0);
  }
  ['pointerup','pointercancel','lostpointercapture'].forEach(ev=>window.addEventListener(ev,drop));
  frame.addEventListener('click',e=>{if(clickGuard){e.preventDefault();e.stopImmediatePropagation()}},true);
  document.addEventListener('keydown',e=>{
    if(!free||e.target===query||$('dialog[open]'))return;
    if(e.key==='Escape'){mode('grid');return}
    if(e.key===' '&&!e.target.closest('button')){e.preventDefault();hold=true}
    if(e.target!==frame&& !e.target.classList.contains('lift'))return;
    const d={ArrowLeft:[-24,0],ArrowRight:[24,0],ArrowUp:[0,-24],ArrowDown:[0,24]}[e.key];
    if(!d)return;
    e.preventDefault();
    if(e.target===frame){transform.x-=d[0];transform.y-=d[1];paint()}
    else move(e.target.closest('.work'),d[0],d[1]);
  });
  window.addEventListener('keyup',()=>{hold=false});
  window.addEventListener('blur',()=>{hold=false;drop()});
  frame.addEventListener('focusin',e=>{
    if(!free||!e.target.matches(':focus-visible')||e.target===frame)return;
    const bound=e.target.closest('.work')?.getBoundingClientRect(),box=frame.getBoundingClientRect();
    if(!bound||bound.left>box.left&&bound.right<box.right&&bound.top>box.top&&bound.bottom<box.bottom)return;
    transform.x+=box.left+box.width/2-bound.left-bound.width/2;
    transform.y+=box.top+box.height/2-bound.top-bound.height/2;
    paint();
  });
  window.addEventListener('resize',()=>arrange(true));
  document.fonts.ready.then(arrangeSoon);
  filter();

  const dialog=$('.asset-view'), image=$('.piece'), choices=$('#variations'), dl=$('#save-art');
  const related=$('#related'), edit=$('#edit'), about=$('#asset-info'), social=$('.social-preview');
  const next=all('[data-near]');
  let current=null,lastPhoto=0,shared='',activeAlbum=null;
  function part(variant=''){
    changeHash('#'+current+(variant?'/'+variant:''));
  }
  function showPhoto(delta){
    const a=activeAlbum;
    lastPhoto=cycle(lastPhoto+delta,a.pictures.length);
    const [slug,text,date,alt]=a.pictures[lastPhoto];
    $('#post-photo').src='../art/'+slug+'-1360.webp';
    $('#post-photo').alt=alt;
    $('#post-count').textContent=(lastPhoto+1)+' / '+a.pictures.length;
    $('#post-line').textContent=text;
    $('#post-time').textContent=date;
    part(lastPhoto?lastPhoto+1:'');
  }
  function versions(items,defaultKey,choose){
    choices.replaceChildren();choices.hidden=!items.length;
    const target=items.some(([k])=>k===selected)?selected:defaultKey;
    for(const [code,label] of items){
      const b=document.createElement('button');b.type='button';b.textContent=label;
      b.onclick=()=>{pressed([...choices.children],b);choose(code);part(code===defaultKey?'':code)};
      choices.append(b);
      if(code===target)b.dataset.first='true';
    }
    $('[data-first]',choices)?.click();
  }
  function showArt(src,label,alt){
    image.src=dl.href=asset(src.replace(/^\.\.\//,''));
    image.alt=alt;dl.download='Sneem-'+src.split('/').pop();
    $('span',dl).textContent=label;
  }
  let selected='';
  function open(id,pick='',direct=false){
    if(!Object.hasOwn(records,id))return;
    const c=get(id),[kind,key]=id.split('-');
    current=id;
    if(kind==='film'){if(dialog.open)dialog.close();exhibit(key);return}
    if(byID(id).hidden)setGroup('all');
    selected=pick;
    changeHash('#'+id,!direct&&!dialog.open);
    const family=matches.filter(t=>get(t.dataset.id).group===c.group);
    const at=family.indexOf(byID(id));
    $('.paging .count').textContent=pad(at+1)+' / '+pad(family.length);
    next.forEach(b=>{
      b.disabled=family.length===1;
      b.onclick=()=>open(family[cycle(at+Number(b.dataset.near),family.length)].dataset.id);
    });
    const panel=$('.art-panel');
    panel.dataset.kind=kind;
    delete panel.dataset.variant;
    $('#asset-kind').textContent=kind==='post'?'Facebook preview':c.kind;
    $('#asset-name').textContent=c.name;
    const desc=$('#asset-meta');
    const row=walks[key];
    related.hidden=!['poster','street'].includes(kind);
    dl.hidden=kind==='post';
    edit.hidden=kind!=='poster';
    $('#view-album').hidden=kind!=='post';
    $('#copy-post').hidden=!['poster','post'].includes(kind);
    social.hidden=kind!=='post';
    $('.large-preview').hidden=!social.hidden;
    about.textContent='';
    versions([]);
    if(kind==='poster'){
      desc.textContent='Sunday '+row.date+(key==='snow'?' · Winter study':' · Archive');
      versions([['post','Post'],['story','Story']],'post',fmt=>{
        showArt('../posters/'+key+'-'+fmt+'.png','Save PNG',row.alt);
        edit.href='../studio/index.html?walk='+key+'&format='+fmt;
        about.textContent='1080 × '+(fmt==='post'?'1350':'1920')+' pixels · '+(fmt==='post'?'Feed post':'Vertical story');
      });
      shared=row.caption;
    }else if(kind==='street'){
      desc.textContent='Dan Murphy’s Bar in the '+row.name+' film. The camera moves in over Sneem. The terrace comes into view with the street.';
      versions([['icon','Map symbol'],['street','Street print']],'street',v=>{
        const icon=v==='icon';
        showArt('../signs/'+key+'-'+v+'.webp',icon?'Save SVG':'Save WebP',icon?'Flat map symbol of Dan Murphy’s Bar with one lit window.':c.alt);
        if(icon){
          dl.href=asset('signs/'+key+'.svg');
          dl.download='Sneem-'+key+'-pub.svg';
        }
      });
      about.textContent='Illustration after N Chadwick, Geograph · CC BY-SA 2.0';
    }else if(kind==='logo'){
      desc.textContent=key==='walkers'?'One name, two walkers and a little space between them.':'A second signature with a loop, side pockets and two buckles.';
      versions([['night','On green'],['day','On paper'],['ink','One ink'],['single','Symbol']],'night',v=>{
        panel.dataset.variant=v;
        showArt('../marks/'+key+(v==='single'?'':'-'+v)+'.svg','Save SVG',c.alt);
      });
      about.textContent='The full logo pack includes SVG and PNG files.';
    }else if(kind==='kit'){
      desc.textContent=gear[key][1];
      showArt('../'+c.src,'Save WebP',c.alt);
      about.textContent='One of four hiking symbols used in the walk invitations.';
    }else if(kind==='post'){
      activeAlbum=albums.find(a=>a.id===key);
      desc.textContent='The first two photographs are a question and an answer. Step through the post to see what the group noticed next.';
      $('#published').textContent=activeAlbum.date+' · Preview';
      $('#post-caption').textContent=activeAlbum.caption;
      $('#album-url').href=$('#view-album').href=activeAlbum.album;
      $('#album-url').firstChild.nodeValue='All '+activeAlbum.count+' originals on Google Photos ';
      about.textContent='A layout preview using the original photographs. Nothing is posted to Facebook.';
      shared=activeAlbum.name+' · '+activeAlbum.date+'\n\n'+activeAlbum.caption+'\n\nOriginals on Google Photos\n'+activeAlbum.album;
      lastPhoto=activeAlbum.pictures[Number(pick)-1]?Number(pick)-1:0;showPhoto(0);
    }
    if(!related.hidden){
      $('span',related).textContent=kind==='poster'?'Watch film':'Follow the map';
      const when=kind==='poster'?0:row.chapters.at(-1)[1]-.25;
      related.href=asset('films/'+key+'.mp4')+'#t='+when.toFixed(2);
      related.onclick=e=>{
        if(e.ctrlKey||e.metaKey)return;
        e.preventDefault();dialog.close();changeHash('');exhibit(key,when);
      };
    }
    if(!dialog.open){dialog.returnValue='';dialog.showModal()}
    dialog.scrollTop=0;
  }
  $('#copy-post').onclick=()=>copy(shared);
  $('#link-art').onclick=copyLink;
  all('[data-flip]').forEach(b=>b.onclick=()=>showPhoto(Number(b.dataset.flip)));
  dialog.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey)return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
      const d=e.key==='ArrowLeft'?-1:1;
      e.preventDefault();
      if(!social.hidden)showPhoto(d);else next[d>0?1:0].click();
    }
  });
  dialog.addEventListener('close',()=>{
    // Back and Forward can land together in a single animation frame.
    if(dialog.open)return;
    if(dialog.returnValue!=='navigation'&&location.hash.split('/')[0]==='#'+current)returnTo();
    image.removeAttribute('src');$('#post-photo').removeAttribute('src');
  });
  dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.classList.contains('art-panel'))dialog.close()});
  $('.dismiss',dialog).onclick=()=>dialog.close();
  works.addEventListener('click',e=>{
    const a=e.target.closest('.work a:not([data-film])');
    if(!a||e.defaultPrevented||!dialog.showModal||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
    e.preventDefault();open(a.closest('.work').dataset.id);
  });
  function route(){
    const [id,pick]=location.hash.slice(1).split('/');
    if(id.startsWith('film-')){if(dialog.open)dialog.close('navigation');return}
    if(Object.hasOwn(records,id))open(id,pick,true);
    else if(dialog.open)dialog.close('navigation');
  }
  window.addEventListener('hashchange',route);
  route();
})();
