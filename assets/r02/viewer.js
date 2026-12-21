import { createRenderer } from "./renderer.js";

const viewer = document.querySelector(".viewer");
const $ = (s) => viewer.querySelector(s);
const stage = $(".stage"),
  spin = $(".spin"),
  canvas = $("#robot"),
  poster = $("#poster");
const play = $("[data-play]"),
  zoomButton = $("[data-zoom]"),
  steps = $(".steps"),
  reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const readout = $(".tools output");

const wrap = (n, d = 8) => ((n % d) + d) % d,
  clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = (t) => t * t * (3 - 2 * t);
const asset = (p) => new URL(p, import.meta.url);
const frames = Array(8);
// Angles are in 45° steps to align the controls, texture layers and fallback images.
const rate = -8 / 28; // One full turn in 28 seconds.
let selectedIndex = -1,
  angle = 1,
  goal = 1,
  velocity = 0,
  grab = null,
  transition = null;
let zoom = 0,
  closeUp = false,
  active = !reducedMotion.matches,
  visible = true;
let clock = 0,
  lastTime = 0,
  raf = 0,
  ready = false,
  render = null;
let pixelRatio = clamp(window.devicePixelRatio || 1, 1.5, 2);
let sampleSeconds = 0,
  sampleFrames = 0;

function updateControls() {
  play.title = active ? "Pause rotation" : "Play rotation";
  play.setAttribute("aria-label", play.title);
  play.firstElementChild.innerHTML = active
    ? '<path d="M9 6v12M15 6v12" stroke-width="2.3"/>'
    : '<path d="M8 5v14l11-7z" fill="currentColor"/>';
  zoomButton.title = closeUp ? "Show full body" : "Close-up";
  zoomButton.setAttribute("aria-label", zoomButton.title);
  zoomButton.setAttribute("aria-pressed", String(closeUp));
  viewer.classList.toggle("zoom", closeUp);
  zoomButton.firstElementChild.innerHTML = closeUp
    ? '<path d="M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4"/>'
    : '<path d="M4 10V5h5m6 0h5v5m0 4v5h-5m-6 0H4v-5"/>';
}

const angleButtons = Array.from({ length: 8 }, (_, i) => {
  const b = document.createElement("button");
  b.title = i * 45 + "°";
  b.type = "button";
  b.setAttribute("aria-label", "View at " + i * 45 + " degrees");
  b.onclick = () => selectAngle(i);
  steps.append(b);
  return b;
});

function draw() {
  const t = wrap(angle),
    deg = Math.round(t * 45) % 360,
    nearest = wrap(Math.round(angle));
  stage.style.setProperty("--rotate", t * 45 + "deg");
  if (selectedIndex !== nearest) {
    selectedIndex = nearest;
    angleButtons.forEach((b, n) => b.setAttribute("aria-pressed", String(n === nearest)));
    if (!render && frames[nearest]?.naturalWidth && poster.src !== frames[nearest].src)
      poster.src = frames[nearest].src;
  }
  if (+spin.getAttribute("aria-valuenow") !== deg) {
    spin.setAttribute("aria-valuenow", String(deg));
    spin.setAttribute("aria-valuetext", deg + " degrees");
    readout.textContent = String(deg).padStart(3, "0") + "°";
  }
  if (render) render(t, zoom);
  else poster.style.transform = "scale(" + (1 + zoom * 1.35) + ")";
}

function schedule() {
  if (!visible || document.hidden || !ready) {
    cancelAnimationFrame(raf);
    raf = lastTime = 0;
    return;
  }
  if (!raf && (active || transition || grab || Math.abs(zoom - Number(closeUp)) > 0.0001))
    raf = requestAnimationFrame(tick);
}
// Time-based motion keeps playback independent of refresh rate.

