(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BioRegistry = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  /** @typedef {{key:string,label:string,kind?:string}} Field */
  /** @typedef {{label:string,group:string,fields:Field[]}} BlockDefinition */
  const f = (key, label, kind = 'text') => ({ key, label, kind });
  const title = f('title', 'Title');
  const url = f('url', 'Destination URL', 'url');
  const text = f('text', 'Description', 'textarea');
  const image = f('imageUrl', 'Image URL', 'image');
  const items = f('items', 'Items', 'items');
  /** @type {Record<string, BlockDefinition>} */
  const blocks = {
    link: { label: 'Website link', group: 'Essential', fields: [title, url, text] },
    featured: { label: 'Featured link', group: 'Essential', fields: [title, url, text, image] },
    social: { label: 'Social accounts', group: 'Essential', fields: [title, items] },
    heading: { label: 'Heading', group: 'Essential', fields: [title] },
    text: { label: 'Rich text', group: 'Essential', fields: [title, f('text', 'Text (supports **bold** and *italic*)', 'textarea')] },
    image: { label: 'Image', group: 'Essential', fields: [image, f('alt', 'Image description'), title, url] },
    divider: { label: 'Divider', group: 'Essential', fields: [] },
    spacer: { label: 'Spacer', group: 'Essential', fields: [f('size', 'Height in pixels', 'number')] },
    contact: { label: 'Contact button', group: 'Essential', fields: [title, url] },
    email: { label: 'Email button', group: 'Essential', fields: [title, f('email', 'Email address', 'email')] },
    whatsapp: { label: 'WhatsApp button', group: 'Essential', fields: [title, f('phone', 'International phone number', 'tel'), text] },
    phone: { label: 'Phone button', group: 'Essential', fields: [title, f('phone', 'Phone number', 'tel')] },
    youtube: { label: 'YouTube video', group: 'Creator', fields: [title, url] },
    spotify: { label: 'Spotify player', group: 'Creator', fields: [title, url] },
    podcast: { label: 'Podcast', group: 'Creator', fields: [title, url, text, image] },
    gallery: { label: 'Image gallery', group: 'Creator', fields: [title, items] },
    portfolio: { label: 'Portfolio project', group: 'Creator', fields: [title, text, image, url] },
    product: { label: 'Product showcase', group: 'Creator', fields: [title, text, image, f('price', 'Price label'), url] },
    affiliate: { label: 'Affiliate product', group: 'Creator', fields: [title, text, image, f('price', 'Price label'), url] },
    newsletter: { label: 'Newsletter signup', group: 'Creator', fields: [title, text, f('consentText', 'Consent statement')] },
    booking: { label: 'Booking link', group: 'Creator', fields: [title, url, text] },
    download: { label: 'Downloadable resource', group: 'Creator', fields: [title, url, text] },
    testimonials: { label: 'Testimonials', group: 'Creator', fields: [title, items] },
    faq: { label: 'FAQ accordion', group: 'Creator', fields: [title, items] },
    bento: { label: 'Bento grid', group: 'Advanced', fields: [title, items] },
    content: { label: 'Featured content card', group: 'Advanced', fields: [title, text, image, url] },
    countdown: { label: 'Countdown', group: 'Advanced', fields: [title, f('endsAt', 'End date and time (with timezone)', 'datetime'), url] },
    lead: { label: 'Lead capture form', group: 'Advanced', fields: [title, text, f('consentText', 'Consent statement')] },
    collaboration: { label: 'Collaboration inquiry', group: 'Advanced', fields: [title, text, f('consentText', 'Consent statement')] },
    columns: { label: 'Multiple columns', group: 'Advanced', fields: [title, items] },
  };
  const templates = [
    { id: 'minimal', name: 'Minimal Creator', layout: 'list', font: 'sans', background: '#f8f9fa', foreground: '#111827', accent: '#4338ca', card: '#ffffff', radius: 0, gap: 12, padding: 20, width: 600, header: 'center', description: 'Quiet typography, crisp links, generous breathing room.' },
    { id: 'midnight', name: 'Midnight', layout: 'cards', font: 'sans', background: '#111827', foreground: '#f8f9fa', accent: '#a5b4fc', card: '#1f2937', radius: 8, gap: 16, padding: 24, width: 640, header: 'left', description: 'A dark canvas with large, left-aligned content cards.' },
    { id: 'bento', name: 'Bento Portfolio', layout: 'bento', font: 'sans', background: '#e8e9ed', foreground: '#111827', accent: '#3730a3', card: '#ffffff', radius: 16, gap: 16, padding: 24, width: 900, header: 'split', description: 'An asymmetric project grid with a wide profile header.' },
    { id: 'glass', name: 'Glassmorphism', layout: 'grid', font: 'sans', background: '#e6e1ef', foreground: '#241a37', accent: '#49317b', card: '#ffffff', radius: 20, gap: 20, padding: 24, width: 740, header: 'center', glass: true, description: 'Translucent panels, soft corners, and a centered identity.' },
    { id: 'aurora', name: 'Aurora Gradient', layout: 'list', font: 'sans', background: '#dbf4ee', foreground: '#12382f', accent: '#17624e', card: '#ffffff', radius: 28, gap: 16, padding: 20, width: 560, header: 'center', backgroundType: 'gradient', gradientEnd: '#e7e4fa', description: 'A restrained mint-to-lilac canvas with pill-shaped links.' },
    { id: 'digital', name: 'Digital Creator', layout: 'cards', font: 'sans', background: '#f0f0ff', foreground: '#111827', accent: '#4338ca', card: '#ffffff', radius: 0, gap: 24, padding: 28, width: 720, header: 'left', shadow: 'hard', description: 'Large feature cards and decisive CreatorOS borders.' },
    { id: 'developer', name: 'Developer Portfolio', layout: 'list', font: 'mono', background: '#101c17', foreground: '#d9fbe9', accent: '#a3e6bf', card: '#172b22', radius: 0, gap: 8, padding: 16, width: 720, header: 'left', description: 'Monospaced project notes and compact terminal-inspired links.' },
    { id: 'editorial', name: 'Luxury Editorial', layout: 'editorial', font: 'serif', background: '#f6f1e8', foreground: '#2b261f', accent: '#72512f', card: '#fffdf8', radius: 0, gap: 28, padding: 32, width: 760, header: 'center', description: 'Serif headlines, editorial rules, and a slower reading rhythm.' },
    { id: 'pastel', name: 'Soft Pastel', layout: 'grid', font: 'serif', background: '#f9e8e7', foreground: '#493035', accent: '#844158', card: '#fffaf5', radius: 24, gap: 20, padding: 24, width: 680, header: 'center', description: 'A warm two-column collection with gentle organic spacing.' },
    { id: 'studio', name: 'Influencer Studio', layout: 'cards', font: 'sans', background: '#fff5e8', foreground: '#32241a', accent: '#954518', card: '#ffffff', radius: 4, gap: 20, padding: 24, width: 680, header: 'split', description: 'A photographic header and stacked, image-led stories.' },
    { id: 'brutalism', name: 'Neo Brutalism', layout: 'grid', font: 'mono', background: '#f6cf63', foreground: '#111827', accent: '#3730a3', card: '#ffffff', radius: 0, gap: 20, padding: 20, width: 800, header: 'left', shadow: 'hard', description: 'Square geometry, offset ink shadows, and unapologetic contrast.' },
    { id: 'business', name: 'Business Professional', layout: 'list', font: 'sans', background: '#eaf0f6', foreground: '#183047', accent: '#204d79', card: '#ffffff', radius: 4, gap: 12, padding: 20, width: 640, header: 'split', description: 'A compact business identity with orderly contact and service links.' },
  ];
  const socialHosts = { 'instagram.com': 'Instagram', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'linkedin.com': 'LinkedIn', 'github.com': 'GitHub', 'x.com': 'X', 'twitter.com': 'X', 'facebook.com': 'Facebook', 'threads.net': 'Threads', 'threads.com': 'Threads', 'discord.com': 'Discord', 'discord.gg': 'Discord', 't.me': 'Telegram', 'wa.me': 'WhatsApp', 'twitch.tv': 'Twitch', 'open.spotify.com': 'Spotify', 'pinterest.com': 'Pinterest' };
  function recognizeSocial(value) {
    try { const host = new URL(value).hostname.toLowerCase().replace(/^www\./, ''); return socialHosts[host] || 'Website'; } catch { return 'Website'; }
  }
  function contrast(a, b) {
    const luminance = hex => { const rgb = (hex || '#000000').replace('#', '').match(/.{2}/g).map(v => { const n = parseInt(v, 16) / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722; };
    const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
  }
  return { blocks, templates, recognizeSocial, contrast };
});
