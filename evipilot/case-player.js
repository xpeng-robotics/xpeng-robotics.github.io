/* Recorded evaluation trajectories with concise editorial step summaries. */
(() => {
  const root=document.getElementById('caseExplorer'), cases=window.EVIPILOT_CASES;
  if(!root||!cases)return;
  const keys=Object.keys(cases), $=s=>root.querySelector(s);
  const E=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const paths={play:'<path d="M8 5l11 7-11 7Z" fill="currentColor" stroke="none"/>',pause:'<path d="M8 5v14M16 5v14" stroke-width="4"/>',prev:'<path d="M6 5v14M18 6l-9 6 9 6Z"/>',next:'<path d="M18 5v14M6 6l9 6-9 6Z"/>',close:'<path d="m6 6 12 12M18 6 6 18"/>'};
  const icon=n=>'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+paths[n]+'</svg>';
  const colors={error:'#c2655c',evidence:'#008f87',compute:'#347fb9',action:'#b58a17',verify:'#368764'};
  let key=keys[0], index=0, speed=2, elapsed=0, lastTick=0, raf=null, playing=false, visible=false, mediaDrag=null, suppressMediaClickUntil=0;
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  let userPaused=reduced.matches;
  const data=()=>cases[key], step=()=>data().steps[index], duration=()=>7000/speed;
  const nextCaseKey=()=>keys[(keys.indexOf(key)+1)%keys.length];
  root.innerHTML=`
    <div class="ce-tabs" role="tablist" aria-label="Recorded benchmark cases">${keys.map((k,i)=>`<button class="ce-tab" id="ce-tab-${k}" data-case="${k}" role="tab" aria-selected="false" aria-controls="ceWorkbench" aria-label="${E(cases[k].tabLabel)}: ${E(cases[k].shortTitle)}" title="${E(cases[k].shortTitle)}" tabindex="-1"><span class="ce-tab-number">${String(i+1).padStart(2,'0')}</span><div><strong>${E(cases[k].tabLabel)}</strong><span>${E(cases[k].shortTitle)}</span></div></button>`).join('')}</div>
    <div class="ce-toolbar"><button class="ce-play" type="button" aria-label="Play all cases" aria-pressed="false"><span class="ce-play-icon">${icon('play')}</span><span class="ce-play-label">Play</span></button><div class="ce-progress-wrap"><h3 class="ce-case-title" id="ceCaseTitle"></h3><div class="ce-progress-labels"><span id="ceProgressTitle"></span><span id="ceCount"></span></div></div><button class="ce-control" id="cePrev" type="button" aria-label="Previous step">${icon('prev')}</button><button class="ce-control" id="ceNext" type="button" aria-label="Next step">${icon('next')}</button><button class="ce-speed" type="button" aria-label="Playback speed: 2 times">2×</button></div>
    <div class="ce-workbench" id="ceWorkbench" role="tabpanel" tabindex="0">
      <section class="ce-panel ce-input-panel"><header class="ce-panel-header"><h3>Input</h3></header><div class="ce-panel-body"><div id="ceInputMedia"></div><div class="ce-query"><label>Query</label><p id="ceQuery"></p><div id="ceChoices"></div></div></div></section>
      <section class="ce-panel ce-agent-panel"><header class="ce-panel-header"><h3>Agent</h3><span id="ceTurn"></span></header><div class="ce-panel-body"><div class="ce-intent"><span class="ce-eyebrow">Step intention</span><p id="ceIntent"></p></div><div class="ce-code-card"><header><span>Python · this step</span></header><pre><code id="ceCode"></code></pre></div><details class="ce-details"><summary>Details</summary><div class="ce-details-body"><p><strong>Input</strong><span id="ceInputMeta"></span></p><p id="ceInputCaption"></p><p><strong>Why this step</strong></p><p id="ceWhy"></p><p><strong>Case &amp; outcome</strong></p><p id="ceBaseline"></p><button class="ce-text-button" id="ceFigure" type="button">Open source visual</button></div></details></div></section>
      <section class="ce-panel ce-feedback-panel"><header class="ce-panel-header"><h3>Returned evidence</h3></header><div class="ce-panel-body"><div class="ce-output-list" id="ceOutputs"></div><p class="ce-return-label" id="ceReturnLabel"></p></div></section>
    </div>
    <div class="ce-statebar"><div class="ce-state-label"><span>Execution states</span><span>Click a node to jump</span></div><div class="ce-timeline" id="ceTimeline" aria-label="Execution states"></div></div>
    <div class="ce-sr-only" id="ceAnnouncement" aria-live="polite"></div>
    <dialog id="ceImageDialog"><div class="ce-dialog-head"><span id="ceDialogTitle"></span><button type="button" aria-label="Close image">${icon('close')}</button></div><img id="ceDialogImage" alt=""><p>Recorded evaluation asset. Click outside or press Esc to close.</p></dialog>`;
  function syntax(code){
    const re=/(#[^\n]*|'[^'\n]*'|"[^"\n]*"|\b(?:tools|Reconstruct|Localize|Spatial|run|find|pose_at|EnvStep|env_step|ReturnAnswer|print|np|linspace|round|list|show|len|range|return|for|in|if)\b|\b\d+(?:\.\d+)?\b)/g;
    let out='',last=0;
    for(const m of code.matchAll(re)){const t=m[0],cls=t[0]==='#'?'comment':/^['"]/.test(t)?'string':/^\d/.test(t)?'number':'call';out+=E(code.slice(last,m.index))+'<span class="syntax-'+cls+'">'+E(t)+'</span>';last=m.index+t.length;}
    return out+E(code.slice(last));
  }
  function media(v){return '<button class="ce-media-button" type="button" data-image="'+E(v.src)+'" data-caption="'+E(v.label)+'" aria-label="Enlarge '+E(v.label)+'"><img src="'+E(v.poster||v.src)+'" '+(v.poster?'data-gif-src="'+E(v.src)+'" data-poster="'+E(v.poster)+'"':'')+' alt="'+E(v.label)+'" draggable="false"><span>'+E(v.label)+'<b aria-hidden="true">⤢</b></span></button>';}
  function outputCard(v,c){
    const reference=v.kind==='answer'&&v.label==='Final answer'&&c.referenceGT?'<div class="ce-reference-gt"><span>Reference GT</span><strong>'+E(c.referenceGT)+'</strong></div>':'';
    const gallery=Array.isArray(v.images)&&v.images.length?'<div class="ce-input-gallery multi ce-output-gallery" tabindex="0" role="region" aria-label="'+E(v.label)+'; drag or scroll horizontally to view all '+v.images.length+' frames">'+v.images.map(media).join('')+'</div>':'';
    return '<article class="ce-output-card kind-'+E(v.kind)+'"><header><span class="ce-output-icon" aria-hidden="true">'+(v.kind==='error'?'!':(v.src||gallery)?'▧':v.kind==='answer'?'✓':'{ }')+'</span><span>'+E(v.label)+'</span></header>'+(gallery||v.src?gallery||media({src:v.src,label:v.text||v.label}):'<pre>'+E(v.text)+'</pre>')+reference+'</article>';
  }
  function animateInput(active){
    const image=$('#ceInputMedia [data-gif-src]'),button=$('#ceGifToggle');if(!image||!button)return;
    const src=active?image.dataset.gifSrc:image.dataset.poster;
    if(image.getAttribute('src')!==src)image.src=src;
    button.setAttribute('aria-pressed',active);button.textContent=active?'Pause GIF':'Play GIF';
  }
  function renderCase(){
    const c=data(),input=c.input;
    $('#ceCaseTitle').textContent=c.title;
    $('#ceWorkbench').setAttribute('aria-labelledby','ce-tab-'+key);
    $('#ceWorkbench').setAttribute('aria-describedby','ceCaseTitle');
    root.querySelectorAll('.ce-tab').forEach(b=>{const active=b.dataset.case===key;b.setAttribute('aria-selected',active);b.tabIndex=active?0:-1;});
    // Follow the selected case inside the horizontal tab strip without moving the page.
    const tabs=$('.ce-tabs'),activeTab=$('#ce-tab-'+key),tabBox=activeTab.getBoundingClientRect(),stripBox=tabs.getBoundingClientRect();
    const tabShift=tabBox.left<stripBox.left?tabBox.left-stripBox.left:tabBox.right>stripBox.right?tabBox.right-stripBox.right:0;
    if(tabShift)tabs.scrollBy({left:tabShift,behavior:reduced.matches?'instant':'smooth'});
    $('#ceInputMeta').textContent=input.meta||(input.kind==='gif'?'GIF':input.kind==='frames'?'Video frames':input.images.length>1?'Multi-view images':'Image');
    $('#ceInputMedia').innerHTML='<div class="ce-input-gallery '+(input.images.length>1?'multi':'one')+(input.kind==='gif'?' ce-gif-gallery':'')+'" tabindex="0" role="region" aria-label="Input media'+(input.images.length>1?'; drag or scroll horizontally to view all images':'')+'">'+input.images.map(media).join('')+'</div>'+(input.kind==='gif'?'<button type="button" id="ceGifToggle" class="ce-gif-toggle" aria-pressed="false">Play GIF</button>':'');
    if($('#ceGifToggle'))$('#ceGifToggle').onclick=()=>animateInput($('#ceGifToggle').getAttribute('aria-pressed')!=='true');
    $('#ceInputCaption').textContent=input.caption||'';$('#ceQuery').textContent=c.task;
    $('#ceChoices').innerHTML=(c.choices||[]).map(x=>'<p>'+E(x)+'</p>').join('');
    $('#ceBaseline').textContent=c.baseline;$('.ce-details').open=false;
    $('#ceTimeline').innerHTML=c.steps.map((s,i)=>'<button type="button" class="ce-node" data-step="'+i+'" style="--node-color:'+colors[s.type]+'" aria-label="Step '+(i+1)+': '+E(s.label)+'" aria-controls="ceWorkbench"><span class="ce-node-dot"></span><strong>'+E(s.label)+'</strong><small>'+E(s.turn)+'</small><span class="ce-node-progress" aria-hidden="true"><i></i></span></button>').join('');
    renderStep();
  }
  function renderStep(){
    const s=step(),c=data();
    $('#ceProgressTitle').textContent=s.label;$('#ceCount').textContent='Step '+String(index+1).padStart(2,'0')+' / '+String(c.steps.length).padStart(2,'0');
    $('#ceTurn').textContent=s.turn;$('#ceIntent').textContent=s.intent;
    $('#ceCode').innerHTML=s.code.split('\n').map((line,i)=>'<span class="ce-code-line"><span class="ce-line-number" aria-hidden="true">'+(i+1)+'</span><span class="ce-line-text">'+(syntax(line)||' ')+'</span></span>').join('');
    $('#ceWhy').textContent=s.why+(s.outcome?'\n\nReported outcome: '+s.outcome:'');$('.ce-details').open=false;
    $('#cePrev').disabled=index===0;$('#ceNext').disabled=index===c.steps.length-1;
    const f=s.feedback||[];
    $('#ceOutputs').innerHTML=f.map(v=>outputCard(v,c)).join('')+(s.illustration?'<article class="ce-illustration"><header>Paper illustration</header>'+media(s.illustration)+'<small>'+E(s.illustration.note)+'</small></article>':'');
    $('#ceReturnLabel').textContent=index===c.steps.length-1?'End of the recorded trajectory':'Feedback available for the next step';
    root.querySelectorAll('.ce-node').forEach(b=>{const i=Number(b.dataset.step);b.classList.toggle('is-active',i===index);b.classList.toggle('is-complete',i<index);b.setAttribute('aria-current',i===index?'step':'false');});
    root.dataset.stepType=s.type;paintProgress();
  }
  function paintProgress(){const fraction=Math.min(1,elapsed/duration());root.querySelectorAll('.ce-node').forEach((node,i)=>{const fill=node.querySelector('.ce-node-progress i');if(fill)fill.style.width=(i<index?100:i===index?fraction*100:0)+'%';});}
  function playState(){root.dataset.playing=playing;$('.ce-play-icon').innerHTML=icon(playing?'pause':'play');$('.ce-play-label').textContent=playing?'Pause':'Play';$('.ce-play').setAttribute('aria-label',playing?'Pause all cases':'Play all cases');$('.ce-play').setAttribute('aria-pressed',playing);}
  function stop(manual=true){if(manual)userPaused=true;playing=false;cancelAnimationFrame(raf);raf=null;animateInput(false);playState();}
  function tick(now){
    if(!playing)return;elapsed+=Math.min(now-lastTick,250);lastTick=now;
    if(elapsed>=duration()){elapsed=0;if(index===data().steps.length-1){selectCase(nextCaseKey());return;}index++;renderStep();}
    paintProgress();raf=requestAnimationFrame(tick);
  }
  function play(manual=true){if(manual)userPaused=false;if(playing||document.hidden)return;playing=true;lastTick=performance.now();animateInput(true);playState();raf=requestAnimationFrame(tick);}
  function seek(i){stop();index=Math.max(0,Math.min(data().steps.length-1,i));elapsed=0;renderStep();playState();$('#ceAnnouncement').textContent='Step '+(index+1)+': '+step().label;}
  function selectCase(k){stop(false);key=k;index=0;elapsed=0;renderCase();playState();if(!userPaused&&visible)play(false);}
  function openImage(src,label){stop();$('#ceDialogImage').src=src;$('#ceDialogImage').alt=label;$('#ceDialogTitle').textContent=label;$('#ceImageDialog').showModal();}
  root.addEventListener('pointerdown',e=>{const gallery=e.target.closest('.ce-input-gallery.multi');if(!gallery||e.button!==0)return;mediaDrag={gallery,id:e.pointerId,x:e.clientX,left:gallery.scrollLeft,moved:false};gallery.setPointerCapture?.(e.pointerId);});
  root.addEventListener('pointermove',e=>{if(!mediaDrag||e.pointerId!==mediaDrag.id)return;const dx=e.clientX-mediaDrag.x;if(!mediaDrag.moved&&Math.abs(dx)<5)return;mediaDrag.moved=true;mediaDrag.gallery.classList.add('is-dragging');mediaDrag.gallery.scrollLeft=mediaDrag.left-dx;e.preventDefault();});
  const endMediaDrag=e=>{if(!mediaDrag||e.pointerId!==mediaDrag.id)return;if(mediaDrag.moved)suppressMediaClickUntil=performance.now()+250;mediaDrag.gallery.classList.remove('is-dragging');mediaDrag.gallery.releasePointerCapture?.(e.pointerId);mediaDrag=null;};
  root.addEventListener('pointerup',endMediaDrag);root.addEventListener('pointercancel',endMediaDrag);
  root.addEventListener('click',e=>{const b=e.target.closest('[data-case]');if(b){selectCase(b.dataset.case);return;}const n=e.target.closest('.ce-node');if(n){seek(Number(n.dataset.step));return;}const im=e.target.closest('[data-image]');if(im){if(performance.now()<suppressMediaClickUntil){e.preventDefault();return;}openImage(im.dataset.image,im.dataset.caption);}});
  $('.ce-play').onclick=()=>playing?stop():play();$('#cePrev').onclick=()=>seek(index-1);$('#ceNext').onclick=()=>seek(index+1);
  $('.ce-speed').onclick=()=>{const fraction=elapsed/duration();speed=speed===1?2:speed===2?.5:1;elapsed=fraction*duration();$('.ce-speed').textContent=speed+'×';$('.ce-speed').setAttribute('aria-label','Playback speed: '+speed+' times');};
  $('#ceFigure').onclick=()=>openImage(data().figure,data().title);
  $('.ce-dialog-head button').onclick=()=>$('#ceImageDialog').close();$('#ceImageDialog').onclick=e=>{if(e.target===$('#ceImageDialog'))$('#ceImageDialog').close();};
  root.querySelectorAll('details').forEach(d=>d.addEventListener('toggle',()=>{if(d.open)stop();}));
  root.addEventListener('keydown',e=>{
    if($('#ceImageDialog').open)return;const tab=e.target.closest('.ce-tab');
    if(tab&&['ArrowLeft','ArrowRight','Home','End'].includes(e.key)){e.preventDefault();let i=keys.indexOf(tab.dataset.case);i=e.key==='Home'?0:e.key==='End'?keys.length-1:(i+(e.key==='ArrowRight'?1:-1)+keys.length)%keys.length;selectCase(keys[i]);$('#ce-tab-'+keys[i]).focus();return;}
    const gallery=e.target.closest('.ce-input-gallery');if(gallery&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();gallery.scrollBy({left:(e.key==='ArrowRight'?1:-1)*gallery.clientWidth*.72,behavior:reduced.matches?'instant':'smooth'});return;}
    if(e.target.matches('input,button,summary'))return;
    if(e.key==='ArrowRight'){e.preventDefault();seek(index+1);}if(e.key==='ArrowLeft'){e.preventDefault();seek(index-1);}if(e.key===' '){e.preventDefault();playing?stop():play();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop(false);else if(visible&&!userPaused)play(false);});
  new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(visible&&!userPaused&&!document.hidden)play(false);else if(!visible)stop(false);},{threshold:.18}).observe(root);
  reduced.addEventListener('change',e=>{if(e.matches)stop();});
  renderCase();playState();
})();
