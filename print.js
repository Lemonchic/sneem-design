/* Letterpress layout for the screen. All sources are existing scene renders.
   Original photos are always drawn whole, with no crop, filter or overlay. */
(() => {
  'use strict';
  const {asset,save}=window.Club;
  const {walks}=window.Sneem;
  const cache=new Map();
  const serif='Tide,Georgia,serif';
  function preload(path){
    if(cache.has(path))return cache.get(path);
    const task=new Promise((yes,no)=>{
      const img=new Image();
      img.onload=()=>yes(img);
      img.onerror=()=>{cache.delete(path);no(new Error('Could not load '+path))};
      img.src=asset(path);
    });
    cache.set(path,task);
    return task;
  }
  function preset(k){
    const walk=walks[k];
    if(!walk)throw new Error('Unknown landscape');
    const date='Sunday '+walk.date.split(' ').slice(0,-1).join(' ');
    return {
      scene:k,date,title:walk.title,accent:walk.accent,footer:walk.sub,
      gear:walk.gear,format:'post',palette:'local',mark:'walkers',size:100,under:true
    };
  }
  function inkText(ctx,text,cx,cy,limit,size,ink,block=null){
    if(!text)return;
    const font=f=>{ctx.font='400 '+f+'px '+serif};
    ctx.fillStyle=ink;
    font(100);
    const measure=ctx.measureText(text);
    const width=Math.max(1,measure.width,measure.actualBoundingBoxLeft+measure.actualBoundingBoxRight);
    const px=Math.min(size,100*limit/width);
    font(px);
    const m=ctx.measureText(text);
    const left=m.actualBoundingBoxLeft,right=m.actualBoundingBoxRight;
    const x=cx+(left-right)/2;
    const base=cy+(m.actualBoundingBoxAscent-m.actualBoundingBoxDescent)/2;
    if(block){
      const half=Math.max(1,(left+right)*.5);
      const h=Math.max((m.actualBoundingBoxAscent+m.actualBoundingBoxDescent)*.51,px*.4);
      const pad=Math.min(px*.135,17);
      ctx.fillStyle=block;
      ctx.beginPath();
      ctx.moveTo(cx-half-pad*.65,cy-h+4);
      ctx.lineTo(cx+half+pad,cy-h-3);
      ctx.lineTo(cx+half+pad*.65,cy+h-3);
      ctx.lineTo(cx-half-pad,cy+h+5);
      ctx.closePath();ctx.fill();
      ctx.fillStyle=ink;
    }
    ctx.fillText(text,x,base);
  }
  function textWidth(ctx,text,size){
    ctx.font='400 '+size+'px '+serif;
    return ctx.measureText(text).width;
  }
  function inBox(ctx,img,x,y,w,h){
    const scale=Math.min(w/img.naturalWidth,h/img.naturalHeight);
    const iw=img.naturalWidth*scale,ih=img.naturalHeight*scale;
    ctx.drawImage(img,x+(w-iw)/2,y+(h-ih)/2,iw,ih);
  }
  function place(ctx,opts,gear,palette,start,span){
    const {ink,berry,wash}=palette;
    const {date,title,accent,size}=opts;
    const height=span*(size/100);
    const pY=frac=>start+span/2+height*(frac-.5);
    const showFirst=date||gear;
    const extra=showFirst?0:-.14;
    if(showFirst){
      const thumb=Math.min(141,height*.284);
      const block=gear?thumb+(date?21:0):0;
      const limit=930-block;
      const px=Math.min(91,height*.208);
      const w=Math.min(limit,textWidth(ctx,date,px));
      const y=pY((title||accent)?(title&&accent ? .163:.282):.5);
      if(gear){
        ctx.save();
        ctx.globalCompositeOperation='darken';
        inBox(ctx,gear,540-(block+w)/2,y-thumb/2,thumb,thumb);
        ctx.restore();
      }
      inkText(ctx,date,540+block/2,y,limit,px,berry);
    }
    if(title){
      const y=showFirst?(accent ? .522:.672):(accent ? .295:.5);
      inkText(ctx,title,540,pY(y),954,Math.min(177,height*.353),ink);
    }
    if(accent){
      const y=title ? .854+extra : (showFirst ? .695:.5);
      inkText(ctx,accent,540,pY(y),908,Math.min(153,height*.295),berry,opts.under?wash:null);
    }
  }

  async function render(canvas,opts,photo=null){
    const h=opts.format==='story'?1920:1350;
    const k=opts.scene, story=h===1920;
    const palette=walks[opts.palette]||walks[k];
    const [image,gear,mark]=await Promise.all([
      photo||preload('hills/'+k+'.webp'),
      opts.gear==='none'?null:preload('marks/'+opts.gear+'.webp'),
      preload('marks/'+opts.mark+(photo?'-day':'-night')+'.svg'),
      document.fonts.load('400 100px Tide'),document.fonts.load('750 40px Manrope')
    ]);
    const result=document.createElement('canvas');
    result.width=1080;result.height=h;
    const ctx=result.getContext('2d',{alpha:false});
    ctx.imageSmoothingQuality='high';
    if(photo){
      ctx.fillStyle='#f7f3e9';
      ctx.fillRect(0,0,1080,h);
      const photoTop=story?611:426;
      const footSpace=story?193:142;
      inBox(ctx,image,0,photoTop,1080,h-photoTop-footSpace);
      place(ctx,opts,gear,palette,story?54:39,story?485:335);
    }else{
      const y=story?0:({beara:282,atlantic:231,river:222,oak:214,snow:238})[k];
      ctx.drawImage(image,0,y,1080,h,0,0,1080,h);
      const titleSpace=story?615:(k==='oak'?414:456);
      place(ctx,opts,gear,palette,story?100:43,titleSpace);
      const fade=ctx.createLinearGradient(0,h-260,0,h);
      fade.addColorStop(0,'rgba(9,28,34,0)');fade.addColorStop(1,'rgba(7,28,32,.89)');
      ctx.fillStyle=fade;ctx.fillRect(0,h-262,1080,262);
    }
    const bottom=h-(story?114:82);
    inBox(ctx,mark,55,bottom-41,291,80);
    if(opts.footer){
      const s=Math.min(51,100*620/textWidth(ctx,opts.footer,100));
      const width=textWidth(ctx,opts.footer,s);
      inkText(ctx,opts.footer,1021-width/2,bottom,619,s,photo?palette.ink:'#fff5da');
    }
    canvas.width=1080;canvas.height=h;
    canvas.getContext('2d',{alpha:false}).drawImage(result,0,0);
    return canvas;
  }
  function exportPNG(canvas,filename){
    return new Promise((resolve,reject)=>{
      canvas.toBlob(blob=>{
        if(!blob){reject(new Error('PNG unavailable'));return}
        save(blob,filename+'.png');
        resolve();
      },'image/png');
    });
  }
  const lines=opts=>[opts.date,[opts.title,opts.accent].filter(Boolean).join(' '),opts.footer,'Sneem Walking Club'].filter(Boolean).join('\n');
  window.Letterpress={render,preset,exportPNG,lines};
})();
