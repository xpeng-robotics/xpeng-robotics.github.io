(() => {
  const root = document.querySelector('.training-composition');
  if (!root) return;

  const centerValue = root.querySelector('.training-center-value');
  const centerLabel = root.querySelector('.training-center-label');
  const interactive = [...root.querySelectorAll('[data-training-family]')];

  const setActive = (family, source) => {
    root.dataset.activeFamily = family;
    interactive.forEach(node => node.classList.toggle('is-active', node.dataset.trainingFamily === family));
    const legend = root.querySelector(`.training-legend [data-training-family="${family}"]`);
    centerValue.textContent = legend?.dataset.trainingValue || '';
    centerLabel.textContent = legend?.dataset.trainingLabel || '';
    if (source?.matches('.training-segment')) source.setAttribute('aria-current', 'true');
  };

  const clearActive = () => {
    delete root.dataset.activeFamily;
    interactive.forEach(node => {
      node.classList.remove('is-active');
      node.removeAttribute('aria-current');
    });
    centerValue.textContent = '7';
    centerLabel.textContent = 'task families';
  };

  interactive.forEach(node => {
    node.addEventListener('pointerenter', () => setActive(node.dataset.trainingFamily, node));
    node.addEventListener('pointerleave', () => {
      if (!node.matches('button:focus')) clearActive();
    });
    if (node.matches('button')) {
      node.addEventListener('focus', () => setActive(node.dataset.trainingFamily, node));
      node.addEventListener('blur', clearActive);
      node.addEventListener('click', () => setActive(node.dataset.trainingFamily, node));
    }
  });
})();
