/* Around Sneem. North is up in the source field, distances are in metres.
   All coordinates, heights and colours are local, including when opened from disk. */
(() => {
  'use strict';
  const clamp=(a,b,x)=>Math.max(a,Math.min(b,x));
  const ease=t=>t*t*(3-2*t);
  const tau=Math.PI*2;
  const mix=(a,b,t)=>a+(b-a)*t;
  // The verifier runs this same projection against the built height field.
  if(typeof document==='undefined'){
    module.exports={buildField,project,visiblePoint,camera};
    return;
  }
  const page=document.querySelector('#map');
  if(!page)return;
  const get=q=>page.querySelector(q);
  const all=q=>[...page.querySelectorAll(q)];
  const root=get('.valley-map'), model=get('.model'), pen=get('.pen');
  const menu=get('.trails'), controls=get('.aspects'), overhead=get('.viewpoint');
  const buttons=all('[data-trail]'), notes=all('.trail-note'), flag=get('.village');
  const north=get('.north'), cloud=get('.vapour');
  const motion=window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced=()=>motion.matches||navigator.connection?.saveData;
  const colours=['#842d47','#762e49','#812e3d'];
  const copy=['The Kerry Way runs west and east through Sneem.',
    'The Lomanagh Loop lies west of Sneem.',
    'The Fermoyle Loop curves north from Sneem.'];
  const loadImage=async url=>{
    const image=new Image();
    image.src=url;
    await image.decode();
    return image;
  };
  function samples(image){
    const sheet=document.createElement('canvas');
    sheet.width=image.width;
    sheet.height=image.height;
    const ctx=sheet.getContext('2d',{willReadFrequently:true});
    ctx.drawImage(image,0,0);
    const pixels=ctx.getImageData(0,0,sheet.width,sheet.height).data;
    sheet.width=sheet.height=1;
    return pixels;
  }
  function buildField(data,grey,print,bytes=samples(grey)){
    const n=grey.width;
    const heights=new Uint16Array(n*n);
    const {interval,unit,radius}=data;
    if(n!==grey.height||interval*(n-1)!==radius*2)throw Error('Mismatched elevation grid');
    for(let i=0;i<heights.length;i++)heights[i]=bytes[4*i]*unit;
    function altitude(x,y){
      const u=clamp(0,n-1.0001,(x+radius)/interval);
      const v=clamp(0,n-1.0001,(y+radius)/interval);
      const a=u|0,b=v|0,index=b*n+a;
      return mix(mix(heights[index],heights[index+1],u-a),
                 mix(heights[index+n],heights[index+n+1],u-a),v-b);
    }
    function follow(line){
      // Densify long surveyed straights so that ink follows the actual hills.
      let length=0;
      const path=[];
      for(let j=0;j<line.length;j++){
        const [x,y]=line[j];
        const [x0,y0]=j?line[j-1]:[x,y];
        const span=Math.hypot(x-x0,y-y0), steps=Math.max(1,Math.ceil(span/42));
        for(let i=1;i<=steps;i++){
          const a=mix(x0,x,i/steps), b=mix(y0,y,i/steps);
          length+=span/steps;
          path.push([a,b,altitude(a,b),length]);
        }
      }
      return {path,length};
    }
    const roads=data.roads.map(follow);
    // Order possible label anchors once, from the preferred bend outwards.
    const signs=[[1,'R568',4340],[0,'N70',5420],[2,'N70',7360]].map(([i,name,s])=>{
      const choices=roads[i].path.filter(p=>p[3]>=1700);
      choices.sort((a,b)=>Math.abs(a[3]-s)-Math.abs(b[3]-s));
      return {name,choices};
    });
    return {radius,altitude,grey,print,heights,n,unit,interval,roads,signs,
      trails:data.paths.map(group=>group.map(follow))};
  }
  // The elevation, shore, traced survey and pub share a single camera.
  function project(v,x,y,z){
    const a=x-v.x,b=y-v.y;
    const u=a*v.cos-b*v.sin,w=a*v.sin+b*v.cos;
    const k=v.scale/(1-w*v.ct/v.lens);
    return [v.mx+u*k,v.my+(w*v.st-z*v.raise*v.ct)*k];
  }
  const VS='#version 300 es\n'+[
    'precision highp float;',
    'in vec2 point;',
    'uniform highp sampler2D heightmap;',
    'uniform vec4 bearing, frame, eye, field;',
    'out vec2 uv;',
    'out vec3 plain;',
    'out float ridge;',
    'void main(){',
    ' vec2 st=point/field.x+.5;',
    ' uv=(st*(field.z-1.)+.5)/field.z;',
    ' vec2 xy=point-eye.xy;',
    ' vec2 terrain=(st*(field.y-1.)+.5)/field.y;',
    ' float h=textureLod(heightmap,terrain,0.).x*255.*field.w;',
    ' float x=dot(xy,vec2(bearing.x,-bearing.y));',
    ' float v=dot(xy,bearing.yx);',
    ' float w=1.-v*bearing.w/eye.w;',
    ' float y=v*bearing.z-h*eye.z*bearing.w;',
    ' float depth=v*bearing.w+h*eye.z*bearing.z;',
    ' gl_Position=vec4(x*frame.x+w*frame.w,-y*frame.y+w*frame.z,-depth/53000.,w);',
    // Project the unraised mesh onto the ink sheet. The sheet is sampled
    // by the visible face of the mountain, never by a hidden road behind it.
    ' plain=vec3(.5*(gl_Position.x+w),.5*(w*(1.-frame.z)+v*bearing.z*frame.y),w);',
    ' ridge=clamp(-v*frame.y,0.,1.5);',
    '}'
  ].join('\n');
  const FS='#version 300 es\n'+[
    'precision highp float;',
    'uniform sampler2D ink, lines;',
    'uniform float coverage;',
    'in vec3 plain;',
    'in vec2 uv;',
    'in float ridge;',
    'out vec4 printColor;',
    'void main(){',
    ' vec3 c=texture(ink,uv).rgb;',
    ' float air=smoothstep(.64,1.51,ridge)*.23;',
    ' float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));',
    ' c=mix(c,vec3(.913,.899,.815),air)+.018*(grain-.5);',
    ' vec2 st=plain.xy/plain.z*vec2(1.,coverage);',
    ' vec4 paint=texture(lines,st);',
    ' if(st.y>1.) paint=vec4(0.);',
    ' printColor=vec4(c*(1.-paint.a)+paint.rgb,1.);',
    '}'
  ].join('\n');

  function hardware(canvas,d){
    const gl=canvas.getContext('webgl2',{antialias:false,alpha:false,powerPreference:'low-power'});
    if(!gl)return null;
    const program=gl.createProgram();
    function shader(which,src){
      const item=gl.createShader(which);
      gl.shaderSource(item,src);
      gl.compileShader(item);
      if(!gl.getShaderParameter(item,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(item));
      gl.attachShader(program,item);
      gl.deleteShader(item);
    }
    shader(gl.VERTEX_SHADER,VS);
    shader(gl.FRAGMENT_SHADER,FS);
    gl.linkProgram(program);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const at=k=>gl.getUniformLocation(program,k);
    const heading=at('bearing'),frame=at('frame'),eye=at('eye');
    gl.uniform4f(at('field'),d.radius*2,d.n,d.print.width,d.unit);
    gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    function texture(i,name,source){
      const t=gl.createTexture();
      gl.activeTexture(gl.TEXTURE0+i);
      gl.bindTexture(gl.TEXTURE_2D,t);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,i?gl.LINEAR_MIPMAP_LINEAR:gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      if(i)gl.generateMipmap(gl.TEXTURE_2D);
      gl.uniform1i(at(name),i);
    }
    texture(0,'heightmap',d.grey);
    texture(1,'ink',d.print);
    const coverage=at('coverage');
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
    gl.uniform1i(at('lines'),2);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    let pw=0,ph=0;
    const vertex=gl.getAttribLocation(program,'point');
    function geometry(steps,step){
      const n=steps+1;
      const points=new Float32Array(2*n*n),tri=new Uint32Array(6*steps*steps);
      for(let y=0,t=0;y<n;y++){
        for(let x=0;x<n;x++){
          const p=y*n+x;
          points[p*2]=(x-steps/2)*step;
          points[p*2+1]=(y-steps/2)*step;
          if(x===steps||y===steps)continue;
          tri[t++]=p;tri[t++]=p+n;tri[t++]=p+1;
          tri[t++]=p+1;tri[t++]=p+n;tri[t++]=p+n+1;
        }
      }
      const vao=gl.createVertexArray();
      gl.bindVertexArray(vao);
      gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ARRAY_BUFFER,points,gl.STATIC_DRAW);
      gl.enableVertexAttribArray(vertex);
      gl.vertexAttribPointer(vertex,2,gl.FLOAT,false,0,0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,tri,gl.STATIC_DRAW);
      return [vao,tri.length];
    }
    const wide=geometry(384,100),near=geometry(408,50);
    gl.clearColor(.969,.953,.916,1);
    gl.enable(gl.DEPTH_TEST);
    if(gl.getError()!==gl.NO_ERROR)throw Error('Relief cannot be drawn');
    return (v,w,h,coat)=>{
      const sheet=coat.canvas;
      if(pw!==sheet.width||ph!==sheet.height){
        pw=sheet.width;ph=sheet.height;
        gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,pw,ph,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
      }
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,sheet);
      gl.uniform1f(coverage,h/ph);
      if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
      gl.viewport(0,0,w,h);
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
      gl.uniform4f(heading,v.cos,v.sin,v.st,v.ct);
      gl.uniform4f(frame,2*v.scale/v.w,2*v.scale/v.h,1-2*v.my/v.h,2*v.mx/v.w-1);
      gl.uniform4f(eye,v.x,v.y,v.raise,v.lens);
      const [vao,num]=(v.w/v.scale<11200&&v.h/v.scale<6500)?near:wide;
      gl.bindVertexArray(vao);
      gl.drawElements(gl.TRIANGLES,num,gl.UNSIGNED_INT,0);
    };
  }

  // A scanline fallback for software-only browsers and lost WebGL contexts.
  // Read the same 3D field front to back. Each column keeps its own skyline.
  function software(canvas,d){
    const c=canvas.getContext('2d',{alpha:false});
    const atlas=new Uint32Array(samples(d.print).buffer);
    const n=d.print.width, texel=(n-1)/(2*d.radius), R=d.radius;
    let frame;
    return (v,width,height,coat,changing)=>{
      const factor=Math.min(1,(changing?640:1640)/width,(changing?400:950)/height);
      const w=Math.round(width*factor),h=Math.round(height*factor);
      if(!frame||w!==canvas.width||h!==canvas.height){
        canvas.width=w;canvas.height=h;
        frame=c.createImageData(w,h);
      }
      const marks=coat.getImageData(0,0,coat.canvas.width,coat.canvas.height).data;
      const out=new Uint32Array(frame.data.buffer);
      const air=new Int32Array(w);
      air.fill(h);
      out.fill(0xffe9f3f7);
      const world=v.w/w/v.scale;
      const st=v.st,ct=v.ct;
      const far=Math.min(R*1.32,1.3*v.my/v.scale/st);
      const near=Math.min(R*1.28,(v.h-v.my)/v.scale/st+2600*ct);
      for(let b=near;b> -far;b-=Math.max(9,world*(changing?1.16:.75))){
        const f=1-b*ct/v.lens, dx=world*f*v.cos,dy=-world*f*v.sin;
        const left=v.mx*w/v.w-.5;
        let x=v.x+b*v.sin-left*dx,y=v.y+b*v.cos-left*dy;
        const row=(v.my+v.scale*b*st/f)*h/v.h;
        const z=ct*v.raise*v.scale/f*h/v.h;
        // The unraised row is the same ground coordinate used by WebGL.
        const jInk=Math.round(row*height/h-.5);
        const offset=jInk>=0&&jInk<coat.canvas.height?jInk*width:-1;
        for(let i=0;i<w;i++,x+=dx,y+=dy){
          if(!air[i]||Math.abs(x)>R||Math.abs(y)>R)continue;
          const top=Math.max(0,Math.round(row-z*d.altitude(x,y)));
          if(top>=air[i])continue;
          const u=Math.round((x+R)*texel),t=Math.round((y+R)*texel);
          const rgb=atlas[t*n+u];
          const p=4*(offset+Math.floor((i+.5)*width/w));
          const alpha=offset<0?0:marks[p+3]/255;
          for(let j=air[i]-1;j>=top;j--){
            const idx=j*w+i;
            out[idx]=rgb;
            if(alpha>0)for(let k=0;k<3;k++){
              const a=4*idx+k;
              frame.data[a]+=alpha*(marks[p+k]-frame.data[a]);
            }
          }
          air[i]=top;
        }
      }
      c.putImageData(frame,0,0);
    };
  }

  function renderer(d,refresh){
    let el=get('.earth');
    let render=null;
    const fallback=()=>{
      const next=document.createElement('canvas');
      next.className='earth';
      next.setAttribute('aria-hidden','true');
      el.replaceWith(next);
      el=next;render=software(el,d);
      model.dataset.renderer='scanlines';
    };
    try{render=hardware(el,d)}catch{render=null}
    if(!render)fallback();
    else{
      model.dataset.renderer='webgl';
      el.addEventListener('webglcontextlost',event=>{
        event.preventDefault();
        fallback();
        refresh();
      },{once:true});
    }
    return (...args)=>render(...args);
  }

  // A measured halftone road is visually distinct from the burgundy path.
  function trace(ctx,field,v){
    const width=v.w<680?3.5:clamp(3.5,5.5,v.w/315);
    const unit=clamp(1,1.38,v.w/1140);
    const advance=ease(v.progress);
    function path(line,length=Infinity){
      let last;
      for(const q of line.path){
        if(!last||q[3]<=length){
          const p=project(v,q[0],q[1],0);
          if(last)ctx.lineTo(...p);else ctx.moveTo(...p);
        }else{
          const f=clamp(0,1,(length-last[3])/(q[3]-last[3]));
          const p=project(v,mix(last[0],q[0],f),mix(last[1],q[1],f),0);
          ctx.lineTo(...p);
          return p;
        }
        last=q;
      }
    }
    const stroke=(colour,thickness)=>{
      ctx.lineWidth=thickness;ctx.strokeStyle=colour;ctx.stroke();
    };
    ctx.clearRect(0,0,v.w,v.h*1.5);
    ctx.lineJoin=ctx.lineCap='round';
    ctx.save();
    ctx.beginPath();
    for(const road of field.roads)path(road,(.21+.79*Math.min(1,advance*1.9))*road.length);
    ctx.setLineDash([.1,5.75*unit]);
    stroke('rgba(255,244,211,.64)',4.3*unit);
    stroke('#345655',2.55*unit);
    ctx.restore();
    // Two directions of the Kerry Way, one continuous loop at Lomanagh
    // and a stem followed by a loop at Fermoyle. Do not join the endpoints.
    const trails=field.trails[v.selection];
    ctx.beginPath();
    const heads=[];
    let remaining=advance*trails.reduce((total,t)=>total+t.length,0);
    for(const line of trails){
      if(v.selection===0||remaining>0){
        const head=path(line,v.selection===0?advance*line.length:remaining);
        if(head)heads.push(head);
      }
      remaining-=line.length;
    }
    if(v.progress>0){
      const size=width*clamp(0,1,v.progress*7);
      stroke('rgba(255,245,210,.95)',size+3);
      stroke(colours[v.selection],size);
      if(advance<.999)for(const head of heads){
        ctx.beginPath();ctx.arc(...head,width*.9,0,tau);
        ctx.fillStyle=colours[v.selection];ctx.fill();
        stroke('#fff2d6',1.8);
      }
    }
  }

  // Check a possible label towards the camera, on the same ray as its
  // road. A nearer slope may hide the word's anchor as the ground turns.
  function visiblePoint(field,v,p,x,y){
    if(v.ct<.001)return true;
    const start=(p[0]-v.x)*v.sin+(p[1]-v.y)*v.cos;
    for(let b=start+25;b<start+7200;b+=25){
      const f=1-b*v.ct/v.lens;
      const u=(x-v.mx)*f/v.scale;
      const z=(b*v.st-(y-v.my-.35)*f/v.scale)/(v.raise*v.ct);
      if(z>1020)break;
      if(field.altitude(v.x+v.cos*u+v.sin*b,v.y-v.sin*u+v.cos*b)>z)return false;
    }
    return true;
  }
  function roadLabels(ctx,field,v){
    const advance=ease(v.progress);
    ctx.clearRect(0,0,v.w,v.h);
    // Place road numbers on surveyed points, clear of the active trail.
    if(v.selection===0 && v.w>480 && advance>.81){
      ctx.font='750 '+(v.w>870?13:12)+'px Manrope, sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';
      const place=project(v,0,0,field.altitude(0,0));
      const keepClear=field.trails[0].flatMap(r=>r.path.map(p=>project(v,...p)));
      const found=[];
      ctx.globalAlpha=ease((advance-.81)/.19);
      for(const {name,choices} of field.signs){
        let label;
        for(const p of choices){
          const [x,y]=project(v,...p);
          if(x<64||x>v.w-64||y<v.h*.21||y>v.h*.74)continue;
          if(Math.abs(x-place[0])<156&&Math.abs(y-place[1]+35)<68)continue;
          if(keepClear.some(([u,b])=>Math.abs(u-x)<27 && Math.abs(b-y)<17))continue;
          if(found.some(([u,b])=>Math.hypot(u-x,b-y)<90))continue;
          if(!visiblePoint(field,v,p,x,y))continue;
          label=[x,y];break;
        }
        if(!label)continue;
        found.push(label);
        const [x,y]=label;
        const a=ctx.measureText(name).width*.5+6;
        ctx.fillStyle='#efe6c9';
        ctx.fillRect(x-a,y-10,2*a,20);
        ctx.fillStyle='#184745';
        ctx.fillText(name,x,y);
      }
      ctx.globalAlpha=1;
    }
  }

  // Eased motion belongs to the terrain. Labels stay upright.
  function camera(field,w,h,choice,flat,turn,enter=1){
    const tall=w<680;
    const views=[
      [0,-320,-7,36,3.55],
      [-1530,-890,14,49,2.38],
      [-710,-2240,-12,54,2.52]
    ];
    const [x,y,azimuth,tilt,raise]=views[choice];
    const state={x,y,scale:Math.max(w/22600,h/12800)*(.92+.08*enter),
      bearing:(flat?0:azimuth+turn-9*(1-enter))*Math.PI/180,
      tilt:(flat?90:tilt-6*(1-enter))*Math.PI/180,raise:raise*(.56+.44*enter),
      across:.5,position:tall?.505:.55,lens:choice===0?54200:31100,progress:enter,selection:choice};
    if(choice===0)return state;
    // Fit the projected path after every turn, reserving room for the
    // seaward village label without shifting the geographic pin.
    const unit={...state,scale:1,mx:0,my:0,cos:Math.cos(state.bearing),sin:Math.sin(state.bearing),
                ct:Math.cos(state.tilt),st:Math.sin(state.tilt)};
    const town=project(unit,0,0,field.altitude(0,0));
    let west=town[0],east=town[0],top=town[1],bottom=town[1];
    for(const line of field.trails[choice]){
      for(const p of line.path){
        const [a,b]=project(unit,...p);
        west=Math.min(west,a);east=Math.max(east,a);
        top=Math.min(top,b);bottom=Math.max(bottom,b);
      }
    }
    const margin=w*.106;
    const under=clamp(56,Math.min(w,h)*.26,58+w*.023);
    const available=h*(tall?.805:.757);
    const k=Math.min((w-2*margin)/(east-west),available/(bottom-top),
                     (available-under)/Math.max(town[1]-top,1));
    const total=Math.max(bottom*k,town[1]*k+under)-top*k;
    state.scale=k;
    state.across=(w-(east+west)*k)/(2*w);
    state.position=(h-total)*.53/h-top*k/h;
    return state;
  }
  function display(root,field){
    // Ink goes onto the land. Only type remains on the transparent sheet.
    const ctx=pen.getContext('2d');
    const coat=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
    const inkDpr=()=>Math.min(window.devicePixelRatio||1,2,2880/width,1800/height);
    let earth,width=0,height=0,frame=0,last,travel=null,ready=false,visible=false;
    let choice=0,flat=false,turn=0,grip=null;
    let first=!reduced(),docked=false;
    function frameAt(state,moving){
      if(!width||!height)return;
      last=state;
      const v={...state,w:width,h:height,mx:width*state.across,my:height*state.position,
               cos:Math.cos(state.bearing),sin:Math.sin(state.bearing),ct:Math.cos(state.tilt),st:Math.sin(state.tilt)};
      const ratio=inkDpr(), w=Math.round(width*ratio), h=Math.round(height*ratio);
      // Allow for ground that would project below the frame at sea level.
      // Keep software readbacks small while turning, then settle at full size.
      const paint=model.dataset.renderer==='scanlines'?
        Math.min(ratio,(moving?800:1800)/width,(moving?450:1050)/height):ratio;
      const pw=Math.round(width*paint),ph=Math.round(height*paint);
      const shelf=Math.ceil(ph*1.38);
      if(coat.canvas.width!==pw||coat.canvas.height!==shelf){coat.canvas.width=pw;coat.canvas.height=shelf}
      coat.setTransform(pw/width,0,0,ph/height,0,0);
      trace(coat,field,v);
      earth(v,pw,ph,coat,moving);
      if(pen.width!==w||pen.height!==h){pen.width=w;pen.height=h}
      ctx.setTransform(w/width,0,0,h/height,0,0);
      roadLabels(ctx,field,v);
      const [x,y]=project(v,0,0,field.altitude(0,0));
      // In the loop close-ups the line leaves the square to the north-west.
      // Keep that fork readable by placing the lettering on the seaward side.
      flag.classList.toggle('seaward',v.selection!==0);
      // Keep the entire link inside the canvas on small screens. Its
      // stem stays on the square even if the word has to move inwards.
      const size=width<=680?(v.selection===0?27:24):clamp(30,54,width*.03);
      const half=size*2.67+7;
      const nudge=clamp(half,width-half,x)-x;
      flag.style.left=(x+nudge)+'px';
      flag.style.top=y+'px';
      flag.style.setProperty('--nudge',nudge+'px');
      const angle=Math.atan2(v.sin,v.cos*v.st);
      north.style.transform='rotate('+angle+'rad)';
      cloud.style.setProperty('--gust',(-v.sin*4.4-3*(1-state.progress))+'%');
      if(!ready){page.classList.add('surveyed');ready=true}
    }
    function stop(){cancelAnimationFrame(frame);frame=0;travel=null;docked=false}
    function pose(enter=1){return camera(field,width,height,choice,flat,turn,enter)}
    function finish(){
      stop();
      if(width)frameAt(pose(),false);
    }
    function tick(now){
      frame=0;
      if(!travel)return;
      if(!visible||document.hidden||reduced()){finish();return}
      const {start,from,to,span,draw}=travel;
      const p=clamp(0,1,(now-start)/span);
      const s=ease(Math.min(1,p*(draw?1.49:1)));
      const state={...to};
      for(const k of ['x','y','scale','tilt','bearing','position','across','lens','raise'])state[k]=mix(from[k],to[k],s);
      state.progress=draw?clamp(0,1,(p-.08)/.91):to.progress;
      if(p>=1){
        if(travel.meeting){
          travel=null;
          frameAt(to,false);
          docked=true;
          // Use native anchor navigation for normal history, focus and Back.
          location.hash=flag.hash;
          return;
        }
        finish();return;
      }
      frameAt(state,true);
      frame=requestAnimationFrame(tick);
    }
    function animate(draw,opening=false){
      first=false;
      stop();
      if(!visible||reduced()||document.hidden||!width){finish();return}
      const from=opening?pose(0):last;
      travel={start:performance.now(),from,to:pose(),span:opening?3000:draw?1720:650,draw};
      frame=requestAnimationFrame(tick);
    }
    // Only the design collection connects a click on the surveyed village
    // to the street comparison. The club website keeps its directions link.
    function approach(event){
      if(event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.altKey||event.shiftKey||
         !visible||!last||reduced()||document.hidden||docked||location.hash===flag.hash)return;
      if(travel?.meeting){finish();return}
      event.preventDefault();
      first=false;stop();
      // Keep the symbol at reading size and change the camera on the actual
      // relief. Roads and ridges go through the regular depth pass throughout.
      const to={...last,x:0,y:0,across:.5,position:choice===0?.585:.418,
        scale:last.scale*clamp(1.7,3.8,width/(last.scale*5400)),
        tilt:flat?last.tilt:Math.PI*.295,
        bearing:flat?0:last.bearing*.73,progress:1};
      travel={start:performance.now(),from:last,to,span:920,draw:false,meeting:true};
      frame=requestAnimationFrame(tick);
    }
    function select(which){
      choice=which;turn=0;
      for(const [i,b] of buttons.entries()){
        b.setAttribute('aria-pressed',String(i===choice));
        notes[i].hidden=i!==choice;
      }
      model.setAttribute('aria-label','A relief of the hills and inlets around Sneem. '+copy[choice]);
    }
    function view(){
      const name=flat?'In relief':'From above';
      overhead.textContent=name;
      overhead.title=flat?'View in relief':'View from above';
      overhead.setAttribute('aria-label',overhead.title);
      for(const b of all('[data-turn-map]')){
        b.disabled=!flat && (Number(b.dataset.turnMap)<0?turn<=-30:turn>=30);
      }
    }
    function updateSize(){
      const w=root.clientWidth,h=root.clientHeight;
      if(!w||!h||w===width&&h===height)return;
      width=w;height=h;
      if(first&&!reduced()){stop();frameAt(pose(0),false)}else finish();
    }
    function steer(delta){
      turn=clamp(-30,30,turn+delta);
      flat=false;
      view();animate(false);
    }
    function startGrip(e){
      if(e.button!==0||!e.isPrimary||flat)return;
      grip={x:e.clientX,y:e.clientY,id:e.pointerId,start:turn,active:false};
    }
    function drag(e){
      if(!grip||e.pointerId!==grip.id)return;
      const dx=e.clientX-grip.x,dy=e.clientY-grip.y;
      if(!grip.active){
        if(Math.max(Math.abs(dx),Math.abs(dy))<6)return;
        if(Math.abs(dy)>Math.abs(dx)){grip=null;return}
        model.setPointerCapture(e.pointerId);
        model.classList.add('gripped');
        grip.active=true;
      }
      turn=clamp(-30,30,grip.start-95*dx/width);
      stop();
      frame=requestAnimationFrame(()=>{frame=0;frameAt(pose(),true)});
    }
    function release(){
      const active=grip?.active;
      grip=null;
      model.classList.remove('gripped');
      if(active){view();finish()}
    }
    earth=renderer(field,finish);
    select(choice);
    menu.hidden=controls.hidden=false;
    view();
    updateSize();
    for(const [i,b] of buttons.entries())b.addEventListener('click',()=>{select(i);view();animate(true)});
    for(const b of all('[data-turn-map]'))b.addEventListener('click',()=>steer(Number(b.dataset.turnMap)*15));
    overhead.addEventListener('click',()=>{flat=!flat;turn=0;view();animate(false)});
    if(flag.closest('[data-approach]')&&flag.getAttribute('href')==='#meeting'){
      flag.addEventListener('click',approach);
      const cancel=event=>{
        if(travel?.meeting&&(!event.key||event.key==='Escape'))finish();
      };
      window.addEventListener('keydown',cancel);
      window.addEventListener('wheel',cancel,{passive:true});
      window.addEventListener('touchmove',cancel,{passive:true});
      window.addEventListener('hashchange',()=>{if(docked&&location.hash!==flag.hash)finish()});
    }
    model.addEventListener('pointerdown',startGrip);
    model.addEventListener('pointermove',drag);
    for(const k of ['pointerup','pointercancel','lostpointercapture','pointerleave'])model.addEventListener(k,release);
    if('ResizeObserver' in window)new ResizeObserver(updateSize).observe(root);
    window.addEventListener('resize',updateSize);
    motion.addEventListener('change',finish);
    document.addEventListener('visibilitychange',()=>{if(document.hidden&&travel)finish()});
    // One finite rise into relief as it arrives, then no idle draw calls.
    if('IntersectionObserver' in window){
      new IntersectionObserver(items=>{
        const item=items[items.length-1];
        visible=item.isIntersecting;
        if(visible&&first&&item.intersectionRatio>=.24){
          first=false;
          animate(true,true);
        }else if(!visible&&(travel||docked))finish();
      },{threshold:[0,.24]}).observe(root);
    }else{visible=true;animate(true,true)}
  }

  async function activate(){
    try{
      const data=await new Promise((ok,fail)=>{
        const js=document.createElement('script');
        js.src=page.dataset.atlas;
        js.onload=()=>ok(window.SneemRelief);
        js.onerror=fail;
        document.head.append(js);
      });
      const [height,ink]=await Promise.all([loadImage(data.height),loadImage(data.print)]);
      display(root,buildField(data,height,ink));
      delete window.SneemRelief;
    }catch(error){
      console.warn('Using the trail guide links.',error);
      page.classList.remove('booted','surveyed');
      for(const note of notes)note.hidden=false;
      menu.hidden=controls.hidden=true;
    }
  }
  page.classList.add('booted');
  if('IntersectionObserver' in window){
    const observer=new IntersectionObserver(items=>{
      if(!items.some(e=>e.isIntersecting))return;
      observer.disconnect();
      activate();
    },{rootMargin:'420px'});
    observer.observe(root);
  }else activate();
})();