function tick(now) {
  raf = 0;
  const prev = angle,
    prevZoom = zoom;
  const dt = lastTime ? clamp((now - lastTime) * 0.001, 0, 0.18) : 0;
  lastTime = now;
  clock += dt;
  if (grab) {
    angle = goal;
  } else if (transition) {
    const u = clamp((clock - transition.begin) / transition.duration);
    angle = transition.from + (goal - transition.from) * (transition.flick ? 1 - (1 - u) ** 3 : ease(u));
    if (u >= 1) {
      transition = null;
      angle = goal;
    }
  } else if (active) {
    // Constant angular speed, including at the eight source viewpoints.
    const decay = Math.exp(-dt * 7.5);
    angle = wrap(angle + rate * dt + (velocity * (1 - decay)) / 7.5);
    velocity *= decay;
    if (Math.abs(velocity) < 0.0001) velocity = 0;
  }
  const delta = Number(closeUp) - zoom;
  zoom += delta * (1 - Math.exp(-dt * 10));
  if (Math.abs(delta) < 0.001) zoom = Number(closeUp);
  // Measure stable playback only. On slower devices reduce excess supersampling
  // without skipping angles or changing the rotation speed.
  if (active && render && !transition && !grab && dt > 0 && pixelRatio > 1.15) {
    sampleSeconds += dt;
    sampleFrames++;
    if (sampleSeconds > 1.5) {
      if (sampleFrames / sampleSeconds < 42) {
        pixelRatio = Math.max(1.15, pixelRatio * 0.77);
        resize();
      }
      sampleSeconds = sampleFrames = 0;
    }
  }
  if (angle !== prev || zoom !== prevZoom) draw();
  schedule();
  if (!raf) lastTime = 0;
}

function stop() {
  active = false;
  transition = null;
  velocity = 0;
  goal = angle;
  updateControls();
  schedule();
}
// Ease to the selected view or finish a flick with deceleration.

function settle(n, flick = false) {
  goal = n;
  if (reducedMotion.matches || Math.abs(goal - angle) < 0.001) {
    angle = goal;
    transition = null;
    draw();
  } else {
    transition = {
      from: angle,
      begin: clock,
      duration: clamp(0.22 + Math.abs(angle - n) * 0.28, 0.22, 1.33),
      flick,
    };
  }
  schedule();
}

function selectAngle(n) {
  stop();
  viewer.classList.add("used");
  // Take the shorter path across the 0° boundary.
  settle(angle + wrap(n - angle + 4) - 4);
}

play.onclick = () => {
  if (active) {
    stop();
    return;
  }
  transition = null;
  velocity = 0;
  active = true;
  updateControls();
  schedule();
};
zoomButton.onclick = () => {
  closeUp = !closeUp;
  if (reducedMotion.matches) {
    zoom = Number(closeUp);
    draw();
  }
  updateControls();
  schedule();
};
reducedMotion.onchange = () => {
  if (reducedMotion.matches) {
    stop();
    zoom = Number(closeUp);
    draw();
  }
};

spin.addEventListener("keydown", (e) => {
  if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Home", "End", " "].includes(e.key)) return;
  e.preventDefault();
  if (e.key === " ") {
    play.click();
    return;
  }
  const n = Math.round(transition ? goal : angle);
  selectAngle(
    e.key === "Home" ? 0 : e.key === "End" ? 7 : n + (e.key === "ArrowRight" || e.key === "ArrowUp" ? 1 : -1),
  );
});

spin.onpointerdown = (e) => {
  if (!ready || !e.isPrimary || e.button !== 0) return;
  grab = { id: e.pointerId, x: e.clientX, start: angle, px: e.clientX, t: e.timeStamp, auto: active, d: 0 };
  stop();
  spin.setPointerCapture(e.pointerId);
};
spin.onpointermove = (e) => {
  if (!grab || e.pointerId !== grab.id) return;
  const unit = clamp(spin.clientWidth * 0.182, 62, 94);
  const offset = e.clientX - grab.x;
  grab.d = Math.max(grab.d, Math.abs(offset));
  if (grab.d <= 4) return;
  viewer.classList.add("used");
  const dt = e.timeStamp - grab.t;
  if (dt > 0) velocity = clamp(0.4 * velocity + (0.6 * (e.clientX - grab.px) * 1000) / (unit * dt), -7, 7);
  grab.t = e.timeStamp;
  grab.px = e.clientX;
  goal = grab.start + offset / unit;
  if (reducedMotion.matches) goal = Math.round(goal);
};

