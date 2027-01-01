// Count words across inline marks, with block boundaries separating words.
const MAX_PAGE_WORDS = 500;
const MAX_PAGE_SOCIALS = 6;
const profileLinks = creator => [...new Set([...(creator?.socials || []), creator?.website].filter(Boolean))];

function documentWords(doc) {
  function read(node) {
    if (!node || typeof node !== 'object') return '';
    if (node.type === 'text') return String(node.text || '');
    if (!Array.isArray(node.content)) return ' ';
    return node.content.map(read).join('') + ' ';
  }
  return read(doc).match(/\S+/gu)?.length || 0;
}

const MAX_DESCRIPTION_WORDS = 500;
const MAX_DESCRIPTION_CHARACTERS = 20000;
const descriptionWords = text => String(text || '').match(/\S+/gu)?.length || 0;
function validDescription(text) {
  return typeof text === 'string' && text.length <= MAX_DESCRIPTION_CHARACTERS && descriptionWords(text) <= MAX_DESCRIPTION_WORDS;
}
function descriptionText(text) {
  if (!validDescription(text)) throw Object.assign(new Error('Description must be 500 words or fewer (20,000 characters maximum).'), { status: 400 });
  return text.trim();
}
module.exports = { MAX_PAGE_WORDS, MAX_PAGE_SOCIALS, profileLinks, documentWords, descriptionWords, validDescription, descriptionText };
