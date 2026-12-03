(() => {
  const root = document.getElementById('evipilot-figure2');
  const svg = root?.querySelector('.f2-canvas > svg[role="img"]');
  if (!svg) return;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const figureFontGroups = new Set(['8', '30', '41', '191', '256', '278', '296']);
  const strongFontGroups = new Set(['8', '191', '256', '296', '344']);
  const paintAttributes = ['fill', 'fill-opacity', 'opacity', 'stroke', 'stroke-opacity'];

  const parseUse = use => {
    const value = use.getAttribute('data-text') || '';
    const transform = use.getAttribute('transform') || '';
    const match = transform.match(/^matrix\(([^)]+)\)$/);
    if (!value || value.includes('\uFFFD') || !match) return null;
    const matrix = match[1].split(/[\s,]+/).map(Number);
    if (matrix.length !== 6 || matrix.some(value => !Number.isFinite(value))) return null;
    const href = use.getAttribute('href') || use.getAttribute('xlink:href') || '';
    const group = href.match(/#font_(\d+)_/)?.[1] || '';
    if (!figureFontGroups.has(group)) return null;
    return { use, value, href, group, matrix, transform };
  };

  const sameNumber = (a, b) => Math.abs(a - b) < .002;
  const sameStyle = (a, b) => {
    const am = a.matrix;
    const bm = b.matrix;
    return a.group === b.group
      && sameNumber(am[0], bm[0])
      && sameNumber(am[1], bm[1])
      && sameNumber(am[2], bm[2])
      && sameNumber(am[3], bm[3])
      && sameNumber(am[5], bm[5])
      && paintAttributes.every(attribute => a.use.getAttribute(attribute) === b.use.getAttribute(attribute));
  };

  const isCodeRun = value => /[=()\[\]{}"']/.test(value)
    || /\b(?:regions|masks|scene|evidence|show|localize|segment|reconstruct|query)\b/.test(value);

  const median = values => {
    const sorted = [...values].sort((a, b) => a - b);
    const middle = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
  };

  const targetWidth = run => {
    if (run.items.length < 2) return null;
    const first = run.items[0];
    const scale = Math.abs(first.matrix[0]) || 1;
    const advances = run.items.slice(1)
      .map((item, index) => (item.matrix[4] - run.items[index].matrix[4]) / scale)
      .filter(value => value > .01 && value < 2.5);
    const lastAdvance = advances.length ? median(advances) : .5;
    const width = (run.items.at(-1).matrix[4] - first.matrix[4]) / scale + lastAdvance;
    return width > 0 ? width : null;
  };

  const flush = run => {
    if (!run?.items.length) return;
    const first = run.items[0];
    const textValue = run.items.map(item => item.value).join('');
    const codeRun = isCodeRun(textValue);
    const text = document.createElementNS(SVG_NS, 'text');
    text.textContent = textValue;
    text.setAttribute('transform', `${first.transform} scale(1,-1)`);
    const splitWordOffset = textValue === 'EviPilot' && Math.abs(first.matrix[0]) > 8
      ? .55
      : (textValue === 'EmbodiedBench' ? .3 : 0);
    text.setAttribute('x', String(splitWordOffset));
    text.setAttribute('y', '0');
    text.setAttribute('font-size', '1');
    text.setAttribute('font-family', codeRun
      ? "'IBM Plex Mono', monospace"
      : "'Manrope', 'Source Sans 3', sans-serif");
    text.setAttribute('font-weight', codeRun ? '500' : (strongFontGroups.has(first.group) ? '700' : '400'));
    text.setAttribute('font-style', 'normal');
    text.setAttribute('font-kerning', 'normal');
    text.setAttribute('text-rendering', 'geometricPrecision');
    text.setAttribute('xml:space', 'preserve');
    text.setAttribute('aria-hidden', 'true');

    paintAttributes.forEach(attribute => {
      const attributeValue = first.use.getAttribute(attribute);
      if (attributeValue !== null) text.setAttribute(attribute, attributeValue);
    });
    first.use.before(text);

    const width = targetWidth(run);
    const naturalWidth = text.getComputedTextLength();
    if (width && naturalWidth > width * 1.02) {
      const fontScale = Math.max(.84, Math.min(1, width / naturalWidth));
      text.setAttribute('font-size', String(fontScale));
      const fittedWidth = text.getComputedTextLength();
      const slots = Math.max(1, [...textValue].length - 1);
      const adjustment = Math.max(-fontScale * .055, (width - fittedWidth) / slots);
      if (adjustment < -.002) text.setAttribute('letter-spacing', String(adjustment));
    }

    run.nodes.forEach(node => node.remove());
  };

  const replaceGlyphs = () => {
    const parents = new Set([...svg.querySelectorAll('use[data-text]')].map(use => use.parentElement));
    parents.forEach(parent => {
      let run = null;
      [...parent.children].forEach(child => {
        if (!child.matches('use[data-text]')) {
          flush(run);
          run = null;
          return;
        }

        const item = parseUse(child);
        if (!item) {
          flush(run);
          run = null;
          return;
        }

        const previous = run?.items.at(-1);
        const isDuplicate = previous
          && item.value === previous.value
          && item.href === previous.href
          && item.matrix.every((value, index) => sameNumber(value, previous.matrix[index]));
        if (isDuplicate) {
          run.nodes.push(item.use);
          return;
        }

        const localGap = previous
          ? (item.matrix[4] - previous.matrix[4]) / (Math.abs(previous.matrix[0]) || 1)
          : 0;
        const compatible = previous && sameStyle(previous, item) && localGap >= 0 && localGap < 2.5;
        if (!run || !compatible) {
          flush(run);
          run = { items: [item], nodes: [item.use] };
        } else {
          run.items.push(item);
          run.nodes.push(item.use);
        }
      });
      flush(run);
    });
  };

  if (document.fonts?.ready) document.fonts.ready.then(replaceGlyphs);
  else replaceGlyphs();
})();
