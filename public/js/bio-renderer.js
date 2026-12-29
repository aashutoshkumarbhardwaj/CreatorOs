(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./bio-registry'), require('./bio-text'));
  else root.BioRenderer = factory(root.BioRegistry, root.BioText);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (registry, textRules) {
  'use strict';
  const fontStylesheet = 'https://fonts.googleapis.com/css2?family=Petrona:wght@400;600;700&family=Source+Sans+3:wght@400;500;600;700&family=Azeret+Mono:wght@400;600&display=swap';
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const icon = '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M6 18 18 6M6 6h12v12"/></svg>';
  const { socialGlyph } = registry;
  const safeUrl = value => {
    if (typeof value !== 'string') return '';
    if (/^\/bio-media\/[a-f0-9-]+\.webp$/.test(value)) return value;
    if (/^\/bio\/legacy-avatar\/[a-f0-9]{24}$/.test(value)) return value;
    try { const u = new URL(value); return ['http:', 'https:'].includes(u.protocol) && !u.username && !u.password ? value : ''; } catch { return ''; }
  };
  const rich = value => esc(value).replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>').replace(/\*([^*]+)\*/g, '<em>$1</em>').replace(/\n/g, '<br>');
  function normalizeHttpUrl(value) {
    const raw = typeof value === 'string' ? value.trim() : '';
    if (!raw) return '';
    const candidate = /^https?:\/\//i.test(raw) ? raw : raw.includes('.') && !/\s/.test(raw) ? `https://${raw}` : '';
    return candidate ? safeUrl(candidate) : '';
  }
  function destination(content, id, itemId) {
    const social = (content.profile?.socials || []).find(account => account.id === id);
    if (social && !itemId) return normalizeHttpUrl(social.url) || null;
    const block = content.blocks.find(block => block.id === id && block.enabled);
    if (!block) return null;
    const c = block.content;
    if (itemId) return normalizeHttpUrl(c.items?.find(item => item.id === itemId)?.url) || null;
    if (block.type === 'email' && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(c.email || '')) return 'mailto:' + encodeURIComponent(c.email).replace('%40', '@');
    if (['phone', 'whatsapp'].includes(block.type) && /^\+?[0-9 ()-]{7,24}$/.test(c.phone || '')) {
      return block.type === 'phone' ? 'tel:' + c.phone.replace(/[^+0-9]/g, '') : 'https://wa.me/' + c.phone.replace(/\D/g, '') + '?text=' + encodeURIComponent(c.text || '');
    }
    return normalizeHttpUrl(c.url) || null;
  }
  // These four designs switched from light to dark. Keep partial custom palettes
  // readable when a saved color relied on the previous light defaults.
  const lightDefaults = {
    'visual-portfolio': { background: '#e7ece8', foreground: '#1c2923', accent: '#315f4b', card: '#fdfefd' },
    aurora: { background: '#d8eee8', foreground: '#17382f', accent: '#17624e', card: '#f8fffc', gradientEnd: '#dcebea' },
    'emerald-minimal': { background: '#f2f7f2', foreground: '#183c2d', accent: '#176345', card: '#ffffff' },
    'creator-spotlight': { background: '#f5eee9', foreground: '#30231e', accent: '#a04730', card: '#fffdfb' },
  };
  function tokens(content) {
    const template = registry.templates.find(t => t.id === content.templateId) || registry.templates[0];
    const theme = { ...template, fontSize: 16, border: true, iconStyle: 'label', ...content.appearance };
    if (lightDefaults[template.id] && !registry.readablePalette(theme)) {
      const light = { ...theme, ...lightDefaults[template.id], ...content.appearance, lightFallback: true };
      if (registry.readablePalette(light)) return light;
    }
    return theme;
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
    const custom = content.appearance || {};
    const overrides = ['header', 'radius', 'border', 'shadow', 'glass', 'card', 'iconStyle', 'width', 'fontSize', 'gap', 'padding'].filter(key => custom[key] !== undefined);
    const customBackground = t.lightFallback || custom.backgroundType || custom.background || custom.gradientEnd;
    const featured = t.category === 'Signature';
    const tracked = (blockId, itemId) => ctx.preview ? ctx.sample ? '#' : destination(content, blockId, itemId) || '#' : `/r/${encodeURIComponent(ctx.pageId)}.${encodeURIComponent(blockId)}${itemId ? `.${encodeURIComponent(itemId)}` : ''}`;
    const img = (url, alt, cls = '') => safeUrl(url) ? `<img class="${cls}" src="${esc(safeUrl(url))}" alt="${esc(alt || '')}" width="800" height="600" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : '';
    const a = (href, inner, cls = '', affiliate = false, title = '') => `<a class="${cls}"${title ? ` title="${esc(title)}"` : ''} href="${esc(href)}"${ctx.preview && ctx.sample ? ' tabindex="-1" aria-disabled="true"' : `${ctx.preview ? ' target="_blank"' : ''} rel="noopener noreferrer${affiliate ? ' sponsored' : ''}"`}>${inner}</a>`;
    function renderBlock(b) {
      const c = b.content || {}, title = c.title ? `<h2>${esc(c.title)}</h2>` : '';
      const body = c.text ? `<p>${rich(c.text)}</p>` : '';
      const badge = featured && !c.imageUrl && ['winter-radio', 'kraft-paper'].includes(t.id) && b.type === 'link'
        ? socialGlyph(registry.recognizeSocial(c.url)) : '';
      const linked = inner => c.url ? a(tracked(b.id), badge + inner, 'bio-link', b.type === 'affiliate') : inner;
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
        case 'social': return title + `<div class="bio-socials">${(c.items || []).map(i => a(tracked(b.id, i.id), `${socialGlyph(registry.recognizeSocial(i.url))}<span>${esc(registry.recognizeSocial(i.url))}</span>`, 'bio-social')).join('')}</div>`;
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
        default: return linked(`${img(c.imageUrl, c.alt || c.title)}<span class="bio-link-copy"><strong>${esc(textRules.clean(c.title, 19) || 'Website')}</strong>${body}${c.price ? `<span class="bio-price">${esc(c.price)}</span>` : ''}${b.type === 'affiliate' ? '<small>Affiliate link · I may earn a commission</small>' : ''}</span>${c.url ? icon : ''}`);
      }
    }
    let bg = '';
    if (t.backgroundType === 'image' && safeUrl(t.backgroundImage)) bg = `<div class="bio-backdrop">${img(t.backgroundImage, '')}<span style="opacity:${Number(t.overlay) || 0}"></span></div>`;
    const urlBlocks = new Set(['link', 'featured', 'contact', 'podcast', 'portfolio', 'product', 'affiliate', 'booking', 'download', 'content', 'youtube', 'spotify']);
    const activeBlocks = content.blocks.filter(block => block.enabled &&
      (!urlBlocks.has(block.type) || safeUrl(block.content?.url)));
    const accounts = (p.socials || [])
      .map(account => {
        const raw = typeof account?.url === 'string' ? account.url.trim() : '';
        const normalized = /^https?:\/\//i.test(raw) ? raw : raw.includes('.') && !/\s/.test(raw) ? `https://${raw}` : '';
        return normalized && safeUrl(normalized) ? { ...account, url: normalized } : null;
      })
      .filter(Boolean);
    const socialsLayout = ['icons', 'stack', 'both'].includes(p.socialsLayout) ? p.socialsLayout : 'icons';
    const showIconsRow = socialsLayout === 'icons' || socialsLayout === 'both';
    const showStackLinks = socialsLayout === 'stack' || socialsLayout === 'both';
    const platforms = accounts.map(account => registry.recognizeSocial(account.url));
    const socialHref = account => (ctx.preview ? (ctx.sample ? '#' : account.url) : tracked(account.id));
    const social = showIconsRow
      ? accounts.map((account, index) => {
          const name = platforms[index];
          const address = new URL(account.url);
          const domain = address.hostname.replace(/^www\./, '');
          const label = name === 'Website' ? domain : name;
          const detail = domain + address.pathname.replace(/\/$/, '');
          const cls = 'bio-social bio-social-' + name.toLowerCase().replace(/[^a-z]/g, '');
          const text = '<span>' + esc(label) + '</span>';
          return a(socialHref(account), socialGlyph(name) + text, cls, false, detail);
        }).join('') + (p.contactEmail
          ? a('mailto:' + encodeURIComponent(p.contactEmail).replace('%40', '@'), socialGlyph('Email') + '<span>Contact ' + esc(p.name) + '</span>', 'bio-social bio-contact', false, 'Email')
          : '')
      : '';
    const stackedSocialBlocks = showStackLinks
      ? accounts.map((account, index) => {
          const name = platforms[index];
          const address = new URL(account.url);
          const domain = address.hostname.replace(/^www\./, '');
          const pathClean = address.pathname.replace(/^\/+|\/+$/g, '');
          const title = name === 'Website' ? domain : name;
          const sub = name === 'Website' ? (pathClean || domain) : (pathClean ? `@${pathClean.replace(/^(in|user|u|@)\//i, '').replace(/^@/, '')}` : domain);
          const inner = `${socialGlyph(name)}<span class="bio-link-copy"><strong>${esc(title)}</strong>${sub ? `<p>${esc(sub)}</p>` : ''}</span>${icon}`;
          return `<section id="social-stack-${esc(account.id)}" class="bio-block bio-block-link bio-social-stack-block">${a(socialHref(account), inner, 'bio-link', false, domain)}</section>`;
        }).join('')
      : '';
    const avatar = ctx.preview && ctx.sample ? `<span class="bio-avatar demo-portrait portrait-${t.portrait}" aria-hidden="true"></span>` : safeUrl(p.avatarUrl) ? `<img class="bio-avatar" src="${esc(safeUrl(p.avatarUrl))}" alt="${esc(p.name)}" width="96" height="96" fetchpriority="high" decoding="async" referrerpolicy="no-referrer">` : `<span class="bio-avatar bio-initials" aria-hidden="true">${esc((p.name || '?').split(/\s+/).map(n => n[0]).join('').slice(0, 2))}</span>`;
    const renderedBlocks = stackedSocialBlocks + activeBlocks.map(b => `<section id="block-${esc(b.id)}" class="bio-block bio-block-${esc(b.type)}${b.appearance?.span === 'wide' ? ' bio-wide' : ''}">${renderBlock(b)}</section>`).join('');
    return `<div data-look="${esc(t.id)}" data-socials-layout="${esc(socialsLayout)}"${featured ? '' : ' data-edition'}${customBackground ? ' data-custom-background' : ''} data-overrides="${overrides.join(' ')}" class="bio-surface ${ctx.preview && ctx.thumbnail ? 'sample-phone ' : ''}bio-template-${esc(content.templateId)} bio-style-${esc(t.styleId || content.templateId)} bio-layout-${esc(t.layout)} bio-header-${esc(custom.header || 'center')} bio-font-${esc(t.font)} bio-shadow-${esc(t.shadow || 'none')} bio-bg-${esc(t.backgroundType || 'solid')} bio-avatar-${esc(t.avatarShape || 'circle')} bio-icons-${esc(t.iconStyle)}${t.glass ? ' bio-glass' : ''}${t.border ? ' bio-bordered' : ''}" style="${esc(styles(t))}">${bg}
      <main class="bio-page" id="bio-content">${p.coverImageUrl ? img(p.coverImageUrl, '', 'bio-cover') : ''}<header class="bio-profile">${avatar}<div class="bio-profile-copy"><h1>${esc(p.name)}</h1>${ctx.username ? `<p class="bio-handle">@${esc(ctx.username)}</p>` : ''}${social ? `<nav class="bio-socials" aria-label="Social accounts">${social}</nav>` : ''}${p.profession ? `<p class="bio-profession">${esc(p.profession)}</p>` : ''}${p.bio ? `<p class="bio-description">${esc(textRules.clean(p.bio))}</p>` : ''}${p.location ? `<p class="bio-location">${esc(p.location)}</p>` : ''}</div></header>
      <div class="bio-blocks">${renderedBlocks || (social || p.contactEmail ? '' : '<p class="bio-empty">Something good is on the way. Check back soon.</p>')}</div>
      <footer class="bio-footer"><a class="bio-credit" href="/"${ctx.preview ? ' target="_blank" rel="noopener noreferrer"' : ''}>Made with CreatorOS</a>${!ctx.preview ? `<a href="/bio/report/${esc(ctx.pageId)}">Report this page</a><a href="/bio/privacy">Privacy</a>` : `<span>${ctx.sample ? 'Sample preview' : 'Preview · links open in a new tab'} · forms and analytics disabled</span>`}</footer></main></div>`;
  }
  function previewDocument(content, ctx = {}) {
    return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><link rel="stylesheet" href="${esc(fontStylesheet)}"><link rel="stylesheet" href="/css/smart-bio-public.css?v=socials-fix-2"><link rel="stylesheet" href="/css/signature.css?v=socials-fix-2"><link rel="stylesheet" href="/css/editions.css?v=socials-fix-2"><link rel="stylesheet" href="/css/bio-layout.css?v=socials-fix-2"><style>.bio-profile .bio-socials{display:flex!important;flex-flow:row wrap;justify-content:center;align-items:center;gap:8px;position:relative;z-index:2;opacity:1!important;visibility:visible!important}.bio-profile .bio-social{position:relative;display:inline-flex!important;align-items:center;justify-content:center;width:42px;height:42px;min-width:42px;min-height:42px;padding:9px;border-radius:50%;color:var(--bio-foreground,currentColor)!important;border:1px solid color-mix(in srgb,var(--bio-foreground,currentColor) 26%,transparent)!important;background:color-mix(in srgb,var(--bio-card,transparent) 80%,transparent)!important;opacity:1!important;visibility:visible!important;pointer-events:auto!important;cursor:pointer}.bio-profile .bio-social svg,.bio-profile .bio-social .bio-brand-icon{display:block!important;width:20px!important;height:20px!important;color:var(--bio-foreground,currentColor)!important;stroke:currentColor!important;opacity:1!important;visibility:visible!important}</style></head><body>${render(content, { ...ctx, preview: true })}</body></html>`;
  }
  return { render, previewDocument, tokens, esc, embed, destination, fontStylesheet };
});
