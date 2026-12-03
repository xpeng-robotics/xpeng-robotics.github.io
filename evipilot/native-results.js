/* Interactive results, independent of the opening execution illustration. */
(() => {
  const root = document.getElementById('native-results');
  if (!root) return;
  const E = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const modelNames = ['Qwen', 'Qwen + harness', 'EviPilot'];
  const numberFormat = new Intl.NumberFormat('en-US', {minimumFractionDigits:1, maximumFractionDigits:1});
  const formatScore = value => numberFormat.format(value);
  // Task-family averages computed from the 12 published Table 2 columns.
  const visual = [
    {name:'Overall',values:[61.05,62.40,73.44],unit:'%',desc:'Mean across 12 visual benchmarks.'},
    {name:'Spatial',values:[57.2166666667,61.0466666667,73.855],unit:'%',desc:'Mean across the six spatial reasoning benchmarks.'},
    {name:'Embodied QA',values:[52.68,51.0166666667,65.2433333333],unit:'%',desc:'Mean of ERQA, SAW-Bench and RoboSpatial-Home. Fixed-input reasoning, not closed-loop task success.'},
    {name:'Perception',values:[86.39,87.43,94.24],unit:'%',desc:'VStarBench visual perception score.'},
    {name:'Video',values:[72.43,71.02,74.115],unit:'%',desc:'Mean of MVBench and Video-MME.'}
  ];
  const embodied = [
    {name:'VIGIL',values:[30.2,39.5,50.5],unit:' pts',desc:'VIGIL Score. Frozen-policy evaluation without VIGIL-specific training.'},
    {name:'EB-ALF',values:[50.7,61.3,70.7],unit:'%',desc:'EmbodiedBench ALFRED task success. EviPilot is evaluated frozen, without environment-specific post-training.'},
    {name:'EB-HAB',values:[46.0,53.3,63.7],unit:'%',desc:'EmbodiedBench Habitat task success. EviPilot is evaluated frozen, without environment-specific post-training.'}
  ];
  root.innerHTML =
    '<div class="nv-bench"><div class="nv-bench-head"><div><span class="nv-eyebrow">MEASURED RESULTS</span><h3>Tool access vs. learned evidence use</h3></div><div class="nv-datasets" role="group" aria-label="Benchmark family"><button type="button" class="active" data-set="visual" aria-pressed="true">Visual QA</button><button type="button" data-set="embodied" aria-pressed="false">Closed-loop</button></div></div>' +
    '<div class="nv-models" role="group" aria-label="Highlight a model"><button type="button" data-model="all" class="active" aria-pressed="true">Compare all</button>'+modelNames.map((m,i)=>'<button type="button" data-model="'+i+'" aria-pressed="false"><i class="nv-model-dot nv-series-'+i+'"></i>'+m+'</button>').join('')+'</div>' +
    '<div class="nv-plot"><div class="nv-axis"><span>100</span><span>50</span><span>0</span></div><div class="nv-chart"></div></div><div class="nv-chart-detail" aria-live="polite"></div>' +
    '<div class="nv-bench-note">Qwen denotes Qwen3.6-35B-A3B. Compare Qwen + harness with EviPilot to isolate post-training under the same interface. Source: Table 2 and Figure 4; scores rounded to one decimal. Click a category to compare gains.</div></div>';
  let dataset = 'visual', selected = 0, highlight = 'all';
  const $ = selector => root.querySelector(selector);
  function chartData() { return dataset === 'visual' ? visual : embodied; }
  function showDetails() {
    const d = chartData()[selected], diff1 = d.values[1]-d.values[0], diff2 = d.values[2]-d.values[1];
    const unit = dataset === 'embodied' && selected === 0 ? 'points' : 'pp';
    $('.nv-chart-detail').innerHTML = '<div><strong>'+d.name+'</strong><p>'+d.desc+'</p></div><div class="nv-gain"><span>ADD HARNESS</span><b>'+((diff1>=0?'+':'')+formatScore(diff1))+' '+unit+'</b></div><div class="nv-gain"><span>TRAIN POLICY</span><b>'+((diff2>=0?'+':'')+formatScore(diff2))+' '+unit+'</b></div>';
    root.querySelectorAll('.nv-category').forEach(b=>b.setAttribute('aria-pressed',+b.dataset.category===selected));
  }
  function highlightSeries() {
    root.querySelectorAll('[data-model]').forEach(b=>{b.classList.toggle('active',b.dataset.model===highlight);b.setAttribute('aria-pressed',b.dataset.model===highlight);});
    root.querySelectorAll('.nv-bar').forEach(b=>b.classList.toggle('dim',highlight!=='all'&&b.dataset.series!==highlight));
  }
  function renderChart() {
    const data = chartData();
    $('.nv-chart').style.setProperty('--groups',data.length);
    $('.nv-chart').innerHTML = data.map((d,i)=>'<div class="nv-group"><div class="nv-bars">'+d.values.map((v,j)=>'<button type="button" class="nv-bar nv-series-'+j+'" style="--score:'+v+'%" data-series="'+j+'" data-category="'+i+'" aria-label="'+E(d.name+', '+modelNames[j]+': '+formatScore(v)+d.unit)+'"><span class="nv-bar-value">'+formatScore(v)+'</span><span class="nv-bar-tooltip">'+E(modelNames[j])+'<b>'+formatScore(v)+d.unit+'</b></span></button>').join('')+'</div><button type="button" class="nv-category" data-category="'+i+'">'+d.name+'</button></div>').join('');
    root.querySelectorAll('.nv-category,.nv-bar').forEach(b=>b.addEventListener('click',()=>{selected=+b.dataset.category;showDetails();}));
    showDetails();
    highlightSeries();
  }
  root.querySelectorAll('[data-set]').forEach(b=>b.addEventListener('click',()=>{
    dataset=b.dataset.set;
    selected=0;
    root.querySelectorAll('[data-set]').forEach(x=>{x.classList.toggle('active',x===b);x.setAttribute('aria-pressed',x===b);});
    renderChart();
  }));
  root.querySelectorAll('[data-model]').forEach(b=>b.addEventListener('click',()=>{highlight=b.dataset.model;highlightSeries();}));
  renderChart();
})();
