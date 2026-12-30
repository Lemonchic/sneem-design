/* Shared controls and the single, on-demand film player. */
(() => {
  'use strict';
  const $ = (s,p=document) => p.querySelector(s);
  const all = (s,p=document) => [...p.querySelectorAll(s)];
  const root = document.documentElement.dataset.root;
  const asset = path => {
    const tag=window.Sneem.versions?.[path];
    return root+path+(tag?'?v='+tag:'');
  };
  const pad = x => String(x).padStart(2,'0');
  const stamp = t => Math.floor(t/60)+':'+pad(Math.floor(t%60));
  const cycle = (i,n) => ((i%n)+n)%n;
  const pressed = (buttons,current) => buttons.forEach(b => b.setAttribute('aria-pressed',String(b===current)));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const toggle = (btn,on,item) => {
    btn.dataset.playing=String(on);
    btn.setAttribute('aria-label',(on?'Pause ':'Play ')+item);
    btn.title=btn.getAttribute('aria-label');
  };
  let timer;
  function notice(words){
    const toast=$('.toast');
    toast.textContent=words;
    const container=$('dialog[open]')||document.body;
    if(toast.parentNode!==container)container.append(toast);
    toast.classList.add('up');
    clearTimeout(timer);
    timer=setTimeout(()=>toast.classList.remove('up'),2300);
  }
  async function copy(words){
    try{
      await navigator.clipboard.writeText(words);
    }catch{
      const box=document.createElement('textarea');
      box.value=words;
      const previous=document.activeElement;
      ($('dialog[open]')||document.body).append(box);
      box.select();
      let done=false;
      try{done=document.execCommand('copy')}catch{}
      box.remove();
      previous?.focus({preventScroll:true});
      if(!done){window.prompt('Copy the text below',words);return}
    }
    notice('Copied to clipboard');
  }
  function save(blob,name){
    if(!blob){notice('Could not prepare the file. Try again.');return}
    const link=document.createElement('a');
    link.download=name;
    link.href=URL.createObjectURL(blob);
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(()=>URL.revokeObjectURL(link.href),45000);
  }
  function changeHash(hash,open=false){
    try{
      const path=location.pathname+location.search+hash;
      if(open&&!history.state?.sneemOverlay&&location.protocol!=='file:'){
        history.pushState({sneemOverlay:true},'',path);
      }else history.replaceState(history.state,'',path);
    }catch{}
  }
  function returnTo(hash=''){
    if(history.state?.sneemOverlay)history.back();
    else changeHash(hash);
  }
  function copyLink(){
    const url=new URL($('link[rel=canonical]').href);
    url.hash=location.hash;
    copy(url.href);
  }
  const screen=$('#cinema');
  window.Club={$,all,pad,stamp,cycle,pressed,root,asset,reduced,toggle,notice,copy,save,changeHash,returnTo,copyLink};
  if(!screen)return;
  const films=window.Sneem.films;
  const singles=Object.keys(films), series=window.Sneem.screening;
  let sequence=singles;
  const video=$('video',screen), stepper=$('.seek',screen);
  const summary=$('#film-summary'), saveFilm=$('#save-film'), maker=$('#make-film');
  let key='',previousHash='',lastCue=-2,session=0;
  function focusCue(){
    if(!films[key])return;
    const stops=films[key].chapters;
    let active=-1;
    for(let i=0;i<stops.length;i++) if(video.currentTime+.035>=stops[i][1])active=i;
    if(active===lastCue)return;
    lastCue=active;
    pressed([...stepper.children],stepper.children[active]);
  }
  const share=$('#link-film');
  share.onclick=copyLink;
  function pointTo(seconds,open=false){
    const t=Math.max(0,Math.min(seconds||0,films[key].seconds-.1));
    const handle=sequence===series&&key===series[0]&&t===0?'sundays':key;
    changeHash('#film-'+handle+(t>0?'-'+Number(t.toFixed(3)):''),open);
    $('span',share).textContent=t>0?'Copy link at '+stamp(t):'Copy link';
  }
  function startAt(seconds){
    if(!Number.isFinite(seconds))seconds=0;
    video.currentTime=Math.max(0,Math.min(seconds,films[key].seconds-.1));
    pointTo(seconds);
    focusCue();
    video.play().catch(()=>{});
  }
  function exhibit(slug,seconds=0,start=true,playlist=false){
    if(!Object.hasOwn(films,slug))return;
    sequence=playlist&&series.includes(slug)?series:singles;
    const item=films[slug];
    const epoch=++session;
    const opening=!screen.open&&start;
    if(!screen.open){
      previousHash=location.hash.startsWith('#film-')?'':location.hash;
      screen.returnValue='';
      screen.showModal();
      document.dispatchEvent(new Event('cinema:open'));
    }
    key=slug;
    video.pause();
    lastCue=-2;
    $('.transcript',screen).open=false;
    const order=sequence.indexOf(key)+1;
    const position=$('#film-position');
    position.textContent=pad(order)+' / '+pad(sequence.length);
    position.setAttribute('aria-label',(playlist?'Five Sundays, film ':'Film ')+order+' of '+sequence.length);
    $('#film-date').textContent=item.date+(slug==='horizons'?' · 12 seconds · Silent':slug==='snow'?' · Study':' · Archive');
    $('#film-name').textContent=item.name;
    summary.textContent=item.note;
    $('#film-music').hidden=!item.music;
    $('#film-music').textContent=item.music?'Original score · '+item.music:'';
    $('.transcript p').textContent=item.detail;
    $('.transcript ol').replaceChildren(...item.cues.map(label=>{
      const line=document.createElement('li');
      line.textContent=label;
      return line;
    }));
    stepper.replaceChildren(...item.chapters.map(([label,at])=>{
      const b=document.createElement('button');
      b.textContent=label;
      b.setAttribute('aria-label',label+' at '+stamp(at));
      b.addEventListener('click',()=>startAt(at));
      return b;
    }));
    saveFilm.href=asset('films/'+key+'.mp4');
    saveFilm.download='Sneem-'+item.name.replaceAll(' ','-')+'.mp4';
    maker.href=root+'studio/index.html?walk='+(key==='horizons'?'beara':key);
    video.poster=asset('films/'+key+'.jpg');
    video.replaceChildren();
    if(location.protocol!=='file:'){
      const track=document.createElement('track');
      track.kind='captions';track.label='English';track.srclang='en';
      track.src=asset('films/'+key+'.vtt');
      video.append(track);
    }
    video.src=saveFilm.href;
    video.onloadedmetadata=()=>{
      if(epoch!==session)return;
      if(seconds>0)video.currentTime=Math.min(item.seconds-.05,seconds);
      focusCue();
    };
    video.onerror=()=>{
      if(epoch===session&&screen.open)summary.textContent='The film could not load here. Use Save film to open the MP4 on your device.';
    };
    video.preload='metadata';
    video.load();
    if(start)video.play().catch(()=>{});
    screen.scrollTop=0;
    pointTo(seconds,opening);
    focusCue();
  }
  function next(n){
    exhibit(sequence[cycle(sequence.indexOf(key)+n,sequence.length)],0,true,sequence===series);
  }
  video.addEventListener('ended',()=>{
    if(!video.ended||!screen.open||sequence!==series||document.hidden)return;
    if(sequence.indexOf(key)<sequence.length-1)next(1);
  });
  screen.addEventListener('close',()=>{
    // A rapid Forward can reopen the film before the older close event runs.
    if(screen.open)return;
    session++;
    video.pause();video.onloadedmetadata=null;video.onerror=null;
    video.removeAttribute('src');video.removeAttribute('poster');video.replaceChildren();video.load();
    if(screen.returnValue!=='navigation'&&location.hash.startsWith('#film-'))returnTo(previousHash);
    document.dispatchEvent(new Event('cinema:close'));
  });
  screen.addEventListener('keydown',e=>{
    if(e.target===video||e.altKey||e.metaKey||e.ctrlKey)return;
    if(['ArrowRight','ArrowLeft'].includes(e.key)){
      e.preventDefault();next(e.key==='ArrowRight'?1:-1);
    }
  });
  $('.dismiss',screen).addEventListener('click',()=>screen.close());
  screen.addEventListener('click',e=>{if(e.target===screen||e.target.classList.contains('cinema-page'))screen.close()});
  all('[data-change]',screen).forEach(b=>b.onclick=()=>next(+b.dataset.change));
  video.addEventListener('timeupdate',focusCue);
  video.addEventListener('seeked',focusCue);
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-film]');
    if(!a||e.defaultPrevented||e.metaKey||e.ctrlKey||e.altKey||e.shiftKey||!screen.showModal)return;
    e.preventDefault();
    exhibit(a.dataset.film,Number(a.dataset.at||0),true,a.hasAttribute('data-series'));
  });
  function readHash(){
    const match=/^#film-([a-z]+)(?:-(\d+(?:\.\d+)?))?$/.exec(location.hash);
    if(match?.[1]==='sundays')exhibit(series[0],0,false,true);
    else if(match)exhibit(match[1],Number(match[2]||0),false);
    else if(screen.open)screen.close('navigation');
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)video.pause()});
  window.addEventListener('hashchange',readHash);
  window.Club.exhibit=exhibit;
  readHash();
})();
