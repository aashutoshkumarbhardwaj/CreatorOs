(() => {
  const get = id => document.getElementById(id);
  const input = get('alias-input');
  const search = get('alias-search');
  const feedback = get('alias-feedback');
  const emoji = [
    ['🦋', 'butterfly titli nature'], ['🔥', 'fire hot sale'], ['🚀', 'rocket launch space'],
    ['❤️', 'heart love red'], ['📸', 'camera photo image'], ['🎵', 'music song notes'],
    ['✨', 'sparkles magic'], ['🛍️', 'shopping bags store sale'], ['🎁', 'gift giveaway'],
    ['🎤', 'microphone podcast music'], ['🎧', 'headphones music audio'], ['🎬', 'movie video film'],
    ['✈️', 'plane travel flight'], ['🏖️', 'beach holiday travel'], ['🌍', 'globe world travel'],
    ['🍕', 'pizza food'], ['🍔', 'burger food'], ['☕', 'coffee tea food'],
    ['💻', 'laptop code tech'], ['🎮', 'game gaming'], ['📚', 'books study education'],
    ['💡', 'idea tips'], ['💪', 'fitness gym strong'], ['🏏', 'cricket sports'],
    ['💄', 'beauty makeup'], ['👗', 'fashion dress'], ['🎨', 'art design paint'],
    ['🌸', 'flower pink nature'], ['🐶', 'dog pet puppy'], ['🐱', 'cat pet kitten'],
    ['🇮🇳', 'india flag'], ['🪔', 'diwali light diya'], ['⭐', 'star rating'],
  ];
  const patterns = ['007', '101', '777', '2026', '1111', '2468', '1234', '808', '999', '1212'];
  let offset = 0;

  function choose(value) {
    input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.focus();
  }

  function chip(parent, label, action, accessibleName) {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    if (accessibleName) button.setAttribute('aria-label', accessibleName);
    button.onclick = action;
    parent.append(button);
  }

  function renderEmoji() {
    const area = get('alias-emoji');
    area.replaceChildren();
    const query = search.value.trim().toLowerCase();
    for (const [icon, terms] of emoji.filter(([, terms]) => terms.includes(query)).slice(0, 8)) {
      chip(area, icon, () => choose(input.value.trimEnd() + icon), 'Add ' + terms.split(' ')[0] + ' ' + icon);
    }
    if (!area.childElementCount) area.textContent = 'No matches. Try another word or paste an emoji into your alias.';
  }

  function renderIdeas() {
    const area = get('alias-ideas');
    area.replaceChildren();
    const word = input.value.toLowerCase().match(/[a-z]+/g)?.join('-').slice(0, 18) || 'my-link';
    const number = patterns[offset];
    const match = emoji.find(([, terms]) => terms.split(' ').some(term => word.split('-').includes(term)));
    const icon = (match || emoji[offset])[0];
    const ideas = [word, word + '-' + number, word + icon, number, patterns[(offset + 1) % patterns.length]];
    for (const idea of new Set(ideas)) {
      if (!window.parseTitliAlias(idea).error && idea !== input.value) chip(area, idea, () => choose(idea));
    }
  }

  function update() {
    const { alias, error } = window.parseTitliAlias(input.value);
    input.setCustomValidity(error || '');
    input.setAttribute('aria-invalid', String(Boolean(error)));
    feedback.textContent = error || (alias ? 'Preview  /u/' + alias : '');
    get('alias-summary').textContent = alias ? '/u/' + alias : '';
    get('alias-clear').hidden = !input.value;
    renderIdeas();
  }

  input.oninput = update;
  search.oninput = renderEmoji;
  get('alias-refresh').onclick = () => {
    offset = (offset + 2) % patterns.length;
    renderIdeas();
  };
  get('alias-clear').onclick = () => choose('');
  input.form.addEventListener('reset', () => {
    offset = 0;
    queueMicrotask(() => { update(); renderEmoji(); });
  });
  get('alias-tools').hidden = false;
  update();
  renderEmoji();
})();
