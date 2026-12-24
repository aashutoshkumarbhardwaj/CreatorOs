// One parser for the live preview and the server-side creation schema.
(function () {
  const segments = new Intl.Segmenter('en', { granularity: 'grapheme' });
  let emoji;
  try {
    emoji = new RegExp('^\\p{RGI_Emoji}$', 'v');
  } catch {
    // Older browsers can preview a single pictograph. The server checks every alias.
    emoji = /^\p{Extended_Pictographic}\uFE0F?$/u;
  }

  function parseAlias(input) {
    const alias = input.trim().replace(/ +/g, '-').toLowerCase();
    if (!alias) return { alias };
    if (alias.length > 80) return { error: 'Shorten the alias to 32 characters or fewer.' };
    let count = 0;
    let icons = 0;
    for (const { segment } of segments.segment(alias)) {
      count++;
      if (/^[a-z0-9_-]$/.test(segment)) continue;
      // A keycap beginning with # could turn the rest of a pasted URL into a fragment.
      if (/^[#*]|^\p{Emoji_Modifier}$/u.test(segment) || !emoji.test(segment)) {
        return { error: 'Use English letters, digits, spaces, hyphens, underscores or standard emoji.' };
      }
      icons++;
    }
    if (count > 32 || icons > 4) return { error: 'Use up to 32 characters, including at most 4 emoji.' };
    if (!icons && count < 3) return { error: 'Use at least 3 characters or add an emoji.' };
    return { alias };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = parseAlias;
  else window.parseTitliAlias = parseAlias;
})();
