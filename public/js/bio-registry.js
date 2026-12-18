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
    updates: { label: 'Creator updates', group: 'Creator', fields: [title, text, items] },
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
    { id: 'minimal', name: 'Pure White', category: 'Minimal', layout: 'list', font: 'sans', background: '#ffffff', foreground: '#202124', accent: '#425b76', card: '#f7f8fa', radius: 18, gap: 12, padding: 18, width: 560, header: 'center', styleId: 'pure-white', description: 'A bright, quiet page with generous type and soft link surfaces.' },
    { id: 'editorial', name: 'Studio Serif', category: 'Minimal', layout: 'editorial', font: 'serif', background: '#f4efe5', foreground: '#302b24', accent: '#76563c', card: '#fbf8f1', radius: 2, gap: 26, padding: 28, width: 720, header: 'left', styleId: 'studio-serif', description: 'A considered serif reading column with warm, deliberate spacing.' },
    { id: 'monochrome', name: 'Obsidian', category: 'Dark', layout: 'editorial', font: 'sans', background: '#17191b', foreground: '#f4f3ef', accent: '#d9d6cf', card: '#222427', radius: 8, gap: 12, padding: 22, width: 600, header: 'center', styleId: 'obsidian', description: 'A precise monochrome stage with quiet silver details.' },
    { id: 'creator-answers', name: 'Creator Answers', category: 'Creator', layout: 'cards', font: 'sans', background: '#19191c', foreground: '#f7f6fa', accent: '#c7a6ff', card: '#39393e', radius: 12, gap: 14, padding: 18, width: 520, header: 'center', backgroundType: 'gradient', gradientEnd: '#211b27', description: 'A dark, centered creator profile with glowing, authored FAQs and clear links.' },
    { id: 'soft-paper', name: 'Soft Paper', category: 'Minimal', layout: 'list', font: 'serif', background: '#eee7d9', foreground: '#42392f', accent: '#7e5d43', card: '#faf7f0', radius: 3, gap: 18, padding: 24, width: 620, header: 'left', description: 'Warm paper tones and precise editorial spacing.' },
    { id: 'bento', name: 'Creator Bento', category: 'Creator', layout: 'bento', font: 'sans', background: '#e8efeb', foreground: '#172a24', accent: '#246653', card: '#ffffff', radius: 14, gap: 14, padding: 22, width: 900, header: 'split', description: 'A flexible grid for a mix of links, projects, and stories.' },
    { id: 'studio', name: 'Influencer Studio', category: 'Creator', layout: 'cards', font: 'sans', background: '#f7eee2', foreground: '#302a24', accent: '#a15b35', card: '#fffaf4', radius: 14, gap: 18, padding: 22, width: 680, header: 'split', description: 'A strong creator header above polished content cards.' },
    { id: 'visual-portfolio', name: 'Visual Portfolio', category: 'Portfolio', layout: 'bento', font: 'sans', background: '#e7ece8', foreground: '#1c2923', accent: '#315f4b', card: '#fdfefd', radius: 8, gap: 12, padding: 18, width: 920, header: 'left', description: 'An image-led project grid with room for featured work.' },
    { id: 'video-creator', name: 'Video Creator', category: 'Creator', layout: 'cards', font: 'sans', background: '#18221f', foreground: '#f5f7f5', accent: '#9bd5b6', card: '#26332e', radius: 12, gap: 16, padding: 20, width: 720, header: 'left', description: 'A dark, media-first home for video and channel links.' },
    { id: 'aurora', name: 'Aurora', category: 'Aesthetic', layout: 'list', font: 'sans', background: '#d8eee8', foreground: '#17382f', accent: '#17624e', card: '#f8fffc', radius: 20, gap: 16, padding: 20, width: 580, header: 'center', backgroundType: 'gradient', gradientEnd: '#dcebea', description: 'Soft green and sky tones with a gentle illuminated canvas.' },
    { id: 'glass', name: 'Frosted Studio', category: 'Aesthetic', layout: 'grid', font: 'sans', background: '#dce7ef', foreground: '#213546', accent: '#2d6a83', card: '#f7fbfd', radius: 24, gap: 16, padding: 20, width: 760, header: 'split', styleId: 'frosted-studio', glass: true, description: 'Cool, layered surfaces with a clear editorial profile and roomy cards.' },
    { id: 'pastel', name: 'Soft Bloom', category: 'Aesthetic', layout: 'grid', font: 'serif', background: '#f5e6dd', foreground: '#49352c', accent: '#a7524b', card: '#fffaf5', radius: 20, gap: 18, padding: 22, width: 680, header: 'center', description: 'Soft peach surfaces and a light two-column rhythm.' },
    { id: 'midnight', name: 'Midnight', category: 'Dark', layout: 'cards', font: 'sans', background: '#121c1a', foreground: '#f1f6f3', accent: '#a4d7bd', card: '#1d2a26', radius: 12, gap: 14, padding: 22, width: 640, header: 'left', description: 'Deep evergreen surfaces and crisp, high-contrast links.' },
    { id: 'developer', name: 'Developer Bento', category: 'Portfolio', layout: 'bento', font: 'mono', background: '#101715', foreground: '#e4f3ed', accent: '#a0e3c0', card: '#1a2722', radius: 10, gap: 12, padding: 18, width: 900, header: 'left', styleId: 'developer-bento', description: 'A compact project grid for code, selected work, writing, and contact.' },
    { id: 'business', name: 'Personal Brand', category: 'Business', layout: 'list', font: 'sans', background: '#eaf0ed', foreground: '#1c302a', accent: '#326b59', card: '#ffffff', radius: 8, gap: 12, padding: 20, width: 640, header: 'split', description: 'A polished profile with space for services and contact.' },
    { id: 'agency-studio', name: 'Agency Studio', category: 'Business', layout: 'grid', font: 'sans', background: '#edf0ea', foreground: '#273129', accent: '#596d43', card: '#ffffff', radius: 6, gap: 14, padding: 20, width: 860, header: 'left', description: 'Clear service links, selected work, and inquiry actions.' },
    { id: 'digital', name: 'Digital Storefront', category: 'Business', layout: 'cards', font: 'sans', background: '#e8eeeb', foreground: '#1c3029', accent: '#267159', card: '#ffffff', radius: 12, gap: 20, padding: 24, width: 760, header: 'left', description: 'Product and affiliate cards with clear calls to action.' },
    { id: 'brutalism', name: 'Neo Brutalism', category: 'Aesthetic', layout: 'grid', font: 'mono', background: '#f6cf63', foreground: '#111827', accent: '#236b5a', card: '#ffffff', radius: 0, gap: 20, padding: 20, width: 800, header: 'left', shadow: 'hard', description: 'Square geometry, offset ink shadows, and unapologetic contrast.' },
    { id: 'emerald-minimal', name: 'Emerald Minimal', category: 'Minimal', layout: 'list', font: 'sans', background: '#f2f7f2', foreground: '#183c2d', accent: '#176345', card: '#ffffff', radius: 28, gap: 12, padding: 16, width: 600, header: 'center', description: 'Crisp white cards and deep green pill-shaped calls to action.' },
    { id: 'social-spectrum', name: 'Social Spectrum', category: 'Creator', layout: 'grid', font: 'sans', background: '#f4f2fa', foreground: '#292637', accent: '#6547bd', card: '#ffffff', radius: 18, gap: 14, padding: 18, width: 760, header: 'center', description: 'A colorful social-first profile with clear platform destinations.' },
    { id: 'creator-spotlight', name: 'Creator Spotlight', category: 'Creator', layout: 'cards', font: 'sans', background: '#f5eee9', foreground: '#30231e', accent: '#a04730', card: '#fffdfb', radius: 16, gap: 18, padding: 22, width: 720, header: 'split', description: 'A distinct creator introduction above a ranked set of featured work.' },
    { id: 'influencer-glow', name: 'Influencer Glow', category: 'Creator', layout: 'cards', font: 'sans', background: '#faeaf2', foreground: '#46253a', accent: '#a83b78', card: '#fff8fc', radius: 22, gap: 16, padding: 20, width: 660, header: 'center', backgroundType: 'gradient', gradientEnd: '#eee8fa', description: 'Soft rose and lilac light with polished, high-contrast content cards.' },
    { id: 'digital-creator', name: 'Digital Creator', category: 'Creator', layout: 'grid', font: 'sans', background: '#e8f1f7', foreground: '#17364a', accent: '#146589', card: '#fafdff', radius: 10, gap: 12, padding: 18, width: 760, header: 'left', description: 'A clean, modern hub for videos, social channels, and new releases.' },
    { id: 'ocean-glass', name: 'Ocean Glass', category: 'Aesthetic', layout: 'cards', font: 'sans', background: '#143e59', foreground: '#f3fbff', accent: '#a4e4e5', card: '#245875', radius: 20, gap: 16, padding: 20, width: 680, header: 'center', backgroundType: 'gradient', gradientEnd: '#1c5570', glass: true, description: 'Blue-hour color and translucent surfaces with clear readable type.' },
    { id: 'midnight-sky', name: 'Midnight Sky', category: 'Dark', layout: 'list', font: 'serif', background: '#101629', foreground: '#f3f1ff', accent: '#c6b7ff', card: '#1b2238', radius: 16, gap: 14, padding: 20, width: 620, header: 'center', backgroundType: 'gradient', gradientEnd: '#252447', description: 'A calm night-sky canvas with subtle star-like detail and luminous links.' },
    { id: 'product-showcase', name: 'Product Showcase', category: 'Business', layout: 'bento', font: 'sans', background: '#f0f1ec', foreground: '#242a25', accent: '#556f4b', card: '#ffffff', radius: 12, gap: 14, padding: 20, width: 900, header: 'split', description: 'A product-led storefront that gives launches and featured offers room.' },
    { id: 'modern-magazine', name: 'Modern Magazine', category: 'Portfolio', layout: 'editorial', font: 'serif', background: '#f4f1eb', foreground: '#292b2b', accent: '#ad4b36', card: '#fbfaf7', radius: 2, gap: 24, padding: 26, width: 760, header: 'left', description: 'A strong reading column with editorial scale and carefully spaced stories.' },
    { id: 'luxury-noir', name: 'Luxury Noir', category: 'Dark', layout: 'editorial', font: 'serif', background: '#171614', foreground: '#f3eee2', accent: '#d7bd83', card: '#211f1b', radius: 4, gap: 20, padding: 24, width: 680, header: 'center', description: 'Warm metallic accents, quiet rules, and a refined dark reading rhythm.' },
    { id: 'fashion-editorial', name: 'Fashion Editorial', category: 'Portfolio', layout: 'editorial', font: 'serif', background: '#eee8e2', foreground: '#29231f', accent: '#86543f', card: '#f8f5f1', radius: 0, gap: 22, padding: 24, width: 820, header: 'left', description: 'Image-led profile space with a composed, magazine-like content flow.' },
    { id: 'bubblegum', name: 'Bubblegum', category: 'Aesthetic', layout: 'grid', font: 'sans', background: '#ffe4ef', foreground: '#4a1d36', accent: '#b22e72', card: '#fff7fb', radius: 24, gap: 14, padding: 20, width: 720, header: 'center', description: 'Bright candy colors, rounded cards, and playful but readable hierarchy.' },
    { id: 'musician-studio', name: 'Musician Studio', category: 'Creator', layout: 'cards', font: 'sans', background: '#201b1a', foreground: '#fff7f1', accent: '#ff986f', card: '#302725', radius: 10, gap: 16, padding: 20, width: 760, header: 'left', description: 'An album-ready stage for streaming links, releases, and tour updates.' },
    { id: 'retro-wave', name: 'Retro Wave', category: 'Aesthetic', layout: 'cards', font: 'sans', background: '#21163f', foreground: '#fff2fa', accent: '#ffb0cf', card: '#34235b', radius: 6, gap: 14, padding: 18, width: 720, header: 'center', backgroundType: 'gradient', gradientEnd: '#6d315e', description: 'A graphic dusk palette with bold dividers and nostalgic color blocking.' },
    { id: 'pixel-club', name: 'Pixel Club', category: 'Aesthetic', layout: 'grid', font: 'mono', background: '#171b35', foreground: '#f4f4ff', accent: '#c1ff72', card: '#242b4a', radius: 0, gap: 12, padding: 18, width: 800, header: 'left', description: 'A clean arcade-inspired grid with pixel edges and high-contrast labels.' },
    { id: 'pop-art', name: 'Pop Art', category: 'Aesthetic', layout: 'grid', font: 'sans', background: '#fff0a8', foreground: '#21214a', accent: '#d43357', card: '#ffffff', radius: 8, gap: 16, padding: 20, width: 820, header: 'split', description: 'Confident color blocks and graphic shapes for creators with a bold point of view.' },
    { id: 'podcast-studio', name: 'Podcast Studio', category: 'Creator', layout: 'cards', font: 'sans', background: '#201c26', foreground: '#fbf5ef', accent: '#f2a36f', card: '#2c2634', radius: 12, gap: 16, padding: 20, width: 760, header: 'left', description: 'A listening-first home for episodes, show notes, and subscription links.' },
    { id: 'artist-canvas', name: 'Artist Canvas', category: 'Portfolio', layout: 'bento', font: 'serif', background: '#f2eee8', foreground: '#2f2924', accent: '#a4503a', card: '#fffdf9', radius: 8, gap: 12, padding: 18, width: 920, header: 'left', description: 'A flexible gallery-led layout for artwork, commissions, and process notes.' },
    { id: 'botanical', name: 'Botanical', category: 'Aesthetic', layout: 'list', font: 'serif', background: '#e8eee3', foreground: '#27392b', accent: '#55764f', card: '#f6f8f1', radius: 18, gap: 14, padding: 20, width: 640, header: 'center', description: 'Leafy greens and soft organic surfaces with calm, readable typography.' },
    { id: 'sunset', name: 'Sunset', category: 'Aesthetic', layout: 'cards', font: 'sans', background: '#f5a17d', foreground: '#3b2532', accent: '#843d59', card: '#fff1e8', radius: 18, gap: 16, padding: 20, width: 680, header: 'center', backgroundType: 'gradient', gradientEnd: '#f7d49a', description: 'A warm horizon palette with clear, sunlit creator cards.' },
    { id: 'festive-studio', name: 'Festive Studio', category: 'Aesthetic', layout: 'list', font: 'serif', background: '#173b35', foreground: '#fff8e9', accent: '#e9bd73', card: '#214c42', radius: 14, gap: 14, padding: 20, width: 660, header: 'center', description: 'Evergreen and warm gold with restrained seasonal light.' },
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
