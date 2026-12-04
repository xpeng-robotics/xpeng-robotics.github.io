(() => {
  const button = document.getElementById('copyBibtex');
  const code = document.getElementById('bibtexCode');
  const status = document.getElementById('citationStatus');
  if (!button || !code || !status) return;

  const label = button.querySelector('span');
  const defaultLabel = label.textContent;
  let resetTimer;

  const fallbackCopy = (text) => {
    const field = document.createElement('textarea');
    field.value = text;
    field.setAttribute('readonly', '');
    field.style.position = 'fixed';
    field.style.inset = '0 auto auto -9999px';
    document.body.appendChild(field);
    field.select();
    const copied = document.execCommand('copy');
    field.remove();
    return copied;
  };

  button.addEventListener('click', async () => {
    const bibtex = code.textContent.trim();
    let copied = false;

    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(bibtex);
        copied = true;
      } else {
        copied = fallbackCopy(bibtex);
      }
    } catch (_) {
      copied = fallbackCopy(bibtex);
    }

    window.clearTimeout(resetTimer);
    button.classList.toggle('is-copied', copied);
    label.textContent = copied ? 'Copied' : 'Copy failed';
    status.textContent = copied
      ? 'BibTeX copied to clipboard.'
      : 'Copy failed. Select the citation text and copy it manually.';

    resetTimer = window.setTimeout(() => {
      button.classList.remove('is-copied');
      label.textContent = defaultLabel;
      status.textContent = '';
    }, 2400);
  });
})();
