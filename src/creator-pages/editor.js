import { Editor } from '@tiptap/core';
import StarterKit from '@tiptap/starter-kit';
import Image from '@tiptap/extension-image';
import Link from '@tiptap/extension-link';
import { TableKit } from '@tiptap/extension-table';
import TaskList from '@tiptap/extension-task-list';
import TaskItem from '@tiptap/extension-task-item';
import Youtube from '@tiptap/extension-youtube';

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
    extensions: [StarterKit.configure({ link: false }), Link.configure({ openOnClick: false }), Image, TableKit.configure({ table: { resizable: true } }), TaskList, TaskItem.configure({ nested: true }), Youtube.configure({ modestBranding: true })],
    content: page.content || { type: 'doc', content: [{ type: 'paragraph' }] },
    editorProps: { attributes: { class: 'tiptap-content', role: 'textbox', 'aria-multiline': 'true', 'aria-label': 'Resource page content', spellcheck: 'true' } },
    onUpdate: () => scheduleSave(),
  });
  function payload() {
    return { title: title.value, description: description.value, content: editor.getJSON(), creator: { name: document.getElementById('creator-name').value, username: document.getElementById('creator-username').value, description: document.getElementById('creator-description').value, avatarUrl: document.getElementById('creator-avatar').value, website: document.getElementById('creator-website').value } };
  }
  function save() {
    saveQueue = saveQueue.then(async () => {
      saveState.textContent = 'Saving…'; saveState.classList.remove('cp-save-error');
      try {
        const response = await fetch(`${api}/pages/${encodeURIComponent(page._id)}`, { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify(payload()) });
        const result = await response.json(); if (!response.ok) throw new Error(result.error?.message || 'Could not save this draft.');
        saveState.textContent = 'Saved as draft'; return true;
      } catch (error) { saveState.textContent = error.message; saveState.classList.add('cp-save-error'); return false; }
    });
    return saveQueue;
  }
  function scheduleSave() { clearTimeout(saveTimer); saveState.textContent = 'Unsaved changes'; saveTimer = setTimeout(save, 800); }
  [title, description, ...document.querySelectorAll('.cp-creator-fields input')].forEach(input => input.addEventListener('input', scheduleSave));
  document.querySelectorAll('[data-command]').forEach(button => button.addEventListener('click', () => {
    const command = button.dataset.command;
    if (command === 'bold') editor.chain().focus().toggleBold().run();
    if (command === 'italic') editor.chain().focus().toggleItalic().run();
    if (command === 'heading') editor.chain().focus().toggleHeading({ level: Number(button.dataset.level) }).run();
    if (command === 'bulletList') editor.chain().focus().toggleBulletList().run();
    if (command === 'orderedList') editor.chain().focus().toggleOrderedList().run();
    if (command === 'blockquote') editor.chain().focus().toggleBlockquote().run();
    if (command === 'taskList') editor.chain().focus().toggleTaskList().run();
    if (command === 'table') editor.chain().focus().insertTable({ rows: 2, cols: 2, withHeaderRow: true }).run();
    if (command === 'link') { const href = window.prompt('Paste a resource link (https://…)'); if (href) editor.chain().focus().extendMarkRange('link').setLink({ href }).run(); }
    if (command === 'image') { const src = window.prompt('Paste an image URL or a shared CreatorOS image link'); if (src) editor.chain().focus().setImage({ src, alt: 'Resource image' }).run(); }
    if (command === 'youtube') { const src = window.prompt('Paste a YouTube video URL'); if (src) editor.chain().focus().setYoutubeVideo({ src }).run(); }
  }));
  document.getElementById('undo-edit').addEventListener('click', () => editor.chain().focus().undo().run());
  document.getElementById('redo-edit').addEventListener('click', () => editor.chain().focus().redo().run());
  editor.on('update', ({ editor: activeEditor }) => {
    const { $from } = activeEditor.state.selection;
    if ($from.parentOffset !== $from.parent.content.size) return;
    const command = $from.parent.textContent.match(/^\/(heading|h2|h3|bullets|numbered|quote|divider)\s$/i)?.[1]?.toLowerCase();
    if (!command) return;
    const chain = activeEditor.chain().focus().deleteRange({ from: $from.start(), to: $from.end() });
    if (command === 'heading' || command === 'h2') chain.toggleHeading({ level: 2 }).run();
    else if (command === 'h3') chain.toggleHeading({ level: 3 }).run();
    else if (command === 'bullets') chain.toggleBulletList().run();
    else if (command === 'numbered') chain.toggleOrderedList().run();
    else if (command === 'quote') chain.toggleBlockquote().run();
    else if (command === 'divider') chain.setHorizontalRule().run();
  });
  document.getElementById('publish-page').addEventListener('click', async event => {
    const button = event.currentTarget; button.disabled = true; clearTimeout(saveTimer); const saved = await save();
    if (!saved) { button.disabled = false; return; }
    try {
      const response = await fetch(`${api}/pages/${encodeURIComponent(page._id)}/publish`, { method: 'POST', credentials: 'same-origin', headers: { 'X-CSRF-Token': csrf } });
      const result = await response.json(); if (!response.ok) throw new Error(result.error?.message || 'Could not publish this page.');
      const url = `${location.origin}${result.url}`; const link = document.getElementById('published-link'); link.hidden = false; link.replaceChildren(); const anchor = document.createElement('a'); anchor.href = url; anchor.textContent = url; anchor.target = '_blank'; anchor.rel = 'noopener'; link.append(anchor);
      await navigator.clipboard.writeText(url).catch(() => {}); saveState.textContent = 'Published · link copied';
    } catch (error) { saveState.textContent = error.message; saveState.classList.add('cp-save-error'); }
    button.disabled = false;
  });
  const preview = document.getElementById('preview-dialog');
  document.getElementById('preview-page').addEventListener('click', () => {
    const body = document.getElementById('preview-body'); body.replaceChildren();
    const profile = document.createElement('header'); profile.className = 'cp-public-creator';
    const avatarUrl = document.getElementById('creator-avatar').value; const nameValue = document.getElementById('creator-name').value || 'Creator';
    if (/^https:\/\//i.test(avatarUrl)) { const avatar = document.createElement('img'); avatar.className = 'cp-public-avatar'; avatar.src = avatarUrl; avatar.alt = ''; profile.append(avatar); }
    const profileText = document.createElement('div'); profileText.append(Object.assign(document.createElement('strong'), { textContent: nameValue }));
    const username = document.getElementById('creator-username').value; if (username) profileText.append(Object.assign(document.createElement('span'), { textContent: `@${username.replace(/^@/, '')}` }));
    const bio = document.getElementById('creator-description').value; if (bio) profileText.append(Object.assign(document.createElement('span'), { textContent: bio }));
    profile.append(profileText);
    const website = document.getElementById('creator-website').value; if (/^https:\/\//i.test(website)) { const link = document.createElement('a'); link.className = 'cp-button cp-quiet'; link.href = website; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = 'Visit website ↗'; profile.append(link); }
    body.append(profile);
    const h1 = document.createElement('h1'); h1.textContent = title.value || 'Untitled resource'; body.append(h1);
    if (description.value) { const p = document.createElement('p'); p.textContent = description.value; body.append(p); }
    const content = document.createElement('div'); content.className = 'cp-public-content'; content.innerHTML = editor.getHTML(); body.append(content); preview.showModal();
  });
  document.getElementById('close-preview').addEventListener('click', () => preview.close());
  document.getElementById('editor-file').addEventListener('change', async event => {
    const files = Array.from(event.target.files || []); if (!files.length) return;
    const uploadOne = file => new Promise((resolve, reject) => { const form = new FormData(); form.append('file', file); const xhr = new XMLHttpRequest(); xhr.upload.onprogress = uploadEvent => { if (uploadEvent.lengthComputable) saveState.textContent = `Uploading ${file.name} · ${Math.round(uploadEvent.loaded / uploadEvent.total * 100)}%`; }; xhr.onerror = () => reject(new Error('Upload connection failed.')); xhr.onload = () => { let data = {}; try { data = JSON.parse(xhr.responseText); } catch {} if (xhr.status >= 200 && xhr.status < 300) resolve(data); else reject(new Error(data.error?.message || data.message || 'Upload failed.')); }; xhr.open('POST', `${api}/files/upload`); xhr.setRequestHeader('X-CSRF-Token', csrf); xhr.send(form); });
    try {
      for (let index = 0; index < files.length; index += 1) {
        saveState.textContent = `Uploading ${index + 1} of ${files.length} · ${files[index].name}`;
        const result = await uploadOne(files[index]);
        const row = document.createElement('div'); row.className = 'cp-attached-file'; const name = document.createElement('span'); name.textContent = `${result.file.originalName} · ${Math.ceil(result.file.size / 1024)} KB`;
        const share = document.createElement('button'); share.type = 'button'; share.className = 'cp-row-link'; share.textContent = 'Share & add link';
        share.addEventListener('click', async () => { const shared = await fetch(`${api}/files/${result.file._id}`, { method: 'PATCH', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf }, body: JSON.stringify({ visibility: 'public' }) }).then(r => r.json()); if (!shared.success) { saveState.textContent = shared.error?.message || 'Could not share file.'; return; } const url = `${location.origin}/resources/files/${shared.file.shareToken}`; if (result.file.mimetype.startsWith('image/')) editor.chain().focus().setImage({ src: url, alt: result.file.originalName }).run(); else editor.chain().focus().insertContent({ type: 'paragraph', content: [{ type: 'text', text: result.file.originalName, marks: [{ type: 'link', attrs: { href: url } }] }] }).run(); share.textContent = 'Added to page'; });
        row.append(name, share); document.getElementById('attached-files-list').append(row);
      }
      saveState.textContent = `${files.length} ${files.length === 1 ? 'file uploaded' : 'files uploaded'} · private until shared`;
    } catch (error) { saveState.textContent = error.message; saveState.classList.add('cp-save-error'); }
    event.target.value = '';
  });
}
