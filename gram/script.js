/* Progressive enhancement: every video and figure link also works without JS. */
(() => {
  const root = document.documentElement;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------- Theme ---------- */
  const themeButton = document.querySelector('.theme-toggle');
  function syncThemeButton() {
    const dark = root.dataset.theme === 'dark';
    themeButton.setAttribute('aria-pressed', String(dark));
    themeButton.setAttribute('aria-label', `Switch to ${dark ? 'light' : 'dark'} theme`);
  }
  syncThemeButton();
  themeButton.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { sessionStorage.setItem('gram-theme', root.dataset.theme); } catch (_) { /* Optional persistence. */ }
    syncThemeButton();
  });

  /* ---------- Mobile menu ---------- */
  const menuButton = document.querySelector('.menu-toggle');
  const navigation = document.querySelector('.primary-nav');
  function closeMenu() {
    navigation.classList.remove('is-open');
    menuButton.setAttribute('aria-expanded', 'false');
    menuButton.setAttribute('aria-label', 'Open navigation');
  }
  menuButton.addEventListener('click', () => {
    const open = navigation.classList.toggle('is-open');
    menuButton.setAttribute('aria-expanded', String(open));
    menuButton.setAttribute('aria-label', `${open ? 'Close' : 'Open'} navigation`);
  });
  navigation.addEventListener('click', (event) => { if (event.target.closest('a')) closeMenu(); });
  document.addEventListener('click', (event) => { if (!event.target.closest('.site-header')) closeMenu(); });
  window.matchMedia('(min-width: 1101px)').addEventListener('change', closeMenu);

  /* ---------- Current chapter + back-to-top ---------- */
  const chapterLinks = [...navigation.querySelectorAll('a[href^="#"]')];
  const chapters = chapterLinks.map((link) => document.querySelector(link.hash));
  const backToTop = document.querySelector('.back-to-top');
  let chapterFrame, currentChapter;
  function updateChapter() {
    let current = -1;
    chapters.forEach((section, index) => {
      if (section && section.getBoundingClientRect().top <= 150) current = index;
    });
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 2) current = chapterLinks.length - 1;
    if (current !== currentChapter) chapterLinks.forEach((link, index) => {
      if (index === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    currentChapter = current;
    backToTop.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.8);
    chapterFrame = null;
  }
  const scheduleChapterUpdate = () => { if (!chapterFrame) chapterFrame = requestAnimationFrame(updateChapter); };
  window.addEventListener('scroll', scheduleChapterUpdate, { passive: true });
  window.addEventListener('resize', scheduleChapterUpdate);
  updateChapter();

  /* ---------- Inline videos: load on approach, play only while visible ---------- */
  const playQuietly = video => { if (video.paused) video.play()?.catch(() => {}); };
  const visible = new Set();
  function ensureSource(video) {
    if (video.dataset.src && video.getAttribute('src') !== video.dataset.src) video.src = video.dataset.src;
  }
  function inHiddenPanel(video) { return Boolean(video.closest('[hidden]')); }
  let layoutPlayback = !reduceMotion.matches;
  let scrollTimer = 0;
  function syncVideo(video) {
    if (!scrollTimer && visible.has(video) && !inHiddenPanel(video) && !document.hidden && (video.closest('.layout-panel') ? layoutPlayback : !reduceMotion.matches) && !document.querySelector("dialog[open]")) {
      ensureSource(video);
      video.muted = true;
      playQuietly(video);
    } else if (!video.paused) {
      video.pause();
    }
  }
  const inlineVideos = [...document.querySelectorAll('.demo-media video')];
  // Keep the current frame visible while the page moves. Start all members
  // of the visible comparison together once the viewport settles.
  function resumeInline() {
    scrollTimer = 0;
    for (const video of visible) syncVideo(video);
  }
  window.addEventListener('scroll', () => {
    if (!scrollTimer) {
      for (const video of visible) if (!video.paused) video.pause();
    } else clearTimeout(scrollTimer);
    scrollTimer = setTimeout(resumeInline, 130);
  }, {passive:true});
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting && entry.intersectionRatio >= .24) visible.add(entry.target); else visible.delete(entry.target);
        syncVideo(entry.target);
      });
    }, { threshold: [0, .24] });
    inlineVideos.forEach((video) => observer.observe(video));
  } else {
    inlineVideos.forEach((video) => { visible.add(video); syncVideo(video); });
  }

  // Each panel retains its own compressed loop. All five share one interactive
  // canvas, one decoder for the visible clip and one set of controls.
  const picks = [...document.querySelectorAll('[data-layout]')];
  const layoutViews = document.querySelector('.layout-views');
  const modes = [...layoutViews.querySelectorAll('button')];
  let panel = document.querySelector('.layout-panel:not([hidden])');
  let clip = panel.querySelector('video');
  let pointMode = false;
  function copyControl(selector) {
    const copy = document.querySelector('#simulation ' + selector).cloneNode(true);
    for (const child of [copy,...copy.querySelectorAll('[id]')]) {
      if (child.id) child.id = 'layout-' + child.id;
    }
    return copy;
  }
  const layer = copyControl('#point-view');
  const tools = copyControl('#point-tools');
  const transport = copyControl('.transport');
  const restartLayout = transport.querySelector('#layout-restart');
  const canvas = layer.querySelector('canvas');
  canvas.width = 1344;
  canvas.height = 632;
  tools.querySelector('#layout-guide-caption').textContent = 'Original layout';
  tools.querySelector('#layout-height-guide').defaultChecked = false;
  const range = transport.querySelector('input');
  const play = transport.querySelector('button');
  const expand = transport.querySelector('#layout-expand-trial');
  const timeText = transport.querySelector('#layout-elapsed');
  range.max = 7;
  range.step = String(1/30);
  range.setAttribute('aria-label','Layout playback time');
  function attachControls() {
    panel.querySelector('.viewer').append(layer);
    panel.querySelector('.stage').append(tools,transport);
    expand.hidden = !panel.querySelector('.stage').requestFullscreen;
  }
  attachControls();
  const layoutPoints = window.createPointView?.('layout-');
  layoutViews.hidden = !layoutPoints;
  function syncLayout() {
    const t = Math.min(7, clip.currentTime);
    range.value = t;
    range.style.setProperty('--played', t/7*100 + '%');
    range.setAttribute('aria-valuetext', t.toFixed(2) + ' seconds of 7');
    timeText.textContent = '0:0' + Math.floor(t) + ' / 0:07';
    play.setAttribute('aria-label',clip.paused ? 'Play layout' : 'Pause layout');
    play.querySelector('path').setAttribute('d',clip.paused ? 'M6 3L21 12L6 21Z' : 'M5 4H10V20H5ZM14 4H19V20H14Z');
  }
  function setLayoutView() {
    modes.forEach(b => b.setAttribute('aria-pressed',String((b.dataset.mode==='cloud')===pointMode)));
    panel.querySelector('.action-media').inert = pointMode;
    const names = panel.querySelector('h3').textContent.toLowerCase().split(' to ');
    layoutPoints?.show(pointMode ? panel.id : null,clip,names);
    syncLayout();
  }
  modes.forEach(button => button.addEventListener('click', () => {
    if (button.getAttribute('aria-pressed')==='true') return;
    pointMode = button.dataset.mode==='cloud';
    ensureSource(clip);
    setLayoutView();
  }));
  function startLayout(restart) {
    ensureSource(clip);
    if (restart) clip.currentTime = 0;
    layoutPlayback = true;
    playQuietly(clip);
    syncLayout();
  }
  restartLayout.addEventListener('click', () => startLayout(true));
  play.addEventListener('click', () => {
    if (clip.paused) startLayout(false);
    else { layoutPlayback = false; clip.pause(); }
  });
  range.addEventListener('input', () => {
    layoutPlayback = false;
    clip.pause();
    ensureSource(clip);
    clip.preload = 'auto';
    clip.currentTime = Math.min(209,Math.round(+range.value*30))/30;
    syncLayout();
  });
  expand.addEventListener('click', () => {
    if (document.fullscreenElement) document.exitFullscreen();
    else panel.querySelector('.stage').requestFullscreen().catch(() => {});
  });
  document.addEventListener('fullscreenchange', () => {
    expand.setAttribute('aria-label',document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  });
  for (const button of picks) {
    const item = document.getElementById(button.getAttribute('aria-controls'));
    const video = item.querySelector('video');
    for (const name of ['timeupdate','seeked','play','pause','loadedmetadata','emptied']) {
      video.addEventListener(name, () => { if (video===clip) syncLayout(); });
    }
    button.addEventListener('click', () => {
      if (item!==panel) {
        clip.pause();
        panel.hidden = true;
        panel.querySelector('.action-media').inert = false;
        panel = item;
        clip = video;
        panel.hidden = false;
        for (const choice of picks) choice.setAttribute('aria-pressed',String(button===choice));
        attachControls();
      }
      startLayout(true);
      setLayoutView();
    });
  }
  syncLayout();

  /* ---------- Dialogs ---------- */
  function animateDialog(dialog, closeSelector, onClose) {
    let opener; let closeTimer; let closing = false;
    function finishClose() { if (closing) { clearTimeout(closeTimer); dialog.close(); } }
    function close() {
      if (!dialog.open || closing) return;
      closing = true;
      dialog.classList.remove('is-visible');
      if (reduceMotion.matches) finishClose(); else closeTimer = setTimeout(finishClose, 320);
    }
    function open(trigger) {
      opener = trigger; closing = false; clearTimeout(closeTimer);
      if (!dialog.open) { dialog.showModal(); void dialog.offsetHeight; }
      requestAnimationFrame(() => dialog.classList.add('is-visible'));
    }
    dialog.querySelector(closeSelector).addEventListener('click', close);
    dialog.addEventListener('cancel', (event) => { event.preventDefault(); close(); });
    dialog.addEventListener('click', (event) => {
      const b = dialog.getBoundingClientRect();
      if (event.target === dialog && (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom)) close();
    });
    dialog.addEventListener('close', () => {
      closing = false;
      dialog.classList.remove('is-visible');
      onClose?.();
      opener?.focus({ preventScroll: true });
    });
    return { open };
  }
  const modifierClick = (event) => event.ctrlKey || event.metaKey || event.shiftKey || event.altKey;

  const videoDialog = document.querySelector('.video-dialog');
  const expandedVideo = videoDialog.querySelector('.expanded-video');
  if (typeof videoDialog.showModal === 'function') {
    const player = animateDialog(videoDialog, '.video-close', () => {
      expandedVideo.pause();
      expandedVideo.removeAttribute('src');
      expandedVideo.load();
    });
    document.addEventListener('click', (event) => {
      const link = event.target.closest('[data-video-preview]');
      if (!link || modifierClick(event)) return;
      event.preventDefault();
      const simulated = link.hasAttribute('data-simulation');
      videoDialog.classList.toggle('simulation-film', simulated);
      videoDialog.querySelector('.eyebrow').textContent = simulated ? 'Simulation · RoboCasa GR1' : 'Real-world humanoid · Demonstration';
      videoDialog.querySelector('#video-title').textContent = link.dataset.title || 'GRAM demo';
      videoDialog.querySelector('#video-prompt').textContent = link.dataset.prompt || '';
      expandedVideo.src = link.getAttribute('href');
      expandedVideo.muted = false;
      player.open(link);
      playQuietly(expandedVideo);
    });
  }

  const previewDialog = document.querySelector('.preview-dialog');
  if (typeof previewDialog.showModal === 'function') {
    const image = previewDialog.querySelector('.dialog-image');
    const preview = animateDialog(previewDialog, '.preview-close');
    document.querySelectorAll('[data-preview]').forEach((link) => {
      link.addEventListener('click', (event) => {
        if (modifierClick(event)) return;
        event.preventDefault();
        const thumb = link.querySelector('img');
        image.width = Number(thumb.getAttribute('width'));
        image.height = Number(thumb.getAttribute('height'));
        image.src = link.getAttribute('href');
        image.alt = thumb.alt;
        previewDialog.querySelector('#preview-title').textContent = link.dataset.title || 'Figure';
        previewDialog.querySelector('.dialog-caption').textContent = link.dataset.caption || '';
        preview.open(link);
      });
    });
  }

  /* Film playback is opt-in. The silent cover is a separate short orbit. */
  const theater = document.getElementById('theater');
  const film = theater.querySelector('video');
  const watch = document.getElementById('watch');
  const cloud = document.querySelector('.cloud video');
  const compact = matchMedia('(max-width: 820px)').matches || navigator.connection?.saveData;
  if (compact) {
    cloud.dataset.src = cloud.dataset.mobile;
    film.src = film.dataset.mobile;
    watch.href = film.dataset.mobile;
  }
  const pauseCloud = document.querySelector('.pause-cloud');
  const replay = document.getElementById('replay');
  let loopEnd = 10;
  const onscreen = new Set();
  let view = 'side';
  let orbitEnabled = !reduceMotion.matches;
  let replayEnabled = !reduceMotion.matches;
  let loading = false;
  function updateMedia() {
    const blocked = document.hidden || !!document.querySelector('dialog[open]');
    if (!blocked && onscreen.has(cloud) && orbitEnabled && !(onscreen.has(replay) && replayEnabled)) {
      ensureSource(cloud);
      playQuietly(cloud);
    } else cloud.pause();
    if (!blocked && onscreen.has(replay) && replayEnabled) playQuietly(replay);
    else replay.pause();
    inlineVideos.forEach(syncVideo);
  }
  if ('IntersectionObserver' in window) {
    const visibility = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && entry.intersectionRatio >= .18) onscreen.add(entry.target);
        else onscreen.delete(entry.target);
      });
      updateMedia();
    }, {threshold: [0, .18]});
    visibility.observe(cloud);
    visibility.observe(replay);
  } else {
    onscreen.add(cloud); onscreen.add(replay); updateMedia();
  }
  function syncPauseButton() {
    pauseCloud.setAttribute('aria-label', cloud.paused ? 'Play point cloud motion' : 'Pause point cloud motion');
    pauseCloud.querySelector('path').setAttribute('d', cloud.paused ? 'M7 5L19 12L7 19Z' : 'M7 5v14M17 5v14');
    pauseCloud.querySelector('path').setAttribute('fill', 'currentColor');
  }
  cloud.addEventListener('play', syncPauseButton);
  cloud.addEventListener('pause', syncPauseButton);
  cloud.addEventListener('error', () => { pauseCloud.hidden = true; });
  pauseCloud.addEventListener('click', () => {
    orbitEnabled = cloud.paused;
    updateMedia();
  });
  syncPauseButton();
  if (typeof theater.showModal === 'function') {
    let filmOpener = watch;
    for (const start of [watch, ...document.querySelectorAll('[data-start-film]')]) {
      start.addEventListener('click', event => {
        if (modifierClick(event)) return;
        event.preventDefault();
        filmOpener = start;
        theater.showModal();
        film.currentTime = Number(start.dataset.startFilm || 0);
        playQuietly(film);
      });
    }
    theater.querySelector('button').addEventListener('click', () => theater.close());
    theater.addEventListener('click', event => {
      if (event.target === theater) theater.close();
    });
    theater.addEventListener('close', () => { film.pause(); filmOpener.focus({preventScroll: true}); });
  }
  document.querySelectorAll('dialog').forEach(dialog => {
    new MutationObserver(updateMedia).observe(dialog, { attributes: true, attributeFilter: ['open'] });
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) film.pause();
    updateMedia();
  });
  reduceMotion.addEventListener('change', () => {
    orbitEnabled = replayEnabled = !reduceMotion.matches;
    updateMedia();
  });

  /* Each file has both policies side by side. Carry the time across angle changes. */
  let seekTo = 0;
  const cases = document.querySelector('.drop-picks');
  let selected = cases.querySelector('[aria-pressed=true]');
  const instruction = document.getElementById('height-instruction');
  function updateTask() {
    const {task,seconds} = selected.dataset;
    instruction.textContent = task;
    loopEnd = Number(seconds);
  }
  const switches = document.querySelector('#simulation .switches');
  switches.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    button.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b === button)));
    const changeTask = !!button.dataset.case;
    if (changeTask) {
      selected = button;
      updateTask();
      seekTo = 0;
      replayEnabled = !reduceMotion.matches || !replay.paused;
    } else {
      view = button.dataset.view;
      if (!loading) seekTo = replay.currentTime;
    }
    const key = selected.dataset.case;
    const points = view === 'cloud';
    const path = 'assets/sim/' + key + '-' + (points ? 'side' : view);
    // The paired clip remains the clock when the point view is active.
    if ((changeTask || !points) && replay.getAttribute('src') !== path + '.mp4') {
      loading = true;
      replay.poster = path + '.jpg';
      replay.preload = 'auto';
      replay.src = path + '.mp4';
    }
    const {object,destination} = selected.dataset;
    window.gramPoints?.show(points ? key : null, replay, [object,destination]);
    expandTrial.hidden = !stage.requestFullscreen && (points || !replay.webkitEnterFullscreen);
    const camera = switches.querySelector('[data-view][aria-pressed=true]').textContent;
    replay.setAttribute('aria-label', 'Baseline on the left and GRAM on the right. ' + selected.getAttribute('aria-label') + '. ' + camera);
    syncTime();
  });
  replay.addEventListener('loadedmetadata', () => {
    if (!loading) return;
    loading = false;
    replay.currentTime = seekTo;
    updateMedia();
  });
  replay.addEventListener('play', () => { replayEnabled = true; });
  replay.addEventListener('pause', () => {
    if (!loading && !document.hidden && onscreen.has(replay) && !document.querySelector('dialog[open]'))
      replayEnabled = false;
  });
  replay.addEventListener('ended', () => {
    if (!loading && onscreen.has(replay)) restartTrial();
  });
  replay.addEventListener('timeupdate', () => {
    if (!replay.seeking && !replay.paused && replay.currentTime >= loopEnd) replay.currentTime = 0;
  });
  function restartTrial() {
    seekTo = replay.currentTime = 0;
    syncTime();
    replayEnabled = true;
    playQuietly(replay);
  }
  document.getElementById('restart').addEventListener('click', restartTrial);
  // Keep playback controls clear of the fingers and the can in the lower half of the image.
  const playTrial = document.getElementById('play-trial');
  const scrubber = document.getElementById('scrubber');
  const elapsed = document.getElementById('elapsed');
  const expandTrial = document.getElementById('expand-trial');
  const stage = document.querySelector('.stage');
  const frameRate = 20;
  replay.controls = false;
  function syncTime() {
    const limit = loopEnd;
    if (+scrubber.max !== limit) scrubber.max = limit;
    const second = Math.min(loading ? seekTo : replay.currentTime, limit);
    scrubber.value = second;
    scrubber.style.setProperty('--played', (100 * second / limit) + '%');
    const readout = '0:' + String(Math.floor(second)).padStart(2,'0') + ' / 0:' + limit;
    if (elapsed.textContent !== readout) elapsed.textContent = readout;
    scrubber.setAttribute('aria-valuetext', second.toFixed(2) + ' seconds of ' + limit);
    playTrial.setAttribute('aria-label', replay.paused ? 'Play comparison' : 'Pause comparison');
    playTrial.querySelector('path').setAttribute('d', replay.paused
      ? 'M6 3L21 12L6 21Z' : 'M5 4H10V20H5ZM14 4H19V20H14Z');
  }
  function toggleTrial() {
    if (replay.paused) playQuietly(replay);
    else replay.pause();
  }
  replay.addEventListener('click', toggleTrial);
  playTrial.addEventListener('click', toggleTrial);
  scrubber.addEventListener('input', () => {
    replay.pause();
    replayEnabled = false;
    seekTo = Math.round(Number(scrubber.value) * frameRate) / frameRate;
    if (replay.readyState) replay.currentTime = seekTo;
    else {
      loading = true;
      replay.preload = 'auto';
    }
    syncTime();
  });
  ['timeupdate','seeked','play','pause','loadedmetadata','emptied'].forEach(name =>
    replay.addEventListener(name, syncTime));
  syncTime();
  if (!stage.requestFullscreen && !replay.webkitEnterFullscreen) expandTrial.hidden = true;
  expandTrial.addEventListener('click', async () => {
    if (document.fullscreenElement) await document.exitFullscreen();
    else if (stage.requestFullscreen) await stage.requestFullscreen().catch(() => {
      if (view !== 'cloud') replay.webkitEnterFullscreen?.();
    });
    else replay.webkitEnterFullscreen?.();
  });
  document.addEventListener('fullscreenchange', () => {
    expandTrial.setAttribute('aria-label', document.fullscreenElement ? 'Exit full screen' : 'Full screen');
  });
  root.classList.add('enhanced');

  /* ---------- Side-by-side comparison tabs ---------- */
  const tabs = [...document.querySelectorAll('.compare-tab')];
  function selectTab(tab) {
    tabs.forEach((t) => {
      const selected = t === tab;
      t.setAttribute('aria-selected', String(selected));
      t.tabIndex = selected ? 0 : -1;
      document.getElementById(t.getAttribute('aria-controls')).hidden = !selected;
    });
    document.querySelectorAll('.compare-panel video').forEach(syncVideo);
    restartPanel(document.getElementById(tab.getAttribute('aria-controls')));
  }
  function restartPanel(panel) {
    panel.querySelectorAll('video').forEach((video) => {
      ensureSource(video);
      video.currentTime = 0;
      syncVideo(video);
    });
  }
  tabs.forEach((tab, index) => {
    tab.tabIndex = tab.getAttribute('aria-selected') === 'true' ? 0 : -1;
    tab.addEventListener('click', () => selectTab(tab));
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const next = tabs[(index + step + tabs.length) % tabs.length];
      next.focus();
      selectTab(next);
    });
  });
  document.querySelector('[data-compare-restart]')?.addEventListener('click', () => {
    const panel = document.querySelector('.compare-panel:not([hidden])');
    if (panel) restartPanel(panel);
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) expandedVideo.pause();
  });

})();

// BibTeX copy button
(() => {
  const btn = document.querySelector('.citation-copy');
  const code = document.querySelector('#citation-bibtex code');
  const status = document.querySelector('.citation-status');
  if (!btn || !code) return;
  btn.addEventListener('click', async () => {
    const text = code.textContent.trim();
    if (!text) { if (status) status.textContent = 'BibTeX coming soon.'; return; }
    try {
      await navigator.clipboard.writeText(text);
      btn.textContent = 'Copied'; btn.classList.add('is-copied');
      if (status) status.textContent = 'BibTeX copied to clipboard.';
      setTimeout(() => { btn.textContent = 'Copy'; btn.classList.remove('is-copied'); }, 1600);
    } catch { if (status) status.textContent = 'Copy failed. Select the text manually.'; }
  });
})();
