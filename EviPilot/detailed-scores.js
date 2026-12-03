/* Exact scores from the supplied paper, Table 2 and Figure 4 / Tables 5 and 7. */
(() => {
  const root=document.getElementById('detailed-scores');
  if(!root)return;
  const E=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const columns=['VSI-Bench','SPAR-Bench','MindCube-Tiny','3DSRBench','BLINK','OmniSpatial','ERQA','SAW-Bench','RoboSpatial-Home','VStarBench','MVBench','Video-MME','Overall'];
  const rows=[
    {name:'MiMo-Embodied-7B',config:'Native interface',values:[50.27,45.47,35.62,61.16,60.07,42.73,41.50,34.67,58.11,76.96,59.42,66.19,52.68]},
    {name:'Embodied-R1.5',config:'Native interface',values:[60.06,43.58,32.95,59.57,57.13,47.42,42.75,33.32,67.71,75.92,59.16,64.85,53.70]},
    {name:'RynnBrain1.1-9B',config:'Native interface',values:[69.55,52.25,74.95,60.25,62.18,43.05,45.25,34.86,50.10,81.15,64.74,63.48,58.48]},
    {name:'SpatialAxiom-35B-A3B',config:'Native interface',values:[65.73,53.51,88.95,69.38,68.96,52.64,45.25,35.30,60.99,80.10,62.55,67.89,62.60]},
    {name:'Qwen3.6-35B-A3B',config:'Native interface',values:[57.07,44.49,50.48,68.08,66.75,56.43,55.75,38.58,63.71,86.39,69.71,75.15,61.05]},
    {name:'Direct GRPO',config:'Native interface',values:[62.51,55.87,58.86,68.18,69.44,57.73,56.50,42.01,68.94,90.58,71.39,76.19,64.85]},
    {name:'Qwen3.6-35B-A3B',config:'EviPilot harness',values:[58.18,62.51,54.10,67.60,67.33,56.56,55.25,38.53,59.27,87.43,67.97,74.07,62.40]},
    {name:'Direct GRPO',config:'EviPilot harness',values:[61.32,62.32,53.71,66.69,67.49,56.75,53.75,39.40,63.19,87.96,68.42,75.15,63.01]},
    {name:'EviPilot',config:'EviPilot harness',ours:true,values:[69.45,71.00,84.95,75.94,76.75,65.04,65.50,60.02,70.21,94.24,72.08,76.15,73.44]},
    {name:'EviPilot w/o RL',config:'EviPilot harness · ablation',values:[63.85,67.11,82.29,75.68,72.59,63.80,58.50,49.83,65.01,94.76,68.39,75.85,69.81]},
    {name:'EviPilot w/o SFT',config:'EviPilot harness · ablation',values:[61.65,65.35,70.67,69.11,71.38,58.19,59.00,40.56,65.32,91.62,69.76,74.07,66.39]}
  ];
  const closed=[
    {name:'Embodied-R1.5',config:'Native interface',values:[31.7,33.4,31.7,14.7,21.7]},
    {name:'RynnBrain1.1-9B',config:'Native interface',values:[29.1,34.3,23.4,35.3,44.7]},
    {name:'Qwen3.6-35B-A3B',config:'Native interface',values:[30.2,37.4,28.8,50.7,46.0]},
    {name:'Qwen3.6-35B-A3B',config:'EviPilot harness',values:[39.5,41.1,36.7,61.3,53.3]},
    {name:'Direct GRPO',config:'EviPilot harness',values:[38.5,40.0,35.5,60.3,58.0]},
    {name:'EviPilot',config:'EviPilot harness',ours:true,values:[50.5,52.0,49.5,70.7,63.7]},
    {name:'EviPilot w/o RL',config:'EviPilot harness · ablation',values:[49.5,51.6,47.4,65.0,55.7]},
    {name:'EviPilot w/o SFT',config:'EviPilot harness · ablation',values:[39.2,40.3,36.4,66.3,59.3]}
  ];
  const extra={name:'EviPilot + VIGIL RL',config:'Additional environment training',values:[55.4,57.6,54.0,null,null]};
  const families=[['all','All benchmarks',columns.map((_,i)=>i)],['spatial','Spatial',[0,1,2,3,4,5,12]],['embodied','Embodied QA',[6,7,8,12]],['perception','Perception',[9,12]],['video','Video',[10,11,12]]];
  let view='visual',family='all';
  root.innerHTML='<div class="ds-heading"><div><span class="ds-eyebrow">FULL COMPARISON</span><h3 id="dsHeading">Detailed scores</h3></div><div class="ds-tabs" role="tablist" aria-label="Detailed score tables"><button type="button" id="dsTabVisual" data-view="visual" role="tab" aria-selected="true" aria-controls="dsPanel">Visual QA</button><button type="button" id="dsTabClosed" data-view="closed" role="tab" aria-selected="false" aria-controls="dsPanel" tabindex="-1">Closed-loop</button></div></div><div id="dsPanel" role="tabpanel" aria-labelledby="dsTabVisual"><div class="ds-options"><div class="ds-filters" role="group" aria-label="Visual benchmark category">'+families.map(f=>'<button type="button" data-family="'+f[0]+'" aria-pressed="'+(f[0]==='all')+'">'+f[1]+'</button>').join('')+'</div><p class="ds-unit"></p></div><div class="ds-scroll" role="region" aria-label="Detailed benchmark scores, scroll horizontally for more columns" tabindex="0"></div><div class="ds-source"></div></div>';
  const $=s=>root.querySelector(s);
  function row(r,indices,digits){return '<tr class="'+(r.ours?'ds-ours':'')+'"><th class="ds-model" scope="row"><strong>'+E(r.name)+'</strong><span>'+E(r.config)+'</span></th>'+indices.map(i=>'<td'+(view==='visual'&&i===12?' class="ds-overall"':'')+'>'+(r.values[i]===null?'<span aria-label="Not evaluated">—</span>':r.values[i].toFixed(digits))+'</td>').join('')+'</tr>';}
  function render(){
    const visual=view==='visual',indices=visual?families.find(f=>f[0]===family)[2]:[0,1,2,3,4];
    root.querySelectorAll('[data-view]').forEach(b=>{const active=b.dataset.view===view;b.setAttribute('aria-selected',active);b.tabIndex=active?0:-1;});
    $('#dsPanel').setAttribute('aria-labelledby',visual?'dsTabVisual':'dsTabClosed');
    $('.ds-filters').hidden=!visual;
    root.querySelectorAll('[data-family]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.family===family));
    $('.ds-unit').textContent=visual?'Scores (%) · exact values from the paper':'Score: points · W, B and task success: %';
    const header=visual?indices.map(i=>'<th scope="col"'+(i===12?' class="ds-overall"':'')+'>'+E(columns[i])+'</th>').join(''):'<th scope="col">VIGIL<span>Score</span></th><th scope="col">VIGIL<span>World completion (W)</span></th><th scope="col">VIGIL<span>Benchmark success (B)</span></th><th scope="col">EB-ALF<span>Task success</span></th><th scope="col">EB-HAB<span>Task success</span></th>';
    $('.ds-scroll').innerHTML='<table class="ds-table '+(visual&&family==='all'?'ds-wide':'')+'"><caption class="ds-sr-only">'+(visual?'Offline visual benchmark results':'Closed-loop embodied execution results')+'</caption><thead><tr><th class="ds-model" scope="col">Model / configuration</th>'+header+'</tr></thead><tbody>'+(visual?rows:closed).map(r=>row(r,indices,visual?2:1)).join('')+'</tbody>'+(!visual?'<tbody class="ds-additional"><tr class="ds-separator"><th colspan="6" scope="rowgroup">Additional VIGIL-specific training · excluded from the primary comparison</th></tr>'+row(extra,indices,1)+'</tbody>':'')+'</table>';
    $('.ds-source').innerHTML=visual?'<span>Overall always averages all 12 benchmarks. Direct GRPO uses the same question data but trains without tools; EviPilot trains through live harness interaction.</span><a href="assets/paper.pdf#page=6" target="_blank" rel="noopener">Paper · Table 2</a>':'<span>The primary EviPilot policy is QA-trained and evaluated frozen, without environment-specific post-training. Additional VIGIL RL is shown separately. — indicates not evaluated.</span><div><a href="assets/paper.pdf#page=7" target="_blank" rel="noopener">Overview</a><a href="assets/paper.pdf#page=17" target="_blank" rel="noopener">VIGIL details</a><a href="assets/paper.pdf#page=18" target="_blank" rel="noopener">EmbodiedBench details</a></div>';
  }
  root.querySelectorAll('[data-view]').forEach(b=>b.addEventListener('click',()=>{view=b.dataset.view;render();}));
  root.querySelectorAll('[data-family]').forEach(b=>b.addEventListener('click',()=>{family=b.dataset.family;render();}));
  $('.ds-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;e.preventDefault();view=e.key==='Home'?'visual':e.key==='End'?'closed':view==='visual'?'closed':'visual';render();$(view==='visual'?'#dsTabVisual':'#dsTabClosed').focus();});
  render();
})();
