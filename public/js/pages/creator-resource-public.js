// The public route and editor use the same markup. Only registry glyphs and
// literal tags are trusted. Escape every author-supplied string at insertion.
(function (factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('../bio-registry'));
  } else {
    window.resourceReader = factory(window.BioRegistry);
    document.addEventListener('error', event => {
      if (event.target.matches?.('.portrait img')) event.target.hidden = true;
    }, true);
    document.addEventListener('click', event => {
      const btn = event.target.closest?.('.author-bio-toggle');
      const bioWrap = !btn ? event.target.closest?.('.author-bio-wrap') : null;
      if (!btn && !bioWrap) return;
      const author = (btn || bioWrap).closest('.author');
      const toggle = btn || author?.querySelector('.author-bio-toggle');
      const panel = author?.querySelector('.author-bio-wrap');
      if (!panel || !toggle) return;
      const bioText = (panel.querySelector('.author-bio')?.textContent || '').trim();
      if (!bioText) return;
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      panel.hidden = expanded;
    });
  }
})(function (registry) {
  const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const escape = value => String(value ?? '').replace(/[&<>"']/g, char => entities[char]);
  const external = 'target="_blank" rel="noopener noreferrer"';
  const marks = new Map([
    ['bold', 'strong'], ['italic', 'em'], ['strike', 's'], ['highlight', 'mark'],
    ['underline', 'u'], ['code', 'code'],
  ]);
  const tags = new Map([
    ['codeBlock', 'pre'], ['paragraph', 'p'], ['bulletList', 'ul'], ['orderedList', 'ol'],
    ['listItem', 'li'], ['blockquote', 'blockquote'], ['tableRow', 'tr'], ['tableHeader', 'th'], ['tableCell', 'td'],
  ]);

  function isLink(mark) {
    const href = mark?.attrs?.href;
    return mark?.type === 'link' && typeof href === 'string' && /^https?:\/\//i.test(href) && URL.canParse(href);
  }

  function isActionParagraph(node) {
    if (node?.type !== 'paragraph') return false;
    const children = Array.isArray(node.content) ? node.content : [];
    const child = children[0];
    return children.length === 1 && child?.type === 'text' && isLink(child.marks?.[0]);
  }

  function hostLabel(href) {
    try {
      return new URL(href).hostname.replace(/^www\./i, '');
    } catch {
      return '';
    }
  }

  function text(node, action) {
    let html = escape(node.text);
    const formats = Array.isArray(node.marks) ? node.marks : [];
    for (const mark of [...formats].reverse()) {
      const tag = marks.get(mark?.type);
      if (tag) html = '<' + tag + '>' + html + '</' + tag + '>';
      if (!isLink(mark)) continue;
      const href = mark.attrs.href;
      const icon = action ? registry.socialGlyph(registry.recognizeSocial(href)) : '';
      const host = action ? hostLabel(href) : '';
      const style = action ? ' class="page-button"' + (host ? ' data-host="' + escape(host) + '"' : '') : '';
      html = '<a' + style + ' href="' + escape(href) + '" ' + external + '>' + icon + html + '</a>';
    }
    return html;
  }

  function renderNode(node) {
    if (!node) return '';
    const attrs = node.attrs || {};
    const children = Array.isArray(node.content) ? node.content : [];
    const content = () => children.map(renderNode).join('');
    switch (node.type) {
      case 'doc': return content();
      case 'text': return text(node, false);
      case 'paragraph': {
        if (isActionParagraph(node)) {
          return '<p class="action-paragraph">' + text(children[0], true) + '</p>';
        }
        break;
      }
      case 'hardBreak': return '<br>';
      case 'horizontalRule': return '<hr>';
      case 'image': {
        if (!/^https:\/\//i.test(attrs.src) && !/^\/resources\/files\/[A-Za-z0-9_-]{20,80}$/.test(attrs.src)) return '';
        return '<img src="' + escape(attrs.src) + '" alt="' + escape(attrs.alt) + '" loading="lazy" decoding="async">';
      }
      case 'youtube': {
        const id = String(attrs.src || '').match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})/i)?.[1];
        return id ? '<a href="https://www.youtube.com/watch?v=' + id + '" ' + external + '>▶ Watch on YouTube ↗</a>' : '';
      }
      case 'heading': {
        const level = [1, 2, 3].includes(attrs.level) ? attrs.level : 2;
        return '<h' + level + '>' + content() + '</h' + level + '>';
      }
      case 'taskList': return '<ul class="cp-task-list">' + content() + '</ul>';
      case 'taskItem': {
        const checked = attrs.checked ? 'checked aria-label="Completed item"' : 'aria-label="Incomplete item"';
        return '<li class="cp-task-item"><input type="checkbox" disabled ' + checked + '>' + content() + '</li>';
      }
      case 'table': return '<div class="table-scroll"><table><tbody>' + content() + '</tbody></table></div>';
    }
    const tag = tags.get(node.type);
    return tag ? '<' + tag + '>' + content() + '</' + tag + '>' : '';
  }

  // Render prose content first, then group standalone link blocks (affiliate/resource links)
  // into a dedicated links section below the page content so the creator can display them
  // in either vertical or horizontal layout.
  function render(node) {
    if (!node) return '';
    if (node.type !== 'doc' || !Array.isArray(node.content)) return renderNode(node);
    const prose = [];
    const links = [];
    for (const child of node.content) {
      if (isActionParagraph(child)) links.push(renderNode(child));
      else prose.push(renderNode(child));
    }
    const proseHtml = prose.join('');
    if (!links.length) return proseHtml;
    return proseHtml + '<section class="reader-links" aria-label="Links"><div class="reader-links-grid">' + links.join('') + '</div></section>';
  }

  function normalizeSocialUrl(raw) {
    const trimmed = String(raw || '').trim();
    if (!trimmed) return '';
    const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed.replace(/^\/+/, '')}`;
    try {
      const parsed = new URL(candidate);
      if ((parsed.protocol === 'https:' || parsed.protocol === 'http:') && parsed.hostname.includes('.')) {
        return parsed.href;
      }
    } catch {
      return '';
    }
    return '';
  }

  function socials(urls) {
    const normalized = [...new Set((Array.isArray(urls) ? urls : []).map(normalizeSocialUrl).filter(Boolean))];
    return normalized.map(url => {
      const platform = registry.recognizeSocial(url);
      const address = new URL(url);
      const parts = address.pathname.split('/').filter(Boolean);
      const account = parts[0] === 'in' ? parts[1] : parts[0];
      const isHandle = ['Instagram', 'X', 'TikTok', 'GitHub', 'Threads', 'Telegram', 'LinkedIn'].includes(platform);
      const label = account && (isHandle || account.startsWith('@'))
        ? '@' + account.replace(/^@/, '') : platform;
      const detail = address.hostname + address.pathname;
      return '<a href="' + escape(url) + '" ' + external + ' aria-label="' + escape(platform) +
        '" aria-description="' + escape(label + ' · ' + address.hostname) + '" title="' + escape(platform + ' · ' + detail) +
        '">' + registry.socialGlyph(platform) + '<span>' + escape(label) + '</span></a>';
    }).join('');
  }
  return { render, socials };
});
