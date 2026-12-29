const { templates, defaultTemplateId } = require('../public/js/bio-registry');

// Catalog matching only: no model call, generated CSS, URL fetch or user HTML.
const hints = {
  'sky-ticket': ['sunny', 'yellow', 'ticket', 'scalloped', 'bright blue'],
  'ink-press': ['retro', 'printed paper', 'ink', 'typewriter'],
  'winter-radio': ['christmas', 'xmas', 'holiday', 'evergreen', 'winter'],
  'rain-window': ['rain', 'rainy', 'raindrops', 'wet glass', 'blue lights'],
  'pink-pop': ['pink', 'polka', 'candy'],
  'pride-arc': ['pride', 'rainbow', 'cobalt'],
  'kraft-paper': ['kraft', 'torn paper', 'scrapbook'],
  'cloud-soft': ['floating', 'cloud', 'soft white'],
  'green-room': ['green', 'crisp white'],
};
const words = value => String(value).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, ' ').trim();
function selectTemplate({ templateId, backgroundDescription } = {}) {
  if (templateId) {
    const selected = templates.find(template => template.id === templateId);
    if (!selected) throw Object.assign(new Error('Choose a template ID from list_templates.'), { status: 400 });
    return selected;
  }
  const description = words(backgroundDescription || '');
  if (!description) return templates.find(template => template.id === defaultTemplateId);
  const requested = new Set(description.split(' ').filter(word => word.length > 2));
  const ranked = templates.map(template => {
    const catalog = new Set(words(`${template.id} ${template.name} ${template.category} ${template.description}`).split(' '));
    let score = [...requested].filter(word => catalog.has(word)).length;
    for (const phrase of hints[template.id] || []) if ((' ' + description + ' ').includes(' ' + phrase + ' ')) score += 5;
    return { template, score };
  }).sort((a, b) => b.score - a.score);
  return ranked[0].score ? ranked[0].template : templates.find(template => template.id === defaultTemplateId);
}
module.exports = { selectTemplate };
