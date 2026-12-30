/* Replay the paired MuJoCo poses on the timebase of the visible video. */
(() => {
  'use strict';
  const assets = window.gramReplayData = Object.create(null);
  const cache = new Map();
  // First sustained lift with opposing fingers in contact and the support clear.
  // Each entry is [Baseline, GRAM] in exported video frames. Null means no pickup.
  // Layout clips include the 63-frame lead-in. A pickup can predate the clip.
  const pickupFrames = {
    z12: [null,85], drop10: [null,57], drop8: [null,67], drop6: [148,70],
    'layout-target': [63,89], 'layout-left': [79,92], 'layout-back': [null,95],
    'layout-xz': [null,94], 'layout-yz': [null,96]
  };
  // Script tags support local, offline viewing without fetching binary file:// URLs.
  function bytes(text) {
    if (Uint8Array.fromBase64) return Uint8Array.fromBase64(text);
    const raw = atob(text);
    const out = new Uint8Array(raw.length);
    for (let i=0; i<raw.length; ++i) out[i] = raw.charCodeAt(i);
    return out;
  }
  function floats(text) {
    const data = bytes(text);
    const view = new DataView(data.buffer);
    const result = new Float32Array(data.length / 2);
    for (let i = 0; i < result.length; i++) result[i] = view.getInt16(i * 2, true) / 20000;
    return result;
  }
  function load(key) {
    if (cache.has(key)) return cache.get(key);
    const promise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'assets/points/' + key + '.js';
      script.onload = () => {
        const payload = assets[key];
        delete assets[key];
        script.remove();
        if (payload) resolve(payload);
        else reject(new Error('Missing point data'));
      };
      script.onerror = () => { script.remove(); reject(new Error('Missing point asset')); };
      document.head.append(script);
    }).then(data => ({
      mesh: data.xyz ? {xyz: floats(data.xyz), rgb: bytes(data.rgb), counts: data.counts} : null,
      trial: data.matrices ? {...data, xyz:undefined, rgb:undefined, matrices:floats(data.matrices)} : null
    })).catch(error => { cache.delete(key); throw error; });
    cache.set(key, promise);
    return promise;
  }

  // A single in-flight frame keeps drags responsive even on slower devices.
  // Share the renderer with a synchronous fallback for local browsers without workers.
  function renderer(ctx, mesh, trial) {
    const {width,height} = ctx.canvas, pane = width/2;
    const frames = trial.frames || 721;
    const top = trial.camera ? height * 72/632 : 0;
    const center = (height + top)/2;
    const focal = (height-top)/(2*Math.tan(Math.PI/10)), radians = Math.PI/180;
    const opaqueBlack = new Uint32Array(new Uint8Array([0,0,0,255]).buffer)[0];
    const interpolated = new Float32Array(mesh.counts.length*24);
    let buffer, pixels, words;
    // Splat into four pixels. Additive blending keeps the fingers visible through the can.
    function add(offset, rgb, p, weight) {
      pixels[offset] += rgb[p] * weight;
      pixels[offset + 1] += rgb[p + 1] * weight;
      pixels[offset + 2] += rgb[p + 2] * weight;
    }
    return function draw({frame, angle, showGuide}) {
      const [yaw,pitch] = angle;
      const readouts = ['', ''];
      if (!buffer) {
        buffer = ctx.createImageData(width, height);
        pixels = buffer.data;
        words = new Uint32Array(pixels.buffer);
      }
      words.fill(opaqueBlack);
      const c = Math.cos(yaw * radians), s = Math.sin(yaw * radians);
      const h = Math.cos(pitch * radians), v = Math.sin(pitch * radians);
      const {counts, xyz, rgb} = mesh;
      const step = Math.floor(frame), frac = frame-step;
      const size = counts.length*12;
      // Subframes use neighboring samples. Measurements on pause use the source frame.
      const m = interpolated;
      for (let side=0; side<2; ++side) {
        let src = (side*frames + step)*size;
        for (let j=0; j<size; ++j,++src) {
          const first = trial.matrices[src];
          m[side*size+j] = frac ? first + frac*(trial.matrices[src+size]-first) : first;
        }
      }
      const distanceToScene = trial.camera?.[2] ?? trial.view?.[2] ?? .85;
      const lines = [];
      const outlines = [];
      const guides = [];
      for (let side = 0; side < 2; side++) {
        const left = pane * side;
        const origin = side * size;
        let p = 0;
        for (let body = 0; body < counts.length; body++) {
          const i = origin + body * 12;
          const end = p + 3 * counts[body];
          // The multi-view layout scans have denser hand samples. Attenuate
          // the fingers so a held object stays visible through the palm.
          let gain = 1.9;
          if (trial.ids) {
            const id = trial.ids[body];
            if (id < 43) gain = trial.camera && frame < 63 ? .38 : id >= 23 ? .52 : 1.44;
            else if (body===trial.object) gain = 1.35;
            else if (id===93) gain = 2.3;
          }
          for (; p < end; p += 3) {
            const a = xyz[p], b = xyz[p+1], d = xyz[p+2];
            const x = a*m[i] + b*m[i+1] + d*m[i+2] + m[i+3];
            const y = a*m[i+4] + b*m[i+5] + d*m[i+6] + m[i+7];
            const z = a*m[i+8] + b*m[i+9] + d*m[i+10] + m[i+11];
            const along = c*x + s*y;
            const depth = distanceToScene + h*along + v*z;
            if (depth < .1) continue;
            const k = focal / depth;
            const u = pane/2 + k*(s*x - c*y);
            const w = center + k*(v*along - h*z);
            if (u < 0 || u >= pane-1 || w < 0 || w >= height-1) continue;
            const col = Math.floor(u), row = Math.floor(w);
            const dx = u-col, dy = w-row;
            const q = (row * width + left + col) * 4;
            add(q, rgb, p, gain * (1-dx) * (1-dy));
            add(q+4, rgb, p, gain * dx * (1-dy));
            add(q+width*4, rgb, p, gain * (1-dx) * dy);
            add(q+width*4+4, rgb, p, gain * dx * dy);
          }
        }
        if (showGuide && trial.camera) {
          const project = ([x,y,z]) => {
            const along = c*x + s*y;
            const scale = focal/(distanceToScene + h*along + v*z);
            return [left + pane/2 + scale*(s*x - c*y), center + scale*(v*along - h*z)];
          };
          // Keep reference footprints in world coordinates. The arrows follow the
          // same two-stage displacement as the video, even when the camera turns.
          const [dx,dy,dz] = trial.move;
          const now = Math.min(62, frame);
          const body = trial.destination*12;
          const delta = [3,7,11].map((k,axis) => {
            if (now === 62) return trial.move[axis];
            const i = Math.floor(now)*size + body + k;
            return trial.matrices[i] + (now%1)*(trial.matrices[i+size]-trial.matrices[i]) - trial.matrices[body+k];
          });
          const rings = trial.contours.map(poly => poly.map(project));
          const arrows = [];
          if (dz) {
            const z = trial.matrices[trial.source*12+11];
            const a = project([-dx,-dy,z]);
            const b = project([-dx,-dy,z+delta[2]]);
            const end = project([-dx+delta[0],-dy+delta[1],z+delta[2]]);
            const margin = left + pane*(dx ? .91 : .12);
            const lift = p => [p[0]-a[0]+margin,p[1]];
            arrows.push([lift(a),lift(b)],[lift(b),lift(end)]);
          } else {
            for (const poly of trial.contours) {
              const mid = poly.reduce((a,p) => a.map((x,j) => x+p[j]/poly.length),[0,0,0]);
              const a = project(mid), b = project(mid.map((x,i) => x+delta[i]));
              const ring = poly.map(project);
              // Offset the arrow from the silhouette so it can't cover the grasp.
              const axis = Math.abs(b[0]-a[0]) > Math.abs(b[1]-a[1]) ? 1 : 0;
              const values = ring.map(p=>p[axis]);
              const lower = axis ? top+20 : left+20;
              const upper = axis ? height-20 : left+pane-20;
              const min = Math.min(...values)-18, max = Math.max(...values)+18;
              const offset = (min-lower>upper-max ? min : max) - a[axis];
              a[axis]+=offset; b[axis]+=offset;
              arrows.push([a,b]);
            }
          }
          outlines.push({left,rings,arrows, drop: dz && frame < 63});
        } else if (showGuide) {
          // Height is measured at the scene center. The original can clip
          // exports the tabletop in the table body frame, the others in world space.
          const z0 = trial.tableZ ?? (m[origin + 16*12 + 11] + .4);
          const projection = z => height/2 - focal*h*z/(distanceToScene + v*z);
          guides.push({left, upper: projection(z0 + (trial.drop ?? .12)), lower: projection(z0)});
        }
        if (trial.camera && frame < 63) continue;
        function joint(body) {
          const i = origin + body*12;
          const x = m[i+3], y = m[i+7], z = m[i+11];
          const along = c*x + s*y;
          const k = focal / (distanceToScene + h*along + v*z);
          return {x,y,z,u:left + pane/2 + k*(s*x - c*y),w:center + k*(v*along - h*z)};
        }
        // Read from the timeline so pause, seek and replay share the same target.
        const pickup = trial.pickup[side];
        const carrying = pickup !== null && frame >= pickup;
        const a = joint(trial.wrist), b = joint(carrying ? trial.destination : trial.object);
        const distance = 100 * Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
        const name = trial.names[carrying ? 1 : 0];
        readouts[side] = 'Wrist to ' + name + '  ' + distance.toFixed(1) + ' cm';
        lines.push({a,b,left});
      }
      ctx.putImageData(buffer, 0, 0);
      for (const {left, upper, lower} of guides) {
        ctx.save();
        const x = left + 26;
        ctx.lineWidth = 2;
        ctx.strokeStyle = '#e9ebee';
        ctx.setLineDash([9,8]);
        ctx.beginPath(); ctx.moveTo(x,upper); ctx.lineTo(left+pane-20,upper); ctx.stroke();
        ctx.setLineDash([]);
        ctx.strokeStyle = '#ffd420';
        ctx.beginPath(); ctx.moveTo(x,upper); ctx.lineTo(x,lower);
        ctx.lineTo(left+pane-20,lower); ctx.stroke();
        ctx.restore();
      }
      for (const {left, rings, arrows, drop} of outlines) {
        ctx.save();
        ctx.beginPath(); ctx.rect(left, 0, pane, height); ctx.clip();
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = '#bac3ce';
        ctx.setLineDash([6,5]);
        if (drop) {
          const [a,b] = arrows[0];
          ctx.save();
          ctx.globalAlpha = .76;
          ctx.beginPath(); ctx.moveTo(left+18,a[1]); ctx.lineTo(left+pane-18,a[1]); ctx.stroke();
          ctx.setLineDash([]); ctx.strokeStyle = '#dfb942';
          ctx.beginPath(); ctx.moveTo(left+18,b[1]); ctx.lineTo(left+pane-18,b[1]); ctx.stroke();
          ctx.restore();
        }
        for (const ring of rings) {
          ctx.beginPath();
          for (const [x,y] of ring) ctx.lineTo(x,y);
          ctx.closePath();
          ctx.stroke();
        }
        ctx.setLineDash([]);
        ctx.strokeStyle = '#ffd420'; ctx.lineWidth = 3;
        for (const [from,to] of arrows) {
          if (Math.hypot(to[0]-from[0],to[1]-from[1]) < 5) continue;
          const angle = Math.atan2(to[1]-from[1],to[0]-from[0]);
          ctx.beginPath(); ctx.moveTo(...from); ctx.lineTo(...to);
          for (const d of [-.52,.52]) {
            ctx.moveTo(...to);
            ctx.lineTo(to[0]-11*Math.cos(angle+d),to[1]-11*Math.sin(angle+d));
          }
          ctx.stroke();
        }
        ctx.restore();
      }
      ctx.fillStyle = ctx.strokeStyle = 'white';
      ctx.lineWidth = 1.75;
      for (const {a,b,left} of lines) {
        ctx.save();
        ctx.beginPath(); ctx.rect(left, 0, pane, height); ctx.clip();
        ctx.beginPath(); ctx.moveTo(a.u,a.w); ctx.lineTo(b.u,b.w); ctx.stroke();
        for (const joint of [a,b]) {
          ctx.beginPath(); ctx.arc(joint.u,joint.w,4.5,0,Math.PI*2); ctx.fill();
        }
        ctx.restore();
      }
      return readouts;
    };
  }
  function renderWorker(makeRenderer) {
    let surface, draw, mesh;
    self.onmessage = ({data}) => {
      if (data.trial) {
        if (data.mesh) mesh = data.mesh;
        if (!surface) surface = new OffscreenCanvas(data.width,data.height);
        draw = makeRenderer(surface.getContext('2d',{alpha:false}),mesh,data.trial);
      } else {
        const labels = draw(data);
        const frame = surface.transferToImageBitmap();
        self.postMessage({frame,labels,revision:data.revision},[frame]);
      }
    };
  }
  function createViewer(prefix) {
    const byId = id => document.getElementById(prefix + id);
    const canvas = byId('point-canvas');
    const ctx = canvas.getContext('2d', {alpha: false});
    if (!ctx) return;
    const layer = byId('point-view');
    let clock;
    const guide = byId('height-guide');
    const note = byId('point-status');
    const readouts = [byId('dial-distance'), byId('gram-distance')];
    const {width,height} = canvas;
    let yaw, pitch, active, mesh, trial, pending, lastFrame, pointer;
    const events = ['play','pause','seeking','seeked','loadedmetadata'];
    const redraw = () => schedule(true);
    let worker, busy=false, fallback, revision=0;
    function display(labels) {
      labels.forEach((text,i) => { if (readouts[i].textContent !== text) readouts[i].textContent=text; });
    }
    function setupRenderer() {
      if (!worker && window.Worker && window.OffscreenCanvas && OffscreenCanvas.prototype.transferToImageBitmap) {
        const script = new Blob(['(',renderWorker.toString(),')(',renderer.toString(),');'], {type:'text/javascript'});
        const url = URL.createObjectURL(script);
        try {
          worker = new Worker(url);
          worker.onmessage = ({data}) => {
            busy = false;
            if (data.revision === revision && trial) {
              ctx.drawImage(data.frame,0,0);
              display(data.labels);
            }
            data.frame.close();
            if (lastFrame < 0) schedule();
          };
          worker.onerror = () => {
            worker.terminate(); worker=null; busy=false;
            if (trial) {fallback=renderer(ctx,mesh,trial);schedule(true);}
          };
          worker.postMessage({width,height,mesh,trial});
        } catch { worker?.terminate(); worker=null; }
        finally { URL.revokeObjectURL(url); }
      } else if (worker) worker.postMessage({width,height,mesh,trial});
      if (!worker) fallback=renderer(ctx,mesh,trial);
    }
    function schedule(force = false) {
      if (!trial) return;
      if (force) lastFrame = -1;
      if (busy && force) return;
      if (!pending) pending = requestAnimationFrame(() => {
        pending = null;
        if (!trial) return;
        const time = clock.currentTime * (trial.fps || 20);
        const last = (trial.frames || 721)-1;
        let frame = clock.paused || !worker ? Math.floor(time+.0001) : Math.round(time*2)/2;
        // Cut from the illustrated setup to the two real policy trajectories.
        if (trial.camera && frame<63) frame = Math.floor(time+.0001);
        frame = Math.min(last,frame);
        if (!busy && lastFrame !== frame) {
          const params = {revision, frame, angle:[yaw,pitch],
            showGuide:guide.checked};
          if (worker) { busy=true; worker.postMessage(params); }
          else display(fallback(params));
          lastFrame = frame;
        }
        if (!clock.paused && !clock.ended) schedule();
      });
    }
    async function show(key, video, names) {
      const id=++revision;
      if (clock) for (const name of events) clock.removeEventListener(name,redraw);
      clock = video;
      if (key) for (const name of events) clock.addEventListener(name,redraw);
      trial = null;
      layer.hidden = byId('point-tools').hidden = !key;
      if (!key) return;
      note.textContent = 'Loading points…';
      ctx.clearRect(0, 0, width, height);
      readouts.forEach(el => { el.textContent = ''; });
      try {
        const [surface,poses] = key==='z12' ? await Promise.all([load('points'),load(key)]) : [await load(key)];
        if (id !== revision) return;
        mesh = surface.mesh;
        const data = (poses || surface).trial;
        // MuJoCo's right wrist site (body 19) and the exported rigid hand origin
        // (body 26) coincide. Prefer the actual wrist roll frame when available.
        const roll = data.ids?.indexOf(18) ?? -1;
        trial = {...data, wrist:roll >= 0 ? roll : data.palm,
          object:data.object ?? data.can, destination:data.destination ?? data.bowl,
          names, pickup:pickupFrames[key]};
        setupRenderer();
        if (active !== key) reset();
        active = key;
        note.textContent = '';
        schedule(true);
      } catch {
        if (id === revision) note.textContent = 'Points unavailable. Select a camera view.';
      }
    }
    function rotate(x,y) {
      yaw = Math.max(-180,Math.min(180,x));
      pitch = Math.max(-89,Math.min(-5,y));
      schedule(true);
    }
    function reset() {
      if (trial?.camera) rotate(trial.camera[0],trial.camera[1]);
      else rotate(trial?.view?.[0] ?? -46,guide.checked ? (trial?.view?.[1] ?? -7) : -29);
    }
    guide.addEventListener('change', () => trial?.camera ? schedule(true) : reset());
    byId('point-reset').addEventListener('click',reset);
    canvas.addEventListener('pointerdown',e => {
      if (!e.isPrimary || e.button !== 0) return;
      canvas.setPointerCapture(e.pointerId);
      pointer = {id:e.pointerId, x:e.clientX, y:e.clientY, yaw, pitch};
    });
    canvas.addEventListener('pointermove', e => {
      if (!pointer || e.pointerId !== pointer.id) return;
      const factor = 210 / canvas.clientWidth;
      rotate(pointer.yaw + (e.clientX-pointer.x)*factor, pointer.pitch + (e.clientY-pointer.y)*factor);
    });
    canvas.addEventListener('lostpointercapture', () => { pointer = null; });
    canvas.addEventListener('keydown', e => {
      const actions = {
        ArrowLeft: () => rotate(yaw-5,pitch), ArrowRight: () => rotate(yaw+5,pitch),
        ArrowUp: () => rotate(yaw,pitch-5), ArrowDown: () => rotate(yaw,pitch+5),
        Home: reset, ' ': () => byId('play-trial').click()
      };
      if (Object.hasOwn(actions,e.key)) { e.preventDefault(); actions[e.key](); }
    });
    return {show};
  }
  window.createPointView = createViewer;
  window.gramPoints = createViewer('');
  if (window.gramPoints) document.querySelector('[data-view=cloud]').hidden = false;
})();
