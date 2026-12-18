const get = id => document.getElementById(id);

export function profile() {
  const value = key => get('creator-' + key).value.trim();
  function address(key) {
    const raw = value(key);
    if (/^\/resources\/files\/[\w-]{20,80}$/.test(raw)) return raw;
    if (!raw) return '';
    try {
      const url = new URL(raw.includes('://') ? raw : 'https://' + raw);
      if (url.protocol === 'https:' && url.hostname.includes('.') && url.href.length <= 500) return url.href;
    } catch { /* Report omitted addresses in the profile panel. */ }
    return '';
  }
  return { name: value('name'), username: value('username').replace(/^@/, ''), description: value('description'), avatarUrl: address('avatar'), website: address('website') };
}

export function setupPreview(page, scheduleSave) {
  const body = get('preview-body');
  const reader = body.querySelector('.reader');
  const find = selector => reader.querySelector(selector);
  const modal = get('preview-dialog');
  get('preview-page').onclick = () => {
    modal.append(body);
    modal.showModal();
    body.scrollTop = 0;
  };
  modal.onclose = () => get('preview-slot').append(body);
  const picker = get('templates');
  const filter = get('filter');
  const category = get('category');
  const lookup = id => page.templates.find(t => t.id === id);
  const tile = (theme, mini) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.themeId = theme.id;
    button.dataset.layout = theme.layout;
    button.dataset.header = theme.header;
    button.title = theme.description;
    button.setAttribute('aria-pressed', String(page.templateId === theme.id));
    const sample = document.createElement('span');
    sample.className = 'swatch';
    sample.setAttribute('aria-hidden', 'true');
    sample.append(find('.cover').cloneNode(true));
    if (!mini) {
      const letter = document.createElement('b');
      letter.textContent = get('page-title').value.trim() || 'Your page title';
      sample.append(letter, document.createElement('i'));
    }
    button.append(sample, theme.name);
    button.onclick = () => {
      const fromShortcut = !picker.open;
      choose(theme);
      if (fromShortcut) get('quick-styles').firstChild.focus({ preventScroll: true });
      picker.close();
      scheduleSave();
      if (window.matchMedia('(max-width:1000px)').matches) get('preview-page').click();
    };
    return button;
  };
  function choose(theme) {
    page.templateId = theme.id;
    Object.assign(reader.dataset, { themeId: theme.id, header: theme.header, layout: theme.layout });
    const shortcuts = [theme, ...['aurora','midnight-sky','editorial','bubblegum'].map(lookup).filter(t => t !== theme)].slice(0, 3);
    get('quick-styles').replaceChildren(...shortcuts.map(t => tile(t, true)));
  }
  function gallery() {
    const query = filter.value.trim().toLowerCase();
    const matches = page.templates.filter(t => (!category.value || category.value === t.category)
      && [t.name, t.category, t.font, t.description].join(' ').toLowerCase().includes(query));
    get('gallery').replaceChildren(...(matches.length ? matches.map(t => tile(t, false)) : ['No matches. Try a different style.']));
  }
  filter.oninput = category.onchange = gallery;
  get('open-templates').onclick = get('browse').onclick = () => {
    filter.value = category.value = '';
    gallery();
    picker.showModal();
    picker.scrollTop = 0;
    filter.focus();
  };
  choose(lookup(page.templateId) || lookup('aurora'));

  let previous;
  return function update(data, editor) {
    const c = data.creator;
    const name = c.name || 'Creator';
    const handle = c.username ? '@' + c.username : '';
    get('profile-summary').textContent = [name, handle].filter(Boolean).join(' · ');
    get('profile-hint').hidden = !((get('creator-avatar').value && !c.avatarUrl) || (get('creator-website').value && !c.website));
    get('creator-editor').querySelector('.initial').textContent = find('.portrait span').textContent = Array.from(name)[0].toUpperCase();
    const img = find('.portrait img');
    if ((img.getAttribute('src') || '') !== c.avatarUrl) {
      img.hidden = !c.avatarUrl;
      if (c.avatarUrl) img.src = c.avatarUrl;
      else img.removeAttribute('src');
    }
    find('.byline strong').textContent = name;
    find('.byline span').textContent = handle;
    find('.byline p').textContent = c.description;
    const site = find('.author-site');
    site.hidden = !c.website;
    if (c.website) site.href = c.website;
    else site.removeAttribute('href');
    find('.reader-title').textContent = data.title.trim() || 'Untitled resource';
    find('.reader-intro').textContent = data.description.trim();
    if (previous !== editor.state.doc) {
      previous = editor.state.doc;
      const content = find('.reader-content');
      const fragment = document.createDocumentFragment();
      window.renderResourceContent(data.content, fragment);
      content.replaceChildren(fragment);
      const words = editor.getText().match(/\S+/g)?.length || 0;
      get('word-count').textContent = words + (words === 1 ? ' word' : ' words');
      get('document-editor').classList.toggle('empty', editor.isEmpty);
    }
  };
}
