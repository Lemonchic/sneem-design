/* The collection remains a normal scrollable document. Only the visible
   skyline and explicitly started film should be running. */
(() => {
  'use strict';
  const { $,all,pad,asset,cycle,pressed,reduced,toggle }=window.Club;
  const { walks,hills,albums }=window.Sneem;
  const saveData=!!navigator.connection?.saveData;
  function landscape(){
    const section=$('#opening'), picture=$('.panorama picture');
    const slots=all('.panorama video'), btn=$('#run-hill');
    const wide=matchMedia('(min-aspect-ratio: 9/10)');
    const label=name=>walks[name].name;
    const variant=()=>wide.matches?'wide':'narrow';
    const choose=i=>'hills/'+hills[i]+'-'+variant();
    const requested=new URLSearchParams(location.search).get('landscape');
    let active=null,visible=false,index=Math.max(0,hills.indexOf(requested)),busy=false,epoch=0;
    let running=!reduced.matches&&!saveData,altRAF=0;
    const onStage=()=>visible&&!document.hidden&&!$('#cinema').open;
    const canPlay=()=>running&&onStage();
    function stampLocation(){
      const walk=hills[index];
      const action=$('.watch');
      action.dataset.film=walk;
      action.href=asset('films/'+walk+'.mp4');
      action.setAttribute('aria-label','Watch '+label(walk)+' with sound');
      $('.location .place').textContent=label(walk);
      $('.location .conditions').textContent=walks[walk].weather;
      $('.weather b').textContent=pad(index+1);
      toggle(btn,running,'the landscapes');
    }
    function still(){
      $('source',picture).srcset=asset('hills/'+hills[index]+'-wide.webp');
      $('img',picture).src=asset('hills/'+hills[index]+'-narrow.webp');
      picture.classList.remove('painted');
      for(const v of slots){v.className='';v.pause()}
      active=null;
    }
    function prepare(v,i){
      const base=choose(i);
      if(v.dataset.take===base&&!v.error)return;
      v.dataset.take=base;
      v.muted=true;
      v.preload='auto';
      v.src=asset(base+'.mp4');
      v.load();
    }
    function launch(i,play=true){
      const id=++epoch;
      index=cycle(i,hills.length);
      busy=false;
      if(!play||!canPlay()){still();stampLocation();return}
      const next=slots.find(v=>v!==active);
      busy=true;
      prepare(next,index);
      if(next.currentTime>.05)next.currentTime=0;
      next.play().then(()=>{
        if(id!==epoch||!canPlay())return;
        if(active){active.className='back';active.pause()}
        active=next;
        cancelAnimationFrame(altRAF);
        altRAF=requestAnimationFrame(()=>{
          if(id!==epoch)return;
          next.className='front';
          picture.classList.add('painted');
          stampLocation();busy=false;
        });
      }).catch(e=>{
        if(id!==epoch||e.name==='AbortError')return;
        busy=running=false;
        still();stampLocation();
      });
    }
    function sync(){
      stampLocation();
      if(!canPlay()){
        ++epoch;busy=false;
        for(const v of slots)v.pause();
        if(!active?.classList.contains('front'))still();
        return;
      }
      if(busy)return;
      if(!active||active.dataset.take!==choose(index))launch(index);
      else if(active.ended)launch(index+1);
      else active.play().catch(e=>{if(e.name!=='AbortError'){running=false;stampLocation()}});
    }
    for(const v of slots){
      v.defaultMuted=true;v.muted=true;
      v.addEventListener('ended',()=>{if(v===active&&canPlay()&&!busy)launch(index+1)});
      v.addEventListener('timeupdate',()=>{
        if(v!==active||busy||!canPlay()||saveData||v.paused||!(v.duration-v.currentTime<1.6))return;
        const upcoming=slots.find(o=>o!==active);
        upcoming.className='';
        prepare(upcoming,cycle(index+1,hills.length));
      });
    }
    btn.onclick=()=>{running=!running;sync()};
    btn.hidden=false;$('.weather').hidden=false;
    all('[data-direction]').forEach(b=>b.onclick=()=>launch(index+Number(b.dataset.direction)));
    if('IntersectionObserver' in window){
      new IntersectionObserver(rows=>{
        const entry=rows[rows.length-1];
        visible=entry.isIntersecting&&entry.intersectionRatio>.03;sync();
      },{threshold:[0,.04]}).observe(section);
    }else{visible=true;sync()}
    reduced.addEventListener('change',()=>{running=!reduced.matches&&!saveData;sync()});
    wide.addEventListener('change',()=>launch(index));
    document.addEventListener('visibilitychange',sync);
    document.addEventListener('cinema:open',sync);
    document.addEventListener('cinema:close',sync);
    window.addEventListener('pageshow',sync);
    if(requested&&index>0)still();
    stampLocation();
  }
  function browse(){
    const row=$('#invitations'),tiles=all('.movie',row);
    const div=$('.browse'),[before,after]=all('[data-browse]',div);
    function size(){
      const last=row.scrollWidth-row.clientWidth;
      div.hidden=last<2;
      before.disabled=row.scrollLeft<2;
      after.disabled=row.scrollLeft>=last-2;
    }
    function turn(forward){
      const offset=row.scrollLeft,limit=row.scrollWidth-row.clientWidth;
      const stops=tiles.map(t=>Math.min(limit,t.offsetLeft-tiles[0].offsetLeft));
      const target=forward?stops.find(x=>x>offset+2):stops.reverse().find(x=>x<offset-2);
      if(target!=null)row.scrollTo({left:target,behavior:reduced.matches?'auto':'smooth'});
    }
    before.onclick=()=>turn(false);
    after.onclick=()=>turn(true);
    row.addEventListener('scroll',size,{passive:true});
    window.addEventListener('resize',size);
    if(window.ResizeObserver)new ResizeObserver(size).observe(row);
    size();
  }
  function signs(){
    const slider=$('#amount'),display=$('.exposure'),angles=all('[data-street]');
    const link=$('#arrival'), pub=$('.door-back'), icon=$('.door-front');
    function register(){
      display.style.setProperty('--at',slider.value+'%');
      slider.setAttribute('aria-valuetext',slider.value+'% symbol, '+(100-Number(slider.value))+'% print');
    }
    function show(i){
      const b=angles[cycle(i,angles.length)],slug=b.dataset.street,info=walks[slug];
      const time=info.chapters.at(-1)[1]-.25;
      pressed(angles,b);
      $('.street-caption').textContent=info.name;
      icon.src=asset('signs/'+slug+'-icon.webp');
      pub.src=asset('signs/'+slug+'-street.webp');
      pub.alt='Dan Murphy’s Bar and the side terrace in the '+info.name+' print.';
      link.href=asset('films/'+slug+'.mp4')+'#t='+time.toFixed(2);
      link.dataset.film=slug;
      link.dataset.at=time.toFixed(2);
      register();
    }
    slider.oninput=register;
    all('[data-side]').forEach(b=>b.onclick=()=>{slider.value=b.dataset.side;register()});
    angles.forEach((b,i)=>b.onclick=()=>show(i));
    register();
  }
  function identity(){
    const area=$('.mark-paper'), logo=$('#identity-mark');
    const names=all('[data-logo]'), colours=all('button[data-paper]');
    let mark='walkers',variant='night';
    function change(){
      area.dataset.paper=variant;
      logo.src='marks/'+mark+'-'+variant+'.svg';
      logo.alt='Sneem Walking Club · '+(mark==='walkers'?'Walking pair':'Hill pack')+
        ' · '+({day:'On paper',night:'On green',ink:'One ink'})[variant];
    }
    names.forEach(b=>b.onclick=()=>{mark=b.dataset.logo;pressed(names,b);change()});
    colours.forEach(b=>b.onclick=()=>{variant=b.dataset.paper;pressed(colours,b);change()});
    const type=$('.specimen'),field=$('#type-name'),knobs=all('.adjust input');
    const examples=['Caherdaniel','Dromid','Knockatee','Derrycunnihy','Sneem'];
    const measure=document.createElement('span');
    measure.style.cssText='position:absolute;visibility:hidden;white-space:pre;top:0;left:0;pointer-events:none;line-height:1;font-family:Tide,Georgia,serif;font-size:100px;font-weight:400;letter-spacing:-.02em';
    measure.setAttribute('aria-hidden','true');
    function fit(){
      const [width,lean,tide]=knobs.map(k=>+k.value);
      type.style.setProperty('--wd',width);
      type.style.setProperty('--ln',-lean);
      type.style.setProperty('--td',tide);
      measure.style.fontVariationSettings=getComputedStyle(field).fontVariationSettings;
      measure.textContent=field.value||field.placeholder;
      type.append(measure);
      // Leave space for the leading serif and the far side of the final slant.
      const size=Math.max(12,Math.min(field.clientHeight*.875,100*field.clientWidth/(measure.getBoundingClientRect().width+34)));
      measure.remove();
      field.style.fontSize=size.toFixed(2)+'px';
    }
    knobs.forEach(knob=>knob.addEventListener('input',fit));
    field.addEventListener('input',fit);
    field.addEventListener('focus',()=>field.select());
    $('#next-name').onclick=()=>{field.value=examples[(examples.indexOf(field.value)+1)%examples.length];fit()};
    $('#type-reset').onclick=()=>{field.value=field.defaultValue;knobs.forEach(k=>k.value=k.defaultValue);fit()};
    document.fonts.ready.then(fit);
    if(window.ResizeObserver)new ResizeObserver(fit).observe($('.sample-line'));else window.addEventListener('resize',fit);
    fit();
  }
  function after(){
    let book=0,page=0;
    const photo=$('#snapshot'),links=all('[data-album]'),original=$('#original-link');
    function render(step){
      const album=albums[book];
      page=cycle(page+step,album.pictures.length);
      const [id,words,clock,alt]=album.pictures[page];
      photo.src='art/'+id+'-1360.webp';
      photo.alt=alt;
      $('#shot-n').textContent=pad(page+1)+' / '+pad(album.pictures.length);
      $('#taken').textContent=album.date+' · '+clock;
      $('#words').textContent=words;
      $('#social-link').href='board/index.html#post-'+album.id;
      original.href=album.album;
      original.firstChild.nodeValue=album.count+' originals on Google Photos ';
      pressed(links,links[book]);
    }
    $('#last-shot').onclick=()=>render(-1);
    $('#next-shot').onclick=()=>render(1);
    links.forEach((b,i)=>b.onclick=()=>{book=i;page=0;render(0)});
    let drag;
    photo.addEventListener('touchstart',e=>drag=e.touches.length===1?e.touches[0]:null,{passive:true});
    photo.addEventListener('touchend',e=>{
      if(!drag)return;
      const end=e.changedTouches[0];
      const dx=end.clientX-drag.clientX;
      if(Math.abs(dx)>Math.max(45,1.3*Math.abs(end.clientY-drag.clientY)))render(dx<0?1:-1);
      drag=null;
    },{passive:true});
  }
  landscape();browse();signs();identity();after();
})();
