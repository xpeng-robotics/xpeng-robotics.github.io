'use strict';

// Stereo3D-Bench: single-click T1-T8 left-rail taxonomy & clean booktabs spec.
const benchTasks = {
  T1: {
    level: 'point',
    question: 'Locate the corresponding pixel in the right view for left point (329, 243).',
    calib: null,
    answer: ['(277.04, 243.00) px'],
    left: [329, 243],
    right: [277.04051208496094, 243.0]
  },
  T2: {
    level: 'point',
    question: 'Estimate the horizontal disparity of left point (546, 234) in pixels.',
    calib: null,
    answer: ['41.65 px'],
    left: [546, 234],
    right: [504.3473358154297, 234.0]
  },
  T3: {
    level: 'point',
    question: 'Estimate the optical-axis metric depth of left point (387, 262).',
    calib: 'fx = 267 px, B = 0.120 m',
    answer: ['0.582 m'],
    left: [387, 262],
    right: [331.88425064086914, 262.0]
  },
  T4: {
    level: 'object',
    question: 'Locate the orange plastic cup in the right view and return its 2D bounding box.',
    calib: null,
    answer: ['[301, 180, 365, 256] px']
  },
  T5: {
    level: 'object',
    question: 'Estimate the representative horizontal disparity of the orange plastic cup.',
    calib: null,
    answer: ['96.11 px']
  },
  T6: {
    level: 'object',
    question: 'Estimate the optical-axis metric depth of the orange plastic cup.',
    calib: 'fx = 267 px, B = 0.120 m',
    answer: ['0.334 m']
  },
  T7: {
    level: 'reasoning',
    question: 'Predict the label and 3D oriented bounding box of the silver toaster.',
    calib: 'fx = 267 px, B = 0.120 m',
    answer: ['Toaster', 'center (0.185, −0.048, 0.888) m', 'size (0.222, 0.104, 0.175) m']
  },
  T8: {
    level: 'reasoning',
    question: 'Identify the target for “open or close slidable objects” and its 3D OBB.',
    calib: 'fx = 267 px, B = 0.120 m',
    answer: ['Toaster', 'center (0.185, −0.048, 0.888) m', 'size (0.222, 0.104, 0.175) m']
  }
};

