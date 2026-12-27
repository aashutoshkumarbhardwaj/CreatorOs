// Keep each device's layout width even when the available screen is narrower.
window.setupPreviewSizes = function (root, canvas, surface) {
  const widths = { phone: 390, tablet: 768, desktop: 1280, wide: 390 };
  const options = root.querySelectorAll('.preview-sizes [data-width]');
  const framed = surface.tagName === 'IFRAME';
  function fit() {
    const available = canvas.clientWidth;
    if (!available || !canvas.clientHeight) return;
    const width = widths[root.dataset.size] || available;
    const scale = Math.min(1, available / width);
    surface.style.width = width + 'px';
    if (framed) {
      surface.style.transform = 'scale(' + scale + ')';
      surface.style.height = Math.ceil(canvas.clientHeight / scale) + 'px';
    } else {
      surface.style.zoom = String(scale);
      surface.style.minHeight = Math.ceil(canvas.clientHeight / scale) + 'px';
    }
  }
  function select(mode) {
    root.dataset.size = mode;
    for (const option of options) {
      option.setAttribute('aria-pressed', String(option.dataset.width === mode));
    }
    fit();
  }
  function reset() {
    surface.style.removeProperty('width');
    surface.style.removeProperty('min-height');
    surface.style.removeProperty('zoom');
  }
  for (const option of options) option.onclick = () => select(option.dataset.width);
  const observer = new ResizeObserver(fit);
  observer.observe(canvas);
  select('phone');
  return { fit, select, reset, current: () => root.dataset.size };
};

const savedBio = document.getElementById('saved-preview');
if (savedBio) {
  window.setupPreviewSizes(savedBio, savedBio.querySelector('.preview-canvas'), savedBio.querySelector('iframe'));
}
