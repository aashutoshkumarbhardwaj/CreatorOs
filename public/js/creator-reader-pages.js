// Same deterministic rich-document pagination in SSR and the editor preview.
(function (factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else {
    window.resourcePages = factory();
    document.addEventListener('click', event => {
      const button = event.target.closest('[data-reader-page]');
      if (!button || button.disabled) return;
      const host = button.closest('[data-paged-reader]');
      window.resourcePages.select(host, Number(button.dataset.readerPage), true);
    });
    const ready = () => document.querySelectorAll('[data-paged-reader]').forEach(host => window.resourcePages.select(host, 0));
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready, { once: true });
    else ready();
  }
})(function () {
  const words = node => {
    const read = n => n?.type === 'text' ? String(n.text || '') : (n?.content || []).map(read).join('') + ' ';
    return read(node).match(/\S+/gu)?.length || 0;
  };
  function pieces(node, size) {
    // Preserve table geometry, media and task state. Never split a table row.
    if (['listItem', 'taskItem'].includes(node.type)) return [node];
    if (['paragraph', 'codeBlock', 'heading'].includes(node.type)) {
      if (words(node) <= size) return [node];
      const result = [];
      let content = [], count = 0, inWord = false;
      const flush = () => { result.push({ ...node, content }); content = []; count = 0; inWord = false; };
      for (const child of node.content || []) {
        if (child.type !== 'text') { content.push(child); inWord = false; continue; }
        let text = '';
        for (const token of String(child.text || '').match(/\s+|\S+/gu) || []) {
          if (/^\s/u.test(token)) { text += token; inWord = false; continue; }
          if (!inWord && count === size) {
            if (text) content.push({ ...child, text });
            text = ''; flush();
          }
          if (!inWord) count++;
          text += token; inWord = true;
        }
        if (text) content.push({ ...child, text });
      }
      if (content.length) flush();
      return result;
    }
    if (['bulletList', 'orderedList', 'taskList', 'listItem', 'taskItem', 'blockquote'].includes(node.type)) {
      const chunks = [];
      let content = [], count = 0, start = node.attrs?.start || 1;
      function flush() {
        if (!content.length) return;
        const part = { ...node, content };
        if (node.type === 'orderedList') part.attrs = { ...node.attrs, start };
        chunks.push(part);
        start += content.length; content = []; count = 0;
      }
      for (const child of node.content || []) {
        for (const part of pieces(child, size)) {
          const n = words(part);
          if (content.length && count + n > size) flush();
          content.push(part); count += n;
        }
      }
      flush(); return chunks.length ? chunks : [node];
    }
    return [node];
  }
  function split(doc, size = 100) {
    size = Number.isSafeInteger(size) && size > 0 ? size : 100;
    const pages = [];
    let content = [], count = 0;
    const flush = () => { if (content.length) pages.push({ type: 'doc', content }); content = []; count = 0; };
    for (const node of doc?.content || []) {
      for (const part of pieces(node, size)) {
        const n = words(part);
        // Keep a heading with its following paragraph when possible.
        const heading = content[content.length - 1]?.type === 'heading' && count + n > size ? content.pop() : null;
        if (heading) count -= words(heading);
        if (content.length && count + n + (heading ? words(heading) : 0) > size) flush();
        if (heading) { content.push(heading); count += words(heading); }
        content.push(part); count += n;
      }
    }
    flush(); return pages.length ? pages : [{ type: 'doc', content: [] }];
  }
  function markup(doc, render) {
    const pages = split(doc);
    if (pages.length === 1) return render(pages[0]);
    const button = (i, label, extra = '') => '<button type="button" data-reader-page="' + i + '" ' + extra + '>' + label + '</button>';
    return '<div data-paged-reader>' + pages.map((page, i) => '<section class="reader-leaf" tabindex="-1" aria-label="Page ' + (i + 1) + ' of ' + pages.length + '">' + render(page) + '</section>').join('') +
      '<nav class="reader-pagination" aria-label="Content pages" hidden>' + button(-1, 'Previous', 'data-page-step="-1"') +
      pages.map((_, i) => button(i, String(i + 1), 'aria-label="Page ' + (i + 1) + '"')).join('') +
      button(1, 'Next', 'data-page-step="1"') + '</nav><p class="reader-page-status" role="status"></p></div>';
  }
  function select(host, index, focus = false) {
    if (!host) return;
    const leaves = [...host.querySelectorAll(':scope > .reader-leaf')];
    index = Math.max(0, Math.min(leaves.length - 1, index));
    leaves.forEach((leaf, i) => { leaf.hidden = i !== index; });
    const nav = host.querySelector('.reader-pagination');
    nav.hidden = false;
    nav.querySelectorAll('button').forEach(button => {
      const step = Number(button.dataset.pageStep || 0);
      if (step) { button.dataset.readerPage = index + step; button.disabled = index + step < 0 || index + step >= leaves.length; }
      else if (Number(button.dataset.readerPage) === index) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    host.dataset.pageIndex = index;
    host.querySelector('.reader-page-status').textContent = 'Page ' + (index + 1) + ' of ' + leaves.length;
    if (focus) leaves[index].focus({ preventScroll: true });
  }
  function mount(element, doc, render) {
    const index = Number(element.querySelector('[data-paged-reader]')?.dataset.pageIndex || 0);
    element.innerHTML = markup(doc, render);
    const host = element.querySelector('[data-paged-reader]');
    if (host) select(host, index);
  }
  return { split, markup, select, mount };
});
