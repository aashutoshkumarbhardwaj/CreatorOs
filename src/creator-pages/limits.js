// Count words across inline marks, with block boundaries separating words.
const MAX_PAGE_WORDS = 5000;

function documentWords(doc) {
  function read(node) {
    if (!node || typeof node !== 'object') return '';
    if (node.type === 'text') return String(node.text || '');
    if (!Array.isArray(node.content)) return ' ';
    return node.content.map(read).join('') + ' ';
  }
  return read(doc).match(/\S+/gu)?.length || 0;
}

module.exports = { MAX_PAGE_WORDS, documentWords };
