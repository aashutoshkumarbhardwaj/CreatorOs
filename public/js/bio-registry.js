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
    { id: 'minimal', name: 'Pure White', category: 'Minimal', layout: 'list', font: 'sans', background: '#ffffff', foreground: '#202124', accent: '#425b76', card: '#fdfdfe', radius: 16, gap: 12, padding: 18, width: 560, header: 'center', styleId: 'pure-white', portrait: 3, description: 'A bright, quiet page with generous type and soft link surfaces.' },
    { id: 'editorial', name: 'Studio Serif', category: 'Minimal', layout: 'editorial', font: 'serif', background: '#f9f1df', foreground: '#192334', accent: '#86401f', card: '#fff9ed', radius: 0, gap: 26, padding: 28, width: 720, header: 'left', styleId: 'studio-serif', portrait: 7, description: 'A considered serif reading column with warm, deliberate spacing.' },
    { id: 'monochrome', name: 'Obsidian', category: 'Dark', layout: 'editorial', font: 'sans', background: '#141416', foreground: '#f8f8fa', accent: '#d2d2e4', card: '#262629', radius: 4, gap: 12, padding: 22, width: 600, header: 'center', styleId: 'obsidian', portrait: 1, description: 'A precise monochrome stage with quiet silver details.' },
    { id: 'creator-answers', name: 'Creator Answers', category: 'Creator', layout: 'cards', font: 'sans', background: '#27134d', foreground: '#fcf9ff', accent: '#e6caff', card: '#512d8a', radius: 24, gap: 14, padding: 18, width: 520, header: 'center', backgroundType: 'gradient', gradientEnd: '#211b27', portrait: 5, description: 'A dark, centered creator profile with glowing, authored FAQs and clear links.' },
    { id: 'soft-paper', name: 'Soft Paper', category: 'Minimal', layout: 'list', font: 'serif', background: '#fff3d9', foreground: '#49311e', accent: '#7b4228', card: '#fffaf0', radius: 2, gap: 18, padding: 24, width: 620, header: 'left', portrait: 8, description: 'Warm paper tones and precise editorial spacing.' },
    { id: 'bento', name: 'Creator Bento', category: 'Creator', layout: 'bento', font: 'sans', background: '#d6f6e3', foreground: '#102f26', accent: '#20563a', card: '#f7fff8', radius: 18, gap: 14, padding: 22, width: 900, header: 'split', portrait: 6, description: 'A flexible grid for a mix of links, projects, and stories.' },
    { id: 'studio', name: 'Influencer Studio', category: 'Creator', layout: 'cards', font: 'sans', background: '#ffdec2', foreground: '#582419', accent: '#833528', card: '#fff4df', radius: 36, gap: 18, padding: 22, width: 680, header: 'split', portrait: 0, description: 'A strong creator header above polished content cards.' },
    { id: 'visual-portfolio', name: 'Visual Portfolio', category: 'Portfolio', layout: 'bento', font: 'sans', background: '#183548', foreground: '#ffffff', accent: '#d0f5ff', card: '#1c4056', radius: 4, gap: 12, padding: 18, width: 920, header: 'left', portrait: 4, description: 'An image-led project grid with room for featured work.' },
    { id: 'video-creator', name: 'Video Creator', category: 'Creator', layout: 'cards', font: 'sans', background: '#151415', foreground: '#ffffff', accent: '#ffb4a2', card: '#332729', radius: 9, gap: 16, padding: 20, width: 720, header: 'left', portrait: 2, description: 'A dark, media-first home for video and channel links.' },
    { id: 'aurora', name: 'Aurora', category: 'Aesthetic', layout: 'list', font: 'sans', background: '#10334a', foreground: '#f0ffff', accent: '#8affdb', card: '#184a59', radius: 36, gap: 16, padding: 20, width: 580, header: 'center', backgroundType: 'gradient', gradientEnd: '#134151', portrait: 7, description: 'A mint aurora above layered blue peaks and translucent links.' },
    { id: 'glass', name: 'Frosted Studio', category: 'Aesthetic', layout: 'grid', font: 'sans', background: '#ddecff', foreground: '#172a52', accent: '#264586', card: '#f4faff', radius: 20, gap: 16, padding: 20, width: 760, header: 'split', styleId: 'frosted-studio', glass: true, portrait: 3, description: 'Cool, layered surfaces with a clear editorial profile and roomy cards.' },
    { id: 'pastel', name: 'Soft Bloom', category: 'Aesthetic', layout: 'grid', font: 'serif', background: '#ffeada', foreground: '#502849', accent: '#89445c', card: '#fffdf4', radius: 35, gap: 18, padding: 22, width: 680, header: 'center', portrait: 0, description: 'Soft peach surfaces and a light two-column rhythm.' },
    { id: 'midnight', name: 'Midnight', category: 'Dark', layout: 'cards', font: 'sans', background: '#102c30', foreground: '#f0fcf8', accent: '#b0e0d0', card: '#193c40', radius: 8, gap: 14, padding: 22, width: 640, header: 'left', portrait: 1, description: 'Deep evergreen surfaces and crisp, high-contrast links.' },
    { id: 'developer', name: 'Developer Bento', category: 'Portfolio', layout: 'bento', font: 'mono', background: '#0b181b', foreground: '#dfffee', accent: '#5affb0', card: '#11292a', radius: 6, gap: 12, padding: 18, width: 900, header: 'left', styleId: 'developer-bento', portrait: 6, description: 'A compact project grid for code, selected work, writing, and contact.' },
    { id: 'business', name: 'Personal Brand', category: 'Business', layout: 'list', font: 'sans', background: '#e8f1ff', foreground: '#102b5e', accent: '#22488c', card: '#ffffff', radius: 8, gap: 12, padding: 20, width: 640, header: 'split', portrait: 8, description: 'A polished profile with space for services and contact.' },
    { id: 'agency-studio', name: 'Agency Studio', category: 'Business', layout: 'grid', font: 'sans', background: '#fff7df', foreground: '#1d1b1b', accent: '#1539b4', card: '#ffffff', radius: 0, gap: 14, padding: 20, width: 860, header: 'left', portrait: 4, description: 'Clear service links, selected work, and inquiry actions.' },
    { id: 'digital', name: 'Digital Storefront', category: 'Business', layout: 'cards', font: 'sans', background: '#eadfff', foreground: '#312050', accent: '#683ab7', card: '#fffbff', radius: 12, gap: 20, padding: 24, width: 760, header: 'left', portrait: 5, description: 'Product and affiliate cards with clear calls to action.' },
    { id: 'brutalism', name: 'Neo Brutalism', category: 'Aesthetic', layout: 'grid', font: 'mono', background: '#ffda37', foreground: '#141217', accent: '#523274', card: '#ffffff', radius: 0, gap: 20, padding: 20, width: 800, header: 'left', shadow: 'hard', portrait: 2, description: 'Square geometry, offset ink shadows, and unapologetic contrast.' },
    { id: 'emerald-minimal', name: 'Emerald Minimal', category: 'Minimal', layout: 'list', font: 'sans', background: '#073c2b', foreground: '#fcf6db', accent: '#f7da94', card: '#15543e', radius: 36, gap: 12, padding: 16, width: 600, header: 'center', portrait: 0, description: 'Gilded arches and leafy green links on an emerald backdrop.' },
    { id: 'social-spectrum', name: 'Social Spectrum', category: 'Creator', layout: 'grid', font: 'sans', background: '#f7f2ff', foreground: '#291856', accent: '#5534aa', card: '#ffffff', radius: 30, gap: 14, padding: 18, width: 760, header: 'center', portrait: 3, description: 'A colorful social-first profile with clear platform destinations.' },
    { id: 'creator-spotlight', name: 'Creator Spotlight', category: 'Creator', layout: 'cards', font: 'sans', background: '#271c19', foreground: '#fff5da', accent: '#ffd585', card: '#4a3121', radius: 6, gap: 18, padding: 22, width: 720, header: 'split', portrait: 2, description: 'A distinct creator introduction above a ranked set of featured work.' },
    { id: 'influencer-glow', name: 'Influencer Glow', category: 'Creator', layout: 'cards', font: 'sans', background: '#fbd5ec', foreground: '#551633', accent: '#922464', card: '#fff8fc', radius: 34, gap: 16, padding: 20, width: 660, header: 'center', backgroundType: 'gradient', gradientEnd: '#eee8fa', portrait: 5, description: 'Soft rose and lilac light with polished, high-contrast content cards.' },
    { id: 'digital-creator', name: 'Digital Creator', category: 'Creator', layout: 'grid', font: 'sans', background: '#1637b8', foreground: '#ffffff', accent: '#e2ff86', card: '#102d90', radius: 10, gap: 12, padding: 18, width: 760, header: 'left', portrait: 6, description: 'A clean, modern hub for videos, social channels, and new releases.' },
    { id: 'ocean-glass', name: 'Ocean Glass', category: 'Aesthetic', layout: 'cards', font: 'sans', background: '#083858', foreground: '#f3fbff', accent: '#a4e4e5', card: '#114566', radius: 34, gap: 16, padding: 20, width: 680, header: 'center', backgroundType: 'gradient', gradientEnd: '#1c5570', glass: true, portrait: 1, description: 'Blue-hour color and translucent surfaces with clear readable type.' },
    { id: 'midnight-sky', name: 'Midnight Sky', category: 'Dark', layout: 'list', font: 'serif', background: '#151936', foreground: '#f9f7ff', accent: '#e2cdff', card: '#2f2b60', radius: 14, gap: 14, padding: 20, width: 620, header: 'center', backgroundType: 'gradient', gradientEnd: '#252447', portrait: 7, description: 'A calm night-sky canvas with subtle star-like detail and luminous links.' },
    { id: 'product-showcase', name: 'Product Showcase', category: 'Business', layout: 'bento', font: 'sans', background: '#ffe8cc', foreground: '#4b250f', accent: '#8d390c', card: '#fffefd', radius: 12, gap: 14, padding: 20, width: 900, header: 'split', portrait: 8, description: 'A product-led storefront that gives launches and featured offers room.' },
    { id: 'modern-magazine', name: 'Modern Magazine', category: 'Portfolio', layout: 'editorial', font: 'serif', background: '#fffaf0', foreground: '#23191c', accent: '#a01626', card: '#ffffff', radius: 0, gap: 24, padding: 26, width: 760, header: 'left', portrait: 3, description: 'A strong reading column with editorial scale and carefully spaced stories.' },
    { id: 'luxury-noir', name: 'Luxury Noir', category: 'Dark', layout: 'editorial', font: 'serif', background: '#12110e', foreground: '#fdf3da', accent: '#f4cd81', card: '#25201a', radius: 1, gap: 20, padding: 24, width: 680, header: 'center', portrait: 0, description: 'Warm metallic accents, quiet rules, and a refined dark reading rhythm.' },
    { id: 'fashion-editorial', name: 'Fashion Editorial', category: 'Portfolio', layout: 'editorial', font: 'serif', background: '#f9d4cd', foreground: '#45192b', accent: '#822237', card: '#fff5ee', radius: 0, gap: 22, padding: 24, width: 820, header: 'left', portrait: 5, description: 'Image-led profile space with a composed, magazine-like content flow.' },
    { id: 'bubblegum', name: 'Bubblegum', category: 'Aesthetic', layout: 'grid', font: 'sans', background: '#ffc6e3', foreground: '#541536', accent: '#952361', card: '#fff6ff', radius: 36, gap: 14, padding: 20, width: 720, header: 'center', portrait: 7, description: 'Bright candy colors, rounded cards, and playful but readable hierarchy.' },
    { id: 'musician-studio', name: 'Musician Studio', category: 'Creator', layout: 'cards', font: 'sans', background: '#26181d', foreground: '#fff4e6', accent: '#ffbb8e', card: '#462727', radius: 8, gap: 16, padding: 20, width: 760, header: 'left', portrait: 2, description: 'An album-ready stage for streaming links, releases, and tour updates.' },
    { id: 'retro-wave', name: 'Retro Wave', category: 'Aesthetic', layout: 'cards', font: 'sans', background: '#251147', foreground: '#fff6ff', accent: '#ffafe3', card: '#391967', radius: 5, gap: 14, padding: 18, width: 720, header: 'center', backgroundType: 'gradient', gradientEnd: '#6d315e', portrait: 4, description: 'A graphic dusk palette with bold dividers and nostalgic color blocking.' },
    { id: 'pixel-club', name: 'Pixel Club', category: 'Aesthetic', layout: 'grid', font: 'mono', background: '#191645', foreground: '#f9faff', accent: '#c1ff72', card: '#2c2661', radius: 0, gap: 12, padding: 18, width: 800, header: 'left', portrait: 6, description: 'A clean arcade-inspired grid with pixel edges and high-contrast labels.' },
    { id: 'pop-art', name: 'Pop Art', category: 'Aesthetic', layout: 'grid', font: 'sans', background: '#ffe34c', foreground: '#1b143d', accent: '#782050', card: '#ffffff', radius: 5, gap: 16, padding: 20, width: 820, header: 'split', portrait: 8, description: 'Confident color blocks and graphic shapes for creators with a bold point of view.' },
    { id: 'podcast-studio', name: 'Podcast Studio', category: 'Creator', layout: 'cards', font: 'sans', background: '#281830', foreground: '#fff6e8', accent: '#ffb65c', card: '#432449', radius: 36, gap: 16, padding: 20, width: 760, header: 'left', portrait: 1, description: 'A listening-first home for episodes, show notes, and subscription links.' },
    { id: 'artist-canvas', name: 'Artist Canvas', category: 'Portfolio', layout: 'bento', font: 'serif', background: '#fff6e2', foreground: '#29223a', accent: '#923216', card: '#fffefa', radius: 3, gap: 12, padding: 18, width: 920, header: 'left', portrait: 4, description: 'A flexible gallery-led layout for artwork, commissions, and process notes.' },
    { id: 'botanical', name: 'Botanical', category: 'Aesthetic', layout: 'list', font: 'serif', background: '#f7f1dd', foreground: '#1b3a27', accent: '#326240', card: '#fffdf2', radius: 22, gap: 14, padding: 20, width: 640, header: 'center', portrait: 0, description: 'Leafy greens and soft organic surfaces with calm, readable typography.' },
    { id: 'sunset', name: 'Sunset', category: 'Aesthetic', layout: 'cards', font: 'sans', background: '#ffb08e', foreground: '#4b1732', accent: '#862542', card: '#fff3cf', radius: 28, gap: 16, padding: 20, width: 680, header: 'center', backgroundType: 'gradient', gradientEnd: '#f7d49a', portrait: 7, description: 'A warm horizon palette with clear, sunlit creator cards.' },
    { id: 'festive-studio', name: 'Festive Studio', category: 'Aesthetic', layout: 'list', font: 'serif', background: '#073d3c', foreground: '#fff5d9', accent: '#ffdd90', card: '#16514a', radius: 12, gap: 14, padding: 20, width: 660, header: 'center', portrait: 5, description: 'Evergreen and warm gold with restrained seasonal light.' },
  ];
  // The same opt-in collection powers both resource pages and Smart Bio.
  const signature = [
    ['sky-ticket', 'Sky Ticket', '#1abaff', '#002b48', '#ffea12', 0, 'Sun-yellow tickets with scalloped edges on bright blue.'],
    ['ink-press', 'Ink Press', '#f5efe0', '#1a1930', '#f5efe0', 3, 'Retro type, printed paper and ink outlines.'],
    ['winter-radio', 'Winter Radio', '#09251b', '#ffffff', '#23673e', 36, 'Evergreen branches, ornaments and music buttons.'],
    ['cloud-soft', 'Cloud Soft', '#f7f7f8', '#28282c', '#ffffff', 36, 'White floating pills with soft shadows.'],
    ['rain-window', 'Rain Window', '#112938', '#ffffff', '#324656', 36, 'Rain on glass, blue lights and frosted links.'],
    ['pink-pop', 'Pink Pop', '#ff52a1', '#37142b', '#ffffff', 8, 'Candy pink polka dots and white rounded buttons.'],
    ['green-room', 'Green Room', '#ffffff', '#00602f', '#f3fff8', 36, 'Crisp white with saturated green links.'],
    ['pride-arc', 'Pride Arc', '#173998', '#ffffff', '#183c95', 36, 'A rainbow horizon, stickers and a cobalt grid.'],
    ['kraft-paper', 'Kraft Paper', '#dcb887', '#3a2017', '#fffcf7', 4, 'Torn paper edges, warm kraft textures and colored icons.'],
  ].map(([id, name, background, foreground, card, radius, description], portrait) => ({
    id, name, category: 'Signature', layout: 'list', header: 'center', width: 510,
    font: id === 'ink-press' ? 'mono' : 'sans', foreground, accent: foreground,
    background, card, radius, gap: 16, padding: 16, description, portrait,
  }));
  templates.push(...signature);
  function templateSample(t) {
    const example = {
      'minimal': ['Eve Park', 'Design with space to breathe.', ['Portfolio', 'Studio notes', 'Work with me', 'Instagram']],
      'editorial': ['Ari Thomas', 'Letters on art and place.', ['The Sunday letter', 'Selected essays', 'My bookshelf', 'Speaking']],
      'monochrome': ['Dev Sen', 'Architecture in black and white.', ['Selected works', 'Print editions', 'Studio journal', 'Enquiries']],
      'creator-answers': ['Answers with Mia', 'Your questions, every Friday.', ['Ask me anything', 'Latest answers', 'Join the community', 'Live sessions']],
      'soft-paper': ['Meera Das', 'Little notes from my desk.', ['Weekly letters', 'Reading log', 'Printables', 'Send me a note']],
      'bento': ['Milan Roy', 'Playful tools for everyday life.', ['My apps', 'Prototypes', 'Design files', 'Studio tour']],
      'studio': ['Isha Rao', 'Style stories from Jaipur.', ['Shop my edits', 'Travel journal', 'Brand partnerships', 'Instagram']],
      'visual-portfolio': ['Noor Patel', 'On the coast with my camera.', ['Coastal series', 'Portraits', 'Buy a print', 'Book a shoot']],
      'video-creator': ['Jude Singh', 'Stories in motion.', ['Watch my latest video', 'Subscribe on YouTube', 'Behind the scenes', 'My camera kit']],
      'aurora': ['Zoya Khan', 'Chasing the northern lights.', ['Travel diary', 'Photo presets', 'My gear', 'Join a trip']],
      'glass': ['Mika Lin', 'Motion, light and 3D.', ['Showreel', 'Free textures', '3D explorations', 'Collaborate']],
      'pastel': ['Tara Malik', 'Flowers for happy rooms.', ['Fresh bouquets', 'Seasonal picks', 'Workshops', 'Wedding flowers']],
      'midnight': ['Kiran Shah', 'Notes from the trail.', ['Trail maps', 'Field recordings', 'My backpack', 'Weekend walks']],
      'developer': ['Samir Patel', 'I build open source tools.', ['Projects', 'Read the docs', 'Dev notes', 'GitHub']],
      'business': ['Neha Shah', 'Helping founders grow.', ['Book a call', 'Case studies', 'Media kit', 'LinkedIn']],
      'agency-studio': ['Form Bureau', 'Independent brand studio.', ['Recent work', 'Studio services', 'Meet the team', 'Start a project']],
      'digital': ['Nina Shop', 'Templates for small teams.', ['Visit the store', 'Free starter kit', 'Best sellers', 'Customer support']],
      'brutalism': ['Max V', 'Type and loud ideas.', ['New drop', 'Stickers', 'Free fonts', 'My shop']],
      'emerald-minimal': ['Leela Iyer', 'Rituals for slow mornings.', ['Reserve a class', 'Guided meditation', 'Retreat calendar', 'My writing']],
      'social-spectrum': ['Kiki Roy', 'All my corners of the internet.', ['Instagram', 'YouTube', 'Join my community', 'Newsletter']],
      'creator-spotlight': ['Jay Kapoor', 'On stage and on the road.', ['Upcoming shows', 'Get tickets', 'Live clips', 'Bookings']],
      'influencer-glow': ['Riya Bose', 'Beauty in everyday moments.', ['My routine', 'Shop my looks', 'Makeup tutorials', 'Collaborations']],
      'digital-creator': ['Arun Nair', 'Design for the web.', ['Learn design', 'My latest video', 'Community', 'UI resources']],
      'ocean-glass': ['Adi Kumar', 'Exploring the sea, one dive at a time.', ['Dive with me', 'Ocean prints', 'Film archive', 'Conservation']],
      'midnight-sky': ['Luna Bose', 'A field guide to the stars.', ['Tonight’s sky', 'Moon calendar', 'Photography tips', 'Star maps']],
      'product-showcase': ['Made by Sia', 'Useful objects for your desk.', ['Shop new arrivals', 'Bundles', 'Our process', 'Track an order']],
      'modern-magazine': ['Studio Eight', 'A magazine about culture.', ['Current issue', 'Read interviews', 'Subscribe', 'Submit your work']],
      'luxury-noir': ['House of Ira', 'Fine jewellery, made by hand.', ['View collection', 'Bespoke pieces', 'Appointments', 'Our story']],
      'fashion-editorial': ['Mira Anand', 'Stylist and creative director.', ['Lookbook', 'Editorial work', 'Shop the edit', 'Contact']],
      'bubblegum': ['Lily Chen', 'Cute things for your desk.', ['Sticker club', 'New designs', 'Shop charms', 'Wallpapers']],
      'musician-studio': ['Aarav Paul', 'Vinyl nights and radio shows.', ['Listen on Spotify', 'Latest release', 'Live shows', 'Record store']],
      'retro-wave': ['Neon Drift', 'Synth sounds after dark.', ['Listen now', 'Music videos', 'Sample packs', 'Tour dates']],
      'pixel-club': ['Kabir Plays', 'Arcade nights.', ['Live stream', 'Join Discord', 'Game reviews', 'Merch']],
      'pop-art': ['Rumi Pop', 'Cartoons and comics.', ['Read the comic', 'Sketchbook', 'Print shop', 'Commissions']],
      'podcast-studio': ['Off Script', 'Real talk with creative people.', ['Latest episode', 'Apple Podcasts', 'Show notes', 'Be a guest']],
      'artist-canvas': ['Noa Ray', 'Paint and paper.', ['Originals', 'Prints', 'Studio classes', 'Commission a piece']],
      'botanical': ['Asha Garden', 'Growing a balcony jungle.', ['Plant care guides', 'Seed library', 'Garden tours', 'Monthly letter']],
      'sunset': ['Maya Flores', 'Island life, coast to coast.', ['Travel guides', 'Find a stay', 'Photo diary', 'Postcards']],
      'festive-studio': ['Diya Studio', 'A little light for every home.', ['Festive collection', 'Gift sets', 'Handmade lamps', 'Visit the studio']],
    }[t.id];
    const [name, bio, actions] = example || [
      ['Anika Rao', 'Simple style, side quests and sunshine.'],
      ['Rohan Dev', 'Helping you move better, feel stronger.'],
      ['Jai Rivers', 'Late nights, live sessions and new music.'],
      ['Mika Ellis', 'All my projects in one cozy spot.'],
      ['Sketch by Noor', 'Drawing new worlds on rainy days.'],
      ['Glam by Diya', 'Clean looks and bold color.'],
      ['Nick Chen', 'Always building, always sharing.'],
      ['Kai (they/them)', 'Art, identity and everyday stories.'],
      ['Reese Kim', 'Cozy reads and honest reviews.'],
    ][t.portrait];
    const titles = actions || {
      'winter-radio': ['Spotify', 'Apple Music', 'YouTube', 'Bandcamp', 'Join my newsletter'],
      'ink-press': ['YouTube workouts', 'Instagram', 'Free training guide', 'Book a class'],
      'rain-window': ['Follow me on Instagram', 'My latest sketches', 'Art portfolio', 'Buy me a coffee', 'Print shop'],
      'pride-arc': ['Instagram', 'TikTok', 'YouTube', 'Mental health blog', 'Podcast'],
      'kraft-paper': ['New video out now!', 'My reading list', 'Instagram', 'Bookshop', 'Newsletter'],
    }[t.id] || ['Follow me on Instagram', 'Join my newsletter', 'Buy me a coffee', 'Shop my merch', 'New video is out!'];
    const urls = ['https://x.com', 'https://instagram.com', 'https://tiktok.com', 'https://youtube.com', 'https://open.spotify.com'];
    return { name, bio, urls, links: titles.map((title, i) => ({
      title, url: t.id === 'winter-radio' ? [urls[4], 'https://music.apple.com', urls[3]][i] || 'https://example.org' :
        /Instagram/.test(title) ? urls[1] : /video/i.test(title) ? urls[3] : 'https://example.org',
    })) };
  }
  const socialGlyph = name => {
    const glyphs = { Instagram: '<rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.7" cy="6.7" r=".8" fill="currentColor" stroke="none"/>', YouTube: '<rect x="2.5" y="5" width="19" height="14" rx="4"/><path d="m10 9 5 3-5 3z" fill="currentColor" stroke="none"/>', X: '<path d="M5 4h3.6L19 20h-3.6zM19 4 5 20"/>', Facebook: '<path d="M14 21v-8h3l.5-3H14V8c0-1 .4-1.5 1.6-1.5H18V4h-2.8C12.4 4 11 5.5 11 8v2H8v3h3v8z"/>', LinkedIn: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M7 10v7m0-10v.1M11 17v-7m0 3a3 3 0 0 1 6 0v4"/>', TikTok: '<path d="M14 4v10.5a3.5 3.5 0 1 1-3-3.46M14 4c.4 3 2.1 4.8 5 5"/>', GitHub: '<path d="M9 19c-5 1.5-5-2.5-7-3m14 6v-3.87a3.37 3.37 0 0 0-.94-2.61c3.14-.35 6.44-1.54 6.44-7A5.44 5.44 0 0 0 20 3.77 5.07 5.07 0 0 0 19.91 0S18.73-.35 16 1.48a13.38 13.38 0 0 0-7 0C6.27-.35 5.09 0 5.09 0A5.07 5.07 0 0 0 5 3.77a5.44 5.44 0 0 0-1.5 3.78c0 5.42 3.3 6.61 6.44 7A3.37 3.37 0 0 0 9 17.13V22"/>', WhatsApp: '<path d="M20 11.5a8 8 0 0 1-11.8 7L4 20l1.4-4A8 8 0 1 1 20 11.5z"/><path d="M9 8.5c.8 3 2.5 4.7 5.5 5.5l1-1.4-2-1-1 1c-1-.4-1.7-1.1-2.1-2.1l1-1-1-2z"/>', Telegram: '<path d="m3 11 17-7-4 17-5-5-3 3v-5zM8 14l8-6"/>', Spotify: '<circle cx="12" cy="12" r="9"/><path d="M7 10c4-1 7-.5 10 1m-9 2c3-1 5-.5 8 .8m-7 2c2-.7 4-.4 6 .6"/>', Discord: '<path d="M7 7c3-2 7-2 10 0l2 10c-3 2-4 2-5 1l.5-1.5a9 9 0 0 1-5 0L10 18c-1 1-2 1-5-1z"/><circle cx="9" cy="12" r="1"/><circle cx="15" cy="12" r="1"/>' };
    Object.assign(glyphs, {
      Threads: '<path d="M20 8C19 4 16 2 12 2 6 2 4 6 4 12s3 10 8 10c9 0 11-11 1-11-6 0-6 6-2 6s5-9 1-10q-3-1-5 2"/>',
      Twitch: '<path d="M3 3h18v12l-5 5h-5l-4 3v-3H3zm7 5v5m6-5v5"/>',
      Pinterest: '<circle cx="12" cy="12" r="10"/><path d="M8 15c-3-5 1-10 5-9 8 1 4 13-2 9m1-5-3 11"/>',
      Snapchat: '<path d="M6 10C5 0 19 0 18 10l3-1q1 2-3 3 0 3 4 5l-4 1-1 2q-3-1-5 1-2-2-5-1l-1-2-4-1q4-2 4-5-4-1-3-3z"/>',
      Reddit: '<ellipse cx="12" cy="14" rx="9" ry="6"/><path d="m12 8 1-5 5 1M8 13h.2m7.6 0h.2M9 16q3 2 6 0"/><circle cx="20" cy="4" r="1.5"/>',
      Medium: '<g fill="currentColor" stroke="none"><circle cx="7" cy="12" r="6.5"/><ellipse cx="17" cy="12" rx="3" ry="6"/><ellipse cx="22" cy="12" rx="1" ry="5.5"/></g>',
      Substack: '<path d="M4 3h16M4 7h16"/><path d="M4 11h16v11l-8-5-8 5z" fill="currentColor" stroke="none"/>',
    });
    glyphs.Website = '<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>';
    glyphs['Apple Music'] = '<path d="M9 17V6l11-2v11M9 9l11-2"/><ellipse cx="6" cy="18" rx="3" ry="2.5"/><ellipse cx="17" cy="16" rx="3" ry="2.5"/>';
    const body = glyphs[name] || glyphs.Website;
    return `<svg class="bio-brand-icon bio-brand-${name.toLowerCase().replace(/[^a-z]/g, '')}" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
  };
  const socialHosts = { 'instagram.com': 'Instagram', 'music.apple.com': 'Apple Music', 'youtube.com': 'YouTube', 'youtu.be': 'YouTube', 'linkedin.com': 'LinkedIn', 'github.com': 'GitHub', 'x.com': 'X', 'twitter.com': 'X', 'facebook.com': 'Facebook', 'tiktok.com': 'TikTok', 'threads.net': 'Threads', 'threads.com': 'Threads', 'discord.com': 'Discord', 'discord.gg': 'Discord', 't.me': 'Telegram', 'wa.me': 'WhatsApp', 'whatsapp.com': 'WhatsApp', 'twitch.tv': 'Twitch', 'open.spotify.com': 'Spotify', 'spotify.com': 'Spotify', 'pinterest.com': 'Pinterest', 'snapchat.com': 'Snapchat', 'reddit.com': 'Reddit', 'medium.com': 'Medium', 'substack.com': 'Substack' };
  function recognizeSocial(value) {
    try { const host = new URL(value).hostname.toLowerCase().replace(/^www\./, ''); return socialHosts[host] || Object.entries(socialHosts).find(([domain]) => host.endsWith('.' + domain))?.[1] || 'Website'; } catch { return 'Website'; }
  }
  function contrast(a, b) {
    const luminance = hex => { const rgb = (hex || '#000000').replace('#', '').match(/.{2}/g).map(v => { const n = parseInt(v, 16) / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }); return rgb[0] * .2126 + rgb[1] * .7152 + rgb[2] * .0722; };
    const x = luminance(a), y = luminance(b); return (Math.max(x, y) + .05) / (Math.min(x, y) + .05);
  }
  function readablePalette(t) {
    return contrast(t.foreground, t.card) >= 4.5 && contrast(t.foreground, t.background) >= 4.5 &&
      contrast(t.accent, t.card) >= 4.5 && (!['gradient', 'animated'].includes(t.backgroundType) ||
      contrast(t.foreground, t.gradientEnd || t.background) >= 4.5);
  }
  const defaultTemplateId = 'sky-ticket';
  return { blocks, templates, signature, defaultTemplateId, templateSample, socialGlyph, recognizeSocial, contrast, readablePalette };
});
