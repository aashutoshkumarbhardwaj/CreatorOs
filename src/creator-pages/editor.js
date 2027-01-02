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
import { createRecovery, pageRequest } from './recovery';
import { draftData, mergeDrafts, sameDraft } from './draft-sync';
import { normalizeDocument } from './document';
import { MAX_PAGE_SOCIALS, profileLinks } from './limits';

// The site blocks frames. Show the same playable destination as the public page.
const Video = Youtube.extend({
  renderHTML({ node }) {
    const id = node.attrs.src.match(/(?:v=|embed\/|youtu\.be\/)([\w-]{11})/)?.[1];
    return ['div', { 'data-youtube-video': '' }, ['a', { href: 'https://www.youtube.com/watch?v=' + id, target: '_blank', rel: 'noopener noreferrer' }, '▶ Watch on YouTube ↗']];
  },
});
const root = document.getElementById('creator-editor');
if (root) {
  (async () => {
  const api = root.dataset.api;
  const csrf = root.dataset.csrf;
  const page = JSON.parse(document.getElementById('initial-page').textContent);
  const editorNode = document.getElementById('document-editor');
  const saveState = document.getElementById('save-state');
  const title = document.getElementById('page-title');
  const description = document.getElementById('page-description');
  const recovery = await createRecovery(page.ownerId, page._id);
  let backup = recovery.load();
  const recoveryPanel = document.getElementById('draft-recovery');
  const recoveryMessage = document.getElementById('recovery-message');
  const retry = document.getElementById('retry-save');
  const restore = document.getElementById('restore-local');
  const review = document.getElementById('review-saved');
  let resolving=false;
  function resolutionBusy(value) {
    resolving=value;
    for (const button of [restore,review,document.getElementById('keep-cloud')]) button.disabled=value;
  }
  let blocked = Boolean(backup && (backup.external || backup.baseVersion !== page.draftVersion));
  let dirty = false;
  let localAvailable = true;
  function restoreFields(data) {
    Object.assign(page, { content: data.content, templateId: data.templateId, linksLayout: data.linksLayout,
      useSavedProfiles: data.useSavedProfiles, socialOptions: data.socialOptions, selectedSocials: data.creator.socials });
    title.value = data.title; description.value = data.description;
    for (const [field, key] of Object.entries({ name: 'name', username: 'username', avatar: 'avatarUrl', website: 'website', description: 'description' })) {
      document.getElementById('creator-' + field).value = data.creator[key] || '';
    }
    document.getElementById('reader-font').value = data.typography || 'theme';
    document.getElementById('reader-links-layout').value = data.linksLayout || 'vertical';
  }
  if (backup && !blocked) restoreFields(backup.payload);
  function recoveryStatus(message) {
    recoveryPanel.hidden = false;
    recoveryMessage.textContent = message;
    restore.hidden = !blocked || !backup;
    review.hidden = !blocked;
    document.getElementById('keep-cloud').hidden = !blocked;
    retry.hidden = blocked;
  }
  if (blocked) {
    recoveryStatus('A recovery copy differs from this saved draft. Review the cloud version shown here before restoring local edits.');
    saveState.textContent = 'Review recovered draft';
    saveState.classList.add('cp-save-error');
  }
  restore.onclick = async () => {
    if (!backup || resolving) return;
    resolutionBusy(true);
    try {
      const latest=validLatest((await pageRequest(`${api}/pages/${encodeURIComponent(page._id)}/draft`,{method:'GET'})).page);
      const remote=comparable(latest);
      const origin=conflictOrigin || {base:comparable(backup.basePayload || baseDraft),local:comparable(backup.payload)};
      const resolved=mergeDrafts(origin.base,origin.local,remote).merged;
      page.draftVersion=latest.draftVersion;baseDraft=remote;
      applyDraft(resolved);
      backup=null;conflictOrigin=null;blocked=false;uncertainSave=null;
      unlockDraft();scheduleSave();
      recoveryStatus('Restored your local changes and kept independent cloud changes. Saving to the cloud…');
    } catch(error) { recoveryStatus(error.message+' Your recovery copy is retained. Retry or download it.'); }
    finally {resolutionBusy(false);}
  };
  review.onclick = () => reviewCloud(false);
  document.getElementById('keep-cloud').onclick = () => reviewCloud(true);
  document.getElementById('download-draft').onclick = () => {
    const data = blocked && backup ? backup.payload : payload();
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'creator-page-recovery.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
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
  const comparable = source => {
    const data=draftData(source);
    try { data.content=normalizeDocument(data.content,Number.MAX_SAFE_INTEGER); } catch { /* Oversized legacy drafts stay editable. */ }
    return data;
  };
  let baseDraft=comparable(page.baseDraft);
  let uncertainSave=null;
  let conflictOrigin=null;
  function payload() {
    return { title: title.value, description: description.value, templateId: page.templateId,
      typography: document.getElementById('reader-font').value,
      linksLayout: document.getElementById('reader-links-layout')?.value || 'vertical',
      useSavedProfiles: page.useSavedProfiles, socialOptions: page.socialOptions, content: editor.getJSON(), creator: profile() };
  }
  function render() { update(payload(), editor); }
  let revision = 0;
  let rendered;
  function applyDraft(data) {
    const contentChanged=!sameDraft(comparable(payload()).content,comparable(data).content);
    restoreFields(data);
    if (contentChanged) editor.commands.setContent(data.content,{emitUpdate:false});
    update.restore();
    render();
  }
  function validLatest(latest) {
    if (!latest || String(latest._id)!==String(page._id) || !Number.isSafeInteger(latest.draftVersion) || latest.draftVersion<page.draftVersion) throw Error('Could not verify the latest saved draft. Your edits are retained.');
    return latest;
  }
  async function reviewCloud(keepCloud) {
    if (resolving) return;
    resolutionBusy(true);
    try {
      const latest=validLatest((await pageRequest(`${api}/pages/${encodeURIComponent(page._id)}/draft`,{method:'GET'})).page);
      const remote=comparable(latest);
      if (!keepCloud) {
        if (!conflictOrigin) conflictOrigin={base:comparable(backup?.basePayload || baseDraft),local:comparable(backup?.payload || payload())};
        backup={payload:mergeDrafts(conflictOrigin.base,conflictOrigin.local,remote).merged,baseVersion:latest.draftVersion,basePayload:remote};
      }
      page.draftVersion=latest.draftVersion;baseDraft=remote;uncertainSave=null;
      applyDraft(baseDraft);
      if (keepCloud) {
        recovery.dismiss();recovery.clear();backup=null;conflictOrigin=null;blocked=false;dirty=false;unlockDraft();recoveryPanel.hidden=true;saveState.textContent='Saved as draft';saveState.classList.remove('cp-save-error');
      } else recoveryStatus('Showing the latest cloud draft. Your local edits are kept separately. Restore them or keep the cloud draft.');
    } catch(error) { recoveryStatus(error.message+' Keep this tab open or download your recovery copy.'); }
    finally {resolutionBusy(false);}
  }
  function save() {
    saveQueue = saveQueue.then(async () => {
      if (blocked) return false;
      let current=revision;
      let attempted;
      saveState.textContent = 'Saving…'; saveState.classList.remove('cp-save-error');
      try {
        let result;
        for (let attempt=0;attempt<2;attempt++) {
          current=revision;
          const data=comparable(payload());
          if (profileLinks(data.creator).length>Math.max(MAX_PAGE_SOCIALS,profileLinks(baseDraft.creator).length)) throw Error('Choose up to six social or website icons before saving. Your edits are retained.');
          attempted={data,version:page.draftVersion};
          try {
            result=await pageRequest(`${api}/pages/${encodeURIComponent(page._id)}`,{method:'PATCH',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},body:JSON.stringify({...data,draftVersion:page.draftVersion})});
            break;
          } catch(error) {
            if (error.status!==409 || !error.page || attempt) throw error;
            const latest=validLatest(error.page),remote=comparable(latest);
            const committed=uncertainSave && latest.draftVersion===uncertainSave.version+1 && sameDraft(remote,uncertainSave.data);
            const origin={base:committed?uncertainSave.data:baseDraft,local:comparable(payload())};
            const combined=mergeDrafts(origin.base,origin.local,remote);
            if (combined.conflicts.length) {error.conflictOrigin=origin;throw error;}
            page.draftVersion=latest.draftVersion;baseDraft=remote;uncertainSave=null;
            if (combined.changed) {applyDraft(combined.merged);revision++;}
            localAvailable=recovery.save(payload(),page.draftVersion,baseDraft);
            if (localAvailable) recovery.retireSource();
            if (sameDraft(comparable(payload()),remote)) {current=revision;result={page:latest};break;}
          }
        }
        if (!Number.isSafeInteger(result.page?.draftVersion)) throw new Error('Storage did not confirm saving. Retry before leaving.');
        page.draftVersion = result.page.draftVersion;
        baseDraft=comparable(result.page);uncertainSave=null;
        if (revision === current) {
          dirty = false;
          recovery.retireSource();
          recovery.clear();
          recoveryPanel.hidden = true;
          saveState.textContent = result.page.profileSyncWarning || 'Saved as draft';
        } else {
          localAvailable = recovery.save(payload(), page.draftVersion, baseDraft);
          if (localAvailable) recovery.retireSource();
          saveState.textContent = 'New edits waiting to save';
        }
        return current === revision;
      } catch (error) {
        if (attempted && (!error.status || error.status>=500)) uncertainSave=attempted;
        saveState.textContent = error.message; saveState.classList.add('cp-save-error');
        if (error.status === 409) { backup = null; conflictOrigin=error.conflictOrigin || {base:baseDraft,local:comparable(payload())}; blocked = true; lockDraft(); }
        recoveryStatus(blocked ? 'Another save changed the same draft fields. Your edits are retained. Review both versions here before continuing.' :
          localAvailable ? 'Edits are backed up on this device for 7 days. They are not saved to the cloud yet.' : 'Device backup is unavailable. Keep this tab open or download your edits.');
        return false;
      }
    });
    return saveQueue;
  }
  function scheduleSave() {
    if (blocked) return;
    revision++;
    dirty = true;
    // A conflict never replaces the older recovery copy with the cloud fields.
    if (!blocked) localAvailable = recovery.save(payload(), page.draftVersion, baseDraft);
    if (localAvailable) recovery.retireSource();
    cancelAnimationFrame(rendered);
    rendered = requestAnimationFrame(render);
    clearTimeout(saveTimer);
    saveState.classList.remove('cp-save-error');
    saveState.textContent = 'Unsaved changes';
    if (!localAvailable) recoveryStatus('Device backup is unavailable. Keep this tab open or download your edits.');
    if (!blocked) saveTimer = setTimeout(save, 800);
  }
  retry.onclick = () => { clearTimeout(saveTimer); save(); };
  window.addEventListener('beforeunload', event => {
    if (!dirty) return;
    if (!blocked) recovery.save(payload(), page.draftVersion, baseDraft);
    event.preventDefault(); event.returnValue = '';
  });
  window.addEventListener('pagehide', () => { if (dirty && !blocked) recovery.save(payload(), page.draftVersion, baseDraft); });
  [title, description, ...root.querySelectorAll('.profile-fields input, .profile-fields textarea')].forEach(input => input.addEventListener('input', scheduleSave));
  root.querySelectorAll('[data-close]').forEach(button => button.onclick = () => button.closest('dialog').close());
  setupFormatting(editor);
  setupAgent(editor, page, csrf);
  function lockDraft() {
    editor.setEditable(false);
    root.querySelectorAll('.writing input,.writing textarea,.writing button,.writing select,#open-templates,[data-step]').forEach(field => { field.disabled = true; });
  }
  function unlockDraft() {
    editor.setEditable(true,false);
    root.querySelectorAll('.writing input,.writing textarea,.writing button,.writing select,#open-templates,[data-step]').forEach(field=>{field.disabled=false;});
  }
  if (blocked) lockDraft();
  render();
  if (backup && !blocked) {
    scheduleSave();
    recoveryStatus('Recovered unsaved edits from this device. Saving them to the cloud…');
  }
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
      const result = await pageRequest(`${api}/pages/${encodeURIComponent(page._id)}/publish`, { method: 'POST',
        headers: { 'X-CSRF-Token': csrf, 'Content-Type': 'application/json' },
        body: JSON.stringify({ draftVersion: page.draftVersion, enableAiSeo }) });
      if (!result?.url) throw new Error('Storage did not confirm publishing. Retry after checking the saved draft.');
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
  if (!backup && !blocked) saveState.textContent = 'Saved as draft';
  root.inert = false;
  root.setAttribute('aria-busy', 'false');
  root.dataset.editorReady = '1';
  })().catch(() => {
    document.getElementById('save-state').textContent = 'Editor could not start. Reload to recover your saved draft.';
    root.inert = false;
    root.setAttribute('aria-busy', 'false');
    root.querySelectorAll('input,textarea,select,button').forEach(field => { field.disabled = true; });
  });
}
