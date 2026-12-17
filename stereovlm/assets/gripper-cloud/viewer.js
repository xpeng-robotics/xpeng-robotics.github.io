(() => {
  const scenes = { gripper: window.gripperCloud, ...window.qualitativePointClouds };
  for (const cloud of document.querySelectorAll('#qualitative .gc-cloud, #depth-prediction .gc-cloud')) {
    const data = scenes[cloud.dataset.scene];
    if (data) initCloud(cloud, data);
  }
  const viewer = document.querySelector('#monocular-comparison');
  const panels = Array.from(viewer.querySelectorAll('.gc-cloud'));
  let current = panels.findIndex(panel => !panel.hidden);
  const dots = Array.from(viewer.querySelectorAll('.gc-dots button'));
  function selectScene(index) {
    if (current === index) return;
    dots[current].removeAttribute('aria-current');
    panels[current].hidden = true;
    current = index;
    dots[current].setAttribute('aria-current', 'true');
    const panel = panels[current];
    panel.hidden = false;
    panel.dispatchEvent(new Event('sceneactivate'));
  }
  function changeScene(step) {
    selectScene((current + step + panels.length) % panels.length);
  }
  for (const dot of dots) {
    const index = panels.findIndex(panel => panel.id === dot.getAttribute('aria-controls'));
    dot.addEventListener('click', () => selectScene(index));
  }
  viewer.querySelector('.gc-prev').addEventListener('click', () => changeScene(-1));
  viewer.querySelector('.gc-next').addEventListener('click', () => changeScene(1));
  viewer.querySelector('.gc-navigation').addEventListener('keydown', event => {
    if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
    event.preventDefault();
    changeScene(event.key === 'ArrowRight' ? 1 : -1);
  });
  function initCloud(cloud, data) {
    const panels = Array.from(cloud.querySelectorAll('canvas'), canvas => ({
      canvas, ctx: canvas.getContext('2d', {alpha: false}), camera: home(), pointers: new Map()
    }));
    if (panels.some(panel => !panel.ctx)) return;
    const decode = value => Uint8Array.from(atob(value), ch => ch.charCodeAt(0));
    const rgb = decode(data.rgb);
    const [fx,,cx] = data.K[0], [,fy,cy] = data.K[1];
    const [x0,y0,x1,y1] = data.crop, cw = x1-x0, ch = y1-y0;
    const models = {};
    for (const [name, base64] of Object.entries(data.depth)) {
      const bytes = decode(base64);
      const count = bytes.length / 2;
      const xyz = new Float32Array(3*count);
      for (let i=0; i<count; i++) {
        const z = (bytes[i*2] + 256*bytes[i*2+1]) / 1000;
        const u = x0 + i%data.width * data.step;
        const v = y0 + Math.floor(i/data.width) * data.step;
        xyz.set([(u-cx)*z/fx, (v-cy)*z/fy, z], i*3);
      }
      models[name] = xyz;
    }

    function home() { return {yaw: 0, pitch: 0, panX: 0, panY: 0}; }
    let frame = 0;
    // The tabletop pivot lies where the fitted reference plane meets the optical axis.
    const pivotZ = Number(cloud.dataset.tablePivotZ ?? data.pivotZ ?? .78);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let manual = false, visible = !window.IntersectionObserver;
    const tablePitch = Number(cloud.dataset.tablePitch);
    const showTableProfile = Number.isFinite(tablePitch);
    const autoAxis = showTableProfile ? 'pitch' : 'yaw';
    const cycleMs = 6000;
    const yawAmplitude = 22 * Math.PI / 180;
    let elapsed = 0, previousTime = null;
    cloud.addEventListener('sceneactivate', () => {
      manual = false;
      elapsed = 0;
      previousTime = null;
      cloud.classList.remove('gc-inspected');
      for (const panel of panels) {
        panel.camera = home();
        panel.pointers.clear();
      }
      redraw();
    });
    function takeControl() {
      if (manual) return;
      manual = true;
      cloud.classList.add('gc-inspected');
      for (const panel of panels) panel.camera = home();
      redraw();
      previousTime = null;
    }
    // Fitted annotation for DROID ep012459_ext1_f000076. Cover and page corners
    // are in rectified left-camera metres, fitted to cover pixels and predicted depth.
    const bookCorners = cloud.dataset.showBox === 'book' && data.case === 'ep012459_ext1_f000076' ? [
      [0.024102, -0.048494, 0.794588],
      [0.215248, -0.064355, 0.780097],
      [0.208028, 0.025465, 0.586549],
      [0.016882, 0.041325, 0.601040],
      [0.027720, -0.017785, 0.808704],
      [0.218866, -0.033645, 0.794213],
      [0.211646, 0.056174, 0.600666],
      [0.020500, 0.072035, 0.615156],
    ] : null;
    function paint(panel, model) {
      const {canvas,ctx} = panel;
      const {yaw,pitch,panX,panY} = panel.camera;
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const width = Math.round(canvas.clientWidth*ratio), height = Math.round(canvas.clientHeight*ratio);
      if (!width || !height) return;
      if (!panel.image || panel.image.width !== width || panel.image.height !== height) {
        canvas.width = width; canvas.height = height;
        panel.image = ctx.createImageData(width,height);
        panel.colors = new Uint32Array(panel.image.data.buffer);
        panel.distances = new Float32Array(width*height);
      }
      const {colors,distances} = panel;
      colors.fill(0xff1c1916); distances.fill(Infinity);
      const xyz = models[model];
      const cosY=Math.cos(yaw), sinY=Math.sin(yaw), cosP=Math.cos(pitch), sinP=Math.sin(pitch);
      const diameter=Math.max(1,Math.round(1+data.step*width/cw));
      const radius=diameter>>1, tail=diameter-radius-1;
      for (let j=0; j<xyz.length; j+=3) {
        const z=xyz[j+2];
        if (z<=0) continue;
        const x=xyz[j], y=xyz[j+1], dz=z-pivotZ;
        const turnedZ=-sinY*x+cosY*dz;
        const viewZ=sinP*y+cosP*turnedZ+pivotZ;
        if (viewZ<=.01) continue;
        const px=Math.round((panX+(fx*(cosY*x+sinY*dz)/viewZ+cx-x0)/cw)*width);
        const py=Math.round((panY+(fy*(cosP*y-sinP*turnedZ)/viewZ+cy-y0)/ch)*height);
        if(px < -radius || px >= width+radius || py < -radius || py >= height+radius) continue;
        const packed=(0xff000000 | rgb[j+2]<<16 | rgb[j+1]<<8 | rgb[j])>>>0;
        for(let sy=Math.max(0,py-radius); sy<=Math.min(height-1,py+tail); sy++) {
          for(let sx=Math.max(0,px-radius); sx<=Math.min(width-1,px+tail); sx++) {
            const idx=sy*width+sx;
            if(viewZ<distances[idx]) { distances[idx]=viewZ; colors[idx]=packed; }
          }
        }
      }
      ctx.putImageData(panel.image,0,0);
      if (bookCorners) {
        const proj = bookCorners.map(([x,y,z]) => {
          const dz = z - pivotZ;
          const turnedZ = -sinY*x + cosY*dz;
          const viewZ = sinP*y + cosP*turnedZ + pivotZ;
          if (viewZ <= .01) return null;
          return {
            x: (panX + (fx*(cosY*x + sinY*dz)/viewZ + cx - x0)/cw) * width,
            y: (panY + (fy*(cosP*y - sinP*turnedZ)/viewZ + cy - y0)/ch) * height,
            z: viewZ
          };
        });
        if (proj.every(Boolean)) {
          const edges = [
            [0,1],[1,2],[2,3],[3,0],
            [4,5],[5,6],[6,7],[7,4],
            [0,4],[1,5],[2,6],[3,7]
          ];
          const sorted = edges.map(([a, b]) => ({
            a: proj[a], b: proj[b], z: (proj[a].z + proj[b].z) * 0.5
          })).sort((u, v) => v.z - u.z);
          const zMid = sorted[Math.floor(sorted.length / 2)].z;
          ctx.save();
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          ctx.moveTo(proj[0].x, proj[0].y);
          ctx.lineTo(proj[1].x, proj[1].y);
          ctx.lineTo(proj[2].x, proj[2].y);
          ctx.lineTo(proj[3].x, proj[3].y);
          ctx.closePath();
          ctx.fillStyle = 'rgba(34, 211, 205, 0.09)';
          ctx.fill();
          for (const e of sorted) {
            const front = e.z <= zMid;
            ctx.beginPath();
            ctx.setLineDash([]);
            ctx.moveTo(e.a.x, e.a.y);
            ctx.lineTo(e.b.x, e.b.y);
            ctx.strokeStyle = 'rgba(8, 27, 35, 0.42)';
            ctx.lineWidth = (front ? 2.3 : 1.6) * ratio;
            ctx.stroke();
            ctx.strokeStyle = front ? '#63e8df' : 'rgba(59, 196, 192, 0.70)';
            ctx.lineWidth = (front ? 1.4 : 0.95) * ratio;
            ctx.stroke();
          }
          ctx.setLineDash([]);
          ctx.restore();
        }
      }
    }
    function redraw() {
      if (frame || document.hidden) return;
      frame = requestAnimationFrame(render);
    }
    function render(now) {
      frame = 0;
      if (document.hidden || cloud.hidden) { previousTime = null; return; }
      const auto = visible && !manual && !motion.matches;
      if (auto && previousTime !== null && now - previousTime < 32) { redraw(); return; }
      if (auto) {
        if (previousTime !== null) elapsed += Math.min(now - previousTime, 100);
        let angle;
        if (showTableProfile) {
          // Ease from the camera view to the table profile, hold briefly, then return.
          const phase = elapsed % cycleMs;
          const progress = Math.min(1, Math.min(phase, cycleMs - phase) / 2600);
          angle = tablePitch * (1 - Math.cos(Math.PI * progress)) / 2;
        } else {
          angle = yawAmplitude * Math.sin(2 * Math.PI * elapsed / cycleMs);
        }
        for (const panel of panels) panel.camera[autoAxis] = angle;
      }
      previousTime = auto ? now : null;
      for (const panel of panels) paint(panel, panel.canvas.dataset.model);
      if (auto) redraw();
    }
    function orbit(camera, dx, dy) {
      camera.yaw += dx;
      camera.pitch = Math.max(-1.5, Math.min(1.5, camera.pitch + dy));
    }
    for (const panel of panels) {
      const {canvas,pointers} = panel;
      canvas.addEventListener('pointerdown', e=>{
        if (e.pointerType==='mouse' && ![0,2].includes(e.button)) return;
        takeControl();
        pointers.set(e.pointerId,{x:e.clientX,y:e.clientY,button:e.button});
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', e=>{
        const prev=pointers.get(e.pointerId);
        if (!prev) return;
        const dx=e.clientX-prev.x, dy=e.clientY-prev.y;
        const camera=panel.camera;
        if (pointers.size > 1) {
          camera.panX+=dx/(2*canvas.clientWidth); camera.panY+=dy/(2*canvas.clientHeight);
        } else if (prev.button===2 || e.shiftKey || e.ctrlKey || e.metaKey) {
          camera.panX+=dx/canvas.clientWidth; camera.panY+=dy/canvas.clientHeight;
        } else {
          orbit(camera,dx*.008,-dy*.008);
        }
        prev.x=e.clientX; prev.y=e.clientY;
        redraw();
      });
      const release=e=>pointers.delete(e.pointerId);
      for (const event of ['pointerup','pointercancel','lostpointercapture']) canvas.addEventListener(event,release);
      canvas.addEventListener('contextmenu',e=>e.preventDefault());
      canvas.addEventListener('keydown',e=>{
        const step={ArrowLeft:[-.06,0],ArrowRight:[.06,0],ArrowUp:[0,.06],ArrowDown:[0,-.06]}[e.key];
        if (!step) return;
        e.preventDefault(); takeControl();
        orbit(panel.camera,...step);
        redraw();
      });
    }
    if (window.IntersectionObserver) {
      new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        if (visible) cloud.classList.add('gc-in-view');
        previousTime = null;
        if (visible) redraw();
      }).observe(cloud);
    }
    document.addEventListener('visibilitychange', () => { previousTime = null; redraw(); });
    motion.addEventListener('change', redraw);
    redraw();
    if(window.ResizeObserver) new ResizeObserver(redraw).observe(panels[0].canvas);
    window.addEventListener('resize',redraw);
  }
})();
