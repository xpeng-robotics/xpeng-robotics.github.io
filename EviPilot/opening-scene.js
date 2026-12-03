/* One deterministic scene: camera, robot, grasped objects, and tool evidence share a clock. */
(() => {
  let sequence = 0;
  const C = {ink:'#193746',muted:'#698693',line:'#ccdde3',teal:'#008f87',blue:'#347fb9',gold:'#b58a17',red:'#bc6861',green:'#3c8b69'};
  const clamp = n => Math.max(0,Math.min(1,n));
  const smooth = n => {n=clamp(n);return n*n*(3-2*n);};
  const escape = s => String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const xyz = a => Array.isArray(a)?a:[a.x,a.y,a.z];
  const text = (x,y,t,size=12,fill=C.ink,extra='') => `<text x="${x}" y="${y}" fill="${fill}" font-size="${size}" ${extra}>${escape(t)}</text>`;
  function mount(host, options={}) {
    const id='or-'+(++sequence);
    host.innerHTML=`<svg class="os-svg" viewBox="0 0 760 620" role="group" aria-label="Robot manipulation and evidence in one shared scene">
      <style>
        .os-svg{display:block;width:100%;height:auto;font-family:'Source Sans 3',system-ui,sans-serif;background:#f6fafb;pointer-events:none;user-select:none}
        .os-svg .os-mono{font-family:'IBM Plex Mono',monospace;letter-spacing:.035em}.os-evidence-layer{pointer-events:none}
      </style>
      <defs>
        <pattern id="${id}-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M0 0V7" stroke="#b58a17" stroke-width="2" opacity=".4"/></pattern>
        <pattern id="${id}-surface" width="46" height="34" patternUnits="userSpaceOnUse"><rect width="46" height="34" fill="#e9f0ef"/><circle cx="7" cy="9" r=".8" fill="#b9c9c9" opacity=".48"/><circle cx="35" cy="22" r=".65" fill="#aabfc0" opacity=".4"/><path d="M0 30C14 26 30 35 46 27" fill="none" stroke="#fff" stroke-width="1" opacity=".42"/></pattern>
        <linearGradient id="${id}-table-edge" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#cbd8d8"/><stop offset="1" stop-color="#aebfc1"/></linearGradient>
        <linearGradient id="${id}-box-top" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".48" stop-color="#eef3f2"/><stop offset="1" stop-color="#d6e1df"/></linearGradient>
        <linearGradient id="${id}-box-side-a" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#e6eeec"/><stop offset="1" stop-color="#bdcfcc"/></linearGradient>
        <linearGradient id="${id}-box-side-b" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#d5e2df"/><stop offset="1" stop-color="#aebfbd"/></linearGradient>
        <linearGradient id="${id}-steel" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8fbfc"/><stop offset=".24" stop-color="#dce6e9"/><stop offset=".55" stop-color="#b8c9cf"/><stop offset=".78" stop-color="#edf3f4"/><stop offset="1" stop-color="#9fb4bc"/></linearGradient>
        <linearGradient id="${id}-steel-dark" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#728b94"/><stop offset="1" stop-color="#3e5963"/></linearGradient>
        <linearGradient id="${id}-robot-white" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fff"/><stop offset=".48" stop-color="#edf2f2"/><stop offset="1" stop-color="#b9c8ca"/></linearGradient>
        <linearGradient id="${id}-cup" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#eaa397"/><stop offset=".38" stop-color="#c76659"/><stop offset=".78" stop-color="#9e473f"/><stop offset="1" stop-color="#7d3733"/></linearGradient>
        <radialGradient id="${id}-ceramic"><stop offset="0" stop-color="#fffdf5"/><stop offset=".63" stop-color="#f3ead4"/><stop offset=".9" stop-color="#d7c194"/><stop offset="1" stop-color="#b99b60"/></radialGradient>
        <radialGradient id="${id}-bowl"><stop offset="0" stop-color="#6eb5e0"/><stop offset=".62" stop-color="#2f83ba"/><stop offset="1" stop-color="#155982"/></radialGradient>
        <linearGradient id="${id}-tray" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#fbfdfb"/><stop offset=".58" stop-color="#e2eee9"/><stop offset="1" stop-color="#b9d0c8"/></linearGradient>
        <filter id="${id}-shadow" x="-35%" y="-35%" width="170%" height="180%"><feGaussianBlur stdDeviation="3"/></filter>
        <filter id="${id}-object-shadow" x="-35%" y="-35%" width="170%" height="190%"><feDropShadow dx="0" dy="3" stdDeviation="2.2" flood-color="#18343d" flood-opacity=".18"/></filter>
      </defs>
      <rect x=".5" y=".5" width="759" height="619" rx="12" fill="#f7fafb" stroke="#d3e2e7"/>
      <path d="M1 72H759" stroke="#dde8ec"/>
      ${text(22,27,'ILLUSTRATIVE SCENE + EVIDENCE',11,C.teal,'class="os-mono"')}
      <text class="os-scene-title" x="22" y="51" font-size="17" font-weight="600" fill="${C.ink}"></text>
      <g class="os-camera-status"></g><g class="os-world"></g><g class="os-evidence-layer"></g>
      <g class="os-stage-status"></g><g class="os-evidence-summary"></g>
    </svg>`;
    const svg=host.querySelector('svg'),worldNode=svg.querySelector('.os-world'),overlayNode=svg.querySelector('.os-evidence-layer');
    const summaryNode=svg.querySelector('.os-evidence-summary'),stageNode=svg.querySelector('.os-stage-status');
    let current=0,progress=0,destroyed=false,lastKey='',lastFrame=null,lastRenderAt=0;
    const W={A:[180,260,0],B:[278,220,0],C:[122,135,0],bowl:[330,330,0],decoy:[318,160,0],tray:[534,335,0],sink:[534,179,0],staging:[108,345,0]};
    function render() {
      if(destroyed||!window.EviOpeningMotion)return;
      const frame=window.EviOpeningMotion.sample(current,progress),camera=frame.camera;
      const sceneStep=frame.sourceStep??current;
      const angle=(camera.angle||0)*Math.PI/180,cos=Math.cos(angle),sin=Math.sin(angle),scale=(camera.zoom||1)*1.04;
      const focus=camera.focus||[320,250];
      function project(v) {v=xyz(v);const dx=v[0]-focus[0],dy=v[1]-focus[1];return [380+scale*(dx*cos-dy*sin),305+scale*((dx*sin+dy*cos)*.74-v[2]*.74)];}
      const points=vs=>vs.map(v=>project(v).map(n=>n.toFixed(2)).join(',')).join(' ');
      const poly=(vs,fill,stroke=C.line,width=1,extra='')=>`<polygon points="${points(vs)}" fill="${fill}" stroke="${stroke}" stroke-width="${width}" stroke-linejoin="round" ${extra}/>`;
      const line=(a,b,color=C.line,width=1,extra='')=>{a=project(a);b=project(b);return `<line x1="${a[0]}" y1="${a[1]}" x2="${b[0]}" y2="${b[1]}" stroke="${color}" stroke-width="${width}" stroke-linecap="round" ${extra}/>`;};
      const depth=v=>{v=xyz(v);return (v[0]-focus[0])*sin+(v[1]-focus[1])*cos;};
      const rect3=(x,y,z,w,d)=>[[x-w/2,y-d/2,z],[x+w/2,y-d/2,z],[x+w/2,y+d/2,z],[x-w/2,y+d/2,z]];
      const ring3=(x,y,z,r,n=30)=>Array.from({length:n},(_,i)=>[x+Math.cos(i/n*Math.PI*2)*r,y+Math.sin(i/n*Math.PI*2)*r,z]);
      const item=(_key,body)=>`<g class="os-world-object" aria-hidden="true">${body}</g>`;
      const shadow=(x,y,r,z=0)=>poly(ring3(x,y,1,r),`rgba(40,77,83,${Math.max(.045,.14-z/1200)})`,'none',0,`filter="url(#${id}-shadow)"`);
      const halo=()=>'';
      const label=(v,t,dy=-13,color=C.muted)=>{const p=project(v);return text(p[0],p[1]+dy,t,12,color,'text-anchor="middle" font-weight="600"');};
      function cubeFaces(x,y,z,w,d,h,top='#fdfefe',sides=['#dce9e7','#cddfda']) {
        const lo=rect3(x,y,z,w,d),hi=rect3(x,y,z+h,w,d);
        return Array.from({length:4},(_,i)=>({vs:[lo[i],lo[(i+1)%4],hi[(i+1)%4],hi[i]],dep:depth([(lo[i][0]+lo[(i+1)%4][0])/2,(lo[i][1]+lo[(i+1)%4][1])/2,0]),fill:sides[i%2]})).sort((a,b)=>a.dep-b.dep).map(f=>poly(f.vs,f.fill,'#829ca0',.9)).join('')+poly(hi,top,'#819b9f',1.1)+line(hi[0],hi[1],'#ffffff',1.1,'opacity=".7"');
      }
      function box(key,pos,open=false) {
        const [x,y]=pos,w=key==='C'?82:88,d=65,h=44;
        let body=shadow(x,y,57)+`<g filter="url(#${id}-object-shadow)">`+cubeFaces(x,y,0,w,d,h,`url(#${id}-box-top)`,[`url(#${id}-box-side-a)`,`url(#${id}-box-side-b)`]);
        if(open){
          const outer=rect3(x,y,h+.8,w-5,d-5);
          const mouth=rect3(x,y,h+1,w-16,d-15);
          const floor=rect3(x,y,9,w-27,d-26);
          // A real cavity: light inner floor, separate walls and a substantial rim.
          // The front face is painted later so objects inside are correctly occluded.
          body+=poly(floor,'#c9d8d4','#829c98',.9);
          body+=poly([mouth[0],mouth[1],floor[1],floor[0]],'#b4c8c3','#89a29d',.8);
          body+=poly([mouth[0],floor[0],floor[3],mouth[3]],'#a9bfba','#819b96',.8);
          body+=poly([mouth[1],mouth[2],floor[2],floor[1]],'#bdcfcb','#8ba39f',.8);
          body+=poly([outer[0],outer[1],mouth[1],mouth[0]],`url(#${id}-box-top)`,'#8fa7a3',.8);
          body+=poly([outer[0],mouth[0],mouth[3],outer[3]],`url(#${id}-box-top)`,'#8fa7a3',.8);
          body+=poly([mouth[1],outer[1],outer[2],mouth[2]],`url(#${id}-box-top)`,'#8fa7a3',.8);
          body+=poly([mouth[3],mouth[2],outer[2],outer[3]],`url(#${id}-box-top)`,'#78938e',.9);
          body+=line([x-w/2+8,y-d/2+5,h+2],[x+w/2-8,y-d/2+5,h+2],'#fff',1.1,'opacity=".72"');
        }else{
          body+=poly(rect3(x,y,h+.5,w-13,d-12),`url(#${id}-box-top)`,'#8fa7a3',1.1);
          body+=poly(rect3(x,y,h+1,w-27,d-25),'none','#c4d2cf',.8);
          body+=poly(rect3(x,y-2,h+1.8,27,7),'#92aaa5','#718f89',.7);
          [[-1,-1],[1,-1],[-1,1],[1,1]].forEach(([sx,sy])=>{const p=project([x+sx*(w/2-10),y+sy*(d/2-9),h+2]);body+=`<circle cx="${p[0]}" cy="${p[1]}" r="1.6" fill="#718a87"/><circle cx="${p[0]-.4}" cy="${p[1]-.4}" r=".55" fill="#fff" opacity=".75"/>`;});
        }
        body+='</g>';
        body+=label([x,y-d/2,h+5],key,-11)+halo([x,y,44],53);
        return item(key,body);
      }
      function openBoxFront(pos) {
        const [x,y]=pos,w=88,d=65,h=44;
        const frontY=y+d/2;
        const outerLeft=[x-w/2,frontY,0],outerRight=[x+w/2,frontY,0];
        const topLeft=[x-w/2,frontY,h],topRight=[x+w/2,frontY,h];
        const mouthLeft=[x-(w-16)/2,y+(d-15)/2,h+1],mouthRight=[x+(w-16)/2,y+(d-15)/2,h+1];
        let s=`<g aria-hidden="true" filter="url(#${id}-object-shadow)">`;
        s+=poly([outerLeft,outerRight,topRight,topLeft],`url(#${id}-box-side-b)`,'#78928f',1);
        s+=poly([topLeft,topRight,mouthRight,mouthLeft],`url(#${id}-box-top)`,'#819b97',1);
        s+=line([x-w/2+5,frontY,h+1.3],[x+w/2-5,frontY,h+1.3],'#f8fbfa',1.2,'opacity=".72"');
        return s+'</g>';
      }
      function cup(key,pos,visible=true) {
        if(!visible)return '';
        const [x,y,z]=xyz(pos),bottom=project([x,y,z]),top=project([x,y,z+36]),r=18*scale,ry=13.32*scale,baseR=13*scale;
        const handle=[project([x+15,y,z+29]),project([x+32,y,z+25]),project([x+31,y,z+8]),project([x+14,y,z+9])];
        let s=shadow(x,y,23,z)+`<g filter="url(#${id}-object-shadow)"><path d="M${handle[0]} Q${handle[1]} ${handle[2]} Q${handle[3]} ${handle[0]}" fill="none" stroke="#713a37" stroke-width="${8*scale}"/><path d="M${handle[0]} Q${handle[1]} ${handle[2]} Q${handle[3]} ${handle[0]}" fill="none" stroke="#c96b5f" stroke-width="${4.6*scale}"/>`;
        s+=`<path d="M${top[0]-r} ${top[1]} L${bottom[0]-baseR} ${bottom[1]} Q${bottom[0]} ${bottom[1]+8*scale} ${bottom[0]+baseR} ${bottom[1]} L${top[0]+r} ${top[1]} Z" fill="url(#${id}-cup)" stroke="#743b37" stroke-width="1.2"/>`;
        s+=`<path d="M${bottom[0]-baseR*.74} ${bottom[1]+1}Q${bottom[0]} ${bottom[1]+7*scale} ${bottom[0]+baseR*.74} ${bottom[1]+1}" fill="none" stroke="#6e3633" stroke-width="1.2" opacity=".8"/>`;
        s+=`<ellipse cx="${top[0]}" cy="${top[1]}" rx="${r}" ry="${ry}" fill="#f2b3aa" stroke="#743b37" stroke-width="1.2"/><ellipse cx="${top[0]}" cy="${top[1]}" rx="${r*.75}" ry="${ry*.61}" fill="#633c3a" stroke="#8e514a" stroke-width=".9"/><ellipse cx="${top[0]-r*.18}" cy="${top[1]-ry*.12}" rx="${r*.38}" ry="${ry*.18}" fill="#fff" opacity=".16"/>`;
        s+=`<path d="M${top[0]-r*.56} ${top[1]+ry*.56}L${bottom[0]-baseR*.58} ${bottom[1]-3}" stroke="#ffd7cf" stroke-width="2.6" stroke-linecap="round" opacity=".72"/></g>`;
        s+=halo([x,y,z],26);
        return item(key,s);
      }
      function plate(pos) {
        const [x,y,z]=xyz(pos);
        return item('plate',shadow(x,y,41,z)+`<g filter="url(#${id}-object-shadow)">`+poly(ring3(x,y,z-4,37),'#a98b55','#836c45',1)+poly(ring3(x,y,z,38),`url(#${id}-ceramic)`,'#9f824e',1.25)+poly(ring3(x,y,z+.6,31),'#fffaf0','#ccb77f',1)+poly(ring3(x,y,z+.8,24),'#f7eed8','#dbc99f',.8)+poly(ring3(x,y,z+1,17),'none','#e5d8b5',.65)+`</g>`+halo([x,y,z],42));
      }
      function lid(angle) {
        const a=angle*Math.PI/180,c=Math.cos(a),s=Math.sin(a),hinge=[278,187.5,44];
        const L=(x,y,z=0)=>[hinge[0]+x,hinge[1]+y*c-z*s,hinge[2]+y*s+z*c];
        const panel=[L(-46,0),L(46,0),L(46,65),L(-46,65)];
        let body=`<g filter="url(#${id}-object-shadow)">`+poly(panel,`url(#${id}-box-top)`,'#718d89',1.4)+poly([L(-38,6,.7),L(38,6,.7),L(38,58,.7),L(-38,58,.7)],'#dfe9e6','#a7bbb7',1)+poly([L(-32,12,1),L(32,12,1),L(32,52,1),L(-32,52,1)],'none','#f8fbfa',1);
        body+=line(L(-43,0,2),L(43,0,2),'#4f6967',6)+line(L(-43,0,2.4),L(43,0,2.4),'#a6bab5',2.2);
        [-28,28].forEach(x=>{const p=project(L(x,0,3));body+=`<circle cx="${p[0]}" cy="${p[1]}" r="3.2" fill="#526d6a"/><circle cx="${p[0]-.5}" cy="${p[1]-.7}" r="1" fill="#dce9e5"/>`;});
        body+=line(L(-14,32.5,5),L(14,32.5,5),'#536f6b',9)+line(L(-13,32.5,6),L(13,32.5,6),'#b7cac4',4)+`</g>`;
        return item('lid',body);
      }
      function bowl() {
        const [x,y]=W.bowl;
        return item('bowl',shadow(x,y,36)+`<g filter="url(#${id}-object-shadow)">`+poly(ring3(x,y,4,23),'#164e71','#103d59')+poly(ring3(x,y,24,33),'#d5edf9','#367ba5',1.4)+poly(ring3(x,y,25,28),`url(#${id}-bowl)`,'#1f6592',1.1)+poly(ring3(x-5,y-4,26,10),'#bfe7f7','none',0,'opacity=".36"')+poly(ring3(x,y,25.5,31),'none','#eefaff',1.2,'opacity=".75"')+`</g>`+halo([x,y,25],39)+label([x,y+36,4],'G · BLUE BOWL',16,C.blue));
      }
      function tray() {
        const [x,y]=W.tray;
        let s=shadow(x,y,78)+`<g filter="url(#${id}-object-shadow)">`+cubeFaces(x,y,0,130,90,8,`url(#${id}-tray)`,['#9fb9b0','#829f96']);
        s+=poly(rect3(x,y,8.5,116,76),'#c1d4cd','#6e9488',1.2)+poly(rect3(x,y,9.2,103,63),`url(#${id}-tray)`,'#dce9e4',.9);
        s+=line([x-42,y-38,10],[x+42,y-38,10],'#fff',1.3,'opacity=".72"')+line([x-42,y+38,10],[x+42,y+38,10],'#738f86',1,'opacity=".65"');
        [[-52,0],[52,0]].forEach(([dx,dy])=>{s+=line([x+dx,y-13,10],[x+dx,y+13,10],'#607f77',3,'opacity=".55"');});
        return item('tray',s+'</g>'+halo([x,y,8],75)+label([x,y+49,0],'DESTINATION TRAY',17));
      }
      function sink() {
        const [x,y]=W.sink;
        let s=shadow(x,y,82)+`<g filter="url(#${id}-object-shadow)">`+cubeFaces(x,y,0,135,105,9,`url(#${id}-steel)`,['#9fb1b7','#81979f']);
        s+=poly(rect3(x,y,9.2,116,86),'#8da5ad','#6e8790',1.2)+poly(rect3(x,y,10,103,73),'#dce7e9','#f8fbfc',1)+poly(rect3(x,y,9.6,88,59),`url(#${id}-steel-dark)`,'#6b828a',1);
        s+=poly(ring3(x,y,10.2,10),'#9eb2b8','#4c6973',1)+poly(ring3(x,y,10.5,4),'#3f5961','#a8bec4',.7);
        const a=project([x-20,y-39,8]),b=project([x-20,y-39,46]),c=project([x+6,y-39,46]),d=project([x+6,y-24,36]);
        s+=`<path d="M${a}L${b}Q${c} ${d}" fill="none" stroke="#415d68" stroke-width="10" stroke-linecap="round"/><path d="M${a}L${b}Q${c} ${d}" fill="none" stroke="url(#${id}-steel)" stroke-width="6" stroke-linecap="round"/><path d="M${a[0]-1} ${a[1]}L${b[0]-1} ${b[1]}Q${c[0]-1} ${c[1]-1} ${d[0]-1} ${d[1]-1}" fill="none" stroke="#fff" stroke-width="1.2" opacity=".75"/>`;
        [[x-43,y-39],[x+37,y-39]].forEach(([kx,ky])=>{const p=project([kx,ky,14]);s+=`<circle cx="${p[0]}" cy="${p[1]}" r="6" fill="#5d7780"/><circle cx="${p[0]-.7}" cy="${p[1]-.8}" r="3.5" fill="#d9e4e7"/>`;});
        s+=`</g>`+label([x,y+58,0],'SINK',16)+halo([x,y,8],78);
        return item('sink',s);
      }
      const polygons=[];
      const tableTop=rect3(330,252,0,620,370);
      polygons.push(cubeFaces(330,252,-14,620,370,14,`url(#${id}-surface)`,[`url(#${id}-table-edge)`,'#b5c5c7']));
      polygons.push(poly(rect3(330,252,.25,598,348),'none','#c6d4d5',.8));
      [[85,112,565,112],[67,386,592,386],[250,72,250,432]].forEach(([x1,y1,x2,y2])=>polygons.push(line([x1,y1,.35],[x2,y2,.35],'#fff',1,'opacity=".34"')));
      const stageRect=rect3(108,345,1,104,88);
      const staged=item('staging',poly(stageRect,'#fbfdfb','#a7c4b9',1,'stroke-dasharray="4 4"')+label([108,397,0],'TEMPORARY',15)+halo([108,345,0],63));
      const lidAngle=frame.objects.lidAngle||0;
      const actors=[
        {d:depth(W.sink),s:sink()},{d:depth(W.tray),s:tray()},{d:depth(W.staging),s:staged},
        {d:depth(W.C),s:box('C',W.C)},{d:depth(W.A),s:box('A',W.A)},
        {d:depth(W.decoy),s:cup('decoy',W.decoy)}, {d:depth(W.B),s:box('B',W.B,true)},
        {d:depth(W.bowl),s:bowl()}
      ];
      // The target cup is occluded by the opaque closed lid until the opening reveals it.
      const cupVisible=lidAngle>0||sceneStep>=9;
      const cupBody=cup('cup',frame.objects.cup,cupVisible);
      actors.push({d:frame.tool.holding==='cup'?1e6:depth(frame.objects.cup)+1,s:cupBody});
      // Paint the near wall after the cup: its base sits inside the box instead of
      // appearing pasted through the cavity floor.
      actors.push({d:depth(W.B)+1.5,s:openBoxFront(W.B)});
      actors.push({d:depth([278,220,44])+2,s:lid(lidAngle)});
      const plateOnB=Math.abs(frame.objects.plate.x-286)<2&&Math.abs(frame.objects.plate.y-213)<2;
      const plateDepth=frame.tool.holding==='plate'?1e6:plateOnB?depth(W.B)+6:depth(frame.objects.plate)+3;
      actors.push({d:plateDepth,s:plate(frame.objects.plate)});
      polygons.push(actors.sort((a,b)=>a.d-b.d).map(v=>v.s).join(''));
      // A two-link arm is solved in the radial plane; wrist and fingers terminate at the TCP.
      const tool=frame.tool,tcp=[tool.x,tool.y,tool.z],base=[320,430,0],shoulder=[320,430,85];
      const pitch=(tool.pitch||0)*Math.PI/180;
      const T=(x,z)=>[tool.x+x,tool.y-z*Math.sin(pitch),tool.z+z*Math.cos(pitch)];
      const wrist=T(0,30);
      const dx=wrist[0]-shoulder[0],dy=wrist[1]-shoulder[1],r=Math.hypot(dx,dy),dz=wrist[2]-85,d=Math.min(414.99,Math.max(.01,Math.hypot(r,dz)));
      const q=Math.atan2(dz,r)+Math.acos(Math.max(-1,Math.min(1,(190*190+d*d-225*225)/(2*190*d))));
      const elbow=[320+(r?dx/r:1)*190*Math.cos(q),430+(r?dy/r:0)*190*Math.cos(q),85+190*Math.sin(q)];
      const joint=(v,r,fill=`url(#${id}-robot-white)`)=>{const p=project(v);return `<circle cx="${p[0]}" cy="${p[1]+2}" r="${r+2}" fill="#263f48" opacity=".2"/><circle cx="${p[0]}" cy="${p[1]}" r="${r}" fill="${fill}" stroke="#3f5962" stroke-width="2.2"/><circle cx="${p[0]}" cy="${p[1]}" r="${r*.48}" fill="#344e57" stroke="#142e37" stroke-width="1"/><circle cx="${p[0]}" cy="${p[1]}" r="${r*.23}" fill="#1b9c92"/><circle cx="${p[0]-r*.25}" cy="${p[1]-r*.29}" r="${Math.max(1,r*.12)}" fill="#fff" opacity=".72"/>`;};
      const link=(a,b,w)=>line(a,b,'#2f4851',w+7)+line(a,b,'#a8b8ba',w+3)+line(a,b,'#eef2f1',w)+line(a,b,'#ffffff',Math.max(2,w*.24),'opacity=".8"');
      let arm=shadow(320,430,44)+`<g filter="url(#${id}-object-shadow)">`+poly(ring3(320,430,-2,39),'#3d5962','#1f3942',1.2)+poly(ring3(320,430,6,35),`url(#${id}-steel)`,'#536f79',1.2)+poly(ring3(320,430,12,27),`url(#${id}-robot-white)`,'#658088',1.1)+poly(ring3(320,430,13,15),'#314b54','#1c363f',1);
      [[-20,-15],[20,-15],[-20,15],[20,15]].forEach(([dx,dy])=>{const p=project([320+dx,430+dy,13]);arm+=`<circle cx="${p[0]}" cy="${p[1]}" r="2" fill="#45616a"/><circle cx="${p[0]-.4}" cy="${p[1]-.5}" r=".7" fill="#dbe7e8"/>`;});
      arm+=link([320,430,8],shoulder,23)+link(shoulder,elbow,17)+link(elbow,wrist,14)+joint(shoulder,13)+joint(elbow,11)+joint(wrist,8);
      const gap=tool.gap||20;
      arm+=line(wrist,T(0,22),'#203b44',10)+line(wrist,T(0,22),'#6e8991',5)+joint(T(0,22),6,'#263f48');
      arm+=line(T(-gap,22),T(gap,22),'#1e353d',9)+line(T(-gap,22),T(gap,22),'#4e6971',5);
      arm+=line(T(-gap,22),T(-gap,-4),'#243c44',7)+line(T(gap,22),T(gap,-4),'#243c44',7);
      arm+=line(T(-gap,-4),T(-gap+5,-4),'#121f24',5)+line(T(gap,-4),T(gap-5,-4),'#121f24',5)+line(T(-gap+1,16),T(-gap+1,1),'#56b8ae',1.5)+line(T(gap-1,16),T(gap-1,1),'#56b8ae',1.5)+`</g>`;
      // Held payloads remain centered at the TCP. Their surface sits visibly between both jaws.
      if(tool.holding){const p=project(tcp);arm+=`<circle cx="${p[0]}" cy="${p[1]}" r="${Math.max(4,gap*scale+4)}" fill="none" stroke="${C.gold}" opacity=".45" stroke-dasharray="3 3"/>`;}
      polygons.push(item('robot',arm));
      worldNode.innerHTML=polygons.join('');
      const p=frame.overlay?.progress ?? progress,ready=frame.evidenceReady,kind=frame.overlay?.kind;
      // Finish the reveal inside its own code block, then hold the complete result.
      // During code-focus transitions the motion model holds this amount at 1.
      const amount=smooth(clamp((frame.overlay?.amount ?? 0)/.8));
      let maskCount=0,pointCount=0,searchComplete=false;
      const callout=(anchor,t,x,y,color=C.teal)=>{const a=project(anchor);return `<path d="M${a}L${x} ${y+11}" fill="none" stroke="${color}" stroke-width="1.1"/>`+`<rect x="${x-5}" y="${y-5}" width="${Math.max(64,t.length*6.1+12)}" height="25" rx="5" fill="#ffffffed" stroke="${color}" stroke-opacity=".3"/>`+text(x+2,y+11,t,11,color,'font-weight="600"');};
      const outline=(pos,w,d,color=C.teal,fill='#008f8714')=>{pos=xyz(pos);return poly(rect3(pos[0],pos[1],pos[2]+47,w,d),fill,color,1.6,'stroke-dasharray="4 3"');};
      // The bowl spans from its low foot to its raised rim. A box projected on the
      // generic object-top plane sits too high, so fit this mask in image space.
      const bowlOutline=(color=C.teal,fill='#008f8714')=>{const p=project([W.bowl[0],W.bowl[1],20]),w=74*scale,h=70*scale;return `<rect x="${p[0]-w/2}" y="${p[1]-h/2}" width="${w}" height="${h}" rx="3" fill="${fill}" stroke="${color}" stroke-width="1.6" stroke-dasharray="4 3"/>`;};
      let overlay='',summary='';
      function dots(pos,n=40,color=C.blue,coverage=1,reveal=amount) {
        const [x,y]=pos;let out='';
        for(let i=0;i<Math.floor(n*reveal);i++){const xx=x-35+(i%8)*10,yy=y-24+Math.floor(i/8)*11;
          if(coverage<1&&i%3!==0)continue;const a=project([xx,yy,45]);out+=`<circle cx="${a[0]}" cy="${a[1]}" r="2" fill="${color}" opacity=".7"/>`;}
        return out;
      }
      // Concentric samples cover a circular visible surface from centre to rim;
      // two outline rings left the plate and bowl looking only partially scanned.
      function diskCloud(x,y,z,r) {
        const cloud=[[x,y,z]],rings=[[8,6],[16,12],[24,18],[r,24]];
        rings.forEach(([radius,count],ring)=>{for(let i=0;i<count;i++){const theta=(i/count+(ring%2)*.5/count)*Math.PI*2;cloud.push([x+radius*Math.cos(theta),y+radius*Math.sin(theta),z]);}});
        return cloud;
      }
      const panel=(title,body)=>`<rect x="20" y="514" width="720" height="86" rx="8" fill="#fff" stroke="#d4e3e8"/>${text(35,535,title,10,C.muted,'class="os-mono"')}${body}`;
      const meter=(x,y,name,value,colour,width=150,reveal=ready?1:amount)=>text(x,y,name,11,C.muted)+`<rect x="${x+26}" y="${y-10}" width="${width}" height="11" rx="3" fill="#e8eff1"/><rect x="${x+26}" y="${y-10}" width="${width*value*reveal}" height="11" rx="3" fill="${colour}"/>`;
      if(sceneStep===0){
        ['A','B','C','bowl'].forEach((k,i)=>{const a=ready?1:amount;
          if(kind==='locate'&&i<3&&a>i/3)overlay+=outline(W[k],98,75,C.teal,'none');
          if(kind==='masks'&&(ready||a>i*.2))overlay+=k==='bowl'?bowlOutline(C.teal,'#008f8720'):outline(W[k],98,75,C.teal,'#008f8720');
        });
        summary=panel('LOCALIZE → SEGMENT',text(35,561,ready?'Three white boxes. One blue reference bowl.':kind==='rgb'?'Read the current observation.':kind==='locate'?'Locate the white-box candidates.':'Segment the candidates and reference bowl.',15,C.ink)+text(35,582,'Object masks are tied to this source observation.',12,C.muted));
      } else if(sceneStep===1){
        overlay+=dots(W.A,40,C.blue)+dots(W.C,40,C.blue)+dots(W.B,40,C.gold,.34);
        if(amount>.3)overlay+=outline(W.B,98,75,C.gold,`url(#${id}-hatch)`)+callout([278,220,46],'B · sparse support',425,117,C.gold);
        summary=panel('RECONSTRUCTION COVERAGE',meter(35,561,'A',.91,C.blue,130)+meter(270,561,'B',.34,C.gold,130)+meter(505,561,'C',.87,C.blue,130)+text(35,583,ready?'B: 34% valid coverage → acquire another observation.':'Inspect the valid depth support before ranking candidates.',12,ready?C.gold:C.muted));
      } else if(sceneStep===2){
        overlay+=`<path d="M75 180Q230 75 425 108" fill="none" stroke="${C.blue}" stroke-width="1.5" stroke-dasharray="5 5" opacity=".6"/>`;
        const cameraX=75+350*smooth(p),cameraY=180-95*Math.sin(Math.PI*p*.78);
        overlay+=`<g transform="translate(${cameraX} ${cameraY})"><rect x="-12" y="-8" width="24" height="16" rx="4" fill="#e3eff7" stroke="${C.blue}"/><circle r="4" fill="${C.blue}"/></g>`;
        summary=panel('CHANGE VIEWPOINT',text(35,560,'World positions stay fixed while the camera moves.',15,C.ink)+text(35,582,ready?'New RGB received. Reconstruct again before comparing.':'The arm, table and objects share the same camera transform.',12,C.muted));
      } else if(sceneStep===3){
        const ds=[['A',.72],['B',.31],['C',1.04]],keys=['A','B','C','bowl'];
        const stage=Math.max(0,['masks','points','distances','ranked-distance'].indexOf(kind));
        const maskReveal=stage>0?1:amount,pointReveal=stage>1?1:stage===1?amount:0;
        const distanceReveal=stage>2?1:stage===2?amount:0;
        // Segmentation stays visible underneath the clouds and distance evidence.
        keys.forEach((key,i)=>{
          const a=smooth(clamp(maskReveal*4-i));
          if(a===1)maskCount++;
          if(a>0){
            const mask=key==='bowl'?poly(ring3(330,330,27,32),'#347fb922',C.blue,1.5):outline(W[key],key==='C'?86:94,71,C.teal,'#008f871b');
            overlay+=`<g data-evidence-mask="${key==='bowl'?'G':key}" opacity="${a}">${mask}</g>`;
          }
          if(pointReveal>0){
            const cloud=(key==='bowl'?diskCloud(330,330,27,31):key==='B'?diskCloud(frame.objects.plate.x,frame.objects.plate.y,frame.objects.plate.z+2,35):Array.from({length:40},(_,j)=>{
              const [x,y]=W[key];return [x-33+(j%8)*9.4,y-23+Math.floor(j/8)*11.5,45];
            }));
            const count=Math.min(cloud.length,Math.floor(cloud.length*pointReveal+1e-7));pointCount+=count;
            overlay+=cloud.slice(0,count).map(v=>{const q=project(v);return `<circle data-evidence-point="${key==='bowl'?'G':key}" cx="${q[0]}" cy="${q[1]}" r="2.15" fill="${key==='bowl'?C.blue:key==='B'?C.teal:C.blue}" stroke="#fff" stroke-width=".45" opacity=".86"/>`;}).join('');
          }
        });
        const distances=ds.map(([key,value],i)=>{
          const a=smooth(clamp(distanceReveal*1.7-i*.35));
          if(a>0){
            const [x,y]=W[key],halfW=key==='C'?41:44;
            const start=[x+halfW,y+32.5,45],dx=start[0]-330,dy=start[1]-330,len=Math.hypot(dx,dy);
            const end=[330+dx/len*30,330+dy/len*30,27];
            const tip=start.map((v,j)=>v+(end[j]-v)*a),colour=key==='B'?C.teal:'#6b95ad';
            overlay+=line(start,tip,colour,key==='B'?2.6:1.8,'data-evidence-distance="'+key+'"');
            const q=project(start),r=project(tip);
            overlay+=`<circle cx="${q[0]}" cy="${q[1]}" r="3" fill="${colour}"/><circle cx="${r[0]}" cy="${r[1]}" r="3" fill="${colour}"/>`;
          }
          return {key,value,reveal:a};
        });
        if(stage===3&&amount>0)overlay+=`<g opacity="${amount}">`+outline(W.B,98,75)+callout([278,220,48],'B · nearest in 3D',445,130)+'</g>';
        summary=stage>=2?panel('3D SURFACE DISTANCE COMPARISON',distances.map(({key,value,reveal},i)=>meter(35+i*235,560,key,value/1.1,key==='B'?C.teal:C.blue,128,reveal)+text(202+i*235,560,reveal===1?value.toFixed(2):'…',12,key==='B'?C.teal:C.blue)).join('')+text(35,583,stage===3?'Keep the geometry and measurements; B has the shortest distance.':'Measure from each object surface to the blue bowl in one reconstruction.',12,C.muted)):panel(stage===0?'SHOW OBJECT SEGMENTATION':'SHOW MASKED 3D POINTS',text(35,560,stage===0?'A · B · C · G — reveal each object mask.':'A · B · C · G — retain all four masked point clouds.',15,C.ink)+text(35,582,stage===0?'Complete masks remain visible during the following geometry steps.':'Only the visible rim of B contributes points; the plate occludes its center.',12,C.muted));
      } else if(sceneStep===4){
        overlay+=poly(ring3(frame.objects.plate.x,frame.objects.plate.y,frame.objects.plate.z+1,39),'#b58a1720',C.gold,1.5)+outline(W.B,98,76,C.teal,'none');
        if(ready||amount>.25)overlay+=callout([286,213,51],'Plate blocks lid',448,125,C.gold);
        const depthReveal=kind==='dependency'?1:kind==='depth-layers'?amount:0;
        summary=depthReveal>0?panel('CAMERA-Z DEPTH · SCHEMATIC',text(35,560,'Plate',12,C.gold)+`<rect x="78" y="548" width="${104*depthReveal}" height="13" rx="3" fill="${C.gold}"/>`+text(240,560,'Box',12,C.teal)+`<rect x="275" y="548" width="${132*depthReveal}" height="13" rx="3" fill="${C.teal}"/>`+text(440,560,'Clear plate → open lid',14,C.ink)+text(35,582,'Read the relative depth together with the plate–lid occlusion overlay.',12,C.muted)):panel('ACCESS DEPENDENCY',text(35,560,'Locate the lid and segment the blocking plate.',15,C.ink)+text(35,582,'The closed lid still hides the contents. No cup evidence yet.',12,C.muted));
      } else if(sceneStep===5){
        const stage=Math.max(0,['free-space','staging-search','staging-point'].indexOf(kind));
        const freeReveal=stage>0?1:amount,fitReveal=stage>1?1:stage===1?amount:0;
        const [x,y]=W.staging,freeW=104,freeD=88,footprint=82;
        // Reveal the complete connected region, not randomly flashing pixels.
        if(freeReveal>0){
          overlay+=poly(rect3(x,y-freeD/2+freeD*freeReveal/2,1.7,freeW,freeD*freeReveal),'#008f8726','none');
          overlay+=poly(rect3(x,y,1.8,freeW,freeD),'none',C.teal,1.5);
          if(freeReveal<1)overlay+=line([x-freeW/2,y-freeD/2+freeD*freeReveal,2],[x+freeW/2,y-freeD/2+freeD*freeReveal,2],C.teal,2.2);
          maskCount=freeReveal===1?1:0;
        }
        if(fitReveal>0){
          const centreW=freeW-footprint,centreD=freeD-footprint;
          // Erode by the entire footprint + margin: only these centers can fit.
          overlay+=`<g data-evidence-search="feasible-centers" opacity="${fitReveal}">`;
          overlay+=poly(rect3(x,y,2.1,centreW,centreD),'#008f87','#006f69',1.2);
          overlay+=poly(rect3(x,y,2.3,footprint,footprint),'#b58a1708',C.gold,1.7,'stroke-dasharray="5 3"');
          overlay+=poly(ring3(x,y,2.5,37),'none',C.gold,1.5,'stroke-dasharray="3 3"');
          overlay+='</g>';
          searchComplete=fitReveal===1;
          if(searchComplete)overlay+=callout([108,345,3],'Whole footprint fits',46,145,C.teal);
        }
        if(stage===2&&amount>0){
          const q=project([x,y,4]);
          overlay+=`<g data-evidence-selected="staging" opacity="${amount}"><circle cx="${q[0]}" cy="${q[1]}" r="9" fill="#fff" stroke="${C.teal}" stroke-width="1.5"/><circle cx="${q[0]}" cy="${q[1]}" r="3.5" fill="${C.teal}"/></g>`;
        }
        const title=stage===0?'SHOW THE FREE TABLETOP MASK':stage===1?'SHOW FOOTPRINT FIT + FEASIBLE CENTERS':'SHOW THE SELECTED STAGING POINT';
        const headline=stage===0?'Reveal the whole connected free region.':stage===1?'The plate footprint and margin must stay inside the free mask.':'Select a valid center; retain the original plate → lid relation.';
        summary=panel(title,text(35,560,headline,14,C.ink)+text(35,582,stage===0?'The complete mask stays visible in the next calculations.':'Teal: valid centers · dashed gold: plate footprint and safety margin',12,C.muted));
      } else if(sceneStep===6){
        const pts=[[286,213,60],[286,213,140],[108,345,140],[108,345,9]];overlay+=`<polyline points="${points(pts)}" fill="none" stroke="${C.gold}" stroke-width="1.2" stroke-dasharray="4 5" opacity=".45"/>`;
        if(ready)overlay+=outline(W.B,98,75)+callout([278,220,48],'Lid accessible',442,139);
        summary=panel('PICK → TRANSFER → PLACE',text(35,560,'Approach · grasp · lift · carry · lower · release · retreat',14,C.ink)+text(35,582,ready?'Fresh RGB: plate rests on the staging area; lid is uncovered.':'The plate moves only while attached to the gripper.',12,C.muted));
      } else if(sceneStep===7){
        if(lidAngle>40){overlay+=outline([278,220,0],75,52,C.teal,'#008f870d');overlay+=callout([278,220,43],'R1 · revealed inside',46,145);}
        if(ready)overlay+=callout([318,160,36],'R2 · behind box',458,125,C.red);
        summary=panel('HINGED OPENING → NEW OBSERVATION',text(35,560,'Grasp the handle; rotate about the rear hinge.',15,C.ink)+text(35,582,ready?'New visual input reveals two red-cup candidates.':'The lid reveals the contents as it opens; the box stays fixed.',12,C.muted));
      } else if(sceneStep===8){
        overlay+=outline([278,220,0],76,54,C.teal,'#008f8717');
        if(kind!=='cavity')overlay+=callout([278,220,44],ready?'R1 · inside B':'R1 · candidate',45,135);
        if(kind!=='cavity')overlay+=callout([318,160,36],ready?'R2 · behind B':'R2 · candidate',470,140,C.red);
        const plotted=['cup-depth-chart','cup-selected'].includes(kind),reveal=kind==='cup-selected'?1:amount;
        summary=plotted?panel('CAVITY + RELATIVE DEPTH',text(35,560,'R1',13,C.teal)+`<rect x="66" y="547" width="${35*reveal}" height="14" rx="3" fill="${C.teal}"/>`+text(114,559,'near cavity depth',12,C.muted)+text(350,560,'R2',13,C.red)+`<rect x="382" y="547" width="${140*reveal}" height="14" rx="3" fill="${C.red}"/>`+text(534,559,'behind cavity',12,C.muted)+text(35,583,ready?'Select R1 (object index 0). Image overlap alone does not establish containment.':'Inspect the returned depth plot together with the cavity view.',12,C.muted)):panel('CAVITY + RELATIVE DEPTH',text(35,560,kind==='cavity'?'Segment the visible interior of B.':'Measure both cup candidates relative to the cavity depth.',15,C.ink)+text(35,583,'Keep the scene fixed while gathering object-level evidence.',12,C.muted));
      } else if(sceneStep===9){
        if(tool.holding==='cup')overlay+=callout(xyz(frame.objects.cup),'R1 · held securely',477,122,C.gold);
        if(ready)overlay+=outline(W.B,76,54,C.teal,'#008f8712');
        summary=panel('GRASP R1 → LIFT ABOVE THE RIM',text(35,560,tool.holding==='cup'?'The cup is rigidly attached to the closed gripper.':'Align the open fingers with the cup rim.',15,C.ink)+text(35,582,ready?'Fresh RGB: the target cup has left B; R2 stays untouched.':'Grip the rim above the handle, then lift clear of the cavity.',12,C.muted));
      } else if(sceneStep===10){
        overlay+=poly(rect3(534,335,7,112,72),'#008f8718',C.teal,1.5,'stroke-dasharray="4 3"');
        if(ready)overlay+=callout([534,335,8],'Tray occupancy: 0',474,163);
        summary=panel('DESTINATION OBSERVATION',text(35,560,'Inspect the tray while maintaining the grasp.',15,C.ink)+text(35,582,ready?'No occupant is detected. The placement region is available.':'Camera movement does not change the cup–gripper attachment.',12,C.muted));
      } else if(sceneStep===11){
        overlay+=poly(rect3(534,335,7,112,72),'#008f870c',C.teal,1.2,'stroke-dasharray="4 3"');
        if(ready)overlay+=callout([534,335,46],'Cup on tray ✓',488,136,C.green);
        summary=panel('CARRY → LOWER → RELEASE',text(35,560,tool.holding==='cup'?'Keep the grasp closed until the cup is supported.':'Release the supported cup, then withdraw the gripper.',15,C.ink)+text(35,582,ready?'Fresh visual evidence: the cup remains on the tray after retreat.':'The cup base reaches the tray before the fingers open.',12,C.muted));
      } else if(sceneStep===12){
        if(lidAngle<2&&p>.35)overlay+=callout([278,220,48],'Lid closed ✓',45,139,C.green);
        if(ready)overlay+=callout([286,213,52],'Plate restored ✓',450,128,C.green);
        summary=panel('RESTORE IN THE REQUIRED ORDER',text(35,560,'Close and release lid',15,C.ink)+text(231,560,'→',17,C.muted)+text(259,560,'retrieve staged plate',15,C.ink)+text(451,560,'→',17,C.muted)+text(480,560,'replace and release',15,C.ink)+text(35,582,'The cup stays on the tray throughout the restoration.',12,C.muted));
      } else {
        const checks=[{q:.22,v:[534,335,46],t:'Cup on tray',x:35},{q:.48,v:[278,220,44],t:'Lid closed',x:280},{q:.7,v:[286,213,52],t:'Plate restored',x:505}];
        const passed=checks.map((c,i)=>ready||kind==='verify-all'||(kind==='verify-restoration'&&(i===0||frame.overlay.amount>(i===1?.35:.75)))||(kind==='verify-cup'&&i===0&&frame.overlay.amount>.75));
        if(passed[0])overlay+=poly(ring3(checks[0].v[0],checks[0].v[1],checks[0].v[2],35),'#3c8b6914',C.green,1.5);
        // Lid and restored plate occupy the same assembly. Show the latest visible
        // state with one marker instead of stacking two almost identical rings.
        const restoredAssembly=passed[2]?checks[2]:passed[1]?checks[1]:null;
        if(restoredAssembly)overlay+=poly(ring3(restoredAssembly.v[0],restoredAssembly.v[1],restoredAssembly.v[2],38),'#3c8b6914',C.green,1.5);
        const body=checks.map((c,i)=>{const pass=passed[i];return `<circle cx="${c.x+7}" cy="557" r="8" fill="${pass?'#3c8b69':'#e5eef0'}"/>`+text(c.x+7,561,pass?'✓':'·',12,pass?'white':C.muted,'text-anchor="middle"')+text(c.x+24,562,c.t,14,pass?C.green:C.muted);}).join('');
        summary=panel('VERIFY THE OBSERVED GOALS',body+text(35,584,ready?'visual_checks_passed = True':'Inspect each relation before aggregating the checks.',12,ready?C.green:C.muted,'class="os-mono"'));
      }
      // The small camera corners appear only when a fresh observation is returned.
      if(frame.capture>0){const a=clamp(frame.capture);overlay+=`<path d="M33 95H48M33 95V110M727 95H712M727 95V110M33 473H48M33 473V458M727 473H712M727 473V458" fill="none" stroke="${C.teal}" stroke-width="2" opacity="${a}"/>`;}
      overlayNode.innerHTML=overlay;summaryNode.innerHTML=summary;
      const holding=tool.holding?('HOLDING '+tool.holding.toUpperCase()):'EMPTY GRIPPER';
      const stageColour=tool.holding?C.gold:C.teal;
      stageNode.innerHTML=`<path d="M20 486H740" stroke="#dbe6e9"/><circle cx="29" cy="499" r="3" fill="${stageColour}"/>${text(39,503,frame.label||frame.phase,12,C.ink)}${text(731,503,holding,9,stageColour,'class="os-mono" text-anchor="end"')}`;
      svg.querySelector('.os-scene-title').textContent=window.EVIPILOT_OPENING?.steps[current]?.title||'Robot and visual evidence';
      svg.querySelector('.os-camera-status').innerHTML=`<rect x="575" y="19" width="165" height="30" rx="6" fill="${ready?'#e5f3ee':'#edf3f7'}" stroke="${ready?'#abd1c4':'#c8dce6'}"/>${text(657,38,ready?'EVIDENCE RECEIVED':sceneStep===2||sceneStep===10?'CAMERA UPDATE':sceneStep===6||sceneStep===7||sceneStep===9||sceneStep===11||sceneStep===12?'ROBOT EXECUTING':'ACQUIRING EVIDENCE',9,ready?C.teal:C.blue,'class="os-mono" text-anchor="middle"')}`;
      svg.dataset.step=current;svg.dataset.motionPhase=frame.phase;svg.dataset.holding=tool.holding||'none';svg.dataset.evidenceReady=String(!!ready);svg.dataset.progress=progress.toFixed(4);
      svg.dataset.overlayKind=kind;svg.dataset.overlayReveal=amount.toFixed(3);svg.dataset.overlayCompleted=String(amount===1);
      svg.dataset.maskCount=maskCount;svg.dataset.pointCount=pointCount;svg.dataset.searchComplete=String(searchComplete);
      svg.dataset.lidAngle=lidAngle.toFixed(2);svg.dataset.tcp=[tool.x,tool.y,tool.z].map(v=>v.toFixed(2)).join(',');
      lastFrame=frame;lastRenderAt=performance.now();
      if(options.onFrame)options.onFrame(frame);
      return frame;
    }
    render();
    return {
      setStep(index,opts={}) {current=Math.max(0,Math.min((window.EviOpeningMotion?.sourceMap?.length||12)-1,index));progress=clamp(opts.progress??0);lastKey='';return render();},
      setProgress(value) {progress=clamp(value);const key=current+':'+Math.round(progress*1200);if(key!==lastKey&&(performance.now()-lastRenderAt>30||progress===0||progress===1)){lastKey=key;return render();}return window.EviOpeningMotion.sample(current,progress);},
      setPlaying() { /* Parent playback is the sole clock; pausing needs no competing animator. */ },
      destroy() {destroyed=true;host.innerHTML='';}
    };
  }
  window.EviOpeningScene={mount};
})();
