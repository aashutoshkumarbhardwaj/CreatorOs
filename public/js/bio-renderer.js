(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./bio-registry'));
  else root.BioRenderer = factory(root.BioRegistry);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (registry) {
  'use strict';
  const fontStylesheet = 'https://fonts.googleapis.com/css2?family=Petrona:wght@400;600;700&family=Source+Sans+3:wght@400;500;600;700&family=Azeret+Mono:wght@400;600&display=swap';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg>';
  const socialGlyph = name => {
    const glyphs = { Instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.7" cy="6.7" r=".8" fill="currentColor" stroke="none"/>', YouTube: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>', X: '<path d="M5 4h3.6L19 20h-3.6zM19 4 5 20"/>', Facebook: '<path d="M14 21v-8h3l.5-3H14V8c0-1 .4-1.5 1.6-1.5H18V4h-2.8C12.4 4 11 5.5 11 8v2H8v3h3v8z"/>', LinkedIn: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 10v7m0-10v.1M11 17v-7m0 3a3 3 0 0 1 6 0v4"/>', TikTok: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3-3.46M14 4c.4 3 2.1 4.8 5 5"/>', GitHub: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 3.77 5.07 5.07 0 0 0 19.91 0S18.73-.35 16 1.48a13.38 13.38 0 0 0-7 0C6.27-.35 5.09 0 5.09 0A5.07 5.07 0 0 0 5 3.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 17.13V22"/>', WhatsApp: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.5z"/><path d="M9 8.5c.8 3 2.5 4.7 5.5 5.5l1-1.4-2-1-1 1c-1-.4-1.7-1.1-2.1-2.1l1-1-1-2z"/>', Telegram: '<path d="m3 11 17-7-4 17-5-5-3 3v-5zM8 14l8-6"/>', Spotify: '<circle cx="12" cy="12" r="9"/><path d="M7 10c4-1 7-.5 10 1m-9 2c3-1 5-.5 8 .8m-7 2c2-.7 4-.4 6 .6"/>', Discord: '<path d="M7 7c3-2 7-2 10 0l2 10c-3 2-4 2-5 1l.5-1.5a9 9 0 0 1-5 0L10 18c-1 1-2 1-5-1z"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>' };
    const labels = { Threads: '@', Telegram: '➤', Twitch: 'T', Pinterest: 'P', Snapchat: 'S', Reddit: 'r', Medium: 'M', Substack: 'S' };
    const body = glyphs[name] || `<text x="12" y="16" text-anchor="middle" font-size="12" font-weight="700" font-family="system-ui,sans-serif" fill="currentColor" stroke="none">${labels[name] || esc(name.slice(0, 1))}</text>`;
    return `<svg class="bio-brand-icon bio-brand-${esc(name.toLowerCase().replace(/[^a-z]/g, ''))}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  };
  const safeUrl = value => {
    if (typeof value !== 'string') return '';
    if (/^\/bio-media\/[a-f0-9-]+\.webp$/.test(value)) return value;
    if (/^\/bio\/legacy-avatar\/[a-f0-9]{24}$/.test(value)) return value;
    try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? value : ''; } catch { return ''; }
  };
  const rich = value => esc(value).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
  function tokens(content) {
    return { ...registry.templates.find(t => t.id === content.templateId) || registry.templates[0], fontSize: 16, border: true, iconStyle: 'label', ...content.appearance };
  }
  function styles(t) {
    const colors = ['background', 'foreground', 'accent', 'card', 'gradientEnd'].filter(k => /^#[0-9a-f]{6}$/i.test(t[k] || '')).map(k => `--bio-${k}:${t[k]}`);
    const numbers = ['radius', 'gap', 'padding', 'width', 'fontSize'].map(k => `--bio-${k}:${Number(t[k]) || 0}px`);
    const fonts = { sans: "'Source Sans 3',system-ui,sans-serif", serif: "'Petrona',Georgia,serif", mono: "'Azeret Mono',ui-monospace,monospace" };
    return [...colors, ...numbers, `--bio-font:${fonts[t.font] || fonts.sans}`].join(';');
  }
  function embed(type, url) {
    try {
      const u = new URL(url); const host = u.hostname.replace(/^www\./, '');
      if (type === 'youtube' && ['youtube.com', 'm.youtube.com', 'youtu.be'].includes(host)) {
        const id = host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).at(-1);
        if (/^[\w-]{11}$/.test(id)) return `https://www.youtube-nocookie.com/embed/${id}`;
      }
      if (type === 'spotify' && host === 'open.spotify.com' && /^\/(track|album|playlist|episode|show|artist)\/[a-zA-Z0-9]+$/.test(u.pathname)) return `https://open.spotify.com/embed${u.pathname}`;
    } catch { /* Unsupported URLs get an ordinary, functional link. */ }
    return '';
  }
  function render(content, ctx = {}) {
    const t = tokens(content), p = content.profile;
    const tracked = (blockId, itemId) => ctx.preview ? '#' : `/r/${encodeURIComponent(ctx.pageId)}.${encodeURIComponent(blockId)}${itemId ? `.${encodeURIComponent(itemId)}` : ''}`;
    const img = (url, alt, cls = '') => safeUrl(url) ? `<img class="${cls}" src="${esc(safeUrl(url))}" alt="${esc(alt || '')}" width="800" height="600" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
    const a = (href, inner, cls = '', affiliate = false) => `<a class="${cls}" href="${esc(href)}"${ctx.preview ? ' tabindex="-1" aria-disabled="true"' : ` rel="noopener noreferrer${affiliate ? ' sponsored' : ''}"`}>${inner}</a>`;
    function renderBlock(b) {
      const c = b.content || {}, title = c.title ? `<h2>${esc(c.title)}</h2>` : '';
      const body = c.text ? `<p>${rich(c.text)}</p>` : '';
      const linked = inner => c.url ? a(tracked(b.id), inner, 'bio-link', b.type === 'affiliate') : inner;
      switch (b.type) {
        case 'divider': return '<hr>';
        case 'spacer': return `<div class="bio-spacer" style="height:${Math.max(8, Math.min(160, Number(c.size) || 32))}px" aria-hidden="true"></div>`;
        case 'heading': return title;
        case 'text': return title + `<div class="bio-prose">${rich(c.text || '')}</div>`;
        case 'image': return linked(`<figure>${img(c.imageUrl, c.alt)}${c.title ? `<figcaption>${esc(c.title)}</figcaption>` : ''}</figure>`);
        case 'email': case 'phone': case 'whatsapp': return a(tracked(b.id), `<span>${esc(c.title || { email: 'Email me', phone: 'Call me', whatsapp: 'Message on WhatsApp' }[b.type])}</span>${icon}`, 'bio-link');
        case 'youtube': case 'spotify': {
          const src = embed(b.type, c.url);
          return title + (src ? `<iframe class="bio-embed bio-embed-${b.type}" src="${esc(src)}" title="${esc(c.title || b.type)}" loading="lazy" sandbox="allow-scripts allow-same-origin allow-presentation allow-popups" allow="encrypted-media; fullscreen; picture-in-picture" referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>` : '') + (c.url ? a(tracked(b.id), `Open on ${b.type === 'youtube' ? 'YouTube' : 'Spotify'} ${icon}`, 'bio-fallback') : '<p>Add a video or player URL.</p>');
        }
        case 'social': return title + `<div class="bio-socials">${(c.items || []).map(i => a(tracked(b.id, i.id), `<span>${esc(registry.recognizeSocial(i.url))}</span>${icon}`, 'bio-social')).join('')}</div>`;
        case 'faq': return title + (c.items || []).map(i => `<details><summary>${esc(i.title)}</summary><p>${rich(i.text)}</p></details>`).join('');
        case 'testimonials': return title + (c.items || []).map(i => `<figure class="bio-quote"><blockquote>${rich(i.text)}</blockquote><figcaption>${esc(i.title)}</figcaption></figure>`).join('');
        case 'updates': return title + body + `<ol class="bio-updates">${(c.items || []).map(i => `<li>${i.url ? a(tracked(b.id, i.id), `<strong>${esc(i.title || 'Creator update')}</strong>${i.text ? `<p>${rich(i.text)}</p>` : ''}`, 'bio-update-link') : `<strong>${esc(i.title || 'Creator update')}</strong>${i.text ? `<p>${rich(i.text)}</p>` : ''}`}</li>`).join('')}</ol>`;
        case 'gallery': case 'bento': case 'columns': return title + `<div class="bio-items bio-items-${b.type}">${(c.items || []).map(i => { const inner = `${img(i.imageUrl, i.alt)}${i.title ? `<h3>${esc(i.title)}</h3>` : ''}${i.text ? `<p>${rich(i.text)}</p>` : ''}`; return `<div>${i.url ? a(tracked(b.id, i.id), inner, 'bio-item-link') : inner}</div>`; }).join('')}</div>`;
        case 'countdown': return title + `<time class="bio-countdown" datetime="${esc(c.endsAt)}" data-countdown="${esc(c.endsAt)}">${esc(c.endsAt ? new Date(c.endsAt).toLocaleString('en-US', { timeZone: 'UTC' }) + ' UTC' : 'Choose an end date')}</time>` + (c.url ? linked('<span>Learn more</span>' + icon) : '');
        case 'newsletter': case 'lead': case 'collaboration': return title + body + `<form class="bio-lead-form" method="post" action="/bio/public/${esc(ctx.pageId)}/leads/${esc(b.id)}">
          <input type="hidden" name="_csrf" value="${esc(ctx.csrfToken)}"><input class="bio-honeypot" name="website" autocomplete="off" tabindex="-1" aria-hidden="true">
          ${b.type !== 'newsletter' ? `<label>Name<input name="name" maxlength="100" autocomplete="name"${ctx.preview ? ' disabled' : ''}></label>` : ''}
          <label>Email<input type="email" name="email" required maxlength="254" autocomplete="email"${ctx.preview ? ' disabled' : ''}></label>
          ${b.type !== 'newsletter' ? `<label>${b.type === 'collaboration' ? 'Tell me about your project' : 'Message'}<textarea name="message" maxlength="2000"${ctx.preview ? ' disabled' : ''}></textarea></label>` : ''}
          <label class="bio-consent"><input type="checkbox" name="consent" value="true" required${ctx.preview ? ' disabled' : ''}><span>${esc(c.consentText || 'Add a consent statement before publishing.')}</span></label>
          <button type="submit"${ctx.preview ? ' disabled' : ''}>${b.type === 'newsletter' ? 'Subscribe' : 'Send message'}</button><p class="bio-form-status" role="status"></p></form>`;
        default: return linked(`${img(c.imageUrl, c.alt || c.title)}<span class="bio-link-copy"><strong>${esc(c.title || registry.blocks[b.type]?.label || 'Link')}</strong>${body}${c.price ? `<span class="bio-price">${esc(c.price)}</span>` : ''}${b.type === 'affiliate' ? '<small>Affiliate link · I may earn a commission</small>' : ''}</span>${c.url ? icon : ''}`);
      }
    }
    let bg = '';
    if (t.backgroundType === 'image' && safeUrl(t.backgroundImage)) bg = `<div class="bio-backdrop">${img(t.backgroundImage, '')}<span style="opacity:${Number(t.overlay) || 0}"></span></div>`;
    const social = (p.socials || []).filter(s => safeUrl(s.url)).map(s => { const name = registry.recognizeSocial(s.url); return a(tracked(s.id), `${socialGlyph(name)}<span>${esc(name)}</span>`, `bio-social bio-social-${esc(name.toLowerCase().replace(/[^a-z]/g, ''))}`); }).join('');
    const avatar = safeUrl(p.avatarUrl) ? `<img class="bio-avatar" src="${esc(safeUrl(p.avatarUrl))}" alt="${esc(p.name)}" width="96" height="96" fetchpriority="high" decoding="async" referrerpolicy="no-referrer">` : `<span class="bio-avatar bio-initials" aria-hidden="true">${esc((p.name || '?').split(/\s+/).map(n => n[0]).join('').slice(0, 2))}</span>`;
    return `<div class="bio-surface bio-template-${esc(content.templateId)} bio-style-${esc(t.styleId || content.templateId)} bio-layout-${esc(t.layout)} bio-header-${esc(t.header)} bio-font-${esc(t.font)} bio-shadow-${esc(t.shadow || 'none')} bio-bg-${esc(t.backgroundType || 'solid')} bio-avatar-${esc(t.avatarShape || 'circle')} bio-icons-${esc(t.iconStyle)}${t.glass ? ' bio-glass' : ''}${t.border ? ' bio-bordered' : ''}" style="${esc(styles(t))}">${bg}
      <main class="bio-page" id="bio-content">${p.coverImageUrl ? img(p.coverImageUrl, '', 'bio-cover') : ''}<header class="bio-profile">${avatar}<div class="bio-profile-copy"><h1>${esc(p.name)}</h1>${ctx.username ? `<p class="bio-handle">@${esc(ctx.username)}</p>` : ''}${p.profession ? `<p class="bio-profession">${esc(p.profession)}</p>` : ''}${p.bio ? `<p class="bio-description">${rich(p.bio)}</p>` : ''}${p.location ? `<p class="bio-location">${esc(p.location)}</p>` : ''}</div>${social ? `<nav class="bio-socials" aria-label="Social accounts">${social}</nav>` : ''}${p.contactEmail ? `<a href="mailto:${esc(encodeURIComponent(p.contactEmail).replace('%40', '@'))}" class="bio-contact">Contact ${esc(p.name)}</a>` : ''}</header>
      <div class="bio-blocks">${content.blocks.filter(b => b.enabled).map(b => `<section id="block-${esc(b.id)}" class="bio-block bio-block-${esc(b.type)}${b.appearance?.span === 'wide' ? ' bio-wide' : ''}">${renderBlock(b)}</section>`).join('') || '<p class="bio-empty">Something good is on the way. Check back soon.</p>'}</div>
      <footer class="bio-footer"><a href="/">Made with CreatorOS</a>${!ctx.preview ? `<a href="/bio/report/${esc(ctx.pageId)}">Report this page</a><a href="/bio/privacy">Privacy</a>` : '<span>Preview · interactions and analytics disabled</span>'}</footer></main></div>`;
  }
  function previewDocument(content, ctx = {}) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="${esc(fontStylesheet)}"><link rel="stylesheet" href="/css/smart-bio-public.css"></head><body>${render(content, { ...ctx, preview: true })}</body></html>`;
  }
  return { render, previewDocument, tokens, esc, embed, fontStylesheet };
});
