(() => {
  const params = new URLSearchParams(location.search);
  if (params.get('motionLabSource') === '1') return;

  const DURATION = 8000;
  const COLORS = { harness: '#008d83', training: '#2586b7', transfer: '#c49d08' };
  const animations = [];
  const arrowSequences = [];
  const clean = value => String(value || '').replace(/\s+/g, ' ').trim();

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
    animations.push(animation);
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
      ? { fill: color, filter: 'brightness(.58)', opacity: .34 }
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
    animations.push(animation);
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
    animations.push(animation);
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
    animations.push(animation);
    if (showHalo) makePulseSequenceHalo(node, color, windows);
  };

  const makeArrowSequence = (node, color, windows) => {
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
    arrowSequences.push({ node, color, softColor: '#93cfc6', windows, hasFill, hasStroke });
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
    animations.push(bubbleAnimation, textAnimation);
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
    animations.push(bubbleAnimation);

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
      animations.push(textAnimation);
    });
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
    const windowsByPath = [
      [[120, 1150], [5450, 7200]],
      [[1350, 2350], [3000, 4000], [4550, 5650]],
      [[1350, 2350]], [[3000, 4000]], [[4550, 5650]], [],
      [[1350, 2350]], [[3000, 4000]]
    ];
    paths.forEach((node, index) => {
      const windows = windowsByPath[index] || [];
      if (windows.length) makeArrowSequence(node, COLORS.harness, windows);
    });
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
    group.querySelectorAll('text, use').forEach(glyph => glyph.setAttribute('fill', color));
    return group;
  };

  const animateHarness = svg => {
    const texts = textItems(svg);
    const exact = (label, test = () => true) => texts.find(item => item.text === label && test(item));
    const state = texts.filter(item => /^(regions|masks · scene|evidence)$/.test(item.text) && item.x > 125);
    makeAnimation(exact('Turn 1', i => i.x < 40)?.node, COLORS.harness, 120, 1150);
    state.filter(i => i.y < 88).forEach(i => makeAnimation(i.node, COLORS.harness, 1350, 2350));
    makeAnimation(exact('Turn 2', i => i.x < 40)?.node, COLORS.harness, 2700, 3700);
    state.filter(i => i.y >= 88 && i.y < 122).forEach(i => makeAnimation(i.node, COLORS.harness, 3000, 4000));
    makeAnimation(exact('Turn 3', i => i.x < 40)?.node, COLORS.harness, 4300, 5300);
    state.filter(i => i.y >= 122).forEach(i => makeAnimation(i.node, COLORS.harness, 4550, 5650));
    makeAnimation(exact('VLM', i => i.y < 31)?.node, COLORS.harness, 6000, 6900);
    makeAnimation(exact('code', i => i.y < 31)?.node, COLORS.harness, 6260, 7160);
    texts
      .filter(item => /^(next|turn|next turn)$/.test(item.text) && item.y < 31)
      .forEach(item => makeAnimation(item.node, COLORS.harness, 6520, 7420));
  };

  const animateTraining = svg => {
    const texts = textItems(svg);
    const tokens = texts.filter(item => /^(code|feedback|answer)$/.test(item.text) && item.x > 180 && item.x < 300 && item.y > 82 && item.y < 128);
    const ordered = [
      ...tokens.filter(i => i.y < 99).sort((a, b) => a.x - b.x),
      ...tokens.filter(i => i.y >= 99 && i.y < 112).sort((a, b) => a.x - b.x),
      ...tokens.filter(i => i.y >= 112).sort((a, b) => a.x - b.x)
    ];
    ordered.forEach((item, index) => {
      const start = 150 + index * 700;
      makeBubbleAnimation(item.node, COLORS.training, start, start + 610);
    });
    makeAnimation(texts.find(item => item.text === 'Verifier')?.node, COLORS.training, 5750, 6400, 'text', true);
    makeAnimation(texts.find(item => item.text === 'policy update')?.node, COLORS.training, 6500, 7600, 'text', true);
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
    makeBubbleSequence(bottomObservationRun, COLORS.training, observationWindows);
    makeBubbleSequence(bottomActionRun, COLORS.transfer, actionWindows);
    makeBubbleSequence(bottomCompute?.node, '#078c82', [[650, 1550], [2550, 3550], [4600, 5600]]);
    makeBubbleSequence(bottomEnvironment?.node, '#526273', [[1550, 2400], [3550, 4450]]);
    makePulseSequence(bottomFeedback?.node, '#078c82', [[2050, 3000], [4100, 5050]]);
  };

  const updateArrows = currentTime => arrowSequences.forEach(({ node, color, softColor, windows, hasFill, hasStroke }) => {
    const activeWindow = windows.find(([start, end]) => currentTime >= start && currentTime <= end);
    const active = Boolean(activeWindow);
    if (hasFill) node.setAttribute('fill', active ? color : softColor);
    if (hasStroke) node.setAttribute('stroke', active ? color : softColor);
    node.setAttribute('opacity', active ? '1' : '.72');
    if (active) {
      const pulse = .78 + Math.sin(((currentTime - activeWindow[0]) / 520) * Math.PI * 2) * .22;
      node.style.filter = `brightness(${1.08 + pulse * .08}) drop-shadow(0 0 ${1.1 + pulse * .9}px ${color})`;
    } else {
      node.style.filter = 'none';
    }
  });

  const setTime = (section, currentTime) => {
    const time = ((currentTime % DURATION) + DURATION) % DURATION;
    animations.forEach(animation => { animation.currentTime = time; });
    updateArrows(time);
    section.dataset.motionTime = String(Math.round(time));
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
    animateHarness(svg);
    animateHarnessArrows(svg);
    animateTraining(svg);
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
        currentTime = (currentTime + Math.min(80, now - lastFrame)) % DURATION;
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
