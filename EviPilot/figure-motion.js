(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('motionLabSource') === '1') return;

  const DURATION = 8000;
  const LOOP_DURATIONS = { harness: 7800, training: 8000, transfer: 5900 };
  const COLORS = { harness: '#008d83', training: '#2586b7', transfer: '#c49d08' };
  const HARNESS_ROUNDS = [
    { turn: [120, 700], state: [620, 1080], feedback: [700, 1260], vlm: [1220, 1660], code: [1600, 2010], next: [1950, 2320] },
    { turn: [2520, 3100], state: [3020, 3480], feedback: [3100, 3660], vlm: [3620, 4060], code: [4000, 4410], next: [4350, 4720] },
    { turn: [4920, 5500], state: [5420, 5880], feedback: [5500, 6060], vlm: [6020, 6460], code: [6400, 6810], next: [6750, 7120] }
  ];
  const animations = [];
  const arrowSequences = [];
  let activeTimeline = 'harness';
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();
  const registerAnimation = (...items) => items.forEach(animation => {
    animations.push({ animation, timeline: activeTimeline });
  });
  const timelineTime = (elapsed, timeline) => {
    const duration = LOOP_DURATIONS[timeline] || DURATION;
    return ((elapsed % duration) + duration) % duration;
  };

  const afterLayout = async () => {
    if (document.fonts?.ready) await document.fonts.ready;
    await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  };

  const rootPosition = (svg, node) => {
    const rootMatrix = svg.getCTM();
    const nodeMatrix = node.getCTM();
    if (!rootMatrix || !nodeMatrix) return { x: -9999, y: -9999 };
    const matrix = rootMatrix.inverse().multiply(nodeMatrix);
    const box = node.getBBox();
    const point = new DOMPoint(box.x, box.y).matrixTransform(matrix);
    return { x: point.x, y: point.y };
  };

  const rootBounds = (svg, node) => {
    const rootMatrix = svg.getCTM();
    const nodeMatrix = node.getCTM();
    if (!rootMatrix || !nodeMatrix) return null;
    const matrix = rootMatrix.inverse().multiply(nodeMatrix);
    const box = node.getBBox();
    const corners = [
      new DOMPoint(box.x, box.y), new DOMPoint(box.x + box.width, box.y),
      new DOMPoint(box.x, box.y + box.height), new DOMPoint(box.x + box.width, box.y + box.height)
    ].map(point => point.matrixTransform(matrix));
    const left = Math.min(...corners.map(point => point.x));
    const top = Math.min(...corners.map(point => point.y));
    const right = Math.max(...corners.map(point => point.x));
    const bottom = Math.max(...corners.map(point => point.y));
    return { x: left, y: top, width: right - left, height: bottom - top };
  };

  const textItems = svg => [...svg.querySelectorAll('text[aria-hidden="true"]')].map(node => {
    const point = rootPosition(svg, node);
    return { node, text: clean(node.textContent), x: point.x, y: point.y };
  }).filter(item => item.text);

  const imageItems = svg => [...svg.querySelectorAll('image')].map(node => {
    const point = rootPosition(svg, node);
    return { node, x: point.x, y: point.y };
  });

  const focusLayer = svg => {
    let layer = svg.querySelector(':scope > .motion-focus-layer');
    if (layer) return layer;
    layer = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    layer.classList.add('motion-focus-layer');
    layer.setAttribute('pointer-events', 'none');
    layer.setAttribute('aria-hidden', 'true');
    svg.append(layer);
    return layer;
  };

  const makeFocusHalo = (node, color, start, end, kind) => {
    const svg = node.ownerSVGElement;
    const box = rootBounds(svg, node);
    if (!box || !Number.isFinite(box.width) || !Number.isFinite(box.height)) return;
    const pad = kind === 'image' ? 2.6 : 1.8;
    const halo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    Object.entries({
      x: box.x - pad, y: box.y - pad,
      width: Math.max(5, box.width + pad * 2), height: Math.max(4, box.height + pad * 2),
      rx: kind === 'image' ? 2.2 : 1.6, fill: color,
      'fill-opacity': kind === 'image' ? .1 : .16, stroke: color,
      'stroke-width': kind === 'image' ? .9 : .78, 'vector-effect': 'non-scaling-stroke'
    }).forEach(([key, value]) => halo.setAttribute(key, String(value)));
    halo.style.transformBox = 'fill-box';
    halo.style.transformOrigin = 'center';
    halo.style.filter = `drop-shadow(0 0 2.2px ${color})`;
    focusLayer(svg).append(halo);
    const inAt = start / DURATION;
    const popAt = Math.min(end, start + 170) / DURATION;
    const breatheAt = Math.min(end, start + 520) / DURATION;
    const outAt = Math.min(DURATION, end) / DURATION;
    const after = Math.min(DURATION, end + 220) / DURATION;
    const animation = halo.animate([
      { opacity: 0, transform: 'scale(.78)', offset: 0 },
      { opacity: 0, transform: 'scale(.78)', offset: Math.max(0, inAt - .01) },
      { opacity: .25, transform: 'scale(.78)', offset: inAt },
      { opacity: 1, transform: 'scale(1.12)', offset: popAt },
      { opacity: .72, transform: 'scale(.98)', offset: breatheAt },
      { opacity: 1, transform: 'scale(1.05)', offset: Math.min(outAt, breatheAt + .045) },
      { opacity: .88, transform: 'scale(1)', offset: outAt },
      { opacity: 0, transform: 'scale(1.18)', offset: after },
      { opacity: 0, transform: 'scale(1.18)', offset: 1 }
    ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
    animation.pause();
    registerAnimation(animation);
  };

  const makeAnimation = (node, color, start, end, kind = 'text', showHalo = false) => {
    if (!node) return;
    node.dataset.motionTarget = 'true';
    const fixedColor = kind === 'action';
    const baseFill = getComputedStyle(node).fill || '#182f3c';
    const activeFilter = kind === 'image'
      ? `saturate(1.55) brightness(1.12) drop-shadow(0 0 5px ${color})`
      : `drop-shadow(0 0 1.5px ${color})`;
    const settledFilter = kind === 'image'
      ? `saturate(1.3) brightness(1.06) drop-shadow(0 0 3px ${color})`
      : `drop-shadow(0 0 .7px ${color})`;
    const base = fixedColor
      ? { fill: '#9aa8b0', filter: 'none', opacity: .48 }
      : kind === 'image' ? { filter: 'grayscale(.45)', opacity: .3 }
        : { fill: baseFill, filter: 'none', opacity: .28 };
    const active = kind === 'image'
      ? { filter: activeFilter, opacity: 1 }
      : fixedColor ? { fill: color, filter: `brightness(1.18) ${activeFilter}`, opacity: 1 }
        : { fill: color, filter: activeFilter, opacity: 1 };
    const settled = kind === 'image'
      ? { filter: settledFilter, opacity: .92 }
      : fixedColor ? { fill: color, filter: `brightness(.92) ${settledFilter}`, opacity: .78 }
        : { fill: color, filter: settledFilter, opacity: .92 };
    const breathed = kind === 'image'
      ? { filter: activeFilter, opacity: 1 }
      : fixedColor ? { fill: color, filter: `brightness(1.12) ${activeFilter}`, opacity: .96 }
        : { fill: color, filter: activeFilter, opacity: 1 };
    const before = Math.max(0, start - 120) / DURATION;
    const inAt = start / DURATION;
    const popAt = Math.min(end, start + 150) / DURATION;
    const settleAt = Math.min(end, start + 360) / DURATION;
    const breatheAt = Math.min(end, start + 650) / DURATION;
    const outAt = Math.min(DURATION, end) / DURATION;
    const after = Math.min(DURATION, end + 260) / DURATION;
    const animation = node.animate([
      { ...base, offset: 0 }, { ...base, offset: before }, { ...base, offset: inAt },
      { ...active, offset: popAt }, { ...settled, offset: settleAt },
      { ...breathed, offset: breatheAt }, { ...settled, offset: outAt },
      { ...base, offset: after }, { ...base, offset: 1 }
    ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
    animation.pause();
    registerAnimation(animation);
    if (showHalo) makeFocusHalo(node, color, start, end, kind);
  };

  const makePulseSequenceHalo = (node, color, windows) => {
    const svg = node.ownerSVGElement;
    const box = rootBounds(svg, node);
    if (!box || !Number.isFinite(box.width) || !Number.isFinite(box.height)) return;
    const halo = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    Object.entries({ x: box.x - 1.8, y: box.y - 1.8, width: Math.max(5, box.width + 3.6),
      height: Math.max(4, box.height + 3.6), rx: 1.6, fill: color, 'fill-opacity': .16,
      stroke: color, 'stroke-width': .78, 'vector-effect': 'non-scaling-stroke' })
      .forEach(([key, value]) => halo.setAttribute(key, String(value)));
    halo.style.transformBox = 'fill-box';
    halo.style.transformOrigin = 'center';
    halo.style.filter = `drop-shadow(0 0 2.2px ${color})`;
    focusLayer(svg).append(halo);
    const hidden = { opacity: 0, transform: 'scale(.78)' };
    const frames = [{ ...hidden, offset: 0 }];
    windows.forEach(([start, end]) => frames.push(
      { ...hidden, offset: Math.max(0, start - 80) / DURATION },
      { opacity: .25, transform: 'scale(.78)', offset: start / DURATION },
      { opacity: 1, transform: 'scale(1.12)', offset: Math.min(end, start + 170) / DURATION },
      { opacity: .72, transform: 'scale(.98)', offset: Math.min(end, start + 520) / DURATION },
      { opacity: .88, transform: 'scale(1)', offset: end / DURATION },
      { opacity: 0, transform: 'scale(1.18)', offset: Math.min(DURATION, end + 220) / DURATION }
    ));
    frames.push({ opacity: 0, transform: 'scale(1.18)', offset: 1 });
    const animation = halo.animate(frames, { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
    animation.pause();
    registerAnimation(animation);
  };

  const makePulseSequence = (node, color, windows, showHalo = false) => {
    if (!node) return;
    node.dataset.motionTarget = 'true';
    const base = { filter: 'brightness(.58)', opacity: .34 };
    const active = { filter: `brightness(1.18) drop-shadow(0 0 1.5px ${color})`, opacity: 1 };
    const settled = { filter: `brightness(.92) drop-shadow(0 0 .7px ${color})`, opacity: .78 };
    const frames = [{ ...base, offset: 0 }];
    windows.forEach(([start, end]) => frames.push(
      { ...base, offset: Math.max(0, start - 120) / DURATION },
      { ...base, offset: start / DURATION },
      { ...active, offset: Math.min(end, start + 150) / DURATION },
      { ...settled, offset: Math.min(end, start + 360) / DURATION },
      { ...active, offset: Math.min(end, start + 650) / DURATION },
      { ...settled, offset: end / DURATION },
      { ...base, offset: Math.min(DURATION, end + 260) / DURATION }
    ));
    frames.push({ ...base, offset: 1 });
    const animation = node.animate(frames, { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
    animation.pause();
    registerAnimation(animation);
    if (showHalo) makePulseSequenceHalo(node, color, windows);
  };

  const makeTextSequence = (node, color, windows) => {
    if (!node) return;
    node.dataset.motionTarget = 'true';
    const baseFill = getComputedStyle(node).fill || '#182f3c';
    const base = { fill: baseFill, filter: 'none', opacity: .28 };
    const active = { fill: color, filter: `drop-shadow(0 0 1.5px ${color})`, opacity: 1 };
    const settled = { fill: color, filter: `drop-shadow(0 0 .7px ${color})`, opacity: .9 };
    const frames = [{ ...base, offset: 0 }];
    windows.forEach(([start, end]) => frames.push(
      { ...base, offset: Math.max(0, start - 90) / DURATION },
      { ...base, offset: start / DURATION },
      { ...active, offset: Math.min(end, start + 130) / DURATION },
      { ...settled, offset: Math.min(end, start + 260) / DURATION },
      { ...settled, offset: end / DURATION },
      { ...base, offset: Math.min(DURATION, end + 150) / DURATION }
    ));
    frames.push({ ...base, offset: 1 });
    const animation = node.animate(frames, { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
    animation.pause();
    registerAnimation(animation);
  };

  const makeArrowSequence = (node, color, windows, softColor = '#93cfc6') => {
    if (!node) return;
    const hasFill = node.hasAttribute('fill') && node.getAttribute('fill') !== 'none';
    const hasStroke = node.hasAttribute('stroke') && node.getAttribute('stroke') !== 'none';
    node.dataset.motionTarget = 'true';
    node.dataset.motionArrow = 'true';
    if (hasStroke) {
      const strokeWidth = Number.parseFloat(node.getAttribute('stroke-width') || '0.7');
      node.setAttribute('stroke-width', String(Math.max(0.85, strokeWidth * 1.28)));
      node.setAttribute('stroke-linecap', 'round');
      node.setAttribute('stroke-linejoin', 'round');
      node.setAttribute('vector-effect', 'non-scaling-stroke');
    }
    arrowSequences.push({ node, color, softColor, windows, hasFill, hasStroke, timeline: activeTimeline });
  };

  const makeHarnessFeedbackRoutes = (svg, outerPath, turnNodes, vlmNode) => {
    const outer = rootBounds(svg, outerPath);
    const vlm = rootBounds(svg, vlmNode);
    if (!outer || !vlm || turnNodes.some(node => !node)) return;

    const namespace = 'http://www.w3.org/2000/svg';
    const layer = document.createElementNS(namespace, 'g');
    layer.classList.add('motion-harness-feedback-routes');
    layer.setAttribute('pointer-events', 'none');
    layer.setAttribute('aria-hidden', 'true');
    focusLayer(svg).prepend(layer);

    const spineX = outer.x + .65;
    const topY = outer.y + 1.62;
    const endX = outer.x + outer.width;
    turnNodes.forEach((node, index) => {
      const bounds = rootBounds(svg, node);
      if (!bounds) return;
      const startX = bounds.x - 2.25;
      const startY = bounds.y + bounds.height * .52;
      const route = `M ${startX} ${startY} H ${spineX} V ${topY} H ${endX}`;

      if (index < turnNodes.length - 1) {
        const branch = document.createElementNS(namespace, 'path');
        Object.entries({ d: `M ${startX} ${startY} H ${spineX}`, fill: 'none', stroke: '#93cfc6',
          'stroke-width': .95, 'stroke-linecap': 'round', 'vector-effect': 'non-scaling-stroke', opacity: .72 })
          .forEach(([key, value]) => branch.setAttribute(key, String(value)));
        layer.append(branch);
      }

      const origin = document.createElementNS(namespace, 'circle');
      Object.entries({ cx: startX, cy: startY, r: .78, fill: '#93cfc6', opacity: .78 })
        .forEach(([key, value]) => origin.setAttribute(key, String(value)));
      layer.append(origin);

      const highlight = document.createElementNS(namespace, 'path');
      Object.entries({ d: route, fill: 'none', stroke: COLORS.harness, 'stroke-width': 1.12,
        'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'vector-effect': 'non-scaling-stroke',
        pathLength: 1, 'stroke-dasharray': 1, 'stroke-dashoffset': 1, opacity: 0 })
        .forEach(([key, value]) => highlight.setAttribute(key, String(value)));
      highlight.style.filter = `drop-shadow(0 0 1.25px ${COLORS.harness})`;
      layer.append(highlight);

      const arrowHead = document.createElementNS(namespace, 'path');
      arrowHead.setAttribute('d', `M ${endX} ${topY} L ${endX - 2.8} ${topY - 1.65} L ${endX - 2.8} ${topY + 1.65} Z`);
      arrowHead.setAttribute('fill', COLORS.harness);
      arrowHead.setAttribute('opacity', '0');
      arrowHead.style.filter = `drop-shadow(0 0 1px ${COLORS.harness})`;
      layer.append(arrowHead);

      const [start, end] = HARNESS_ROUNDS[index].feedback;
      const before = Math.max(0, start - 90) / DURATION;
      const inAt = start / DURATION;
      const travelAt = Math.min(end, start + Math.max(260, (end - start) * .72)) / DURATION;
      const outAt = end / DURATION;
      const after = Math.min(DURATION, end + 150) / DURATION;
      const routeAnimation = highlight.animate([
        { opacity: 0, strokeDashoffset: 1, offset: 0 },
        { opacity: 0, strokeDashoffset: 1, offset: before },
        { opacity: 1, strokeDashoffset: 1, offset: inAt },
        { opacity: 1, strokeDashoffset: 0, offset: travelAt },
        { opacity: .92, strokeDashoffset: 0, offset: outAt },
        { opacity: 0, strokeDashoffset: 0, offset: after },
        { opacity: 0, strokeDashoffset: 1, offset: 1 }
      ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
      const originAnimation = origin.animate([
        { fill: '#93cfc6', opacity: .78, offset: 0 },
        { fill: '#93cfc6', opacity: .78, offset: before },
        { fill: COLORS.harness, opacity: 1, offset: inAt },
        { fill: COLORS.harness, opacity: 1, offset: outAt },
        { fill: '#93cfc6', opacity: .78, offset: after },
        { fill: '#93cfc6', opacity: .78, offset: 1 }
      ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
      const headAnimation = arrowHead.animate([
        { opacity: 0, offset: 0 },
        { opacity: 0, offset: Math.max(inAt, travelAt - .025) },
        { opacity: 1, offset: travelAt },
        { opacity: 1, offset: outAt },
        { opacity: 0, offset: after },
        { opacity: 0, offset: 1 }
      ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
      routeAnimation.pause();
      originAnimation.pause();
      headAnimation.pause();
      registerAnimation(routeAnimation, originAnimation, headAnimation);
    });
  };

  const makeBubbleAnimation = (textNode, color, start, end) => {
    if (!textNode?.parentElement) return;
    const bubble = textNode.parentElement.previousElementSibling?.querySelector('path[fill]');
    if (!bubble) return makeAnimation(textNode, color, start, end, 'text', true);
    textNode.dataset.motionTarget = 'true';
    bubble.dataset.motionTarget = 'true';
    const baseFill = bubble.getAttribute('fill');
    const before = Math.max(0, start - 120) / DURATION;
    const inAt = start / DURATION;
    const popAt = Math.min(end, start + 160) / DURATION;
    const settleAt = Math.min(end, start + 420) / DURATION;
    const outAt = end / DURATION;
    const after = Math.min(DURATION, end + 240) / DURATION;
    const bubbleAnimation = bubble.animate([
      { fill: baseFill, filter: 'none', opacity: .74, offset: 0 },
      { fill: baseFill, filter: 'none', opacity: .74, offset: before },
      { fill: baseFill, filter: 'none', opacity: .74, offset: inAt },
      { fill: color, filter: `brightness(1.08) drop-shadow(0 0 2.2px ${color})`, opacity: 1, offset: popAt },
      { fill: '#5f9fca', filter: `drop-shadow(0 0 1.2px ${color})`, opacity: 1, offset: settleAt },
      { fill: color, filter: `brightness(1.08) drop-shadow(0 0 2.2px ${color})`, opacity: 1, offset: outAt },
      { fill: baseFill, filter: 'none', opacity: .74, offset: after },
      { fill: baseFill, filter: 'none', opacity: .74, offset: 1 }
    ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
    const textAnimation = textNode.animate([
      { fill: '#1d2631', opacity: .48, offset: 0 },
      { fill: '#1d2631', opacity: .48, offset: before },
      { fill: '#1d2631', opacity: .48, offset: inAt },
      { fill: '#ffffff', opacity: 1, offset: popAt },
      { fill: '#ffffff', opacity: 1, offset: outAt },
      { fill: '#1d2631', opacity: .48, offset: after },
      { fill: '#1d2631', opacity: .48, offset: 1 }
    ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
    bubbleAnimation.pause();
    textAnimation.pause();
    registerAnimation(bubbleAnimation, textAnimation);
  };

  const makeBubbleSequence = (node, color, windows) => {
    if (!node) return;
    const host = node.matches?.('text, use') ? node.parentElement : node;
    const bubble = host?.previousElementSibling?.querySelector('path[fill]');
    if (!bubble) return makePulseSequence(node, color, windows);

    const textTargets = node.matches?.('text, use')
      ? [node]
      : [...node.querySelectorAll('text, use')];
    const baseFill = bubble.getAttribute('fill');
    const bubbleBase = { fill: baseFill, filter: 'none', opacity: .74 };
    const bubbleActive = {
      fill: color,
      filter: `brightness(1.08) drop-shadow(0 0 2.2px ${color})`,
      opacity: 1
    };
    const bubbleSettled = {
      fill: color,
      filter: `brightness(.9) drop-shadow(0 0 1.2px ${color})`,
      opacity: .96
    };

    bubble.dataset.motionTarget = 'true';
    bubble.dataset.motionBubbleSequence = 'true';
    const bubbleFrames = [{ ...bubbleBase, offset: 0 }];
    windows.forEach(([start, end]) => bubbleFrames.push(
      { ...bubbleBase, offset: Math.max(0, start - 120) / DURATION },
      { ...bubbleBase, offset: start / DURATION },
      { ...bubbleActive, offset: Math.min(end, start + 160) / DURATION },
      { ...bubbleSettled, offset: Math.min(end, start + 420) / DURATION },
      { ...bubbleActive, offset: end / DURATION },
      { ...bubbleBase, offset: Math.min(DURATION, end + 240) / DURATION }
    ));
    bubbleFrames.push({ ...bubbleBase, offset: 1 });
    const bubbleAnimation = bubble.animate(bubbleFrames, {
      duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear'
    });
    bubbleAnimation.pause();
    registerAnimation(bubbleAnimation);

    textTargets.forEach(target => {
      target.dataset.motionTarget = 'true';
      const baseTextFill = getComputedStyle(target).fill || '#1d2631';
      const textBase = { fill: baseTextFill, filter: 'none', opacity: .48 };
      const textActive = { fill: '#ffffff', filter: 'none', opacity: 1 };
      const textFrames = [{ ...textBase, offset: 0 }];
      windows.forEach(([start, end]) => textFrames.push(
        { ...textBase, offset: Math.max(0, start - 120) / DURATION },
        { ...textBase, offset: start / DURATION },
        { ...textActive, offset: Math.min(end, start + 160) / DURATION },
        { ...textActive, offset: end / DURATION },
        { ...textBase, offset: Math.min(DURATION, end + 240) / DURATION }
      ));
      textFrames.push({ ...textBase, offset: 1 });
      const textAnimation = target.animate(textFrames, {
        duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear'
      });
      textAnimation.pause();
      registerAnimation(textAnimation);
    });
  };

  const makeRewardAnimation = (target, color, start, end) => {
    if (!target) return;
    const { fillPath, strokePath, glyphs } = target;
    const before = Math.max(0, start - 120) / DURATION;
    const inAt = start / DURATION;
    const popAt = Math.min(end, start + 180) / DURATION;
    const settleAt = Math.min(end, start + 460) / DURATION;
    const outAt = end / DURATION;
    const after = Math.min(DURATION, end + 260) / DURATION;

    if (fillPath) {
      const baseFill = fillPath.getAttribute('fill') || '#ffffff';
      const animation = fillPath.animate([
        { fill: baseFill, filter: 'none', opacity: .46, offset: 0 },
        { fill: baseFill, filter: 'none', opacity: .46, offset: before },
        { fill: baseFill, filter: 'none', opacity: .46, offset: inAt },
        { fill: color, filter: `brightness(1.1) drop-shadow(0 0 2.4px ${color})`, opacity: 1, offset: popAt },
        { fill: color, filter: `drop-shadow(0 0 1.2px ${color})`, opacity: .94, offset: settleAt },
        { fill: color, filter: `brightness(1.06) drop-shadow(0 0 2px ${color})`, opacity: 1, offset: outAt },
        { fill: baseFill, filter: 'none', opacity: .46, offset: after },
        { fill: baseFill, filter: 'none', opacity: .46, offset: 1 }
      ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
      animation.pause();
      registerAnimation(animation);
    }

    if (strokePath) {
      const baseStroke = strokePath.getAttribute('stroke') || '#52606d';
      const animation = strokePath.animate([
        { stroke: baseStroke, opacity: .46, offset: 0 },
        { stroke: baseStroke, opacity: .46, offset: before },
        { stroke: baseStroke, opacity: .46, offset: inAt },
        { stroke: color, opacity: 1, offset: popAt },
        { stroke: color, opacity: 1, offset: outAt },
        { stroke: baseStroke, opacity: .46, offset: after },
        { stroke: baseStroke, opacity: .46, offset: 1 }
      ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
      animation.pause();
      registerAnimation(animation);
    }

    glyphs.forEach(glyph => {
      const baseFill = glyph.getAttribute('fill') || '#1d2631';
      const animation = glyph.animate([
        { fill: baseFill, opacity: .46, offset: 0 },
        { fill: baseFill, opacity: .46, offset: before },
        { fill: baseFill, opacity: .46, offset: inAt },
        { fill: '#ffffff', opacity: 1, offset: popAt },
        { fill: '#ffffff', opacity: 1, offset: outAt },
        { fill: baseFill, opacity: .46, offset: after },
        { fill: baseFill, opacity: .46, offset: 1 }
      ], { duration: DURATION, iterations: Infinity, fill: 'both', easing: 'linear' });
      animation.pause();
      registerAnimation(animation);
    });
  };

  const trainingRewardTargets = svg => {
    const groups = [...svg.querySelectorAll('use[data-text]')]
      .filter(node => (node.getAttribute('href') || node.getAttribute('xlink:href') || '') === '#font_161_396')
      .map(node => ({ group: node.parentElement, point: rootPosition(svg, node) }))
      .filter(item => item.point.x > 300 && item.point.x < 320 && item.point.y > 90 && item.point.y < 130)
      .sort((a, b) => a.point.y - b.point.y);

    return groups.map(({ group }) => ({
      fillPath: group.previousElementSibling?.previousElementSibling?.querySelector('path[fill]'),
      strokePath: group.previousElementSibling?.querySelector('path[stroke]'),
      glyphs: [...group.querySelectorAll('use')]
    }));
  };

  const animateTrainingArrows = svg => {
    const arrows = [...svg.querySelectorAll('path')]
      .map(node => ({ node, box: rootBounds(svg, node) }))
      .filter(({ node, box }) => {
        const fill = (node.getAttribute('fill') || '').toLowerCase();
        return box && fill === '#52606d'
          && box.x > 180 && box.x < 320
          && box.y > 94 && box.y < 126
          && box.width > 3 && box.height < 4;
      });
    const rows = [
      arrows.filter(item => item.box.y < 105).sort((a, b) => a.box.x - b.box.x),
      arrows.filter(item => item.box.y >= 105 && item.box.y < 117).sort((a, b) => a.box.x - b.box.x),
      arrows.filter(item => item.box.y >= 117).sort((a, b) => a.box.x - b.box.x)
    ];
    const windows = [
      [[760, 1180], [1760, 2180], [2760, 3180], [3760, 4250]],
      [[760, 1180], [1760, 2180], [2760, 3200]],
      [[760, 1350]]
    ];
    rows.forEach((row, rowIndex) => row.forEach((item, arrowIndex) => {
      const window = windows[rowIndex][arrowIndex];
      if (window) makeArrowSequence(item.node, COLORS.training, [window], '#b8cad7');
    }));
  };

  const cleanHarnessCode = svg => {
    const texts = textItems(svg);
    const codeBands = [[50, 65], [88, 107], [130, 144]];
    texts.filter(item => item.x > 34 && item.x < 106 && codeBands.some(([top, bottom]) => item.y > top && item.y < bottom))
      .forEach(item => item.node.setAttribute('visibility', 'hidden'));
    const palette = { variable: '#7030a0', function: '#145ac4', argument: '#087f73', value: '#aa553c', ink: '#1d2631', evidence: '#002060' };
    const lines = [
      [57.25, [['regions', 'variable'], [' = ', 'ink'], ['localize', 'function'], ['(image, ', 'ink'], ['"target"', 'value'], [')', 'ink']]],
      [63.85, [['show', 'function'], ['(', 'ink'], ['regions', 'variable'], [')', 'ink']]],
      [94.6, [['masks', 'variable'], [' = ', 'ink'], ['segment', 'function'], ['(image, ', 'ink'], ['regions', 'argument'], [')', 'ink']]],
      [100.8, [['scene', 'variable'], [' = ', 'ink'], ['reconstruct', 'function'], ['(image)', 'ink']]],
      [106.45, [['show', 'function'], ['(', 'ink'], ['masks', 'variable'], [')', 'ink']]],
      [136.2, [['evidence', 'evidence'], [' = ', 'ink'], ['query', 'function'], ['(', 'ink'], ['scene', 'argument'], [', ', 'ink'], ['masks', 'variable'], [')', 'ink']]],
      [143.05, [['show', 'function'], ['(', 'ink'], ['evidence', 'evidence'], [')', 'ink']]]
    ];
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.classList.add('harness-code-clean');
    group.setAttribute('aria-hidden', 'true');
    lines.forEach(([y, parts]) => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      Object.entries({ x: 36.8, y, 'font-family': "'IBM Plex Mono', monospace", 'font-size': 3.55,
        'font-weight': 500, 'letter-spacing': -.055, 'text-rendering': 'geometricPrecision' })
        .forEach(([key, value]) => line.setAttribute(key, String(value)));
      parts.forEach(([content, tone]) => {
        const span = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
        span.setAttribute('fill', palette[tone]);
        span.textContent = content;
        line.append(span);
      });
      group.append(line);
    });
    svg.append(group);
  };

  const fitHarnessStateColumn = svg => textItems(svg)
    .filter(item => /^(masks · scene|evidence)$/.test(item.text) && item.x > 125)
    .forEach(item => {
      item.node.setAttribute('x', '-0.55');
      item.node.setAttribute('font-size', '0.74');
      item.node.setAttribute('letter-spacing', '-0.06');
    });

  const softenHarnessTeal = svg => svg.querySelectorAll('[fill], [stroke]').forEach(node => {
    ['fill', 'stroke'].forEach(attribute => {
      if ((node.getAttribute(attribute) || '').toLowerCase() === '#087f73') node.setAttribute(attribute, '#93cfc6');
    });
  });

  const animateHarnessArrows = svg => {
    const paths = [...svg.querySelectorAll('path')].filter(node => {
      const fill = (node.getAttribute('fill') || '').toLowerCase();
      const stroke = (node.getAttribute('stroke') || '').toLowerCase();
      return fill === '#93cfc6' || stroke === '#93cfc6';
    });
    const stateWindows = HARNESS_ROUNDS.map(round => round.state);
    const windowsByPath = [
      [],
      stateWindows,
      [stateWindows[0]], [stateWindows[1]], [stateWindows[2]], [],
      [stateWindows[0]], [stateWindows[1]]
    ];
    const outerPath = paths[0];
    if (outerPath) {
      if (outerPath.hasAttribute('fill')) outerPath.setAttribute('fill', '#93cfc6');
      if (outerPath.hasAttribute('stroke')) outerPath.setAttribute('stroke', '#93cfc6');
      outerPath.setAttribute('opacity', '.72');
      outerPath.style.filter = 'none';
    }
    paths.forEach((node, index) => {
      const windows = windowsByPath[index] || [];
      if (windows.length) makeArrowSequence(node, COLORS.harness, windows);
    });
    const texts = textItems(svg);
    const turns = ['Turn 1', 'Turn 2', 'Turn 3'].map(label => texts.find(item => item.text === label && item.x < 40)?.node);
    const vlm = texts.find(item => item.text === 'VLM' && item.y < 31)?.node;
    makeHarnessFeedbackRoutes(svg, outerPath, turns, vlm);
    const nextTurnArrow = [...svg.querySelectorAll('path')]
      .map(node => ({ node, box: rootBounds(svg, node) }))
      .find(({ box }) => box && box.x > 95 && box.x < 110 && box.y > 20 && box.y < 35 && box.width > 45)?.node;
    if (nextTurnArrow) {
      nextTurnArrow.setAttribute('fill', '#aeb9bf');
      makeArrowSequence(nextTurnArrow, COLORS.harness,
        HARNESS_ROUNDS.map(round => [round.code[0], round.next[1]]), '#aeb9bf');
    }
  };

  const groupGlyphRun = (textNode, glyphGroups, color) => {
    if (!textNode?.parentElement?.parentElement) return textNode;
    const first = textNode.parentElement;
    const parent = first.parentElement;
    const group = document.createElementNS('http://www.w3.org/2000/svg', 'g');
    group.classList.add('motion-glyph-run');
    parent.insertBefore(group, first);
    let current = first;
    for (let index = 0; index < glyphGroups && current; index += 1) {
      const next = current.nextElementSibling;
      group.append(current);
      current = next;
    }
    group.setAttribute('fill', color);
    group.querySelectorAll('text, use').forEach(glyph => glyph.removeAttribute('fill'));
    return group;
  };

  const animateHarness = svg => {
    const texts = textItems(svg);
    const exact = (label, test = () => true) => texts.find(item => item.text === label && test(item));
    const state = texts.filter(item => /^(regions|masks · scene|evidence)$/.test(item.text) && item.x > 125);
    makeAnimation(exact('Turn 1', i => i.x < 40)?.node, COLORS.harness, ...HARNESS_ROUNDS[0].turn);
    state.filter(i => i.y < 88).forEach(i => makeAnimation(i.node, COLORS.harness, ...HARNESS_ROUNDS[0].state));
    makeAnimation(exact('Turn 2', i => i.x < 40)?.node, COLORS.harness, ...HARNESS_ROUNDS[1].turn);
    state.filter(i => i.y >= 88 && i.y < 122).forEach(i => makeAnimation(i.node, COLORS.harness, ...HARNESS_ROUNDS[1].state));
    makeAnimation(exact('Turn 3', i => i.x < 40)?.node, COLORS.harness, ...HARNESS_ROUNDS[2].turn);
    state.filter(i => i.y >= 122).forEach(i => makeAnimation(i.node, COLORS.harness, ...HARNESS_ROUNDS[2].state));
    makeTextSequence(exact('Inspect Feedback')?.node, COLORS.harness, HARNESS_ROUNDS.map(round => round.feedback));
    makeTextSequence(exact('VLM', i => i.y < 31)?.node, COLORS.harness, HARNESS_ROUNDS.map(round => round.vlm));
    makeTextSequence(exact('code', i => i.y < 31)?.node, COLORS.harness, HARNESS_ROUNDS.map(round => round.code));
    texts
      .filter(item => /^(next|turn|next turn)$/.test(item.text) && item.y < 31)
      .forEach(item => makeTextSequence(item.node, COLORS.harness, HARNESS_ROUNDS.map(round => round.next)));
  };

  const animateTraining = svg => {
    const texts = textItems(svg);
    const tokens = texts.filter(item => /^(code|feedback|answer)$/.test(item.text) && item.x > 180 && item.x < 300 && item.y > 82 && item.y < 128);
    const rows = [
      tokens.filter(item => item.y < 99).sort((a, b) => a.x - b.x),
      tokens.filter(item => item.y >= 99 && item.y < 112).sort((a, b) => a.x - b.x),
      tokens.filter(item => item.y >= 112).sort((a, b) => a.x - b.x)
    ];
    const columnWindows = [[150, 950], [1150, 1950], [2150, 2950], [3150, 3950]];
    rows.forEach(row => row.forEach((item, column) => {
      const [start, end] = columnWindows[column];
      makeBubbleAnimation(item.node, COLORS.training, start, end);
    }));
    animateTrainingArrows(svg);

    const rewardWindows = [[4250, 5900], [3200, 5900], [1350, 5900]];
    trainingRewardTargets(svg).forEach((target, index) => {
      makeRewardAnimation(target, COLORS.training, ...rewardWindows[index]);
    });

    const verifier = texts.find(item => item.text === 'Verifier')?.node;
    if (verifier) {
      verifier.setAttribute('fill', '#243b49');
      verifier.setAttribute('opacity', '1');
      verifier.style.filter = 'none';
    }
    makeAnimation(texts.find(item => item.text === 'policy update')?.node, COLORS.training, 6200, 7800, 'text', true);
  };

  const animateTransferArrows = (svg, actionWindows) => {
    const arrows = [...svg.querySelectorAll('path')]
      .map(node => ({ node, box: rootBounds(svg, node) }))
      .filter(({ node, box }) => box
        && (node.getAttribute('fill') || '').toLowerCase() === '#b18130'
        && box.x > 370 && box.x < 470
        && box.y > 45 && box.y < 70
        && box.width > 6 && box.height < 6)
      .sort((a, b) => a.box.x - b.box.x)
      .slice(0, actionWindows.length);
    arrows.forEach((item, index) => makeArrowSequence(item.node, COLORS.transfer, [actionWindows[index]], '#aeb9bf'));
  };

  const animateTransfer = svg => {
    const texts = textItems(svg);
    const images = imageItems(svg).filter(item => item.x > 340 && item.y > 35 && item.y < 80).sort((a, b) => a.x - b.x).slice(0, 3);
    const topActions = texts.filter(item => /^a/.test(item.text) && item.x > 360 && item.y > 40 && item.y < 85).sort((a, b) => a.x - b.x);
    const bottomObservation = texts.find(item => /^o$/i.test(item.text) && item.x > 350 && item.x < 380 && item.y > 95 && item.y < 110);
    const bottomCompute = texts.find(item => item.text === 'VLM + Python');
    const bottomAction = texts.find(item => /^a$/i.test(item.text) && item.x > 430 && item.x < 460 && item.y > 95 && item.y < 110);
    const bottomEnvironment = texts.find(item => item.text === 'env.');
    const bottomFeedback = texts.find(item => item.text === 'New observation / tool feedback');
    const topActionRuns = topActions.map((item, index) => groupGlyphRun(item.node, index === 0 ? 2 : 3, COLORS.transfer));
    const bottomObservationRun = groupGlyphRun(bottomObservation?.node, 2, COLORS.training);
    const bottomActionRun = groupGlyphRun(bottomAction?.node, 2, COLORS.transfer);
    const observationWindows = [[120, 1250], [2050, 3300], [4100, 5400]];
    const actionWindows = [[1100, 2200], [3150, 4250]];
    images.forEach((item, index) => makeAnimation(item?.node, COLORS.transfer, ...observationWindows[index], 'image'));
    topActionRuns.forEach((item, index) => makeAnimation(item, COLORS.transfer, ...actionWindows[index], 'action'));
    animateTransferArrows(svg, actionWindows);
    makeBubbleSequence(bottomObservationRun, COLORS.training, observationWindows);
    makeBubbleSequence(bottomActionRun, COLORS.transfer, actionWindows);
    makeBubbleSequence(bottomCompute?.node, '#078c82', [[650, 1550], [2550, 3550], [4600, 5600]]);
    makeBubbleSequence(bottomEnvironment?.node, '#526273', [[1550, 2400], [3550, 4450]]);
    makePulseSequence(bottomFeedback?.node, '#078c82', [[2050, 3000], [4100, 5050]]);
  };

  const updateArrows = elapsed => arrowSequences.forEach(({ node, color, softColor, windows, hasFill, hasStroke, timeline }) => {
    const currentTime = timelineTime(elapsed, timeline);
    const activeWindow = windows.find(([start, end]) => currentTime >= start && currentTime <= end);
    const active = Boolean(activeWindow);
    if (hasFill) node.setAttribute('fill', active ? color : softColor);
    if (hasStroke) node.setAttribute('stroke', active ? color : softColor);
    node.setAttribute('opacity', active ? '1' : '.72');
    node.style.filter = active ? `brightness(1.14) drop-shadow(0 0 1.7px ${color})` : 'none';
  });

  const setTime = (section, elapsed) => {
    animations.forEach(({ animation, timeline }) => {
      animation.currentTime = timelineTime(elapsed, timeline);
    });
    updateArrows(elapsed);
    section.dataset.motionTime = String(Math.round(elapsed));
  };

  const initialize = async () => {
    await afterLayout();
    const section = document.getElementById('evipilot-figure2');
    const svg = section?.querySelector('.f2-canvas > svg[role="img"]');
    if (!section || !svg || section.dataset.motionReady === 'true') return;
    svg.querySelectorAll('.f2-animations').forEach(node => node.remove());
    cleanHarnessCode(svg);
    fitHarnessStateColumn(svg);
    softenHarnessTeal(svg);
    activeTimeline = 'harness';
    animateHarness(svg);
    animateHarnessArrows(svg);
    activeTimeline = 'training';
    animateTraining(svg);
    activeTimeline = 'transfer';
    animateTransfer(svg);

    const requestedTime = Number(params.get('figureMotionTime'));
    const paused = params.get('figureMotionPaused') === '1';
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let visible = true;
    let currentTime = Number.isFinite(requestedTime) ? requestedTime : 0;
    let lastFrame = performance.now();
    setTime(section, currentTime);
    section.dataset.motionReady = 'true';
    section.dispatchEvent(new CustomEvent('evipilot:motion-ready', { bubbles: true }));
    if (reduced || paused) return;

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        visible = entries.some(entry => entry.isIntersecting);
        lastFrame = performance.now();
      }, { rootMargin: '20% 0px', threshold: .01 }).observe(section);
    }
    const tick = now => {
      if (visible) {
        currentTime += Math.min(80, now - lastFrame);
        setTime(section, currentTime);
      }
      lastFrame = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  };

  initialize().catch(error => {
    const section = document.getElementById('evipilot-figure2');
    if (section) section.dataset.motionError = error.message;
    console.error('Unable to initialize method animation:', error);
  });
})();
