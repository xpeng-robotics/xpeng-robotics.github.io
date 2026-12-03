/* A scripted teaching walkthrough: one clock drives the arm, evidence and code. */
(() => {
  const root = document.getElementById('native-overview');
  const model = window.EVIPILOT_OPENING, motion = window.EviOpeningMotion;
  if (!root || !model || !motion || !window.EviOpeningScene || !window.EviOpeningWorkspace) return;
  const steps = model.steps, $ = selector => root.querySelector(selector);
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let index=0, elapsed=0, speed=2, playing=false, userPaused=reduced.matches, visible=false, raf=null, lastTick=0;
  let lastPhase='', lastMemory='', lastFeedback='';
  let codeLayout=null, codeScroll=null, lastCodeVisual='';
  const duration = () => steps[index].duration / speed;
  const paths = {
    play:'<path d="m8 5 11 7-11 7Z" fill="currentColor" stroke="none"/>',
    pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',
    prev:'<path d="m15 6-6 6 6 6"/>', next:'<path d="m9 6 6 6-6 6"/>',
    reset:'<path d="M4 10a8 8 0 1 1 1 8M4 4v6h6"/>',
    copy:'<rect x="8" y="8" width="11" height="12" rx="2"/><path d="M15 8V4H4v12h4"/>'
  };
  const icon = name => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[name]+'</svg>';
  root.classList.add('opening-demo');
  root.innerHTML = [
    '<header class="od-header"><div><span class="od-eyebrow">ILLUSTRATIVE EVIDENCE-USE WALKTHROUGH</span><h2>Code as policy: closed-loop evidence checks.</h2></div></header>',
    '<div class="od-task"><span>THE TASK</span><p>'+escape(model.task)+'</p></div>',
    '<div class="od-toolbar"><button class="od-play" type="button" aria-pressed="false" aria-label="Play walkthrough">'+icon('play')+'<span>Play</span></button><div class="od-now"><span id="odCount"></span><strong id="odCurrentTitle"></strong></div><div class="od-controls"><button type="button" id="odPrev" aria-label="Previous walkthrough step">'+icon('prev')+'</button><button type="button" id="odNext" aria-label="Next walkthrough step">'+icon('next')+'</button><button type="button" id="odSpeed" aria-label="Walkthrough playback speed: 2 times">2×</button><button type="button" id="odReset" aria-label="Restart walkthrough">'+icon('reset')+'</button></div></div>',
    '<div class="od-timeline-scroll"><div class="od-timeline"><div class="od-rail"><div class="od-progress-fill"></div></div><input id="odScrubber" type="range" min="0" max="'+steps.length+'" value="0" step="0.01" aria-label="Seek within walkthrough"><div class="od-markers">'+steps.map((s,i)=>'<button class="od-marker" type="button" data-step="'+i+'" style="--position:'+i/steps.length*100+'%" aria-label="Go to step '+(i+1)+': '+escape(s.title)+'"><span>'+String(i+1).padStart(2,'0')+'</span></button>').join('')+'</div></div></div>',
    '<div class="od-main" tabindex="0" aria-label="Walkthrough scene and Python cell">',
    '<section class="od-observation"><div class="od-panel-head"><h3>Scene &amp; visual evidence</h3></div><div id="odScene" class="od-scene"></div></section>',
    '<section class="od-workspace"><div class="od-panel-head"><h3>Agent · Python workspace</h3><span id="odPhase"></span></div><div class="od-intent"><span class="od-eyebrow">DECISION AT THIS STEP</span><p id="odIntent"></p></div><div class="od-code-card"><div class="od-code-head"><span id="odCellLabel"></span></div><pre tabindex="0"><code id="odCode"></code></pre><div class="od-execution"><i></i><span id="odExecutionStatus"></span></div></div><div class="od-feedback"><span class="od-eyebrow">RETURNED FEEDBACK</span><div id="odFeedback"></div></div></section></div>',
    '<section class="od-persistent" aria-label="Persistent Python workspace"><div class="od-state-heading"><div><span class="od-eyebrow">PERSISTENT PYTHON WORKSPACE</span><span id="odBindingCount"></span></div><div class="od-state-key"><span class="is-new">New</span><span class="is-updated">Updated</span><span class="is-reused">Reused</span><span>Retained</span></div></div><div id="odMemory"></div></section>',
    '<footer class="od-footer"><span>Illustrative scene, code, and feedback · not a recorded evaluation.</span></footer>',
    '<div id="odAnnouncement" class="od-sr-only" aria-live="polite"></div>'
  ].join('');
  const scene = window.EviOpeningScene.mount($('#odScene'));
  function syntax(code) {
    const re=/(#[^\n]*|'[^'\n]*'|"[^"\n]*"|\b(?:tools|show|print|EnvStep|env|step|np|plt|for|in|if|else|not|and|or|def|return|assert|True|False|None|len|range|all|any|sum|min|max|sorted|enumerate|zip|list|dict|int|float|bool)\b|\b\d+(?:\.\d+)?\b)/g;
    let out='', last=0;
    for(const m of code.matchAll(re)) {
      const t=m[0], cls=t[0]==='#'?'comment':/^['"]/.test(t)?'string':/^\d/.test(t)?'number':'call';
      out+=escape(code.slice(last,m.index))+'<span class="syntax-'+cls+'">'+escape(t)+'</span>'; last=m.index+t.length;
    }
    return out+escape(code.slice(last));
  }
  function draw() {
    const s=steps[index];
    root.dataset.step=index; root.dataset.phase=s.phase;
    $('#odCount').textContent='STEP '+String(index+1).padStart(2,'0')+' / '+steps.length;
    $('#odCurrentTitle').textContent=s.title; $('#odIntent').textContent=s.intent;
    $('#odCellLabel').textContent='CELL '+String(index+1).padStart(2,'0')+' · ILLUSTRATIVE PYTHON';
    $('#odPhase').textContent=s.phase.toUpperCase();
    $('#odCode').innerHTML='<span id="odCodeFocus" class="od-code-focus" aria-hidden="true"></span>'+s.code.split('\n').map((line,i)=>'<span class="od-code-line" data-line="'+(i+1)+'"><span class="od-line-number" aria-hidden="true">'+(i+1)+'</span><span>'+syntax(line)+'</span></span>').join('');
    $('.od-code-card pre').scrollTop=0;
    codeLayout=codeScroll=null;lastCodeVisual='';
    $('#odPrev').disabled=index===0; $('#odNext').disabled=index===steps.length-1;
    root.querySelectorAll('.od-marker').forEach(b=>{
      const i=Number(b.dataset.step);
      b.classList.toggle('is-active',i===index); b.classList.toggle('is-complete',i<index);
      b.setAttribute('aria-current',i===index?'step':'false');
    });
    lastPhase=lastMemory=lastFeedback='';
    scene.setStep(index,{animate:false,progress:Math.min(1,elapsed/duration())});
    paint();
    const strip=$('.od-timeline-scroll'),node=$('.od-marker.is-active'),n=node.getBoundingClientRect(),box=strip.getBoundingClientRect();
    if(n.left<box.left+12||n.right>box.right-12) strip.scrollBy({left:n.left-box.left-box.width/2+16,behavior:reduced.matches?'instant':'smooth'});
  }
  function updateWorkspace(committed) {
    const key=index+':'+committed;
    if(key===lastMemory)return; lastMemory=key;
    const bindings=window.EviOpeningWorkspace.snapshot(steps,index,committed);
    $('#odBindingCount').textContent=bindings.length+(bindings.length===1?' retained variable':' retained variables');
    $('#odMemory').innerHTML=bindings.length?bindings.map(v=>{
      const description=v.name+' · created in step '+(v.created+1)+' · last updated in step '+(v.updated+1);
      return '<code class="is-'+v.status+'" data-binding="'+escape(v.name)+'" data-created="'+v.created+'" data-updated="'+v.updated+'" title="'+escape(description)+'">'+escape(v.name)+'</code>';
    }).join(''):'<span class="od-empty-state">The first cell will add its variables here.</span>';
  }
  function paintCodeFocus(frame) {
    const focus=frame.codeFocus||{fromLines:frame.codeLines,toLines:frame.codeLines,progress:1};
    const code=$('#odCode'), pre=$('.od-code-card pre'), band=$('#odCodeFocus');
    if(!codeLayout){
      const origin=code.getBoundingClientRect().top;
      codeLayout=new Map([...code.querySelectorAll('.od-code-line')].map(line=>{
        const box=line.getBoundingClientRect();
        return [Number(line.dataset.line),{top:box.top-origin,bottom:box.bottom-origin}];
      }));
    }
    const bounds=lines=>{
      const rows=lines.map(line=>codeLayout.get(line)).filter(Boolean);
      if(!rows.length)return {top:0,height:0};
      const top=Math.min(...rows.map(row=>row.top));
      return {top,height:Math.max(...rows.map(row=>row.bottom))-top};
    };
    const from=bounds(focus.fromLines),to=bounds(focus.toLines);
    const progress=reduced.matches?1:focus.progress;
    const top=from.top+(to.top-from.top)*progress;
    const height=from.height+(to.height-from.height)*progress;
    const key=focus.toLines.join(',');
    if(!codeScroll||codeScroll.key!==key){
      const padding=parseFloat(getComputedStyle(pre).paddingTop)||0;
      const available=pre.clientHeight-32;
      const targetTop=to.top+padding,targetBottom=targetTop+to.height;
      let next=pre.scrollTop;
      if(to.height>available||targetTop<next+12)next=targetTop-14;
      else if(targetBottom>next+pre.clientHeight-14)next=targetBottom-pre.clientHeight+14;
      const limit=pre.scrollHeight-pre.clientHeight;
      codeScroll={key,from:pre.scrollTop,to:Math.max(0,Math.min(limit,next)),
        tall:to.height>available,tail:Math.max(0,Math.min(limit,targetBottom-pre.clientHeight+14))};
    }
    let scrollTop=codeScroll.from+(codeScroll.to-codeScroll.from)*progress;
    if(codeScroll.tall&&frame.phase!=='focus'){
      // Follow a long block down to its display call as its visual output completes.
      // This uses the same scene clock; pause and seeking freeze both together.
      const t=reduced.matches?1:Math.min(1,(frame.overlay?.amount??1)/.7);
      scrollTop=codeScroll.to+(codeScroll.tail-codeScroll.to)*t*t*(3-2*t);
    }
    const visualKey=[key,top.toFixed(3),height.toFixed(3),progress.toFixed(4),scrollTop.toFixed(3)].join(':');
    if(visualKey!==lastCodeVisual){
      lastCodeVisual=visualKey;
      band.style.transform='translateY('+top+'px)';
      band.style.height=height+'px';
      band.style.opacity=focus.initial&&frame.phase==='focus'?String(.18+.82*progress):'1';
      pre.scrollTop=scrollTop;
    }
    root.dataset.codeLines=key;
    root.dataset.codeFocus=frame.phase==='focus'?'moving':'settled';
    root.dataset.codeFocusProgress=progress.toFixed(3);
  }
  function paint() {
    const fraction=Math.max(0,Math.min(1,elapsed/duration()));
    const frame=scene.setProgress(fraction)||motion.sample(index,fraction);
    $('.od-progress-fill').style.width=(index+fraction)/steps.length*100+'%';
    $('#odScrubber').value=index+fraction;
    $('#odScrubber').setAttribute('aria-valuetext','Step '+(index+1)+', '+Math.round(fraction*100)+' percent: '+steps[index].title);
    const phaseKey=frame.phase+':'+frame.label+':'+(frame.codeLines||[]).join(',');
    if(phaseKey!==lastPhase){
      lastPhase=phaseKey; $('#odExecutionStatus').textContent=frame.label;
      root.querySelectorAll('.od-code-line').forEach(line=>line.classList.toggle('is-executing',(frame.codeLines||[]).includes(Number(line.dataset.line))));
    }
    paintCodeFocus(frame);
    const feedbackKey=index+':'+frame.evidenceReady+':'+(frame.evidenceReady?'':frame.label);
    if(feedbackKey!==lastFeedback){
      lastFeedback=feedbackKey;
      $('#odFeedback').classList.toggle('is-pending',!frame.evidenceReady);
      $('#odFeedback').innerHTML=frame.evidenceReady
        ? steps[index].feedback.map(v=>'<p>'+escape(v)+'</p>').join('')
        : '<p class="od-awaiting">Waiting for returned feedback…</p>';
    }
    updateWorkspace(frame.evidenceReady);
    root.dataset.evidenceReady=frame.evidenceReady;
    root.dataset.motionPhase=frame.phase;
  }
  function playState() {
    root.dataset.playing=playing;
    $('.od-play').innerHTML=icon(playing?'pause':'play')+'<span>'+(playing?'Pause':'Play')+'</span>';
    $('.od-play').setAttribute('aria-pressed',playing);
    $('.od-play').setAttribute('aria-label',playing?'Pause walkthrough':'Play walkthrough');
    paint();
  }
  function pause(manual=true) {
    if(manual)userPaused=true; playing=false; scene.setPlaying(false);
    cancelAnimationFrame(raf);raf=null;playState();
  }
  function tick(now) {
    if(!playing)return;
    // The progress clock never waits for a code-focus or scene animation.
    // Both animations fit inside the existing step duration.
    elapsed+=Math.min(250,now-lastTick);lastTick=now;
    if(elapsed>=duration()){elapsed=0;index=(index+1)%steps.length;draw();}
    paint();raf=requestAnimationFrame(tick);
  }
  function play(manual=true) {
    if(manual)userPaused=false;
    if(playing||document.hidden)return;
    if(elapsed>=duration()){elapsed=0;draw();}
    playing=true;scene.setPlaying(true);lastTick=performance.now();playState();raf=requestAnimationFrame(tick);
  }
  function seek(value) {
    pause(); const v=Math.max(0,Math.min(steps.length,value));
    index=Math.min(steps.length-1,Math.floor(v));elapsed=(v-index)*duration();
    draw();$('#odAnnouncement').textContent='Step '+(index+1)+': '+steps[index].title;
  }
  $('.od-play').onclick=()=>playing?pause():play();
  $('#odPrev').onclick=()=>seek(index-1);$('#odNext').onclick=()=>seek(index+1);
  $('#odReset').onclick=()=>{pause(false);index=0;elapsed=0;draw();play();};
  $('#odScrubber').oninput=e=>seek(Number(e.target.value));
  $('#odSpeed').onclick=()=>{
    const fraction=elapsed/duration();speed=speed===1?2:speed===2?.5:1;elapsed=fraction*duration();
    $('#odSpeed').textContent=speed+'×';$('#odSpeed').setAttribute('aria-label','Walkthrough playback speed: '+speed+' times');paint();
  };
  root.querySelectorAll('.od-marker').forEach(b=>b.onclick=()=>seek(Number(b.dataset.step)));
  $('.od-main').addEventListener('keydown',e=>{
    if(e.target.closest('button,input,summary,pre'))return;
    if(e.key==='ArrowRight'){e.preventDefault();seek(index+1);}
    if(e.key==='ArrowLeft'){e.preventDefault();seek(index-1);}
    if(e.key===' '){e.preventDefault();playing?pause():play();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)pause(false);else if(visible&&!userPaused)play(false);});
  const observer=new IntersectionObserver(entries=>{
    visible=entries[0].isIntersecting;
    if(visible&&!userPaused&&!document.hidden)play(false);else if(!visible)pause(false);
  },{threshold:.18});
  reduced.addEventListener('change',e=>{if(e.matches){pause();elapsed=duration();paint();}});
  const codeResize=new ResizeObserver(()=>{codeLayout=codeScroll=null;lastCodeVisual='';paint();});
  codeResize.observe($('#odCode'));
  if(reduced.matches)elapsed=duration();
  draw();playState();observer.observe(root);
})();
