import { MAX_PAGE_SOCIALS, documentWords, descriptionWords, validDescription } from './limits';
import { setupAccounts } from './accounts';

const get = id => document.getElementById(id);
let activePage = null;

export function profile() {
  const value = key => get('creator-' + key).value.trim();
  function address(raw) {
    if (/^\/resources\/files\/[\w-]{20,80}$/.test(raw)) return raw;
    if (!raw) return '';
    try {
      const url = new URL(raw.includes('://') ? raw : 'https://' + raw);
      if (url.protocol === 'https:' && url.hostname.includes('.') && url.href.length <= 500) return url.href;
    } catch { /* Report omitted addresses in the profile panel. */ }
    return '';
  }
  const checked = Array.from(get('social-list').querySelectorAll('input:checked'), input => input.value);
  const fallback = checked.length === 0 && activePage?.useSavedProfiles
    ? (activePage.selectedSocials?.length ? activePage.selectedSocials : activePage.suggestedSocials) || []
    : [];
  return { name: value('name'), username: value('username').replace(/^@/, ''), description: value('description'), avatarUrl: address(value('avatar')), website: address(value('website')),
    socials: checked.length ? checked : fallback.slice(0,MAX_PAGE_SOCIALS) };
}

export function setupPreview(page, scheduleSave) {
  activePage = page;
  const restoreChoices = setupAccounts(page, scheduleSave);
  const body = get('preview-body');
  const reader = body.querySelector('.reader');
  const find = selector => reader.querySelector(selector);
  const modal = get('preview-dialog');
  const slot = get('preview-slot');
  const monitor = slot.parentElement;
  const font = get('reader-font');
  font.onchange = () => {
    reader.dataset.font = font.value;
    scheduleSave();
  };
  const linksLayout = get('reader-links-layout');
  if (linksLayout) {
    linksLayout.dataset.boundByEditor = '1';
    linksLayout.onchange = () => {
      reader.dataset.linksLayout = linksLayout.value === 'horizontal' ? 'horizontal' : 'vertical';
      scheduleSave();
    };
  }
  const sizes = window.setupPreviewSizes(modal, body, reader);
  get('expand-reader').onclick = get('preview-page').onclick = () => {
    modal.append(slot);
    modal.showModal();
    sizes.select('phone');
    body.scrollTop = 0;
  };
  modal.onclose = () => {
    sizes.reset();
    monitor.append(slot);
  };
  const registry = window.BioRegistry;
  const picker = get('templates');
  page.templates.sort((a,b) => Number(b.category === 'Signature') - Number(a.category === 'Signature'));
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
    sample.classList.add('phone-sample');
    sample.dataset.look = theme.id;
    sample.toggleAttribute('data-edition', theme.category !== 'Signature');
    if (mini) {
      const type = document.createElement('strong');
      type.textContent = 'Aa';
      sample.append(type);
    } else {
      const example = registry.templateSample(theme);
      const portrait = document.createElement('span');
      portrait.className = 'demo-portrait portrait-' + theme.portrait;
      const name = document.createElement('strong');
      name.textContent = example.name;
      const about = document.createElement('span');
      about.textContent = example.bio;
      const icons = document.createElement('span');
      icons.className = 'phone-icons';
      icons.innerHTML = example.urls.map(url => registry.socialGlyph(registry.recognizeSocial(url))).join('');
      sample.append(portrait, name, about, icons);
      for (const link of example.links) {
        const item = document.createElement('span');
        item.className = 'mock-link';
        if (['winter-radio','kraft-paper'].includes(theme.id)) item.innerHTML = registry.socialGlyph(registry.recognizeSocial(link.url));
        item.append(link.title);
        sample.append(item);
      }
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
    get('active-design').textContent = theme.name;
    Object.assign(reader.dataset, { themeId: theme.id, header: theme.header, layout: theme.layout });
    reader.dataset.look = theme.id;
    reader.toggleAttribute('data-edition', theme.category !== 'Signature');
    const alternatives = ['winter-radio', 'pink-pop', 'pride-arc'].map(lookup).filter(t => t && t !== theme);
    const shortcuts = [...new Set([theme, ...alternatives, ...page.templates])].slice(0, 3);
    get('quick-styles').replaceChildren(...shortcuts.map(t => tile(t, true)));
  }
  for (const button of modal.querySelectorAll('[data-step]')) {
    button.onclick = () => {
      const current = page.templates.indexOf(lookup(page.templateId));
      const total = page.templates.length;
      choose(page.templates[(current + Number(button.dataset.step) + total) % total]);
      scheduleSave();
    };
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

  // Keep the field labels stable for screen readers while the counters change.
  const counters = ['page-title', 'page-description', 'creator-description', 'creator-name', 'creator-username'].map(id => {
    const field = get(id);
    const count = document.createElement('small');
    count.id = id + '-count';
    count.className = 'field-limit';
    const parent = field.closest('label');
    if (parent) field.setAttribute('aria-label', parent.textContent.trim());
    field.setAttribute('aria-describedby', count.id);
    field.after(count);
    return () => {
      if (id === 'page-description') {
        count.textContent = descriptionWords(field.value) + ' / 500 words';
        field.setCustomValidity(validDescription(field.value) ? '' : 'Use 500 words or fewer.');
      } else count.textContent = field.value.length + ' / ' + field.maxLength + ' characters';
    };
  });
  let previous;
  function update(data, editor) {
    counters.forEach(refresh => refresh());
    const c = data.creator;
    const name = c.name || 'Creator';
    const handle = c.username ? '@' + c.username : '';
    get('profile-summary').textContent = [name, handle].filter(Boolean).join(' · ');
    get('profile-hint').hidden = !((get('creator-avatar').value && !c.avatarUrl) || (get('creator-website').value && !c.website));
    get('creator-editor').querySelector('.initial').textContent = find('.portrait span').textContent = Array.from(name)[0].toUpperCase();
    find('[data-profile-links]').innerHTML = window.resourceReader.socials([...c.socials, c.website].filter(Boolean));
    const img = find('.portrait img');
    if ((img.getAttribute('src') || '') !== c.avatarUrl) {
      img.hidden = !c.avatarUrl;
      if (c.avatarUrl) img.src = c.avatarUrl;
      else img.removeAttribute('src');
    }
    find('.byline strong').textContent = name;
    find('.author-handle').textContent = handle;
    find('.author-bio').textContent = c.description;
    const bioToggle = find('.author-bio-toggle');
    const bioWrap = find('.author-bio-wrap');
    if (bioToggle) {
      const hasBio = Boolean((c.description || '').trim());
      bioToggle.hidden = !hasBio;
      bioToggle.disabled = !hasBio;
      bioToggle.dataset.noBio = hasBio ? 'false' : 'true';
      const chevron = bioToggle.querySelector('.author-bio-chevron');
      if (chevron) chevron.hidden = !hasBio;
      if (!hasBio && bioWrap) {
        bioWrap.hidden = true;
        bioToggle.setAttribute('aria-expanded', 'false');
      }
      bioToggle.setAttribute('aria-label',bioToggle.getAttribute('aria-expanded')==='true'?'Hide creator description':'Show creator description');
    }
    find('.reader-title').textContent = data.title.trim() || 'Untitled resource';
    find('.reader-intro').textContent = data.description.trim();
    if (previous !== editor.state.doc) {
      previous = editor.state.doc;
      const content = find('.reader-content');
      window.resourcePages.mount(content, data.content, window.resourceReader.render);
      const words = documentWords(data.content);
      const counter = get('word-count');
      const limit = page.wordLimit || 100;
      counter.textContent = words.toLocaleString('en-US') + ' / ' + limit.toLocaleString('en-US') + ' words';
      counter.classList.toggle('cp-save-error', words > limit);
      if (editor.isFocused && editor.state.selection.empty && editor.state.selection.to >= editor.state.doc.content.size - 1) {
        body.scrollTop = body.scrollHeight;
      }
      get('document-editor').classList.toggle('empty', editor.isEmpty);
    }
  }
  update.restore = () => {
    restoreChoices();
    choose(lookup(page.templateId) || lookup('aurora'));
    reader.dataset.font = font.value;
    reader.dataset.linksLayout = linksLayout.value;
  };
  return update;
}