(() => {
  const items = [...document.querySelectorAll('.bench-rail-item')];
  const panels = {
    point: document.getElementById('point-qa'),
    object: document.getElementById('object-qa'),
    reasoning: document.getElementById('reasoning-qa')
  };
  const qBody = document.getElementById('bench-q-body');
  const calibNote = document.getElementById('bench-calib-note');
  const aBody = document.getElementById('bench-a-body');
  if (!items.length) return;

  function renderTask(tid) {
    const task = benchTasks[tid] || benchTasks.T7;
    items.forEach(btn => btn.setAttribute('aria-selected', String(btn.dataset.tid === tid)));
    Object.entries(panels).forEach(([lvl, el]) => {
      if (el) el.hidden = lvl !== task.level;
    });

    if (task.level === 'point' && panels.point) {
      panels.point.querySelectorAll('.qa-point').forEach((dot, index) => {
        const [x, y] = index ? task.right : task.left;
        dot.setAttribute('cx', x);
        dot.setAttribute('cy', y);
      });
    }

    if (qBody) qBody.textContent = task.question;
    if (calibNote) {
      calibNote.hidden = !task.calib;
      calibNote.textContent = task.calib || '';
    }
    if (aBody) {
      aBody.innerHTML = task.answer
        .map((part, idx) => (idx === 0 ? `<span class="ans-primary">${part}</span>` : `<span>${part}</span>`))
        .join('<span class="ans-sep">·</span>');
    }
  }

  items.forEach((btn, idx) => {
    btn.addEventListener('click', () => renderTask(btn.dataset.tid));
    btn.addEventListener('keydown', e => {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const next = items[(idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
      next.focus();
      renderTask(next.dataset.tid);
    });
  });

  renderTask('T7');
})();


// Case carousel (Bulma-carousel style: 3 visible on desktop, 4-item infinite loop)
(() => {
  const carousel = document.querySelector('.case-carousel');
  if (!carousel) return;
  const track = carousel.querySelector('.slider-track');
  const slides = Array.from(carousel.querySelectorAll('.slider-item'));
  const dotsHost = carousel.querySelector('.slider-pagination');
  if (!track || !slides.length || !dotsHost) return;

  const total = slides.length;
  let current = 0;
  let animating = false;

  function getVisibleCount() {
    if (window.innerWidth <= 600) return 1;
    if (window.innerWidth <= 900) return 2;
    return 3;
  }

  function syncState() {
    const visible = getVisibleCount();
    Array.from(dotsHost.children).forEach((dot, i) => {
      dot.classList.toggle('is-active', i === current);
    });
    Array.from(track.children).forEach((slide, idx) => {
      const video = slide.querySelector('video');
      if (!video) return;
      if (idx < visible) {
        video.play().catch(() => {});
      } else {
        video.pause();
      }
    });
  }

  function stepBy(delta) {
    if (animating || !delta) return;
    const stepPx = track.children[1] ? track.children[1].offsetLeft : track.clientWidth;
    if (delta > 0) {
      animating = true;
      track.style.transition = 'transform .38s cubic-bezier(.25,.8,.25,1)';
      track.style.transform = `translate3d(-${stepPx}px, 0, 0)`;
      setTimeout(() => {
        track.style.transition = 'none';
        track.appendChild(track.firstElementChild);
        track.style.transform = 'translate3d(0, 0, 0)';
        current = (current + 1) % total;
        syncState();
        animating = false;
      }, 390);
    } else {
      animating = true;
      track.style.transition = 'none';
      track.prepend(track.lastElementChild);
      track.style.transform = `translate3d(-${stepPx}px, 0, 0)`;
      void track.offsetWidth;
      track.style.transition = 'transform .38s cubic-bezier(.25,.8,.25,1)';
      track.style.transform = 'translate3d(0, 0, 0)';
      setTimeout(() => {
        current = (current - 1 + total) % total;
        syncState();
        animating = false;
      }, 390);
    }
  }

  function goTo(target) {
    if (animating || target === current) return;
    const forward = (target - current + total) % total;
    const backward = (current - target + total) % total;
    if (forward === 1) return stepBy(1);
    if (backward === 1) return stepBy(-1);

    track.style.transition = 'none';
    while (track.firstElementChild !== slides[target]) {
      track.appendChild(track.firstElementChild);
    }
    track.style.transform = 'translate3d(0, 0, 0)';
    current = target;
    syncState();
  }

  dotsHost.innerHTML = '';
  for (let i = 0; i < total; i += 1) {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'slider-page';
    dot.setAttribute('aria-label', `Slide ${i + 1}`);
    dot.addEventListener('click', () => goTo(i));
    dotsHost.appendChild(dot);
  }

  carousel.querySelectorAll('[data-step]').forEach(btn => {
    btn.addEventListener('click', () => stepBy(Number(btn.dataset.step)));
  });

  window.addEventListener('resize', syncState);
  syncState();
})();

// Interactive Disparity horizontal alignment (Step 2 in #depth-prediction)
(() => {
  const stage = document.getElementById('disp-interactive');
  const slider = document.getElementById('disp-slider');
  const btn = document.getElementById('disp-anim-btn');
  const pxVal = document.getElementById('disp-px-val');
  const readout = document.getElementById('disp-readout');
  const rightGuide = document.getElementById('disp-right-guide');
  const rightHalo = document.getElementById('disp-right-halo');
  const rightDot = document.getElementById('disp-right-dot');
  const bracket = document.getElementById('disp-bracket');
  const bracketHalo = document.getElementById('disp-bracket-halo');
  if (!stage || !slider || !btn) return;

  const MAX_PX = 45;
  const LEFT_X = 286;
  const RIGHT_X0 = 241;
  let rafId = null;

  function applyShift(px) {
    const clamped = Math.max(0, Math.min(MAX_PX, Number(px) || 0));
    const pct = (clamped / 480) * 100;
    const rx = RIGHT_X0 + clamped;
    const rem = MAX_PX - clamped;

    stage.style.setProperty('--disp-shift', `${pct.toFixed(4)}%`);
    stage.classList.toggle('is-aligned', rem === 0);

    rightGuide.setAttribute('x1', rx);
    rightGuide.setAttribute('x2', rx);
    rightHalo.setAttribute('x1', rx);
    rightHalo.setAttribute('x2', rx);
    rightDot.setAttribute('cx', rx);

    if (rem > 0) {
      const d = `M${rx} 226H${LEFT_X} M${rx} 219V233 M${LEFT_X} 219V233`;
      bracket.setAttribute('d', d);
      bracketHalo.setAttribute('d', d);
      bracket.style.display = '';
      bracketHalo.style.display = '';
    } else {
      bracket.style.display = 'none';
      bracketHalo.style.display = 'none';
    }

    pxVal.textContent = `${Math.round(clamped)} / ${MAX_PX} px`;
    if (clamped === 0) {
      readout.textContent = `d = ${MAX_PX} px`;
    } else if (rem === 0) {
      readout.textContent = `Aligned · d = ${MAX_PX} px`;
    } else {
      readout.textContent = `Δu = ${Math.round(clamped)} px · rem ${Math.round(rem)} px`;
    }
    btn.textContent = rem === 0 ? 'Reset' : 'Align';
  }

  function stopAnim() {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    stage.classList.remove('is-animating');
  }

  function animateTo(target) {
    stopAnim();
    const start = Number(slider.value) || 0;
    const duration = 650;
    const t0 = performance.now();
    stage.classList.add('is-animating');

    function tick(now) {
      const p = Math.min(1, (now - t0) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      const val = start + (target - start) * eased;
      slider.value = Math.round(val);
      applyShift(val);
      if (p < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        stopAnim();
        slider.value = target;
        applyShift(target);
      }
    }
    rafId = requestAnimationFrame(tick);
  }

  slider.addEventListener('input', () => {
    stopAnim();
    applyShift(slider.value);
  });

  btn.addEventListener('click', () => {
    const cur = Number(slider.value) || 0;
    animateTo(cur >= MAX_PX ? 0 : MAX_PX);
  });

  applyShift(0);
})();
