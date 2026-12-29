(function () {
  const root = document.getElementById('creator-pages');
  if (!root) return;
  const api = root.dataset.api;
  const csrf = root.dataset.csrf;
  const list = document.getElementById('library-list');
  const status = document.getElementById('library-status');
  const search = document.getElementById('library-search');
  const retry = document.getElementById('library-retry');
  const loadingShape = list.querySelector('.workspace-skeleton')?.cloneNode(true);
  let items = [];
  let filter = 'all';
  const formatSize = bytes => bytes < 1024 * 1024 ? `${(bytes / 1024).toFixed(0)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
  const request = async (url, options = {}) => {
    const response = await fetch(url, { credentials: 'same-origin', ...options, headers: { ...(options.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }), 'X-CSRF-Token': csrf, ...(options.headers || {}) } });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error?.message || result.message || 'Something went wrong. Please try again.');
    return result;
  };
  function makeElement(tag, cls, text) { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; }
  function render() {
    const term = search.value.trim().toLowerCase();
    const visible = items.filter(item => (filter === 'all' || item.kind === filter) && (!term || item.name.toLowerCase().includes(term)));
    list.replaceChildren();
    status.hidden = visible.length > 0;
    status.textContent = items.length ? 'No resources match this search.' : 'Your library is ready. Create a page or upload your first file.';
    visible.forEach(item => {
      const row = makeElement('article', 'cp-item');
      row.append(makeElement('span', 'cp-item-icon', item.kind === 'pages' ? '▤' : '↧'));
      const info = makeElement('div', 'cp-item-info');
      info.append(makeElement('strong', '', item.name));
      const detail = item.kind === 'pages' ? `${item.status === 'published' ? 'Published' : 'Draft'} · Updated ${new Date(item.updatedAt).toLocaleDateString()}` : `${formatSize(item.size)} · ${item.visibility === 'public' ? 'Public link' : 'Private'}`;
      info.append(makeElement('span', 'cp-muted', detail));
      if (item.description) info.append(makeElement('p', 'cp-muted cp-description', item.description)); row.append(info);
      if (item.kind === 'pages') {
        const edit = makeElement('a', 'cp-row-link', 'Edit page'); edit.href = `${api}/pages/${encodeURIComponent(item.id)}/edit`; row.append(edit);
        if (item.status === 'published') { const open = makeElement('a', 'cp-row-link', 'Open ↗'); open.href = `/resources/${encodeURIComponent(item.slug)}`; open.target = '_blank'; open.rel = 'noopener'; row.append(open); }
        const remove = makeElement('button', 'cp-row-link cp-danger-link', 'Delete'); remove.type = 'button'; remove.addEventListener('click', async () => { if (!window.confirm(`Delete “${item.name}”? Its public page will stop working.`)) return; try { await request(`${api}/pages/${encodeURIComponent(item.id)}`, { method: 'DELETE' }); await load(); } catch (error) { status.hidden = false; status.textContent = error.message; } }); row.append(remove);
      } else if (item.kind === 'files') {
        const describe = makeElement('button', 'cp-row-link', 'Description');
        describe.type = 'button';
        describe.addEventListener('click', async () => {
          const text = window.prompt('File description (up to 500 words)', item.description || '');
          if (text === null) return;
          if (text.length > 20000 || (text.match(/\S+/gu)?.length || 0) > 500) {
            status.hidden = false;
            status.textContent = 'Use 500 words or fewer (20,000 characters maximum).';
            return;
          }
          try {
            await request(`${api}/files/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: JSON.stringify({ description: text }) });
            await load();
          } catch (error) { status.hidden = false; status.textContent = error.message; }
        });
        row.append(describe);
        const download = makeElement('a', 'cp-row-link', 'Download'); download.href = `${api}/files/${encodeURIComponent(item.id)}/download`; download.setAttribute('download', ''); row.append(download);
        const rename = makeElement('button', 'cp-row-link', 'Rename'); rename.type = 'button'; rename.addEventListener('click', async () => { const name = window.prompt('New file name', item.name); if (!name || name === item.name) return; try { await request(`${api}/files/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: JSON.stringify({ originalName: name }) }); await load(); } catch (error) { status.hidden = false; status.textContent = error.message; } }); row.append(rename);
        const action = makeElement('button', 'cp-row-link', item.visibility === 'public' ? 'Copy link' : 'Share file'); action.type = 'button';
        action.addEventListener('click', async () => {
          try {
            if (item.visibility !== 'public') await request(`${api}/files/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: JSON.stringify({ visibility: 'public' }) });
            await navigator.clipboard.writeText(`${location.origin}/resources/files/${item.shareToken}`); action.textContent = 'Copied';
          } catch (error) { action.textContent = error.message; }
        }); row.append(action);
        const remove = makeElement('button', 'cp-row-link cp-danger-link', 'Delete'); remove.type = 'button'; remove.addEventListener('click', async () => { if (!window.confirm(`Delete “${item.name}”? Any published page using this link will lose access.`)) return; try { await request(`${api}/files/${encodeURIComponent(item.id)}`, { method: 'DELETE' }); await load(); } catch (error) { status.hidden = false; status.textContent = error.message; } }); row.append(remove);
      } else {
        const open = makeElement('a', 'cp-row-link', 'Open ↗'); open.href = item.url; open.target = '_blank'; open.rel = 'noopener noreferrer'; row.append(open);
        const remove = makeElement('button', 'cp-row-link cp-danger-link', 'Delete'); remove.type = 'button'; remove.addEventListener('click', async () => { if (!window.confirm(`Delete “${item.name}”?`)) return; try { await request(`/services/file-upload/delete/${encodeURIComponent(item.filename)}`, { method: 'DELETE' }); await load(); } catch (error) { status.hidden = false; status.textContent = error.message; } }); row.append(remove);
      }
      list.append(row);
    });
  }
  async function load() {
    list.setAttribute('aria-busy', 'true');
    if (!items.length && loadingShape && !list.querySelector('.workspace-skeleton')) list.replaceChildren(loadingShape.cloneNode(true));
    retry.hidden = true;
    status.classList.remove('cp-error');
    try {
      const data = await request(`${api}/pages`, { headers: {} });
      items = [...data.pages.map(page => ({ id: page._id, kind: 'pages', name: page.title, description: page.description, status: page.status, updatedAt: page.updatedAt, slug: page.slug })), ...data.files.map(file => ({ id: file._id, kind: 'files', name: file.originalName, description: file.description, size: file.size, visibility: file.visibility, shareToken: file.shareToken, updatedAt: file.updatedAt })), ...data.legacyFiles.map(file => ({ id: file._id, kind: 'legacy', filename: file.filename, name: file.filename, url: file.url, size: file.size, updatedAt: file.createdAt }))];
      document.getElementById('storage-summary').textContent = `Your library · ${data.pages.length} ${data.pages.length === 1 ? 'page' : 'pages'} · ${data.files.length + data.legacyFiles.length} ${data.files.length + data.legacyFiles.length === 1 ? 'file' : 'files'} · ${formatSize(data.storage.used)} of ${formatSize(data.storage.quota)} managed in Creator Pages storage`;
      render();
    } catch (error) {
      list.querySelector('.workspace-skeleton')?.remove();
      status.hidden = false;
      status.textContent = error.message;
      status.classList.add('cp-error');
      retry.hidden = false;
    } finally { list.setAttribute('aria-busy', 'false'); }
  }
  retry.addEventListener('click', load);
  document.getElementById('create-page').addEventListener('click', async () => {
    const button = document.getElementById('create-page'); button.disabled = true;
    try { const result = await request(`${api}/pages`, { method: 'POST', body: JSON.stringify({ title: 'Untitled resource' }) }); location.href = `${api}/pages/${result.page._id}/edit`; }
    catch (error) { status.hidden = false; status.textContent = error.message; button.disabled = false; }
  });
  const fileInput = document.getElementById('workspace-file');
  function sendFile(file, progress) {
    return new Promise((resolve, reject) => {
      const form = new FormData(); form.append('file', file); const xhr = new XMLHttpRequest();
      xhr.upload.onprogress = event => { if (event.lengthComputable) progress(Math.round(event.loaded / event.total * 100)); };
      xhr.onerror = () => reject(new Error('Upload connection failed. Check your connection and try again.'));
      xhr.onload = () => { let result = {}; try { result = JSON.parse(xhr.responseText); } catch {} if (xhr.status >= 200 && xhr.status < 300) resolve(result); else reject(new Error(result.error?.message || result.message || 'Upload failed.')); };
      xhr.open('POST', `${api}/files/upload`); xhr.setRequestHeader('X-CSRF-Token', csrf); xhr.send(form);
    });
  }
  fileInput.addEventListener('change', async () => {
    const files = Array.from(fileInput.files || []); if (!files.length) return;
    status.hidden = false;
    try {
      for (let index = 0; index < files.length; index += 1) {
        const file = files[index]; status.textContent = `Uploading ${index + 1} of ${files.length} · ${file.name} · 0%`;
        await sendFile(file, percent => { status.textContent = `Uploading ${index + 1} of ${files.length} · ${file.name} · ${percent}%`; });
      }
      status.textContent = `${files.length} ${files.length === 1 ? 'file' : 'files'} uploaded.`; await load();
    } catch (error) { status.textContent = error.message; await load(); }
    fileInput.value = '';
  });
  document.getElementById('create-with-ai').addEventListener('click', () => document.getElementById('ai-dialog').showModal());
  document.getElementById('generate-draft').addEventListener('click', async event => {
    const button = event.currentTarget; const aiStatus = document.getElementById('ai-status');
    if (!document.getElementById('ai-brief').value.trim()) { aiStatus.textContent = 'Add a short brief first.'; return; }
    button.disabled = true; aiStatus.textContent = 'Creating your first draft…';
    try { const result = await request(`${api}/ai/draft`, { method: 'POST', body: JSON.stringify({ prompt: document.getElementById('ai-brief').value, language: document.getElementById('ai-language').value }) }); location.href = `${api}/pages/${result.page._id}/edit`; }
    catch (error) { aiStatus.textContent = error.message; button.disabled = false; }
  });
  search.addEventListener('input', render);
  document.querySelectorAll('.cp-tabs button').forEach(button => button.addEventListener('click', () => { filter = button.dataset.filter; document.querySelectorAll('.cp-tabs button').forEach(tab => { const active = tab === button; tab.classList.toggle('is-active', active); tab.setAttribute('aria-selected', String(active)); }); render(); }));
  load();
})();
