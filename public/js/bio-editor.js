(function () {
  'use strict';
  const config = JSON.parse(document.getElementById('bio-bootstrap').textContent);
  const registry = window.BioRegistry, renderer = window.BioRenderer;
  const { el, button } = window.BioBlockEditor;
  const $ = id => document.getElementById(id);
  $('choose-library-profiles').onclick=()=>window.SharedProfileLibrary.open({selected:draft.profile.socials.map(item=>item.url),limit:15,onApply(urls,state){
    const previous=new Map(draft.profile.socials.map(item=>[item.url,item]));
    change(d=>{d.profile.socials=urls.map(url=>previous.get(url) || {id:crypto.randomUUID(),url});d.profile.socialsConfigured=true;d.profile.socialsLayout='icons';});
    config.savedProfiles=state.profiles;fillFields();renderSocials();
  }});
  const MAX_BIO_WORDS = 100;
  const countWords = value => value.trim().match(/\S+/gu)?.length || 0;
  function limitBioWords(value) {
    const matches = [...value.matchAll(/\S+/gu)];
    if (matches.length <= MAX_BIO_WORDS) return value;
    const last = matches[MAX_BIO_WORDS - 1];
    return value.slice(0, last.index + last[0].length);
  }
  let page = config.page, pages = Array.isArray(config.pages) ? config.pages : (page ? [page] : []), draft = structuredClone(config.draft);
  draft.profile.bio = window.BioText.clean(draft.profile.bio);
  for (const block of draft.blocks) {
    if (['link','featured','portfolio','contact','download','booking','content','affiliate','product'].includes(block.type)) block.content.title = window.BioText.clean(block.content.title, 19);
  }
  let saved = JSON.stringify(page?.draft || draft), saving = null, timer, toastTimer, conflict = false, publishing = false;
  let device = 390, section, templatePreview = null, previewSample = false, templateCategory = 'all', uploadCallback = null;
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
    catch { throw new Error('Network interrupted. Your draft is still here. Please retry Save.'); }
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
        const host = target?.closest('label, .bio-field-group') || block;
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
    if (conflict) throw new Error('Another tab changed this page. Reload to get the latest version.');
    clearTimeout(timer);
    if (saving) { await saving; if (dirty()) return save(); return; }
    if (!dirty()) return;
    const submitted = JSON.stringify(draft);
    $('save-status').textContent = 'Saving draft…';
    saving = api('draft', 'PUT', { ...(page?.id ? { pageId: page.id } : {}), revision: page.revision, content: JSON.parse(submitted) }).then(result => {
      page = result;
      pages = pages.some(p => p.id === result.id) ? pages.map(p => p.id === result.id ? result : p) : [...pages, result];
      renderPageSwitcher();
      if (JSON.stringify(draft) === submitted) {
        const preservedLayout = draft.profile.socialsLayout;
        draft = structuredClone(result.draft);
        if (preservedLayout && !draft.profile.socialsLayout) draft.profile.socialsLayout = preservedLayout;
        saved = JSON.stringify(draft);
      } else saved = submitted;
      alert(result.profileSyncWarning || ''); updateMeta();
    }).catch(error => { if (error.status === 409) conflict = true; throw error; }).finally(() => { saving = null; updateMeta(); });
    await saving;
    if (dirty()) return save();
  }
  function renderPageSwitcher() {
    const select = $('bio-page-switcher');
    if (!select) return;
    select.replaceChildren();
    pages.forEach(item => {
      const opt = el('option', `@${item.username} · ${item.status === 'published' ? 'Published' : 'Draft'}`);
      opt.value = item.id;
      if (page && item.id === page.id) opt.selected = true;
      select.append(opt);
    });
    const draftOpt = el('option', page ? '— New draft —' : 'New draft');
    draftOpt.value = '__new__';
    if (!page) draftOpt.selected = true;
    select.append(draftOpt);
  }
  $('bio-page-switcher')?.addEventListener('change', event => {
    const val = event.target.value;
    if (val === '__new__') { location.href = '/bio?new=1'; return; }
    location.href = `/bio?page=${encodeURIComponent(val)}`;
  });
  $('bio-new-page')?.addEventListener('click', () => {
    location.href = '/bio?new=1';
  });
  function updateMeta() {
    const status = page?.status || 'draft';
    // Always keep profile, social links, blocks, and templates visible first;
    // show the username claim card below them when building a new page.
    $('page-panels').hidden = false;
    $('claim-panel').hidden = !!page;
    renderPageSwitcher();
    $('save-status').textContent = conflict ? 'Edit conflict · reload' : !navigator.onLine && dirty() ? 'Offline · unsaved' : publishing ? 'Publishing…' : saving ? 'Saving…' : dirty() ? 'Unsaved changes' : page ? page.profileSyncWarning ? 'Saved · profiles need attention' : 'Saved' : 'Draft ready';
    $('publishing-status').textContent = status === 'published' ? 'Published' : status === 'unpublished' ? 'Unpublished' : 'Draft';
    $('publishing-status').classList.toggle('published', status === 'published');
    $('public-url').textContent = page ? page.publicUrl || 'Publish with a public domain to enable sharing.' : 'Claim a username below when ready to publish';
    const shareable = status === 'published' && !!page?.publicUrl;
    $('copy-url').disabled = !shareable; $('open-public').hidden = !shareable;
    if (shareable) $('open-public').href = page.publicUrl;
    $('publish').disabled = publishing || conflict; $('save').disabled = !page || conflict || publishing;
    $('publish').textContent = publishing ? 'Publishing…' : !page ? 'Claim & publish' : status === 'published' ? 'Update' : 'Publish';
    $('share').disabled = !page; $('undo').disabled = !undo.length; $('redo').disabled = !redo.length;
    $('block-count').textContent = draft.blocks.length;
    const tasks = [[!!draft.profile.name.trim(), 'display name'], [!!draft.profile.bio.trim(), 'a short bio'], [!!draft.profile.avatarUrl, 'profile picture'], [draft.blocks.some(b => b.enabled), 'a link or block'], [status === 'published', 'publish your page']];
    const done = tasks.filter(t => t[0]).length; $('completion').value = done;
    document.querySelectorAll('#completion-steps .bio-step-seg').forEach((seg, idx) => seg.classList.toggle('is-done', idx < done));
    $('completion-label').textContent = done === 5 ? 'Your page is live.' : `${done} of 5 steps complete`;
    $('completion-detail').textContent = tasks.find(t => !t[0]) ? `Next: add ${tasks.find(t => !t[0])[1]}` : 'Keep creating. Your links are ready.';
    const thumb = $('avatar-thumb'); thumb.replaceChildren();
    if (draft.profile.avatarUrl && /^(https?:\/\/|\/bio-media\/|\/bio\/legacy-avatar\/)/.test(draft.profile.avatarUrl)) { const img = el('img'); img.src = draft.profile.avatarUrl; img.alt = ''; thumb.append(img); } else thumb.textContent = (draft.profile.name || 'CR').slice(0, 2).toUpperCase();
    updateBioWordCount();
    const socialHint = $('social-empty-hint');
    if (socialHint) socialHint.textContent = draft.profile.socials.length ? 'Paste a URL or @handle — changes update your preview live.' : 'Paste a URL or @handle right below — icons update live.';
    const activeLayout = ['icons', 'stack', 'both'].includes(draft.profile.socialsLayout) ? draft.profile.socialsLayout : 'icons';
    document.querySelectorAll('[data-socials-layout]').forEach(btn => {
      const pressed = btn.dataset.socialsLayout === activeLayout;
      btn.setAttribute('aria-pressed', String(pressed));
      btn.classList.toggle('primary', pressed);
    });
    const quickStackBtn = $('preview-socials-toggle');
    if (quickStackBtn) {
      const isStack = activeLayout === 'stack' || activeLayout === 'both';
      quickStackBtn.setAttribute('aria-pressed', String(isStack));
      quickStackBtn.textContent = activeLayout === 'stack' ? '⋯ Icons' : '☰ Stack';
    }
  }
  function preview() {
    const ctx = { pageId: page?.id || '', username: page?.username || '', csrfToken: config.csrfToken };
    const live = $('live-preview');
    const offset = live.contentWindow?.scrollY || 0;
    live.onload = () => { if (offset) live.contentWindow.scrollTo(0, offset); };
    live.srcdoc = renderer.previewDocument(draft, ctx);
    if ($('preview-dialog').open) $('large-preview').srcdoc = renderer.previewDocument(templatePreview ? { ...(previewSample ? sampleForTemplate(registry.templates.find(t => t.id === templatePreview)) : draft), templateId: templatePreview, appearance: {} } : draft, previewSample ? { sample: true } : ctx);
    resizePreview();
  }
  function resizePreview() {
    const viewport = $('preview-viewport'), frame = $('live-preview');
    // Fit the iframe's entire layout viewport inside the panel's content box.
    // Keep a useful scrollable height even for scaled tablet/desktop previews.
    const width = viewport.clientWidth;
    if (!width) return; // The sidebar is hidden on small screens.
    const scale = Math.min(1, width / device);
    const height = Math.round(Math.min(720, Math.max(320, window.innerHeight * 0.62)) / scale);
    const border = viewport.offsetHeight - viewport.clientHeight;
    frame.style.width = `${device}px`;
    frame.style.height = `${height}px`;
    frame.style.transform = `scale(${scale})`;
    viewport.style.height = `${Math.ceil(height * scale) + border}px`;
  }
  function setPath(object, path, value) { const keys = path.split('.'); const parent = keys.slice(0, -1).reduce((obj, key) => obj[key], object); parent[keys.at(-1)] = value; }
  function getPath(object, path) { return path.split('.').reduce((obj, key) => obj?.[key], object); }
  function updateBioWordCount() {
    const counter = $('bio-word-counter');
    if (!counter) return;
    const count = countWords($('profile-bio-input').value || '');
    counter.textContent = `${count} / ${MAX_BIO_WORDS} words`;
    counter.classList.toggle('is-at-limit', count >= MAX_BIO_WORDS);
  }
  function fillFields() {
    document.querySelectorAll('[data-path]').forEach(input => { const val = getPath(draft, input.dataset.path); if (input.type === 'checkbox') input.checked = !!val; else input.value = val ?? ''; });
    updateBioWordCount();
  }
  document.querySelectorAll('[data-path]').forEach(input => input.addEventListener('input', () => {
    let value = input.type === 'checkbox' ? input.checked : input.value;
    if (input.dataset.path === 'profile.bio') {
      const limited = window.BioText.clean(limitBioWords(value)) + (/\s$/.test(value) ? ' ' : '');
      if (limited !== value) {
        input.value = limited;
        value = limited;
      }
      updateBioWordCount();
    }
    change(d => setPath(d, input.dataset.path, value));
  }));
  function upload(callback) {
    if (!config.mediaAvailable) return notify('Image storage is not configured. Paste an existing public image URL instead.');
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
  const debounce = (fn, ms = 150) => {
    let timer;
    return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), ms); };
  };
  function renderSocialPicker() {
    const search = $('social-search').value.trim().toLowerCase(); $('social-platforms').replaceChildren();
    socialPlatforms.filter(([name]) => name.toLowerCase().includes(search)).forEach(([name, kind, placeholder]) => {
      const choice = button(name, () => {
        $('social-no-results').hidden = true;
        selectedSocial = { name, kind, placeholder }; $('social-platforms').hidden = true; $('social-search').closest('label').hidden = true;
        const label = $('social-handle-label'); label.hidden = false; label.textContent = `${name} ${kind === 'phone' ? 'phone number' : kind === 'url' ? 'URL' : kind === 'email' ? 'address' : 'username'}`;
        const input = el('input'); input.id = 'social-handle'; input.type = kind === 'url' ? 'url' : kind; input.placeholder = placeholder; input.autocomplete = 'off'; input.addEventListener('input', () => input.setCustomValidity(''));
        input.addEventListener('keydown', event => {
          if (event.key === 'Enter' && !event.isComposing) {
            event.preventDefault();
            $('social-picker-add').click();
          }
        });
        label.append(input);
        $('social-picker-add').hidden = false; $('social-picker-back').hidden = false; input.focus();
      });
      const icon = brandIconNode(name);
      icon.setAttribute('aria-hidden', 'true');
      choice.prepend(icon);
      choice.classList.add('bio-social-platform-choice'); $('social-platforms').append(choice);
    });
    for (const url of config.savedProfiles || []) {
      if (draft.profile.socials.some(profile => profile.url === url) || !((url + ' ' + registry.recognizeSocial(url)).toLowerCase().includes(search))) continue;
      const choice = button('Use ' + url.replace(/^https:\/\//, ''), () => {
        if (draft.profile.socials.length >= 15) return notify('A page can contain up to 15 social accounts.');
        change(d => { d.profile.socialsConfigured = true; d.profile.socials.push({ id: crypto.randomUUID(), url }); });
        renderSocials();
        $('social-picker').close();
      });
      $('social-platforms').append(choice);
    }
    $('social-no-results').hidden = $('social-platforms').childElementCount > 0;
  }
  $('social-search').addEventListener('input', renderSocialPicker);
  $('social-search').addEventListener('keydown', event => {
    if (event.key === 'Enter' && !event.isComposing && $('social-platforms').querySelectorAll('.bio-social-platform-choice').length === 1) {
      event.preventDefault();
      $('social-platforms').querySelector('.bio-social-platform-choice').click();
    }
  });
  function showPlatforms() {
    selectedSocial = null;
    $('social-handle-label').replaceChildren();
    $('social-handle-label').hidden = true;
    $('social-picker-add').hidden = true;
    $('social-picker-back').hidden = true;
    $('social-platforms').hidden = false;
    $('social-search').closest('label').hidden = false;
    renderSocialPicker();
    if ($('social-picker').open) $('social-search').focus();
  }
  $('social-picker-back').addEventListener('click', showPlatforms);
  $('social-picker-add').addEventListener('click', () => {
    if (selectedSocial?.name === 'Email') {
      const address = $('social-handle').value.trim(); if (!/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(address)) { $('social-handle').setCustomValidity('Enter a valid email address.'); $('social-handle').reportValidity(); return; }
      change(d => { d.profile.contactEmail = address; }); fillFields(); $('social-picker').close(); renderSocials(); return;
    }
    const url = socialDestination(selectedSocial?.name, $('social-handle')?.value || '');
    if (!url) { $('social-handle').setCustomValidity(selectedSocial?.kind === 'phone' ? 'Enter a phone number with country code.' : 'Enter a valid profile URL or handle.'); $('social-handle').reportValidity(); return; }
    if (draft.profile.socials.length >= 15) return notify('A page can contain up to 15 social accounts.');
    change(d => { d.profile.socialsConfigured = true; d.profile.socials.push({ id: crypto.randomUUID(), url }); }); renderSocials(); $('social-picker').close();
  });
  $('social-picker').addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      event.preventDefault();
      $('social-picker').close();
    }
  });
  $('social-picker').addEventListener('close', () => $('add-social').focus({ preventScroll: true }));
  $('add-social').addEventListener('click', () => {
    $('social-search').value = '';
    showPlatforms();
    $('social-picker').showModal();
    $('social-search').focus({ preventScroll: true });
  });
  const starterSocials = [
    ['Instagram', 'https://instagram.com/yourhandle'],
    ['YouTube', 'https://youtube.com/@yourchannel'],
    ['X', 'https://x.com/yourhandle'],
  ];
  function brandIconNode(platformName) {
    const raw = registry.socialGlyph(platformName).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
    const doc = new DOMParser().parseFromString(raw, 'image/svg+xml');
    const svg = doc.documentElement;
    return svg && svg.nodeName.toLowerCase() === 'svg' && !doc.querySelector('parsererror')
      ? document.importNode(svg, true)
      : el('span', '↗');
  }
  function normalizeInlineSocial(platformName, raw) {
    const value = raw.trim();
    if (!value) return '';
    if (/^https?:\/\//i.test(value)) return value;
    if (value.includes('.') && !value.startsWith('@')) return `https://${value}`;
    return socialDestination(platformName, value) || value;
  }
  function renderSocials() {
    const container = $('social-accounts');
    container.replaceChildren();
    const existingPlatforms = new Set();
    draft.profile.socials.forEach((social, index) => {
      const platformName = registry.recognizeSocial(social.url);
      existingPlatforms.add(platformName);
      const row = el('div', undefined, 'bio-social-group');
      row.dataset.brand = platformName.toLowerCase().replace(/[^a-z]/g, '');
      const prefix = el('span', undefined, 'bio-social-prefix');
      prefix.title = platformName;
      prefix.setAttribute('aria-hidden', 'true');
      prefix.append(brandIconNode(platformName));
      const input = el('input');
      input.type = 'text';
      input.value = social.url;
      input.placeholder = `${platformName} URL or @handle`;
      input.setAttribute('aria-label', `${platformName} profile URL`);
      input.dataset.path = `profile.socials.${index}.url`;
      input.addEventListener('input', () => {
        const nextVal = input.value.trim();
        if (!nextVal) {
          change(d => { const pos = d.profile.socials.findIndex(s => s.id === social.id); if (pos >= 0) d.profile.socials.splice(pos, 1); d.profile.socialsConfigured = true; });
          return;
        }
        const normalized = normalizeInlineSocial(platformName, nextVal);
        change(d => {
          const target = d.profile.socials.find(s => s.id === social.id);
          if (target) target.url = normalized;
          else if (d.profile.socials.length < 15) d.profile.socials.push({ id: social.id, url: normalized });
          d.profile.socialsConfigured = true;
        });
        const detected = registry.recognizeSocial(normalized);
        row.dataset.brand = detected.toLowerCase().replace(/[^a-z]/g, '');
        prefix.title = detected;
        prefix.replaceChildren(brandIconNode(detected));
      });
      const actions = el('div', undefined, 'bio-social-actions');
      const up = button('↑', () => { change(d => { [d.profile.socials[index - 1], d.profile.socials[index]] = [d.profile.socials[index], d.profile.socials[index - 1]]; }); renderSocials(); }, `Move ${platformName} up`);
      up.disabled = index === 0;
      up.className = 'bio-social-act';
      const down = button('↓', () => { change(d => { [d.profile.socials[index + 1], d.profile.socials[index]] = [d.profile.socials[index], d.profile.socials[index + 1]]; }); renderSocials(); }, `Move ${platformName} down`);
      down.disabled = index === draft.profile.socials.length - 1;
      down.className = 'bio-social-act';
      const remove = button('×', () => { change(d => { d.profile.socials.splice(index, 1); d.profile.socialsConfigured = true; }); renderSocials(); }, `Remove ${platformName}`);
      remove.className = 'bio-social-act is-remove';
      actions.append(up, down, remove);
      row.append(prefix, input, actions);
      container.append(row);
    });
    // Show inline quick-fill starter rows for core platforms not yet added (like the clean reference layout).
    if (draft.profile.socials.length < 15) {
      starterSocials.forEach(([platformName, placeholder]) => {
        if (existingPlatforms.has(platformName)) return;
        const row = el('div', undefined, 'bio-social-group is-starter');
        row.dataset.brand = platformName.toLowerCase().replace(/[^a-z]/g, '');
        const prefix = el('span', undefined, 'bio-social-prefix');
        prefix.title = platformName;
        prefix.setAttribute('aria-hidden', 'true');
        prefix.append(brandIconNode(platformName));
        const input = el('input');
        input.type = 'text';
        input.placeholder = placeholder;
        input.setAttribute('aria-label', `${platformName} profile URL or handle`);
        let boundId = null;
        input.addEventListener('input', () => {
          const raw = input.value.trim();
          if (!raw) {
            if (boundId) {
              change(d => { const pos = d.profile.socials.findIndex(s => s.id === boundId); if (pos >= 0) d.profile.socials.splice(pos, 1); d.profile.socialsConfigured = true; });
              boundId = null;
              row.classList.add('is-starter');
            }
            return;
          }
          const url = normalizeInlineSocial(platformName, raw);
          if (!boundId) {
            if (draft.profile.socials.length >= 15) return notify('A page can contain up to 15 social accounts.');
            boundId = crypto.randomUUID();
            change(d => { d.profile.socialsConfigured = true; d.profile.socials.push({ id: boundId, url }); });
            row.classList.remove('is-starter');
          } else {
            change(d => { const target = d.profile.socials.find(s => s.id === boundId); if (target) target.url = url; });
          }
          const detected = registry.recognizeSocial(url);
          row.dataset.brand = detected.toLowerCase().replace(/[^a-z]/g, '');
          prefix.title = detected;
          prefix.replaceChildren(brandIconNode(detected));
        });
        row.append(prefix, input);
        container.append(row);
      });
    }
    $('add-social').disabled = draft.profile.socials.length >= 15;
  }
  document.querySelectorAll('[data-socials-layout]').forEach(btn => {
    btn.addEventListener('click', () => {
      const mode = btn.dataset.socialsLayout;
      if (!['icons', 'stack', 'both'].includes(mode)) return;
      change(d => { d.profile.socialsLayout = mode; });
    });
  });
  $('preview-socials-toggle')?.addEventListener('click', () => {
    const current = draft.profile.socialsLayout || 'icons';
    const next = current === 'stack' ? 'icons' : 'stack';
    change(d => { d.profile.socialsLayout = next; });
  });
  function applyTemplate(id) { change(d => { d.templateId = id; d.appearance = {}; }); templateGallery(); notify(`${registry.templates.find(t => t.id === id).name} applied. Your content is unchanged.`); }
  function sampleForTemplate(template) {
    const { name, bio, urls, links } = registry.templateSample(template);
    return { profile: { name, bio, socials: urls.map((url, i) => ({ id: 'sample-social-' + i, url })) },
      blocks: links.map((content, i) => ({ id: 'sample-link-' + i, type: 'link', enabled: true, content })) };
  }
  const previewModal = $('preview-dialog');
  const sizes = window.setupPreviewSizes(previewModal, $('large-preview').parentElement, $('large-preview'));
  function openPreview(template = null, sample = false, size = null) {
    templatePreview = template;
    previewSample = sample;
    $('apply-preview-template').hidden = !template;
    $('expand-preview').hidden = !template;
    previewModal.classList.toggle('is-compact', !!template);
    $('preview-title').textContent = template ? registry.templates.find(t => t.id === template).name + ' preview' : 'Your draft preview';
    previewModal.showModal();
    sizes.select(size || (template ? 'phone' : sizes.current()));
    preview();
  }
  previewModal.addEventListener('close', () => {
    templatePreview = null;
    previewSample = false;
  });
  $('apply-preview-template').addEventListener('click', () => { if (templatePreview) applyTemplate(templatePreview); templatePreview = null; previewSample = false; $('preview-dialog').close(); });
  $('expand-preview').addEventListener('click', () => {
    previewModal.classList.remove('is-compact');
    $('expand-preview').hidden = true;
    requestAnimationFrame(sizes.fit);
  });
  function templateGallery() {
    const search = $('template-search').value.trim().toLowerCase(), category = templateCategory;
    const templates = registry.templates.filter(t => (category === 'all' || t.category === category) && `${t.name} ${t.description}`.toLowerCase().includes(search));
    templates.sort((a, b) => Number(b.category === 'Signature') - Number(a.category === 'Signature'));
    const countEl = $('template-count');
    if (countEl) {
      countEl.textContent = `${templates.length} of ${registry.templates.length} templates`;
    }
    $('template-gallery').replaceChildren();
    templates.forEach(t => {
      const current = t.id === draft.templateId, card = el('article', undefined, `bio-template-card${current ? ' is-current' : ''}`); card.dataset.templateId = t.id;
      card.classList.add('phone-card');
      const sample = el('div', undefined, 'bio-template-sample'), frame = el('iframe'); frame.title = `${t.name} template preview`; frame.setAttribute('sandbox', 'allow-same-origin'); frame.loading = 'lazy'; frame.tabIndex = -1; frame.srcdoc = renderer.previewDocument({ ...sampleForTemplate(t), templateId: t.id, appearance: {} }, { sample: true, thumbnail: true }); sample.append(frame);
      sample.addEventListener('click', () => openPreview(t.id, true));
      const info = el('div', undefined, 'bio-template-info'), title = el('div', undefined, 'bio-template-title'); title.append(el('h2', t.name)); if (current) title.append(el('span', 'Current', 'bio-template-current'));
      info.append(title, el('p', t.description)); const actions = el('div', undefined, 'bio-actions'); actions.append(button('Preview', () => openPreview(t.id, true)), button('My content', () => openPreview(t.id))); info.append(actions); card.append(sample, info);
      if (!current) { const apply = button('Use template', () => applyTemplate(t.id)); apply.classList.add('bio-button', 'primary', 'bio-template-apply'); info.append(apply); }
      $('template-gallery').append(card);
    });
    if (!templates.length) $('template-gallery').append(el('p', 'No templates match those filters.', 'bio-empty-state'));
  }
  document.querySelectorAll('[data-category-chip]').forEach(chip => chip.addEventListener('click', () => {
    templateCategory = chip.dataset.categoryChip;
    document.querySelectorAll('[data-category-chip]').forEach(c => { const active = c === chip; c.classList.toggle('is-active', active); c.setAttribute('aria-pressed', String(active)); });
    templateGallery();
  }));
  $('template-search').addEventListener('input', debounce(templateGallery, 150));
  function showSection(next, push = false) {
    section = ['editor', 'blocks', 'templates'].includes(next) ? next : 'editor';
    document.querySelectorAll('[data-panel]').forEach(panel => { panel.hidden = panel.dataset.panel !== section; });
    document.querySelectorAll('#bio-nav a').forEach(link => { if (link.dataset.section === section) link.setAttribute('aria-current', 'page'); else link.removeAttribute('aria-current'); });
    if (section === 'templates') templateGallery();
    if (push) {
      const targetLink = document.querySelector(`#bio-nav a[data-section="${section}"]`);
      if (targetLink) {
        const href = new URL(targetLink.getAttribute('href'), location.origin);
        if (page?.id) href.searchParams.set('page', page.id);
        history.pushState({ section }, '', href.pathname + href.search);
      }
    }
  }
  document.querySelectorAll('#bio-nav a').forEach(a => a.addEventListener('click', event => { event.preventDefault(); showSection(a.dataset.section, true); }));
  document.querySelectorAll('[data-go]').forEach(b => b.addEventListener('click', () => showSection(b.dataset.go, true)));
  window.addEventListener('popstate', () => showSection(new URLSearchParams(location.search).get('tab') === 'blocks' ? 'blocks' : location.pathname.split('/')[2] || 'editor'));
  document.querySelectorAll('[data-close]').forEach(b => b.addEventListener('click', () => b.closest('dialog').close()));
  $('fullscreen-preview').addEventListener('click', () => openPreview(null, false, 'phone'));
  $('mobile-preview').addEventListener('click', () => openPreview(null, false, 'phone'));
  const deviceButtons = document.querySelectorAll('[data-device]');
  for (const button of deviceButtons) {
    button.addEventListener('click', () => {
      device = Number(button.dataset.device);
      for (const option of deviceButtons) option.setAttribute('aria-pressed', String(option === button));
      resizePreview();
    });
  }
  let lastWidth;
  new ResizeObserver(([entry]) => {
    if (entry.contentRect.width === lastWidth) return;
    lastWidth = entry.contentRect.width;
    resizePreview();
  }).observe($('preview-viewport'));
  window.addEventListener('resize', resizePreview);
  $('open-preview-page').addEventListener('click', async () => { if (!page) { $('claim-panel').scrollIntoView({ behavior: 'smooth', block: 'center' }); $('claim-username').focus(); return notify('Claim your username below first to open a saved preview.'); } const popup = window.open('', '_blank'); if (popup) popup.opener = null; try { await save(); if (popup) popup.location.href = `/bio/preview?page=${encodeURIComponent(page.id)}`; else notify('Allow popups to open the saved preview.'); } catch (error) { popup?.close(); showError(error); } });
  function historyStep(from, to) { if (!from.length) return; to.push(structuredClone(draft)); draft = from.pop(); fillFields(); blockEditor.render(); renderSocials(); changed(); }
  $('undo').addEventListener('click', () => historyStep(undo, redo)); $('redo').addEventListener('click', () => historyStep(redo, undo));
  document.addEventListener('keydown', event => { if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA'].includes(event.target.tagName)) { event.preventDefault(); if (event.shiftKey) historyStep(redo, undo); else historyStep(undo, redo); } });
  $('save').addEventListener('click', () => save().then(() => { updateMeta(); notify('Draft saved.'); }).catch(showError));
  async function executePublish(enableAiSeo) {
    publishing = true; updateMeta();
    try {
      await save();
      page = await api('publish', 'POST', { pageId: page.id, revision: page.revision, enableAiSeo: Boolean(enableAiSeo) });
      pages = pages.map(p => p.id === page.id ? page : p);
      if (page.draft) { draft = structuredClone(page.draft); saved = JSON.stringify(draft); }
      alert();
      notify(enableAiSeo ? 'Published with AI Smart SEO enabled! Your page is ready for Google.' : 'Your page is published. Copy your link and share it.');
    }
    catch (error) { if (error.status === 409) conflict = true; showError(error); }
    finally { publishing = false; updateMeta(); }
  }
  $('publish').addEventListener('click', () => {
    if (!page) {
      $('claim-panel').scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('claim-username').focus();
      return notify('Choose a username below to create your page. You can publish it after that.');
    }
    const dialog = $('publish-seo-dialog');
    if (dialog && typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      executePublish(true);
    }
  });
  $('confirm-publish-bio')?.addEventListener('click', () => {
    const enableAiSeo = Boolean($('publish-ai-seo-check')?.checked);
    $('publish-seo-dialog')?.close();
    executePublish(enableAiSeo);
  });
  async function copyUrl() { if (page?.status !== 'published' || !page.publicUrl) return notify('Publish your page first.'); try { await navigator.clipboard.writeText(page.publicUrl); notify('Public link copied.'); } catch { notify(`Copy this URL: ${page.publicUrl}`); } }
  $('copy-url').addEventListener('click', copyUrl);
  $('share').addEventListener('click', () => {
    const ready = page?.status === 'published' && page.publicUrl;
    $('share-status').textContent = ready ? page.publicUrl : 'Publish your page with a configured public domain to enable sharing and QR downloads.';
    $('share-content').hidden = !ready;
    if (ready) {
      const q = `?pageId=${encodeURIComponent(page.id)}`;
      $('share-qr').src = `/bio/api/qr${q}&format=png`;
      const pngLink = $('share-qr-png'), svgLink = $('share-qr-svg');
      if (pngLink) pngLink.href = `/bio/api/qr${q}&format=png`;
      if (svgLink) svgLink.href = `/bio/api/qr${q}&format=svg`;
    }
    $('share-dialog').showModal();
  });
  $('native-share').addEventListener('click', async () => { if (!page?.publicUrl) return; if (navigator.share) { try { await navigator.share({ title: draft.profile.name, url: page.publicUrl }); } catch (e) { if (e.name !== 'AbortError') notify('Sharing failed. Use Copy link.'); } } else copyUrl(); });
  let checkTimer, checkCounter = 0;
  $('claim-username').addEventListener('input', () => { clearTimeout(checkTimer); const count = ++checkCounter, value = $('claim-username').value.trim(); $('username-feedback').textContent = 'Checking availability…'; checkTimer = setTimeout(async () => { try { const response = await fetch(`/bio/api/username/${encodeURIComponent(value || '_')}`, { headers: { Accept: 'application/json' } }); const data = await response.json(); if (count === checkCounter) $('username-feedback').textContent = data.available ? 'Available. Make it yours.' : data.reason || data.error?.message || 'Could not check availability.'; } catch { if (count === checkCounter) $('username-feedback').textContent = 'Check unavailable. You can still try claiming this username.'; } }, 400); });
  $('claim-form').addEventListener('submit', async event => {
    event.preventDefault();
    const b = event.submitter; b.disabled = true;
    try {
      page = await api('page', 'POST', { username: $('claim-username').value, content: draft });
      pages = [...pages, page];
      draft = structuredClone(page.draft);
      saved = JSON.stringify(draft);
      history.replaceState({ section }, '', `/bio?page=${encodeURIComponent(page.id)}`);
      fillFields(); renderSocials(); blockEditor.render(); updateMeta(); preview(); alert();
      notify(`@${page.username} created with all your links & template!`);
    } catch (error) { showError(error); } finally { b.disabled = false; }
  });
  function picker() {
    const search = $('block-search').value.toLowerCase(); $('block-options').replaceChildren();
    for (const group of ['Essential', 'Creator', 'Advanced']) { const section = el('section', undefined, 'bio-block-group'), grid = el('div', undefined, 'bio-block-options-grid'); section.append(el('h3', group)); Object.entries(registry.blocks).filter(([, value]) => value.group === group && value.label.toLowerCase().includes(search)).forEach(([key, value]) => grid.append(button(value.label, () => { $('block-picker').close(); blockEditor.add(key); }))); if (grid.children.length) { section.append(grid); $('block-options').append(section); } }
    if (!$('block-options').children.length) $('block-options').append(el('p', 'No matching blocks. Try a different search.'));
  }
  function openPicker() { $('block-search').value = ''; picker(); $('block-picker').showModal(); $('block-search').focus(); }
  $('add-block').addEventListener('click', openPicker); $('first-block').addEventListener('click', openPicker); $('block-search').addEventListener('input', debounce(picker, 150));
  window.addEventListener('beforeunload', event => { if (dirty() || !$('upload-progress').hidden) { event.preventDefault(); event.returnValue = ''; } });
  window.addEventListener('online', () => { if (dirty() && !conflict) save().catch(showError); });
  window.addEventListener('offline', updateMeta);
  if (page && dirty()) timer = setTimeout(() => save().catch(showError), 100);
  fillFields(); renderSocials(); blockEditor.render(); updateMeta(); preview(); showSection(new URLSearchParams(location.search).get('tab') === 'blocks' ? 'blocks' : document.body.dataset.section);
})();
