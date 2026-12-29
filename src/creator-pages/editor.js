import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { TableKit } from '@tiptap/extension-table';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Youtube from '@tiptap/extension-youtube';

import { setupFormatting, Highlight } from './format';
import { setupPreview, profile } from './preview';
import { setupAgent } from './agent';

// The site blocks frames. Show the same playable destination as the public page.
const Video = Youtube.extend({
  renderHTML({ node }) {
    const id = node.attrs.src.match(/(?:v=|embed\/|youtu\.be\/)([\w-]{11})/)?.[1];
    return ['div', { 'data-youtube-video': '' }, ['a', { href: 'https://www.youtube.com/watch?v=' + id, target: '_blank', rel: 'noopener noreferrer' }, '▶ Watch on YouTube ↗']];
  },
});
const root = document.getElementById('creator-editor');
if (root) {
  const api = root.dataset.api;
  const csrf = root.dataset.csrf;
  const page = JSON.parse(document.getElementById('initial-page').textContent);
  const editorNode = document.getElementById('document-editor');
  const saveState = document.getElementById('save-state');
  const title = document.getElementById('page-title');
  const description = document.getElementById('page-description');
  let saveTimer;
  let saveQueue = Promise.resolve(true);
  const editor = new Editor({
    element: editorNode,
    extensions: [StarterKit.configure({ link: false }), Highlight, Link.configure({
      openOnClick: false, defaultProtocol: 'https', autolink: true, linkOnPaste: true,
      isAllowedUri: href => /^https?:\/\//i.test(href) && href.length <= 1000,
    }), Image, TableKit.configure({ table: { resizable: true } }), TaskList, TaskItem.configure({ nested: true }), Video],
    content: page.content || { type: 'doc', content: [{ type: 'paragraph' }] },
    editorProps: { attributes: { class: 'tiptap-content', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Resource page content', spellcheck: 'true' } },
    onUpdate: () => scheduleSave(),
  });
  const update = setupPreview(page, scheduleSave);
  function payload() {
    return { title: title.value, description: description.value, templateId: page.templateId,
      typography: document.getElementById('reader-font').value,
      linksLayout: document.getElementById('reader-links-layout')?.value || 'vertical',
      useSavedProfiles: page.useSavedProfiles, socialOptions: page.socialOptions, content: editor.getJSON(), creator: profile() };
  }
  function render() { update(payload(), editor); }
  let revision = 0;
  let rendered;
  function save() {
    saveQueue = saveQueue.then(async () => {
      const current = revision;
      saveState.textContent = 'Saving…'; saveState.classList.remove('cp-save-error');
      try {
        const response = await fetch(`${api}/pages/${encodeURIComponent(page._id)}`, { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ ...payload(), draftVersion: page.draftVersion }) });
        const result = await response.json().catch(() => null);
        if (!response.ok || !result?.page) {
          if (response.status === 413) throw new Error('Page too large. Shorten the draft or remove large embedded content.');
          throw new Error(result?.error?.message || 'Could not save. Check your connection and sign-in, then retry.');
        }
        page.draftVersion = result.page.draftVersion;
        if (revision === current) saveState.textContent = result.page.profileSyncWarning || 'Saved as draft';
        return current === revision;
      } catch (error) { saveState.textContent = error.message; saveState.classList.add('cp-save-error'); return false; }
    });
    return saveQueue;
  }
  function scheduleSave() {
    revision++;
    cancelAnimationFrame(rendered);
    rendered = requestAnimationFrame(render);
    clearTimeout(saveTimer);
    saveState.classList.remove('cp-save-error');
    saveState.textContent = 'Unsaved changes';
    saveTimer = setTimeout(save, 800);
  }
  [title, description, ...root.querySelectorAll('.profile-fields input, .profile-fields textarea')].forEach(input => input.addEventListener('input', scheduleSave));
  root.querySelectorAll('[data-close]').forEach(button => button.onclick = () => button.closest('dialog').close());
  setupFormatting(editor);
  setupAgent(editor, page, csrf);
  render();
  async function publishCurrentDraft(enableAiSeo = false) {
    const button = document.getElementById('publish-page');
    if (button.disabled) return;
    button.disabled = true;
    const requested = revision;
    clearTimeout(saveTimer);
    try {
      const saved = await save();
      if (!saved) return;
      if (requested !== revision) {
        saveState.textContent = 'Draft edited during save. Review and publish again.';
        return;
      }
      const response = await fetch(`${api}/pages/${encodeURIComponent(page._id)}/publish`, { method: 'POST', credentials: 'same-origin',
        headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftVersion: page.draftVersion, enableAiSeo }) });
      const result = await response.json().catch(() => null);
      if (!response.ok || !result?.url) throw new Error(result?.error?.message || 'Could not publish. Check your connection and sign-in, then retry.');
      const url = new URL(result.url, location.origin).href;
      const link = document.getElementById('published-link');
      const anchor = document.createElement('a');
      anchor.href = url;
      anchor.textContent = url;
      anchor.target = '_blank';
      anchor.rel = 'noopener';
      link.replaceChildren(anchor);
      link.hidden = false;
      const publishedLabel = result.seoApplied ? 'Published with AI Smart SEO' : 'Published';
      if (requested === revision) saveState.textContent = publishedLabel;
      try { await navigator.clipboard.writeText(url); if (requested === revision) saveState.textContent = publishedLabel + ' · link copied'; } catch { /* The public link stays visible. */ }
    } catch (error) {
      saveState.textContent = error.message;
      saveState.classList.add('cp-save-error');
    } finally {
      button.disabled = false;
    }
  }
  // The confirmation UI must use the same queue and revision checks as the
  // original publish action; never publish behind an outstanding autosave.
  root.addEventListener('creatoros:publish-page', event => publishCurrentDraft(event.detail?.enableAiSeo === true));
  root.dataset.publisherReady = '1';
  document.getElementById('publish-page').addEventListener('click', () => publishCurrentDraft());
  document.getElementById('pick-files').onclick = () => document.getElementById('editor-file').click();
  document.getElementById('editor-file').addEventListener('change', async event => {
    const files = Array.from(event.target.files || []); if (!files.length) return;
    const uploadOne = file => new Promise((resolve, reject) => { const form = new FormData(); form.append('file', file); const xhr = new XMLHttpRequest(); xhr.upload.onprogress = uploadEvent => { if (uploadEvent.lengthComputable) saveState.textContent = `Uploading ${file.name} · ${Math.round(uploadEvent.loaded / uploadEvent.total * 100)}%`; }; xhr.onerror = () => reject(new Error('Upload connection failed.')); xhr.onload = () => { let data = {}; try { data = JSON.parse(xhr.responseText); } catch {} if (xhr.status >= 200 && xhr.status < 300) resolve(data); else reject(new Error(data.error?.message || data.message || 'Upload failed.')); }; xhr.open('POST', `${api}/files/upload`); xhr.setRequestHeader('X-CSRF-Token', csrf); xhr.send(form); });
    try {
      for (let index = 0; index < files.length; index += 1) {
        saveState.textContent = `Uploading ${index + 1} of ${files.length} · ${files[index].name}`;
        const result = await uploadOne(files[index]);
        const row = document.createElement('div'); row.className = 'cp-attached-file'; const name = document.createElement('span'); name.textContent = `${result.file.originalName} · ${Math.ceil(result.file.size / 1024)} KB`;
        const share = document.createElement('button'); share.type = 'button'; share.className = 'cp-row-link'; share.textContent = 'Share & add link';
        share.addEventListener('click', async () => { const shared = await fetch(`${api}/files/${result.file._id}`, { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ visibility: 'public' }) }).then(r => r.json()); if (!shared.success) { saveState.textContent = shared.error?.message || 'Could not share file.'; return; } const url = `${location.origin}/resources/files/${shared.file.shareToken}`; if (result.file.mimetype.startsWith('image/')) editor.chain().focus().setImage({ src: '/resources/files/' + shared.file.shareToken, alt: result.file.originalName }).run(); else editor.chain().focus().insertContent({ type: 'paragraph', content: [{ type: 'text', text: result.file.originalName, marks: [{ type: 'link', attrs: { href: url } }] }] }).run(); share.textContent = 'Added to page'; });
        row.append(name, share); document.getElementById('attached-files-list').append(row);
      }
      saveState.textContent = `${files.length} ${files.length === 1 ? 'file uploaded' : 'files uploaded'} · private until shared`;
    } catch (error) { saveState.textContent = error.message; saveState.classList.add('cp-save-error'); }
    event.target.value = '';
  });
}
