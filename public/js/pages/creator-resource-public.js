(function () {
  const host = document.getElementById('published-content');
  if (!host) return;
  const documentData = JSON.parse(document.getElementById('resource-content').textContent);
  const marks = (node, parent) => {
    let current = parent;
    (node.marks || []).forEach(mark => {
      let tag = mark.type === 'bold' ? 'strong' : mark.type === 'italic' ? 'em' : mark.type === 'strike' ? 's' : mark.type === 'code' ? 'code' : mark.type === 'link' && /^https?:\/\//i.test(mark.attrs?.href || '') ? 'a' : null;
      if (!tag) return;
      const el = document.createElement(tag); if (tag === 'a') { el.href = mark.attrs.href; el.rel = 'noopener noreferrer'; el.target = '_blank'; } current.append(el); current = el;
    });
    current.append(document.createTextNode(node.text || ''));
  };
  function render(node, parent) {
    if (!node || !node.type) return;
    if (node.type === 'doc') return (node.content || []).forEach(child => render(child, parent));
    if (node.type === 'image') {
      if (!/^https:\/\//i.test(node.attrs?.src || '') && !/^\/resources\/files\/[A-Za-z0-9_-]{20,80}$/.test(node.attrs?.src || '')) return;
      const image = document.createElement('img'); image.src = node.attrs.src; image.alt = node.attrs.alt || ''; image.loading = 'lazy'; image.decoding = 'async'; parent.append(image); return;
    }
    if (node.type === 'youtube') {
      const id = String(node.attrs?.src || '').match(/^https:\/\/www\.youtube-nocookie\.com\/embed\/([a-zA-Z0-9_-]{11})$/)?.[1]; if (!id) return;
      const frame = document.createElement('iframe'); frame.src = `https://www.youtube-nocookie.com/embed/${id}`; frame.title = 'Embedded video'; frame.loading = 'lazy'; frame.referrerPolicy = 'strict-origin-when-cross-origin'; frame.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share'; frame.allowFullscreen = true; parent.append(frame); return;
    }
    if (node.type === 'taskList') {
      const list = document.createElement('ul'); list.className = 'cp-task-list'; (node.content || []).forEach(child => render(child, list)); parent.append(list); return;
    }
    if (node.type === 'taskItem') {
      const item = document.createElement('li'); item.className = 'cp-task-item'; const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.disabled = true; checkbox.checked = Boolean(node.attrs?.checked); checkbox.setAttribute('aria-label', checkbox.checked ? 'Completed item' : 'Incomplete item'); item.append(checkbox); (node.content || []).forEach(child => render(child, item)); parent.append(item); return;
    }
    const allowed = { paragraph: 'p', heading: [null, 'h1', 'h2', 'h3'], bulletList: 'ul', orderedList: 'ol', listItem: 'li', blockquote: 'blockquote', horizontalRule: 'hr', table: 'table', tableRow: 'tr', tableHeader: 'th', tableCell: 'td' };
    const tag = allowed[node.type]; if (!tag) return;
    const element = document.createElement(Array.isArray(tag) ? (tag[node.attrs?.level] || 'h2') : tag);
    if (node.type === 'horizontalRule') { parent.append(element); return; }
    const contentHost = node.type === 'table' ? document.createElement('tbody') : element;
    (node.content || []).forEach(child => child.type === 'text' ? marks(child, contentHost) : render(child, contentHost));
    if (node.type === 'table') element.append(contentHost);
    parent.append(element);
  }
  render(documentData, host);
})();
