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
    { id: 'minimal', name: 'Studio Minimal', category: 'Minimal', layout: 'list', font: 'sans', background: '#f7f8f6', foreground: '#202824', accent: '#3f6457', card: '#ffffff', radius: 10, gap: 12, padding: 18, width: 560, header: 'center', description: 'Open space, quiet color, and direct links.' },
    { id: 'editorial', name: 'Editorial', category: 'Minimal', layout: 'editorial', font: 'serif', background: '#f4efe5', foreground: '#302b24', accent: '#76563c', card: '#fbf8f1', radius: 2, gap: 26, padding: 28, width: 720, header: 'left', description: 'A considered reading column with a magazine-like rhythm.' },
    { id: 'monochrome', name: 'Monochrome', category: 'Minimal', layout: 'editorial', font: 'sans', background: '#f5f5f3', foreground: '#181a19', accent: '#242725', card: '#ffffff', radius: 0, gap: 10, padding: 22, width: 560, header: 'center', description: 'Black, white, and strong typographic hierarchy.' },
    { id: 'soft-paper', name: 'Soft Paper', category: 'Minimal', layout: 'list', font: 'serif', background: '#eee7d9', foreground: '#42392f', accent: '#7e5d43', card: '#faf7f0', radius: 3, gap: 18, padding: 24, width: 620, header: 'left', description: 'Warm paper tones and precise editorial spacing.' },
    { id: 'bento', name: 'Creator Bento', category: 'Creator', layout: 'bento', font: 'sans', background: '#e8efeb', foreground: '#172a24', accent: '#246653', card: '#ffffff', radius: 14, gap: 14, padding: 22, width: 900, header: 'split', description: 'A flexible grid for a mix of links, projects, and stories.' },
    { id: 'studio', name: 'Influencer Studio', category: 'Creator', layout: 'cards', font: 'sans', background: '#f7eee2', foreground: '#302a24', accent: '#a15b35', card: '#fffaf4', radius: 14, gap: 18, padding: 22, width: 680, header: 'split', description: 'A strong creator header above polished content cards.' },
    { id: 'visual-portfolio', name: 'Visual Portfolio', category: 'Portfolio', layout: 'bento', font: 'sans', background: '#e7ece8', foreground: '#1c2923', accent: '#315f4b', card: '#fdfefd', radius: 8, gap: 12, padding: 18, width: 920, header: 'left', description: 'An image-led project grid with room for featured work.' },
    { id: 'video-creator', name: 'Video Creator', category: 'Creator', layout: 'cards', font: 'sans', background: '#18221f', foreground: '#f5f7f5', accent: '#9bd5b6', card: '#26332e', radius: 12, gap: 16, padding: 20, width: 720, header: 'left', description: 'A dark, media-first home for video and channel links.' },
    { id: 'aurora', name: 'Aurora', category: 'Aesthetic', layout: 'list', font: 'sans', background: '#d8eee8', foreground: '#17382f', accent: '#17624e', card: '#f8fffc', radius: 20, gap: 16, padding: 20, width: 580, header: 'center', backgroundType: 'gradient', gradientEnd: '#dcebea', description: 'Soft green and sky tones with a gentle illuminated canvas.' },
    { id: 'glass', name: 'Glass Studio', category: 'Aesthetic', layout: 'grid', font: 'sans', background: '#dce8e4', foreground: '#20342f', accent: '#427269', card: '#f7fcfa', radius: 18, gap: 18, padding: 22, width: 740, header: 'center', glass: true, description: 'Layered, translucent cards with readable contrast.' },
    { id: 'pastel', name: 'Soft Bloom', category: 'Aesthetic', layout: 'grid', font: 'serif', background: '#f5e6dd', foreground: '#49352c', accent: '#a7524b', card: '#fffaf5', radius: 20, gap: 18, padding: 22, width: 680, header: 'center', description: 'Soft peach surfaces and a light two-column rhythm.' },
    { id: 'midnight', name: 'Midnight', category: 'Dark', layout: 'cards', font: 'sans', background: '#121c1a', foreground: '#f1f6f3', accent: '#a4d7bd', card: '#1d2a26', radius: 12, gap: 14, padding: 22, width: 640, header: 'left', description: 'Deep evergreen surfaces and crisp, high-contrast links.' },
    { id: 'developer', name: 'Developer', category: 'Portfolio', layout: 'list', font: 'mono', background: '#101c17', foreground: '#d9fbe9', accent: '#a3e6bf', card: '#172b22', radius: 8, gap: 8, padding: 16, width: 720, header: 'left', description: 'A compact portfolio for code, projects, and technical writing.' },
    { id: 'business', name: 'Personal Brand', category: 'Business', layout: 'list', font: 'sans', background: '#eaf0ed', foreground: '#1c302a', accent: '#326b59', card: '#ffffff', radius: 8, gap: 12, padding: 20, width: 640, header: 'split', description: 'A polished profile with space for services and contact.' },
    { id: 'agency-studio', name: 'Agency Studio', category: 'Business', layout: 'grid', font: 'sans', background: '#edf0ea', foreground: '#273129', accent: '#596d43', card: '#ffffff', radius: 6, gap: 14, padding: 20, width: 860, header: 'left', description: 'Clear service links, selected work, and inquiry actions.' },
    { id: 'digital', name: 'Digital Storefront', category: 'Business', layout: 'cards', font: 'sans', background: '#e8eeeb', foreground: '#1c3029', accent: '#267159', card: '#ffffff', radius: 12, gap: 20, padding: 24, width: 760, header: 'left', description: 'Product and affiliate cards with clear calls to action.' },
    { id: 'brutalism', name: 'Neo Brutalism', category: 'Aesthetic', layout: 'grid', font: 'mono', background: '#f6cf63', foreground: '#111827', accent: '#236b5a', card: '#ffffff', radius: 0, gap: 20, padding: 20, width: 800, header: 'left', shadow: 'hard', description: 'Square geometry, offset ink shadows, and unapologetic contrast.' },
  ];
  const socialHosts = { 'instagram.com': 'Instagram', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'linkedin.com': 'LinkedIn', 'github.com': 'GitHub', 'x.com': 'X', 'twitter.com': 'X', 'facebook.com': 'Facebook', 'tiktok.com': 'TikTok', 'threads.net': 'Threads', 'threads.com': 'Threads', 'discord.com': 'Discord', 'discord.gg': 'Discord', 't.me': 'Telegram', 'wa.me': 'WhatsApp', 'whatsapp.com': 'WhatsApp', 'twitch.tv': 'Twitch', 'open.spotify.com': 'Spotify', 'spotify.com': 'Spotify', 'pinterest.com': 'Pinterest', 'snapchat.com': 'Snapchat', 'reddit.com': 'Reddit', 'medium.com': 'Medium', 'substack.com': 'Substack' };
  function recognizeSocial(value) {
    try { const host = new URL(value).hostname.toLowerCase().replace(/^www\./, ''); return socialHosts[host] || 'Website'; } catch { return 'Website'; }
  }
  function contrast(a, b) {
    const luminance = hex => { const rgb = (hex || '#000000').replace('#', '').match(/.{2}/g).map(v => { const n = parseInt(v, 16) / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722; };
    const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
  }
  return { blocks, templates, recognizeSocial, contrast };
});
