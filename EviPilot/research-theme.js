(() => {
  const hero = document.querySelector('#heroScene');
  if (hero && window.EviOpeningScene) {
    const scene = window.EviOpeningScene.mount(hero, {});
    scene.setStep(5, { progress: 1 });
    window.EviPilotHeroScene = scene;
  }

  const links = [...document.querySelectorAll('.nav-links a[href^="#"]')];
  const sections = links.map(link => document.querySelector(link.getAttribute('href'))).filter(Boolean);
  if ('IntersectionObserver' in window && sections.length) {
    const observer = new IntersectionObserver(entries => {
      const visible = entries.filter(entry => entry.isIntersecting).sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
      if (!visible) return;
      links.forEach(link => link.classList.toggle('is-active', link.getAttribute('href') === `#${visible.target.id}`));
    }, { rootMargin: '-18% 0px -62%', threshold: [0, .15, .35] });
    sections.forEach(section => observer.observe(section));
  }
})();
