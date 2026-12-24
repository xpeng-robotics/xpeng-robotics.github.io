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
  let chapterFrame;
  function updateChapter() {
    let current = -1;
    chapters.forEach((section, index) => {
      if (section && section.getBoundingClientRect().top <= 150) current = index;
    });
    if (window.scrollY > 0 && window.scrollY + window.innerHeight >= root.scrollHeight - 2) current = chapterLinks.length - 1;
    chapterLinks.forEach((link, index) => {
      if (index === current) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    });
    backToTop.classList.toggle('is-visible', window.scrollY > window.innerHeight * 0.8);
    chapterFrame = null;
  }
  const scheduleChapterUpdate = () => { if (!chapterFrame) chapterFrame = requestAnimationFrame(updateChapter); };
  window.addEventListener('scroll', scheduleChapterUpdate, { passive: true });
  window.addEventListener('resize', scheduleChapterUpdate);
  updateChapter();

  /* ---------- Inline videos: load on approach, play only while visible ---------- */
  const playQuietly = (video) => video.play()?.catch(() => {});
  const visible = new Set();
  function ensureSource(video) {
    if (video.dataset.src && video.getAttribute('src') !== video.dataset.src) video.src = video.dataset.src;
  }
  function inHiddenPanel(video) { return Boolean(video.closest('[hidden]')); }
  function syncVideo(video) {
    if (visible.has(video) && !inHiddenPanel(video) && !document.hidden) {
      ensureSource(video);
      video.muted = true;
      playQuietly(video);
    } else if (!video.paused) {
      video.pause();
    }
  }
  const inlineVideos = [...document.querySelectorAll('.demo-media video')];
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visible.add(entry.target); else visible.delete(entry.target);
        syncVideo(entry.target);
      });
    }, { rootMargin: '200px 0px' });
    inlineVideos.forEach((video) => observer.observe(video));
  } else {
    inlineVideos.forEach((video) => { visible.add(video); syncVideo(video); });
  }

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
    inlineVideos.forEach(syncVideo);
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
