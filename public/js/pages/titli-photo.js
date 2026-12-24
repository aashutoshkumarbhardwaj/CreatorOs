(() => {
  const get = id => document.getElementById(id);
  const form = get('titli-form');
  const controls = get('photo-controls');
  const file = get('photo-file');
  const crop = get('photo-crop');
  const output = get('photo-output');
  const standard = get('standard-qr');
  const remove = get('photo-remove');
  const contrast = get('photo-strong');
  const status = get('photo-status');
  const download = get('photo-download');
  let ready = false;
  let url = '';
  let revision = 0;

  function updateMode() {
    const active = Boolean(url) || form.elements.mode.value === 'qr';
    controls.hidden = !active;
    crop.hidden = !active || !ready || Boolean(url);
    get('titli-art').querySelector('svg').toggleAttribute('hidden', !crop.hidden);
  }

  function clearPhoto() {
    revision++;
    ready = false;
    file.value = '';
    crop.getContext('2d').clearRect(0, 0, crop.width, crop.height);
    get('photo-code').removeAttribute('src');
    download.removeAttribute('href');
    output.hidden = remove.hidden = true;
    standard.hidden = contrast.checked = false;
    status.textContent = '';
    updateMode();
  }

  async function render() {
    updateMode();
    if (!ready || !url) return;
    const current = ++revision;
    standard.hidden = true;
    output.hidden = true;
    status.textContent = 'Building and checking the photo QR…';
    try {
      const { photoQr } = await import('/js/titli-photo-qr.js');
      if (revision !== current) return;
      const png = photoQr(crop, url, contrast.checked);
      if (!png) throw new Error('Unreadable code');
      get('photo-code').src = png;
      download.href = png;
      output.hidden = false;
      status.textContent = 'Download to keep your design. The photo is only used on this page.';
    } catch {
      standard.hidden = false;
      status.textContent = 'Could not verify a photo QR. Try another image or use the standard code.';
    }
  }

  file.onchange = async () => {
    const selected = file.files[0];
    if (!selected) return;
    clearPhoto();
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(selected.type) || selected.size > 10 * 1024 * 1024) {
      status.textContent = 'Choose a JPG, PNG or WebP image up to 10 MB.';
      return;
    }
    const current = revision;
    let bitmap;
    status.textContent = 'Preparing your photo…';
    try {
      bitmap = await createImageBitmap(selected);
      if (current !== revision) return;
      const size = Math.min(bitmap.width, bitmap.height);
      const ctx = crop.getContext('2d');
      ctx.fillStyle = 'white';
      ctx.fillRect(0, 0, crop.width, crop.height);
      ctx.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size,
        0, 0, crop.width, crop.height);
      ready = true;
      remove.hidden = false;
      status.textContent = 'Photo ready. Create the QR code to see the pattern.';
      render();
    } catch {
      if (current === revision) status.textContent = 'Could not read this image. Try another photo.';
    } finally {
      bitmap?.close();
    }
  };

  remove.onclick = () => { clearPhoto(); file.focus(); };
  contrast.onchange = render;
  form.querySelectorAll('[name=mode]').forEach(radio => radio.addEventListener('change', updateMode));
  form.addEventListener('reset', () => {
    url = '';
    get('photo-start').append(controls);
    clearPhoto();
    queueMicrotask(updateMode);
  });
  function showControls() {
    url = get('titli-link').href;
    get('photo-end').append(controls);
    render();
  }
  get('titli-qr').addEventListener('titli:qr', showControls);
  if (!get('titli-qr').hidden) showControls();
  else updateMode();
})();