function finishDrag(e) {
  if (!grab || grab.id !== e.pointerId) return;
  const saved = grab;
  grab = null;
  if (e.type === "pointercancel" || e.type === "lostpointercapture") {
    if (saved.auto && !reducedMotion.matches) {
      velocity = 0;
      active = true;
      updateControls();
      schedule();
      return;
    }
    settle(Math.round(angle));
    return;
  }
  viewer.classList.add("used");
  if (saved.d <= 4) {
    selectAngle(
      Math.round(angle) + (e.clientX < spin.getBoundingClientRect().left + spin.clientWidth * 0.5 ? -1 : 1),
    );
    return;
  }
  angle = goal;
  if (saved.auto && !reducedMotion.matches) {
    velocity = (e.timeStamp - saved.t > 85 ? 0 : clamp(velocity, -4.8, 4.8)) - rate;
    active = true;
    draw();
    updateControls();
    schedule();
    return;
  }
  const momentum =
    e.timeStamp - saved.t > 85 || reducedMotion.matches ? 0 : clamp(velocity * 0.105, -0.63, 0.63);
  settle(Math.round(angle + momentum), Math.abs(momentum) > 0.12);
}

spin.onpointerup = spin.onpointercancel = spin.onlostpointercapture = finishDrag;

if ("IntersectionObserver" in window)
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    schedule();
  }).observe(viewer);
document.addEventListener("visibilitychange", schedule);
// A paused view also needs to redraw when the homepage switches themes.
new MutationObserver(draw).observe(document.documentElement, {
  attributes: true,
  attributeFilter: ["data-theme"],
});

function resize() {
  const d = pixelRatio;
  canvas.width = Math.round(spin.clientWidth * d);
  canvas.height = Math.round(spin.clientHeight * d);
  draw();
}
if ("ResizeObserver" in window) new ResizeObserver(resize).observe(spin);
else window.addEventListener("resize", resize);
updateControls();
resize();

// The mesh is gzip-compressed inside a binary file, independent of HTTP compression.
async function loadMesh() {
  const response = await fetch(asset("surface.bin"));
  if (!response.ok) throw new Error("IRON mesh unavailable");
  const stream = response.body.pipeThrough(new DecompressionStream("gzip"));
  return new Response(stream).arrayBuffer();
}

function useStills() {
  render = null;
  selectedIndex = -1;
  spin.classList.remove("live");
  stop();
  settle(Math.round(angle));
}

async function mount() {
  // Keep the original poster intact if a view fails to load.
  const gl = window.DecompressionStream && canvas.getContext("webgl2", { antialias: true });
  const mesh = gl && loadMesh().catch(() => null);
  await Promise.all(
    Array.from({ length: 8 }, (_, i) => {
      const image = new Image();
      image.src = asset("view-" + i + ".webp");
      frames[i] = image;
      return image.decode();
    }),
  );
  const data = await mesh;
  if (data) {
    function startRenderer() {
      try {
        render = createRenderer(gl, data, frames);
        spin.classList.add("live");
        draw();
      } catch (error) {
        console.warn("Using IRON still views", error);
        useStills();
      }
    }
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      useStills();
    });
    canvas.addEventListener("webglcontextrestored", startRenderer);
    startRenderer();
  }
  if (!render) stop();
  ready = true;
  selectedIndex = -1;
  spin.tabIndex = 0;
  spin.setAttribute("role", "slider");
  spin.setAttribute("aria-label", "Rotate IRON");
  spin.setAttribute("aria-valuemin", "0");
  spin.setAttribute("aria-valuemax", "359");
  viewer.classList.add("ready");
  draw();
  schedule();
}
mount().catch((error) => console.warn("Using IRON poster", error));
