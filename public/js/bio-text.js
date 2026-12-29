(function(root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.BioText = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function() {
  const wordCount = value => String(value || '').trim().match(/\S+/gu)?.length || 0;
  function clean(value, maxWords = 100) {
    return String(value || '').replace(/(?:https?:\/\/|www\.)\S+/giu, '')
      .replace(/\b[\w-]+\.(?:com|org|net|io|in|app)(?:\/\S*)?/giu, '')
      .replace(/[^\p{L}\p{M}\p{N}\s]/gu, '').replace(/[\t ]+/g, ' ')
      .trim().split(/\s+/u).slice(0, maxWords).join(' ');
  }
  function issue(content) {
    if (/[^\p{L}\p{M}\p{N}\s]/u.test(content.profile?.bio || '')) {
      return { path: 'profile.bio', message: 'Use letters numbers and spaces in your bio' };
    }
    for (let i = 0; i < (content.blocks || []).length; i++) {
      const block = content.blocks[i];
      if (!['link', 'featured', 'portfolio', 'contact', 'download', 'booking', 'content', 'affiliate', 'product'].includes(block.type)) continue;
      const title = block.content?.title || '';
      if (wordCount(title) > 19 || /[^\p{L}\p{M}\p{N}\s]/u.test(title)) {
        return { path: 'blocks.' + i + '.content.title', message: 'Use letters numbers and spaces with fewer than 20 words and no URLs in link titles' };
      }
    }
    return null;
  }
  return { clean, issue, wordCount };
});
