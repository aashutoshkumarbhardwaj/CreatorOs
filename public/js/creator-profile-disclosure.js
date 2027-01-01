// One small disclosure controller for both studio previews and public readers.
(() => {
  if (document.documentElement.dataset.creatorDisclosureBound) return;
  document.documentElement.dataset.creatorDisclosureBound = 'true';
  document.addEventListener('click', event => {
    const button = event.target.closest?.('.reader .author-bio-toggle');
    if (!button || button.hidden || button.disabled) return;
    const panel = button.closest('.author')?.querySelector('.author-bio-wrap');
    if (!panel || !panel.textContent.trim()) return;
    const expanded = button.getAttribute('aria-expanded') !== 'true';
    button.setAttribute('aria-expanded', String(expanded));
    button.setAttribute('aria-label', expanded ? 'Hide creator description' : 'Show creator description');
    panel.hidden = !expanded;
  });
  document.addEventListener('error', event => {
    if (event.target.matches?.('.reader .portrait img')) event.target.hidden = true;
  }, true);
  for (const image of document.querySelectorAll('.reader .portrait img[src]')) {
    if (image.complete && !image.naturalWidth) image.hidden = true;
  }
})();
