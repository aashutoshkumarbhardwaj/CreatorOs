(function () {
  'use strict';
  const config = JSON.parse(document.getElementById('bio-bootstrap').textContent);
  const registry = window.BioRegistry, renderer = window.BioRenderer;
  const { el, button } = window.BioBlockEditor;
  const $ = id => document.getElementById(id);
  let page = config.page, draft = structuredClone(config.draft);
  let saved = JSON.stringify(draft), saving = null, timer, toastTimer, conflict = false, publishing = false;
  let device = 390, section, templatePreview = null, previewSample = false, leadCursor = null, uploadCallback = null;
  const undo = [], redo = [];
  const dirty = () => JSON.stringify(draft) !== saved;
  function notify(message) { $('bio-toast').textContent = message; $('bio-toast').hidden = false; clearTimeout(toastTimer); toastTimer = setTimeout(() => { $('bio-toast').hidden = true; }, 4500); }
  function alert(message = '') { $('bio-alert').textContent = message; $('bio-alert').hidden = !message; }
  const panelWidths = { sidebar: 224, preview: 360 };
  try {
    const savedWidths = JSON.parse(localStorage.getItem('creatoros:bio:panel-widths') || '{}');
    for (const key of Object.keys(panelWidths)) if (Number.isFinite(savedWidths[key])) panelWidths[key] = savedWidths[key];
  } catch { /* Workspace sizing stays available when browser storage is disabled. */ }
  function resizePanel(kind, value, handle) {
    const bounds = kind === 'sidebar' ? { min: 168, max: 320 } : { min: 280, max: Math.max(280, Math.min(540, $('bio-editor-grid').clientWidth - 360)) };
    const width = Math.round(Math.max(bounds.min, Math.min(bounds.max, value)));
    panelWidths[kind] = width;
    if (kind === 'sidebar') document.querySelector('.bio-studio').style.setProperty('--bio-sidebar-width', `${width}px`);
    else { $('bio-editor-grid').style.setProperty('--bio-preview-width', `${width}px`); resizePreview(); }
    handle.setAttribute('aria-valuemin', bounds.min); handle.setAttribute('aria-valuemax', bounds.max); handle.setAttribute('aria-valuenow', width); handle.setAttribute('aria-valuetext', `${width} pixels`);
    try { localStorage.setItem('creatoros:bio:panel-widths', JSON.stringify(panelWidths)); } catch { /* Resizing still works for this visit. */ }
  }
  document.querySelectorAll('[data-resize-target]').forEach(handle => {
    const kind = handle.dataset.resizeTarget, initial = panelWidths[kind];
    resizePanel(kind, initial, handle);
    const measure = event => kind === 'sidebar' ? event.clientX - document.querySelector('.bio-studio').getBoundingClientRect().left : $('bio-editor-grid').getBoundingClientRect().right - event.clientX;
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || window.matchMedia('(max-width: 680px)').matches || kind === 'preview' && window.matchMedia('(max-width: 960px)').matches) return;
      event.preventDefault(); handle.setPointerCapture(event.pointerId); handle.classList.add('is-dragging'); document.body.classList.add('is-resizing-panels'); resizePanel(kind, measure(event), handle);
    });
    handle.addEventListener('pointermove', event => { if (handle.hasPointerCapture(event.pointerId)) resizePanel(kind, measure(event), handle); });
    const stop = event => { if (handle.hasPointerCapture(event.pointerId)) handle.releasePointerCapture(event.pointerId); handle.classList.remove('is-dragging'); document.body.classList.remove('is-resizing-panels'); };
    handle.addEventListener('pointerup', stop); handle.addEventListener('pointercancel', stop); handle.addEventListener('lostpointercapture', stop);
    handle.addEventListener('keydown', event => {
      const bounds = kind === 'sidebar' ? { min: 168, max: 320 } : { min: 280, max: Math.max(280, Math.min(540, $('bio-editor-grid').clientWidth - 360)) };
      const direction = kind === 'sidebar' ? 1 : -1;
      if (event.key === 'Home') resizePanel(kind, bounds.min, handle);
      else if (event.key === 'End') resizePanel(kind, bounds.max, handle);
      else if (event.key === 'ArrowLeft') resizePanel(kind, panelWidths[kind] - 16 * direction, handle);
      else if (event.key === 'ArrowRight') resizePanel(kind, panelWidths[kind] + 16 * direction, handle);
      else return;
      event.preventDefault();
    });
  });
  function fieldLabel(path) {
    const profile = { name: 'Display name', bio: 'Bio', avatarUrl: 'Profile picture', coverImageUrl: 'Cover image', contactEmail: 'Contact email' };
    const parts = path.split('.');
    if (parts[0] === 'profile') return profile[parts[1]] || 'Profile';
    if (parts[0] === 'appearance') return 'Appearance';
    if (parts[0] === 'seo') return 'Search & social previews';
    const block = parts[0] === 'blocks' ? draft.blocks[Number(parts[1])] : draft.blocks.find(b => b.id === path);
    return block ? block.content.title || registry.blocks[block.type].label : 'Page';
  }
  async function api(path, method = 'GET', data) {
    let response;
    try { response = await fetch(`/bio/api/${path}`, { method, credentials: 'same-origin', headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'x-csrf-token': config.csrfToken }, ...(data === undefined ? {} : { body: JSON.stringify(data) }), signal: AbortSignal.timeout(20000) }); }
    catch { throw new Error('Network interrupted. Your draft is still here. Retry Save, or download a backup in Settings.'); }
    const result = await response.json().catch(() => ({}));
    if (!response.ok || !result.success) {
      const details = result.error?.fields?.map(f => `${fieldLabel(f.path)}: ${f.message}`).join('\n');
      const error = new Error([result.error?.message || result.message || `Request failed (${response.status}).`, details].filter(Boolean).join('\n'));
      error.status = response.status; error.code = result.error?.code; error.fields = result.error?.fields || []; throw error;
    }
    return result.data;
  }
  function clearValidationErrors() {
    document.querySelectorAll('.bio-inline-error').forEach(node => node.remove());
    document.querySelectorAll('[data-bio-validation-error-id]').forEach(node => {
      const errorId = node.dataset.bioValidationErrorId;
      const describedBy = (node.getAttribute('aria-describedby') || '').split(/\s+/).filter(id => id && id !== errorId);
      if (describedBy.length) node.setAttribute('aria-describedby', describedBy.join(' ')); else node.removeAttribute('aria-describedby');
      node.removeAttribute('aria-invalid'); delete node.dataset.bioValidationErrorId;
    });
    alert();
  }
  function showError(error) {
    clearValidationErrors();
    const fields = error.fields || [];
    if (fields.length) {
      let first = null, unresolved = 0;
      fields.forEach((field, index) => {
        const path = String(field.path || ''), normalizedPath = path.replace(/^(?:content|snapshot)\./, '');
        const target = [...document.querySelectorAll('[data-path],[data-bio-path]')].find(node => {
          const localPath = node.dataset.path || node.dataset.bioPath;
          return localPath === normalizedPath || normalizedPath.endsWith(`.${localPath}`);
        });
        const blockIndex = path.match(/^blocks\.(\d+)(?:\.|$)/);
        const block = blockIndex ? $('block-list').children[Number(blockIndex[1])] : [...document.querySelectorAll('.bio-block-editor')].find(node => node.dataset.blockId === path);
        const host = target?.closest('label') || block;
        if (!host) { unresolved += 1; return; }
        const message = el('span', field.message, 'bio-inline-error');
        message.id = `bio-field-error-${index}`;
        host.append(message);
        if (target) { target.setAttribute('aria-invalid', 'true'); target.dataset.bioValidationErrorId = message.id; target.setAttribute('aria-describedby', [...new Set([...(target.getAttribute('aria-describedby') || '').split(/\s+/).filter(Boolean), message.id])].join(' ')); }
        first ||= target || block;
      });
      if (unresolved) alert(`${unresolved} field${unresolved === 1 ? '' : 's'} need attention. Review the highlighted inputs.`);
      if (first) { first.scrollIntoView({ block: 'center', behavior: 'smooth' }); first.focus?.({ preventScroll: true }); }
      $('save-status').textContent = conflict ? 'Edit conflict · backup and reload' : 'Not saved · retry Save';
      return;
    }
    alert(error.message);
    $('save-status').textContent = conflict ? 'Edit conflict · backup and reload' : 'Not saved · retry Save';
  }
  function change(mutate) {
    clearValidationErrors();
    undo.push(structuredClone(draft)); if (undo.length > 50) undo.shift();
    redo.length = 0; mutate(draft);
    changed();
  }
  function changed() {
    updateMeta(); preview(); clearTimeout(timer);
    if (page && !conflict) timer = setTimeout(() => save().catch(showError), 1000);
  }
  async function save() {
    if (!page) throw new Error('Claim your username first.');
    if (conflict) throw new Error('Another tab changed this page. Download your draft in Settings before reloading.');
    clearTimeout(timer);
    if (saving) { await saving; if (dirty()) return save(); return; }
    if (!dirty()) return;
    const submitted = JSON.stringify(draft);
    $('save-status').textContent = 'Saving draft…';
    saving = api('draft', 'PUT', { revision: page.revision, content: JSON.parse(submitted) }).then(result => {
      page = result;
      if (JSON.stringify(draft) === submitted) { draft = structuredClone(result.draft); saved = JSON.stringify(draft); } else saved = submitted;
      alert(); updateMeta();
    }).catch(error => { if (error.status === 409) conflict = true; throw error; }).finally(() => { saving = null; updateMeta(); });
    await saving;
    if (dirty()) return save();
  }
  function updateMeta() {
    const status = page?.status || 'draft';
    $('claim-panel').hidden = !!page; $('page-panels').hidden = !page;
    $('save-status').textContent = conflict ? 'Edit conflict · backup and reload' : !navigator.onLine && dirty() ? 'Offline · edits not saved' : publishing ? 'Publishing…' : saving ? 'Saving draft…' : dirty() ? 'Unsaved changes' : page ? 'All changes saved' : 'Ready to create';
    $('publishing-status').textContent = status === 'published' ? 'Published' : status === 'unpublished' ? 'Unpublished' : 'Draft';
    $('publishing-status').classList.toggle('published', status === 'published');
    $('public-url').textContent = page ? page.publicUrl || 'Sharing needs a public domain configured by the site operator.' : 'Claim a username to get your permanent URL';
    const shareable = status === 'published' && !!page?.publicUrl;
    $('copy-url').disabled = !shareable; $('open-public').hidden = !shareable;
    if (shareable) $('open-public').href = page.publicUrl;
    $('publish').disabled = !page || publishing || conflict; $('save').disabled = !page || conflict || publishing;
    $('publish').textContent = publishing ? 'Publishing…' : status === 'published' ? 'Update published page' : 'Publish page';
    $('unpublish').disabled = status !== 'published' || publishing || conflict;
    $('share').disabled = !page; $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
    $('block-count').textContent = draft.blocks.length;
    const tasks = [[!!draft.profile.name.trim(), 'display name'], [!!draft.profile.bio.trim(), 'a short bio'], [!!draft.profile.avatarUrl, 'profile picture'], [draft.blocks.some(b => b.enabled), 'a link or block'], [status === 'published', 'publish your page']];
    const done = tasks.filter(t => t[0]).length; $('completion').value = done;
    $('completion-label').textContent = done === 5 ? 'Your page is out in the world.' : `${done} of 5 steps complete`;
    $('completion-detail').textContent = tasks.find(t => !t[0]) ? `Next: add ${tasks.find(t => !t[0])[1]}` : 'Keep creating. Your links are ready.';
    $('published-detail').textContent = status === 'published' ? `Published at ${new Date(page.publishedAt).toLocaleString()}. ${page.hasUnpublishedChanges || dirty() ? 'You have draft changes to publish.' : 'Your published page is up to date.'}` : 'Your page is not public yet.';
    const thumb = $('avatar-thumb'); thumb.replaceChildren();
    if (draft.profile.avatarUrl && /^(https?:\/\/|\/bio-media\/|\/bio\/legacy-avatar\/)/.test(draft.profile.avatarUrl)) { const img = el('img'); img.src = draft.profile.avatarUrl; img.alt = ''; thumb.append(img); } else thumb.textContent = draft.profile.name.slice(0, 2).toUpperCase();
    const t = renderer.tokens(draft);
    if (registry.contrast) { const ratio = registry.contrast(t.foreground, t.card); $('contrast-status').textContent = `Card text contrast: ${ratio.toFixed(1)}:1. ${ratio >= 4.5 ? 'Meets the AA body-text target.' : 'Choose a stronger text/card contrast before publishing.'}`; }
  }
  function preview() {
    const ctx = { pageId: page?.id || '', username: page?.username || '', csrfToken: config.csrfToken };
    $('live-preview').srcdoc = renderer.previewDocument(draft, ctx);
    if ($('preview-dialog').open) $('large-preview').srcdoc = renderer.previewDocument(templatePreview ? { ...(previewSample ? sampleForTemplate(registry.templates.find(t => t.id === templatePreview)) : draft), templateId: templatePreview, appearance: {} } : draft, ctx);
    resizePreview();
  }
  function resizePreview() {
    const viewport = $('preview-viewport'), frame = $('live-preview');
    const scale = Math.min(1, (viewport.clientWidth || 308) / device);
    frame.style.width = `${device}px`; frame.style.height = '800px'; frame.style.transform = `scale(${scale})`; viewport.style.height = `${800 * scale}px`;
  }
  function setPath(object, path, value) { const keys = path.split('.'); const parent = keys.slice(0, -1).reduce((obj, key) => obj[key], object); parent[keys.at(-1)] = value; }
  function getPath(object, path) { return path.split('.').reduce((obj, key) => obj?.[key], object); }
  function fillFields() {
    document.querySelectorAll('[data-path]').forEach(input => { const val = getPath(draft, input.dataset.path); if (input.type === 'checkbox') input.checked = !!val; else input.value = val ?? ''; });
  }
  document.querySelectorAll('[data-path]').forEach(input => input.addEventListener('input', () => change(d => setPath(d, input.dataset.path, input.type === 'checkbox' ? input.checked : input.value))));
  function upload(callback) {
    if (!config.mediaAvailable) return notify('Image storage is not configured. Use an existing public image URL, or configure storage as described in Settings.');
    uploadCallback = callback; $('media-file').value = ''; $('media-file').click();
  }
  $('media-file').addEventListener('change', () => {
    const file = $('media-file').files[0]; if (!file) return;
    if (file.size > 4 * 1024 * 1024) return alert('Choose an image smaller than 4 MB.');
    const callback = uploadCallback, xhr = new XMLHttpRequest(), form = new FormData(); form.append('file', file);
    xhr.open('POST', '/bio/api/media'); xhr.setRequestHeader('x-csrf-token', config.csrfToken); xhr.setRequestHeader('Accept', 'application/json'); xhr.timeout = 35000;
    const progress = $('upload-progress'); progress.hidden = false; progress.value = 0;
    xhr.upload.addEventListener('progress', e => { if (e.lengthComputable) progress.value = e.loaded / e.total * 100; });
    xhr.onload = () => { progress.hidden = true; try { const result = JSON.parse(xhr.responseText); if (xhr.status >= 400 || !result.success) throw new Error(result.error?.message || 'Upload failed.'); callback(result.data.url); fillFields(); notify('Image uploaded and ready to save.'); } catch (error) { alert(error.message); } };
    xhr.onerror = xhr.ontimeout = () => { progress.hidden = true; alert('Image upload interrupted. Your current image is unchanged. Please retry.'); };
    xhr.send(form);
  });
  document.querySelectorAll('[data-upload-target]').forEach(b => { b.disabled = !config.mediaAvailable; b.title = config.mediaAvailable ? 'Upload a persistent image' : 'Persistent image storage is not configured'; b.addEventListener('click', () => upload(url => change(d => setPath(d, b.dataset.uploadTarget, url)))); });
  $('media-help').textContent = config.mediaAvailable ? 'Images are resized and optimized before they’re added to your page.' : 'Image uploads are unavailable on this deployment. You can paste an existing public image URL instead.';
  const blockEditor = window.BioBlockEditor.create({ getDraft: () => draft, change, upload, notify });
  const socialPlatforms = [
    ['Instagram', 'username', '@yourname'], ['YouTube', 'handle', '@yourchannel or channel URL'], ['X', 'username', '@yourname'], ['Facebook', 'username', 'Page or profile name'], ['LinkedIn', 'username', 'Your public profile URL or slug'], ['TikTok', 'username', '@yourname'], ['GitHub', 'username', 'Your username'], ['Threads', 'username', '@yourname'], ['WhatsApp', 'phone', '+ country code and number'], ['Telegram', 'username', '@yourname'], ['Discord', 'url', 'Invite URL'], ['Snapchat', 'username', 'Your username'], ['Spotify', 'url', 'Artist or profile URL'], ['Pinterest', 'username', '@yourname'], ['Twitch', 'username', 'Your username'], ['Reddit', 'username', 'Username or community'], ['Medium', 'username', '@yourname'], ['Substack', 'url', 'Your publication URL'], ['Email', 'email', 'name@example.com'], ['Personal website', 'url', 'example.com'], ['Custom platform', 'url', 'Public HTTPS URL']
  ];
  let selectedSocial = null;
  const socialDomains = { Instagram: 'https://www.instagram.com/', YouTube: 'https://www.youtube.com/@', X: 'https://x.com/', Facebook: 'https://www.facebook.com/', LinkedIn: 'https://www.linkedin.com/in/', TikTok: 'https://www.tiktok.com/@', GitHub: 'https://github.com/', Threads: 'https://www.threads.net/@', Telegram: 'https://t.me/', Snapchat: 'https://www.snapchat.com/add/', Pinterest: 'https://www.pinterest.com/', Twitch: 'https://www.twitch.tv/', Reddit: 'https://www.reddit.com/user/', Medium: 'https://medium.com/@' };
  function socialDestination(platform, raw) {
    const value = raw.trim();
    if (/^https?:\/\//i.test(value)) return value;
    if (platform === 'WhatsApp') { const digits = value.replace(/[^\d]/g, ''); return digits.length >= 8 && digits.length <= 15 ? `https://wa.me/${digits}` : ''; }
    if (['Discord', 'Spotify', 'Substack', 'Personal website', 'Custom platform'].includes(platform)) return value.includes('.') ? `https://${value}` : '';
    const base = socialDomains[platform]; return base && value ? base + encodeURIComponent(value.replace(/^@/, '')) : '';
  }
  function renderSocialPicker() {
    const search = $('social-search').value.trim().toLowerCase(); $('social-platforms').replaceChildren();
    socialPlatforms.filter(([name]) => name.toLowerCase().includes(search)).forEach(([name, kind, placeholder]) => {
      const choice = button(name, () => {
        selectedSocial = { name, kind, placeholder }; $('social-platforms').hidden = true; $('social-search').closest('label').hidden = true;
        const label = $('social-handle-label'); label.hidden = false; label.textContent = `${name} ${kind === 'phone' ? 'phone number' : kind === 'url' ? 'URL' : kind === 'email' ? 'address' : 'username'}`;
        const input = el('input'); input.id = 'social-handle'; input.type = kind === 'url' ? 'url' : kind; input.placeholder = placeholder; input.autocomplete = 'off'; label.append(input);
        $('social-picker-add').hidden = false; $('social-picker-back').hidden = false; input.focus();
      });
      choice.classList.add('bio-social-platform-choice'); $('social-platforms').append(choice);
    });
  }
  $('social-search').addEventListener('input', renderSocialPicker);
  $('social-picker-back').addEventListener('click', () => { selectedSocial = null; $('social-handle-label').replaceChildren(); $('social-handle-label').hidden = true; $('social-picker-add').hidden = true; $('social-picker-back').hidden = true; $('social-platforms').hidden = false; $('social-search').closest('label').hidden = false; renderSocialPicker(); });
  $('social-picker-add').addEventListener('click', () => {
    if (selectedSocial?.name === 'Email') {
      const address = $('social-handle').value.trim(); if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) { $('social-handle').setCustomValidity('Enter a valid email address.'); $('social-handle').reportValidity(); return; }
      change(d => { d.profile.contactEmail = address; }); fillFields(); $('social-picker').close(); renderSocials(); return;
    }
    const url = socialDestination(selectedSocial?.name, $('social-handle')?.value || '');
    if (!url) { $('social-handle').setCustomValidity(selectedSocial?.kind === 'phone' ? 'Enter a phone number with country code.' : 'Enter a valid profile URL or handle.'); $('social-handle').reportValidity(); return; }
    if (draft.profile.socials.length >= 15) return notify('A page can contain up to 15 social accounts.');
    change(d => d.profile.socials.push({ id: crypto.randomUUID(), url })); renderSocials(); $('social-picker').close();
  });
  $('add-social').addEventListener('click', () => { selectedSocial = null; $('social-search').value = ''; $('social-picker-back').click(); $('social-picker').showModal(); renderSocialPicker(); });
  function renderSocials() {
    $('social-accounts').replaceChildren();
    draft.profile.socials.forEach((social, index) => {
      const platformName = registry.recognizeSocial(social.url), row = el('div', undefined, 'bio-social-row'), label = el('label', `${platformName} profile URL`), input = el('input'); input.type = 'url'; input.value = social.url; input.placeholder = 'https://…';
      input.dataset.path = `profile.socials.${index}.url`;
      const platform = el('span', platformName, 'bio-social-platform');
      input.addEventListener('input', () => change(d => { d.profile.socials.find(s => s.id === social.id).url = input.value; }));
      label.append(input); const reorder = el('div', undefined, 'bio-actions'); const up = button('Move up', () => { change(d => { [d.profile.socials[index - 1], d.profile.socials[index]] = [d.profile.socials[index], d.profile.socials[index - 1]]; }); renderSocials(); }); up.disabled = index === 0; const down = button('Move down', () => { change(d => { [d.profile.socials[index + 1], d.profile.socials[index]] = [d.profile.socials[index], d.profile.socials[index + 1]]; }); renderSocials(); }); down.disabled = index === draft.profile.socials.length - 1;
      reorder.append(up, down, button('Remove', () => { change(d => { d.profile.socials.splice(index, 1); }); renderSocials(); }, `Remove ${platformName} account`)); row.append(label, platform, reorder); $('social-accounts').append(row);
    });
    $('add-social').disabled = draft.profile.socials.length >= 15;
  }
  function renderAppearance() {
    const defs = [
      ['backgroundType', 'Background style', ['solid', 'gradient', 'image', 'animated']], ['background', 'Background color', 'color'], ['gradientEnd', 'Gradient end color', 'color'], ['backgroundImage', 'Background image URL', 'url'], ['overlay', 'Image overlay opacity', 'number', 0, .85, .05],
      ['foreground', 'Text color', 'color'], ['accent', 'Accent color', 'color'], ['card', 'Button & card color', 'color'], ['font', 'Font family', ['sans', 'serif', 'mono']], ['fontSize', 'Base font size (px)', 'number', 14, 24],
      ['radius', 'Button corner radius (px)', 'number', 0, 40], ['border', 'Show button borders', 'checkbox'], ['shadow', 'Button shadows', ['none', 'hard', 'soft']], ['glass', 'Glass effect', 'checkbox'], ['gap', 'Block spacing (px)', 'number', 4, 48], ['padding', 'Card padding (px)', 'number', 12, 48], ['width', 'Page width (px)', 'number', 320, 1100], ['layout', 'Page layout', ['list', 'grid', 'cards', 'bento', 'editorial']], ['header', 'Header alignment & layout', ['center', 'left', 'split']], ['avatarShape', 'Profile picture shape', ['circle', 'square', 'rounded']], ['iconStyle', 'Social icon style', ['label', 'outline', 'filled']],
    ];
    const defaults = renderer.tokens(draft); $('appearance-fields').replaceChildren();
    for (const [key, title, kind, min, max, step] of defs) {
      const label = el('label', title), input = el(Array.isArray(kind) ? 'select' : 'input');
      if (Array.isArray(kind)) kind.forEach(v => { const option = el('option', v[0].toUpperCase() + v.slice(1)); option.value = v; input.append(option); }); else input.type = kind;
      input.dataset.path = `appearance.${key}`;
      if (kind === 'checkbox') { label.className = 'bio-checkbox'; input.checked = Boolean(defaults[key]); } else input.value = defaults[key] ?? (kind === 'color' ? '#ffffff' : key === 'overlay' ? 0 : '');
      if (kind === 'number') { input.min = min; input.max = max; input.step = step || 1; }
      input.addEventListener('input', () => change(d => { d.appearance[key] = kind === 'checkbox' ? input.checked : kind === 'number' ? Number(input.value) : input.value; }));
      label.append(input); $('appearance-fields').append(label);
    }
  }
  $('reset-appearance').addEventListener('click', () => { change(d => { d.appearance = {}; }); renderAppearance(); notify('Appearance reset to your template defaults.'); });
  function applyTemplate(id) { change(d => { d.templateId = id; d.appearance = {}; }); renderAppearance(); notify(`${registry.templates.find(t => t.id === id).name} applied. Your content is unchanged.`); }
  function sampleForTemplate(template) {
    const samples = {
      developer: { name: 'Samir Patel', profession: 'Software engineer · open-source maintainer', bio: 'I build small tools that make thoughtful work easier.', first: 'Selected projects', second: 'Notes on building', featureText: 'Open-source tools, experiments, and useful documentation.', linkText: 'Ideas on software, systems, and craft.', about: 'Based in Mumbai. Open to interesting collaborations.' },
      musician: { name: 'Nia Vale', profession: 'Independent musician · songwriter', bio: 'New songs, live sessions, and stories from the road.', first: 'Listen to the latest release', second: 'Upcoming live sessions', featureText: 'A new collection of songs and live recordings.', linkText: 'Release notes, show dates, and studio updates.', about: 'Based between Mumbai and wherever the next show is.' },
      portfolio: { name: 'Ari Sol', profession: 'Photographer · visual storyteller', bio: 'Quiet portraits and places with a sense of light.', first: 'Selected photographs', second: 'Prints and commissions', featureText: 'A collection of considered projects and experiments.', linkText: 'Ideas on craft, creativity, and showing up.', about: 'Based in Mumbai. Available for selected commissions.' },
      business: { name: 'Studio North', profession: 'Independent creative studio', bio: 'Brand identity and digital experiences for considered businesses.', first: 'Selected studio work', second: 'Start a project', featureText: 'A selection of recent work and the thinking behind it.', linkText: 'Tell us a little about what you are making.', about: 'Independent by design. Working with a small number of teams.' },
      creator: { name: 'Alex Morgan', profession: 'Independent designer & creator', bio: 'Designing useful things. Sharing what I learn.', first: 'Selected work', second: 'Read my field notes', featureText: 'A collection of considered projects and experiments.', linkText: 'Ideas on craft, creativity, and showing up.', about: 'Based in Mumbai. Open to interesting collaborations.' },
    };
    let kind = 'creator';
    if (/developer/.test(template.id)) kind = 'developer';
    else if (template.id === 'musician-studio') kind = 'musician';
    else if (['Portfolio', 'Aesthetic'].includes(template.category) && /portfolio|fashion|magazine/.test(`${template.id} ${template.name.toLowerCase()}`)) kind = 'portfolio';
    else if (template.category === 'Business') kind = 'business';
    const sample = samples[kind];
    return { ...structuredClone(draft), profile: { ...draft.profile, name: sample.name, bio: sample.bio, profession: sample.profession, avatarUrl: '', coverImageUrl: '', socials: [] }, appearance: {}, blocks: [
      { id: 'sample-featured', type: 'featured', enabled: true, content: { title: sample.first, text: sample.featureText, url: 'https://example.org' }, appearance: {} },
      { id: 'sample-link-123', type: 'link', enabled: true, content: { title: sample.second, url: 'https://example.org/notes', text: sample.linkText }, appearance: {} },
      { id: 'sample-card-123', type: 'text', enabled: true, content: { title: 'A little about me', text: sample.about }, appearance: {} },
    ] };
  }
  function openPreview(template = null, sample = false) { templatePreview = template; previewSample = sample; $('apply-preview-template').hidden = !template; $('preview-title').textContent = template ? `${registry.templates.find(t => t.id === template).name} preview` : 'Your draft preview'; $('preview-dialog').showModal(); preview(); }
  $('apply-preview-template').addEventListener('click', () => { if (templatePreview) applyTemplate(templatePreview); templatePreview = null; previewSample = false; $('preview-dialog').close(); });
  function templateGallery() {
    const search = $('template-search').value.trim().toLowerCase(), category = $('template-category').value;
    const templates = registry.templates.filter(t => (category === 'all' || t.category === category) && `${t.name} ${t.description}`.toLowerCase().includes(search));
    $('template-gallery').replaceChildren();
    templates.forEach(t => {
      const current = t.id === draft.templateId, card = el('article', undefined, `bio-template-card${current ? ' is-current' : ''}`); card.dataset.templateId = t.id;
      const sample = el('div', undefined, 'bio-template-sample'), frame = el('iframe'); frame.title = `${t.name} template preview`; frame.setAttribute('sandbox', 'allow-same-origin'); frame.loading = 'lazy'; frame.tabIndex = -1; frame.srcdoc = renderer.previewDocument({ ...sampleForTemplate(t), templateId: t.id, appearance: {} }); sample.append(frame);
      const info = el('div', undefined, 'bio-template-info'), title = el('div', undefined, 'bio-template-title'); title.append(el('h2', t.name)); if (current) title.append(el('span', 'Current', 'bio-template-current'));
      info.append(title, el('p', t.description)); const actions = el('div', undefined, 'bio-actions'); actions.append(button('Preview template', () => openPreview(t.id, true)), button('Preview with my content', () => openPreview(t.id))); info.append(actions); card.append(sample, info);
      if (!current) { const apply = button('Apply template', () => openPreview(t.id)); apply.classList.add('bio-template-apply'); info.append(apply); }
      $('template-gallery').append(card);
    });
    if (!templates.length) $('template-gallery').append(el('p', 'No templates match those filters.', 'bio-empty-state'));
  }
  $('template-search').addEventListener('input', templateGallery); $('template-category').addEventListener('change', templateGallery);
  function showSection(next, push = false) {
    section = ['editor', 'blocks', 'appearance', 'templates', 'analytics', 'settings'].includes(next) ? next : 'editor';
    document.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.dataset.panel !== section; });
    document.querySelectorAll('#bio-nav a').forEach(link => { if (link.dataset.section === section) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
    if (section === 'templates') templateGallery(); if (section === 'analytics' && page) loadAnalytics();
    if (push) { const href = document.querySelector(`#bio-nav a[data-section="${section}"]`).getAttribute('href'); history.pushState({ section }, '', href); }
  }
  document.querySelectorAll('#bio-nav a').forEach(a => a.addEventListener('click', event => { event.preventDefault(); showSection(a.dataset.section, true); }));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showSection(b.dataset.go, true)));
  window.addEventListener('popstate', () => showSection(new URLSearchParams(location.search).get('tab') === 'blocks' ? 'blocks' : location.pathname.split('/')[2] || 'editor'));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  $('fullscreen-preview').addEventListener('click', () => openPreview()); $('mobile-preview').addEventListener('click', () => openPreview());
  document.querySelectorAll('[data-device]').forEach(b => b.addEventListener('click', () => { device = Number(b.dataset.device); document.querySelectorAll('[data-device]').forEach(x => x.setAttribute('aria-pressed', String(x === b))); resizePreview(); }));
  window.addEventListener('resize', resizePreview);
  $('open-preview-page').addEventListener('click', async () => { if (!page) return notify('Claim your username first.'); const popup = window.open('', '_blank'); if (popup) popup.opener = null; try { await save(); if (popup) popup.location.href = '/bio/preview'; else notify('Allow popups to open the saved preview.'); } catch (error) { popup?.close(); showError(error); } });
  function historyStep(from, to) { if (!from.length) return; to.push(structuredClone(draft)); draft = from.pop(); fillFields(); blockEditor.render(); renderSocials(); renderAppearance(); changed(); }
  $('undo').addEventListener('click', () => historyStep(undo, redo)); $('redo').addEventListener('click', () => historyStep(redo, undo));
  document.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA'].includes(event.target.tagName)) { event.preventDefault(); if (event.shiftKey) historyStep(redo, undo); else historyStep(undo, redo); } });
  $('save').addEventListener('click', () => save().then(() => { updateMeta(); notify('Draft saved.'); }).catch(showError));
  $('publish').addEventListener('click', async () => { publishing = true; updateMeta(); try { await save(); page = await api('publish', 'POST', { revision: page.revision }); alert(); notify('Your page is published. Copy your link and share it.'); } catch (error) { if (error.status === 409) conflict = true; showError(error); } finally { publishing = false; updateMeta(); } });
  $('unpublish').addEventListener('click', async () => { if (!confirm('Unpublish your page? Visitors will see a page-not-found message. Your draft will be preserved.')) return; try { await save(); page = await api('unpublish', 'POST', { revision: page.revision }); updateMeta(); notify('Page unpublished. Your draft is safe.'); } catch (error) { showError(error); } });
  async function copyUrl() { if (page?.status !== 'published' || !page.publicUrl) return notify('Publish your page first.'); try { await navigator.clipboard.writeText(page.publicUrl); notify('Public link copied.'); } catch { notify(`Copy this URL: ${page.publicUrl}`); } }
  $('copy-url').addEventListener('click', copyUrl);
  $('share').addEventListener('click', () => { const ready = page?.status === 'published' && page.publicUrl; $('share-status').textContent = ready ? page.publicUrl : 'Publish your page with a configured public domain to enable sharing and QR downloads.'; $('share-content').hidden = !ready; if (ready) $('share-qr').src = '/bio/api/qr?format=png'; $('share-dialog').showModal(); });
  $('native-share').addEventListener('click', async () => { if (!page?.publicUrl) return; if (navigator.share) { try { await navigator.share({ title: draft.profile.name, url: page.publicUrl }); } catch (e) { if (e.name !== 'AbortError') notify('Sharing failed. Use Copy link.'); } } else copyUrl(); });
  $('download-draft').addEventListener('click', () => { const blob = new Blob([JSON.stringify({ username: page?.username, revision: page?.revision, content: draft }, null, 2)], { type: 'application/json' }), url = URL.createObjectURL(blob), link = el('a'); link.href = url; link.download = `bio-draft-${page?.username || 'backup'}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); });
  let checkTimer, checkCounter = 0;
  $('claim-username').addEventListener('input', () => { clearTimeout(checkTimer); const count = ++checkCounter, value = $('claim-username').value.trim(); $('username-feedback').textContent = 'Checking availability…'; checkTimer = setTimeout(async () => { try { const response = await fetch(`/bio/api/username/${encodeURIComponent(value || '_')}`, { headers: { Accept: 'application/json' } }); const data = await response.json(); if (count === checkCounter) $('username-feedback').textContent = data.available ? 'Available. Make it yours.' : data.reason || data.error?.message || 'Could not check availability.'; } catch { if (count === checkCounter) $('username-feedback').textContent = 'Check unavailable. You can still try claiming this username.'; } }, 400); });
  $('claim-form').addEventListener('submit', async event => { event.preventDefault(); const b = event.submitter; b.disabled = true; try { page = await api('page', 'POST', { username: $('claim-username').value }); draft = structuredClone(page.draft); saved = JSON.stringify(draft); fillFields(); updateMeta(); preview(); alert(); notify('Your username is yours. Add a little about yourself.'); } catch (error) { showError(error); } finally { b.disabled = false; } });
  function picker() {
    const search = $('block-search').value.toLowerCase(); $('block-options').replaceChildren();
    for (const group of ['Essential', 'Creator', 'Advanced']) { const section = el('section', undefined, 'bio-block-group'), grid = el('div', undefined, 'bio-block-options-grid'); section.append(el('h3', group)); Object.entries(registry.blocks).filter(([, value]) => value.group === group && value.label.toLowerCase().includes(search)).forEach(([key, value]) => grid.append(button(value.label, () => { $('block-picker').close(); blockEditor.add(key); }))); if (grid.children.length) { section.append(grid); $('block-options').append(section); } }
    if (!$('block-options').children.length) $('block-options').append(el('p', 'No matching blocks. Try a different search.'));
  }
  function openPicker() { $('block-search').value = ''; picker(); $('block-picker').showModal(); $('block-search').focus(); }
  $('add-block').addEventListener('click', openPicker); $('first-block').addEventListener('click', openPicker); $('block-search').addEventListener('input', picker);
  function table(headers, rows) { const scroll = el('div', undefined, 'bio-table-scroll'), table = el('table', undefined, 'bio-data-table'), head = el('thead'), tr = el('tr'); headers.forEach(h => { const th = el('th', h); th.scope = 'col'; tr.append(th); }); head.append(tr); table.append(head); const body = el('tbody'); rows.forEach(row => { const tr = el('tr'); row.forEach(v => tr.append(el('td', String(v)))); body.append(tr); }); table.append(body); scroll.append(table); return scroll; }
  function panel(title) { const node = el('section', undefined, 'bio-panel'); node.append(el('h2', title)); return node; }
  async function loadAnalytics() {
    const target = $('analytics-results'); target.replaceChildren(el('div', undefined, 'bio-skeleton')); target.setAttribute('aria-busy', 'true');
    const q = new URLSearchParams({ range: $('analytics-range').value }); if (q.get('range') === 'custom') { q.set('start', $('analytics-start').value); q.set('end', $('analytics-end').value); }
    $('export-analytics').href = `/bio/api/analytics.csv?${q}`;
    try {
      const data = await api(`analytics?${q}`); target.replaceChildren();
      const metrics = el('div', undefined, 'bio-metric-grid'); [['Page views', data.views], ['Estimated unique visitors', data.visitors], ['Link clicks', data.clicks], ['Clicks / views', `${data.ctr}%`]].forEach(([label, number]) => { const box = el('div', undefined, 'bio-metric'); box.append(el('strong', String(number)), el('span', label)); metrics.append(box); }); target.append(metrics);
      const trend = panel('Visits & clicks over time');
      if (!data.views && !data.clicks) trend.append(el('p', 'No activity in this range yet. Share your published URL to start seeing real visits.'));
      const ns = 'http://www.w3.org/2000/svg', svg = document.createElementNS(ns, 'svg'); svg.setAttribute('viewBox', '0 0 600 180'); svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Daily page views and link clicks. Exact values are available in the table below.'); svg.classList.add('bio-chart'); const max = Math.max(1, ...data.daily.map(d => Math.max(d.views, d.clicks)));
      ['views', 'clicks'].forEach((key, index) => { const path = document.createElementNS(ns, 'path'); path.setAttribute('d', data.daily.map((day, i) => `${i ? 'L' : 'M'}${10 + i * 580 / Math.max(1, data.daily.length - 1)},${165 - day[key] / max * 150}`).join(' ')); path.setAttribute('fill', 'none'); path.setAttribute('stroke', index ? '#b45309' : '#4338ca'); path.setAttribute('stroke-width', '3'); if (index) path.setAttribute('stroke-dasharray', '6 4'); svg.append(path); }); trend.append(svg, el('p', 'Solid indigo: views · dashed amber: clicks. Dates are UTC.'));
      const detail = el('details'), summary = el('summary', 'Daily data table'); detail.append(summary, table(['Date (UTC)', 'Views', 'Clicks'], data.daily.map(d => [d.date, d.views, d.clicks]))); trend.append(detail); target.append(trend);
      const weeks = new Map(); data.daily.forEach(d => { const date = new Date(`${d.date}T00:00:00Z`); date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7)); const key = date.toISOString().slice(0, 10), item = weeks.get(key) || { views: 0, clicks: 0 }; item.views += d.views; item.clicks += d.clicks; weeks.set(key, item); }); const weekly = panel('Weekly totals'); weekly.append(table(['Week starting (UTC)', 'Views', 'Clicks'], [...weeks].map(([date, t]) => [date, t.views, t.clicks]))); target.append(weekly);
      const links = panel('Individual link performance'); links.append(data.links.length ? table(['Link', 'Clicks'], data.links.map(l => { const [id, itemId] = l._id.split('.'); const block = draft.blocks.find(b => b.id === id); const social = draft.profile.socials.find(s => s.id === id); return [itemId ? block?.content.items?.find(i => i.id === itemId)?.title || block?.content.title || l._id : block?.content.title || (social ? registry.recognizeSocial(social.url) : `Removed link (${id})`), l.count]; })) : el('p', 'No link clicks in this range.')); target.append(links);
      [['Traffic sources', data.sources], ['Device categories', data.devices], ['Browser categories', data.browsers]].forEach(([title, rows]) => { const p = panel(title); p.append(rows.length ? table(['Category', 'Views'], rows.map(r => [r._id, r.count])) : el('p', 'No visits in this range.')); target.append(p); });
      target.append(el('p', 'Visitor counts are estimates based on a random first-party cookie, not fingerprinting. Known bots, HEAD requests, and previews are excluded. No raw IP addresses are stored.', 'bio-hint'));
    } catch (error) { target.replaceChildren(el('p', error.message), button('Retry analytics', loadAnalytics)); } finally { target.removeAttribute('aria-busy'); }
  }
  $('analytics-range').addEventListener('change', () => { const custom = $('analytics-range').value === 'custom'; $('custom-start-label').hidden = !custom; $('custom-end-label').hidden = !custom; });
  $('analytics-filter').addEventListener('submit', event => { event.preventDefault(); loadAnalytics(); });
  async function loadLeads(more = false) {
    const trigger = more ? $('more-leads') : $('load-leads'); trigger.disabled = true;
    try { const data = await api(`leads${more && leadCursor ? `?before=${encodeURIComponent(leadCursor)}` : ''}`); if (!more) $('lead-results').replaceChildren(); if (!data.items.length && !more) $('lead-results').append(el('p', 'No submissions yet. Add a newsletter, lead, or collaboration block to your page.')); data.items.forEach(lead => { const row = el('article', undefined, 'bio-lead-entry'); row.append(el('h3', lead.name || 'Newsletter subscriber'), el('p', lead.email), el('p', lead.message), el('p', `Consent: ${lead.consentText} · ${new Date(lead.createdAt).toLocaleString()}`)); row.append(button('Delete submission', async () => { if (!confirm('Permanently delete this submission?')) return; try { await api(`leads/${lead._id}`, 'DELETE'); row.remove(); notify('Submission deleted.'); } catch (error) { showError(error); } })); $('lead-results').append(row); }); leadCursor = data.next; $('more-leads').hidden = !leadCursor; } catch (error) { showError(error); } finally { trigger.disabled = false; }
  }
  $('load-leads').addEventListener('click', () => loadLeads()); $('more-leads').addEventListener('click', () => loadLeads(true));
  window.addEventListener('beforeunload', event => { if (dirty() || !$('upload-progress').hidden) { event.preventDefault(); event.returnValue = ''; } });
  window.addEventListener('online', () => { if (dirty() && !conflict) save().catch(showError); });
  window.addEventListener('offline', updateMeta);
  fillFields(); renderSocials(); renderAppearance(); blockEditor.render(); updateMeta(); preview(); showSection(new URLSearchParams(location.search).get('tab') === 'blocks' ? 'blocks' : document.body.dataset.section);
})();
