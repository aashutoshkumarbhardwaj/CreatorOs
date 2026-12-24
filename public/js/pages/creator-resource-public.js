(function () {
  const host = document.getElementById('published-content');
  const marks = (node, parent) => {
    let current = parent;
    (node.marks || []).forEach(mark => {
      const tag = mark.type === 'highlight' ? 'mark' : mark.type === 'underline' ? 'u' : mark.type === 'bold' ? 'strong' : mark.type === 'italic' ? 'em' : mark.type === 'strike' ? 's' : mark.type === 'code' ? 'code' : mark.type === 'link' && /^https?:\/\//i.test(mark.attrs?.href || '') ? 'a' : null;
      if (!tag) return;
      const el = document.createElement(tag); if (tag === 'a') { el.href = mark.attrs.href; el.rel = 'noopener noreferrer'; el.target = '_blank'; } current.append(el); current = el;
    });
    current.append(document.createTextNode(node.text || ''));
  };
  function render(node, parent) {
    if (!node || !node.type) return;
    if (node.type === 'doc') return (node.content || []).forEach(child => render(child, parent));
    if (node.type === 'hardBreak') return parent.append(document.createElement('br'));
    if (node.type === 'image') {
      if (!/^https:\/\//i.test(node.attrs?.src || '') && !/^\/resources\/files\/[A-Za-z0-9_-]{20,80}$/.test(node.attrs?.src || '')) return;
      const image = document.createElement('img'); image.src = node.attrs.src; image.alt = node.attrs.alt || ''; image.loading = 'lazy'; image.decoding = 'async'; parent.append(image); return;
    }
    if (node.type === 'youtube') {
      const id = String(node.attrs?.src || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/i)?.[1];
      if (!id) return;
      // Frames are disabled by the site content security policy.
      const video = document.createElement('a');
      video.href = 'https://www.youtube.com/watch?v=' + id;
      video.textContent = '▶ Watch on YouTube ↗';
      video.target = '_blank';
      video.rel = 'noopener noreferrer';
      parent.append(video);
      return;
    }
    if (node.type === 'taskList') {
      const list = document.createElement('ul'); list.className = 'cp-task-list'; (node.content || []).forEach(child => render(child, list)); parent.append(list); return;
    }
    if (node.type === 'taskItem') {
      const item = document.createElement('li'); item.className = 'cp-task-item'; const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.disabled = true; checkbox.checked = Boolean(node.attrs?.checked); checkbox.setAttribute('aria-label', checkbox.checked ? 'Completed item' : 'Incomplete item'); item.append(checkbox); (node.content || []).forEach(child => render(child, item)); parent.append(item); return;
    }
    const allowed = { codeBlock: 'pre', paragraph: 'p', heading: [null, 'h1', 'h2', 'h3'], bulletList: 'ul', orderedList: 'ol', listItem: 'li', blockquote: 'blockquote', horizontalRule: 'hr', table: 'table', tableRow: 'tr', tableHeader: 'th', tableCell: 'td' };
    if (!Object.hasOwn(allowed, node.type)) return;
    const tag = allowed[node.type];
    const element = document.createElement(Array.isArray(tag) ? (tag[node.attrs?.level] || 'h2') : tag);
    if (node.type === 'horizontalRule') { parent.append(element); return; }
    const contentHost = node.type === 'table' ? document.createElement('tbody') : element;
    (node.content || []).forEach(child => child.type === 'text' ? marks(child, contentHost) : render(child, contentHost));
    if (node.type === 'paragraph' && element.childNodes.length === 1 && element.firstElementChild?.matches('a')) {
      element.className = 'action-paragraph';
      const link = element.firstElementChild;
      link.className = 'page-button';
      const provider = window.BioRegistry.recognizeSocial(link.href);
      link.insertAdjacentHTML('afterbegin', window.BioRegistry.socialGlyph(provider));
    }
    if (node.type === 'table') element.append(contentHost);
    if (node.type === 'table') {
      const wrap = document.createElement('div');
      wrap.className = 'table-scroll';
      wrap.append(element);
      parent.append(wrap);
    } else parent.append(element);
  }
  document.addEventListener('error', event => {
    if (event.target.matches?.('.portrait img')) event.target.hidden = true;
  }, true);
  for (const img of document.querySelectorAll('.portrait img')) {
    if (img.complete && !img.naturalWidth) img.hidden = true;
  }
  window.renderCreatorSocials = (nav, urls) => {
    const registry = window.BioRegistry;
    nav.replaceChildren(...urls.filter(url => /^https:\/\//i.test(url)).map(url => {
      const platform = registry.recognizeSocial(url);
      const link = document.createElement('a');
      link.href = url;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      link.setAttribute('aria-label', platform);
      link.title = platform;
      link.innerHTML = registry.socialGlyph(platform);
      return link;
    }));
  };
  if (host) {
    const social = document.querySelector('.author-socials');
    window.renderCreatorSocials(social, JSON.parse(social.dataset.links));
  }
  window.renderResourceContent = render;
  if (host) render(JSON.parse(document.getElementById('resource-content').textContent), host);
})();
