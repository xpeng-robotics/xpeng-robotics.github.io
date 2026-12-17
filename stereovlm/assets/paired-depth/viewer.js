(() => {
  const sliders = document.querySelectorAll('#single-view .pd-slider');
  function updateDivider(slider) {
    const split = Number(slider.value);
    slider.closest('.pd-maps').style.setProperty('--split', split + '%');
    slider.setAttribute('aria-valuetext', split + '% stereo, ' + (100 - split) + '% monocular');
  }
  for (const slider of sliders) {
    slider.hidden = false;
    updateDivider(slider);
    slider.addEventListener('input', () => updateDivider(slider));
  }
  window.addEventListener('pageshow', () => sliders.forEach(updateDivider));
})();
