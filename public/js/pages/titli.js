(() => {
  const get = id => document.getElementById(id);
  const form = get('titli-form');
  const fields = form.elements;
  const submit = get('titli-submit');
  const error = get('titli-error');
  const duplicate = get('titli-duplicate');
  const result = get('titli-result');
  const link = get('titli-link');
  const art = get('titli-art');
  const qr = get('titli-qr');
  const image = get('qr-img');
  const colors = get('titli-colors');
  const foreground = get('fg-color-picker');
  const background = get('bg-color-picker');
  const qrStatus = get('titli-qr-status');
  const status = get('titli-status');
  const tracking = { utmSource: 'utm_source', utmMedium: 'utm_medium', utmCampaign: 'utm_campaign' };
  let existing;
  let qrPath;
  const qrMode = () => fields.mode.value === 'qr';
  const action = () => qrMode() ? 'Create QR code' : 'Create short link';

  async function save(path, method, body) {
    const response = await fetch(path, {
      method,
      headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-CSRF-Token': fields._csrf.value },
      body: JSON.stringify(body),
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401 || response.redirected) throw new Error('Please sign in again and retry.');
    if (!response.ok || !data) throw new Error(data?.message || data?.error || 'Could not save. Please try again.');
    return data;
  }

  function preview() {
    error.textContent = '';
    existing = null;
    duplicate.hidden = true;
    submit.hidden = false;
    submit.firstElementChild.textContent = action();
    get('titli-hint').textContent = qrMode()
      ? 'Your code opens a saved short link. Scans and clicks count together.'
      : 'You can edit the destination later in My Links.';
    get('titli-preview-title').textContent = qrMode() ? 'QR destination' : 'Link destination';
    const tags = Object.keys(tracking).filter(key => fields[key].value.trim());
    get('titli-tags').textContent = tags.length ? tags.length + ' added' : 'UTM';
    get('titli-clear').hidden = !tags.length;
    const target = fields.redirectUrl.value.trim();
    let text = 'Enter a destination to preview your URL.';
    if (target && fields.redirectUrl.validity.valid) {
      const url = new URL(target);
      for (const key of tags) url.searchParams.set(tracking[key], fields[key].value.trim());
      text = tags.length ? url.href : target;
    }
    get('titli-preview-text').textContent = text;
  }

  form.addEventListener('input', preview);
  form.addEventListener('invalid', event => {
    const section = event.target.closest('details');
    if (section) section.open = true;
  }, true);
  get('titli-clear').onclick = () => {
    for (const key of Object.keys(tracking)) fields[key].value = '';
    preview();
    fields.utmSource.focus();
  };

  async function create(force) {
    if (get('titli-fields').disabled || (existing && !force)) return;
    const body = Object.fromEntries(new FormData(form));
    delete body._csrf;
    delete body.mode;
    body.superLink = fields.superLink.checked;
    if (force) body.force = true;
    error.textContent = '';
    get('titli-fields').disabled = true;
    form.setAttribute('aria-busy', 'true');
    duplicate.hidden = true;
    submit.hidden = false;
    submit.firstElementChild.textContent = 'Creating…';
    try {
      if (body.expiresAt) body.expiresAt = new Date(body.expiresAt).toISOString();
      const data = await save('/api/urls', 'POST', body);
      if (data.duplicate) {
        existing = data.link;
        duplicate.hidden = false;
        submit.hidden = true;
        duplicate.querySelector('p').textContent = 'This destination already has a link at /u/' + existing.shortId +
          (existing.isExpired ? '. It has expired.' : '. Reusing it keeps its original settings.');
        get('titli-reuse').hidden = existing.isExpired;
        duplicate.querySelector('p').focus();
      } else {
        showResult(data.link, false);
      }
    } catch (err) {
      existing = null;
      error.textContent = err.message;
      error.focus();
    } finally {
      form.setAttribute('aria-busy', 'false');
      get('titli-fields').disabled = false;
      submit.firstElementChild.textContent = action();
    }
  }

  form.onsubmit = event => {
    event.preventDefault();
    create(false);
  };
  get('titli-force').onclick = () => {
    if (existing && form.reportValidity()) create(true);
  };
  get('titli-reuse').onclick = () => showResult(existing, true);

  function showResult(saved, reused) {
    form.hidden = true;
    fields.password.value = '';
    result.hidden = false;
    link.textContent = link.href = saved.shortUrl;
    updateCopyOptions();
    get('titli-target').textContent = saved.redirectUrl;
    get('titli-preview-title').textContent = 'Share your link';
    get('titli-preview-text').textContent = 'Copy the link or show its QR code for people to scan.';
    result.querySelector('h2').textContent = reused ? 'Existing link' : qrMode() ? 'QR link created' : 'Your short link is ready';
    get('titli-saved').textContent = (reused ? 'Original settings kept.' : 'Saved to My Links.') +
      (saved.hasPassword ? ' Password required.' : '') +
      (saved.expiresAt ? ' Expires ' + new Date(saved.expiresAt).toLocaleString() + '.' : '');
    qrPath = '/api/urls/qr/' + encodeURIComponent(saved.shortId);
    foreground.value = saved.qrFgColor;
    background.value = saved.qrBgColor;
    get('titli-show-qr').hidden = qrMode();
    if (qrMode()) showQr();
    result.querySelector('h2').focus();
  }

  function updateCopyOptions() {
    const hasEmoji = /[^\x00-\x7F]/.test(link.textContent);
    get('titli-encoded').hidden = !hasEmoji;
    get('titli-encoding-note').hidden = !hasEmoji;
  }

  async function copyLink(encoded) {
    try {
      await navigator.clipboard.writeText(encoded ? link.href : link.textContent);
      status.textContent = encoded ? 'Encoded link copied.' : 'Link copied.';
    } catch {
      const source = encoded ? status : link;
      status.textContent = encoded ? link.href : 'Link selected. Copy it manually.';
      window.getSelection().selectAllChildren(source);
    }
  }
  updateCopyOptions();
  get('btn-copy-link').onclick = () => copyLink(false);
  get('titli-encoded').onclick = () => copyLink(true);
  get('titli-share').hidden = !navigator.share;
  get('titli-share').onclick = async () => {
    try { await navigator.share({ url: link.href }); }
    catch (err) {
      if (err.name !== 'AbortError') status.textContent = 'Sharing unavailable. Copy the link instead.';
    }
  };

  function showQr() {
    get('titli-show-qr').hidden = true;
    art.hidden = true;
    qr.hidden = false;
    qr.dispatchEvent(new Event('titli:qr'));
    get('download-png').href = qrPath + '/download';
    get('download-svg').href = qrPath;
    loadQr();
  }

  function loadQr() {
    get('titli-retry').hidden = true;
    qrStatus.textContent = 'Loading QR code…';
    image.hidden = true;
    // Loading starts only on request; a hidden lazy image can wait forever.
    image.loading = 'eager';
    image.src = qrPath + '?v=' + Date.now();
  }
  image.onload = () => {
    image.hidden = false;
    qrStatus.textContent = '';
  };
  image.onerror = () => {
    qrStatus.textContent = 'Preview unavailable. Your link is saved.';
    get('titli-retry').hidden = false;
  };
  get('titli-retry').onclick = loadQr;
  get('titli-show-qr').onclick = () => {
    showQr();
    qr.querySelector('h2').focus();
  };

  colors.querySelectorAll('.titli-presets button').forEach(button => {
    button.onclick = () => {
      foreground.value = button.value;
      background.value = '#ffffff';
    };
  });

  // Favor a dark code on a light background to keep exports scannable.
  function luminance(hex) {
    const channels = hex.slice(1).match(/../g).map(pair => {
      const value = parseInt(pair, 16) / 255;
      return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  get('titli-apply').onclick = async () => {
    const qrFgColor = foreground.value;
    const qrBgColor = background.value;
    if ((luminance(qrBgColor) + 0.05) / (luminance(qrFgColor) + 0.05) < 4.5) {
      qrStatus.textContent = 'Use a darker code and lighter background for better scanning.';
      return;
    }
    const controls = colors.querySelector('fieldset');
    controls.disabled = true;
    get('titli-downloads').hidden = true;
    get('titli-new').hidden = true;
    qrStatus.textContent = 'Saving colors…';
    try {
      await save(qrPath + '/colors', 'PATCH', { qrFgColor, qrBgColor });
      loadQr();
    } catch (err) {
      qrStatus.textContent = err.message;
    } finally {
      get('titli-downloads').hidden = false;
      controls.disabled = false;
      get('titli-new').hidden = false;
    }
  };

  get('btn-copy-link').hidden = false;
  if (result.hidden) {
    get('titli-expiry').hidden = false;
    colors.hidden = false;
    get('titli-new').onclick = event => {
      event.preventDefault();
      form.reset();
      form.querySelectorAll('details').forEach(section => { section.open = false; });
      form.hidden = false;
      result.hidden = qr.hidden = true;
      colors.open = false;
      art.hidden = false;
      status.textContent = '';
      preview();
      fields.redirectUrl.focus();
    };
    if (!error.textContent) preview();
  }
})();
