const get = id => document.getElementById(id);

export function setupAccounts(page, scheduleSave) {
  const list = get('social-list');
  const input = get('social-address');
  const network = get('social-network');
  const error = get('social-error');
  const registry = window.BioRegistry;
  function validProfile(url) {
    return /^https:\/\//i.test(url) && URL.canParse(url);
  }
  const selected = new Set(page.selectedSocials.filter(validProfile));
  const suggested = new Set(page.suggestedSocials.filter(validProfile));
  const manual = new Set(page.socialOptions.filter(validProfile));
  for (const url of selected) {
    if (!suggested.has(url)) manual.add(url);
  }

  function updateSummary() {
    get('account-summary').textContent = selected.size ? selected.size + ' shown on this page' : 'Add profiles or choose saved accounts';
  }
  function refresh() {
    updateSummary();
    error.hidden = true;
    page.socialOptions = [...manual];
    scheduleSave();
  }
  function showError(message) {
    error.textContent = message;
    error.hidden = false;
  }
  function row(url) {
    const address = new URL(url);
    const platform = registry.recognizeSocial(url);
    const item = document.createElement('div');
    item.className = 'social-row';
    const label = document.createElement('label');
    const tick = document.createElement('input');
    tick.type = 'checkbox';
    tick.checked = selected.has(url);
    tick.value = url;
    tick.onchange = () => {
      if (tick.checked && selected.size >= 15) {
        tick.checked = false;
        showError('Untick an account before selecting another.');
        return;
      }
      if (tick.checked) selected.add(url);
      else selected.delete(url);
      refresh();
    };
    const icon = document.createElement('span');
    icon.innerHTML = registry.socialGlyph(platform);
    const copy = document.createElement('span');
    const detail = document.createElement('small');
    detail.textContent = address.host + address.pathname + address.search + address.hash;
    copy.append(platform, detail);
    label.append(tick, icon, copy);
    item.append(label);
    if (manual.has(url) && !suggested.has(url)) {
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.setAttribute('aria-label', 'Remove ' + detail.textContent);
      remove.textContent = '×';
      remove.onclick = () => {
        manual.delete(url);
        selected.delete(url);
        item.remove();
        input.focus();
        refresh();
      };
      item.append(remove);
    }
    list.append(item);
  }
  for (const url of new Set([...selected, ...manual, ...suggested])) row(url);
  updateSummary();
  input.oninput = () => { error.hidden = true; };
  network.onchange = () => {
    input.placeholder = network.value ? '@yourname' : 'instagram.com/yourname';
    error.hidden = true;
    input.focus();
  };
  function add() {
    const raw = input.value.trim();
    let url;
    try {
      if (network.value && !/^@?[a-z0-9_][a-z0-9_.-]*$/i.test(raw)) {
        return showError('Enter a handle or choose Profile URL for a full link.');
      }
      const path = network.value ? network.value + raw.replace(/^@/, '') : raw;
      const parsed = new URL(path.includes('://') ? path : 'https://' + path);
      if (parsed.protocol === 'https:' && parsed.hostname.includes('.') && !parsed.username && !parsed.password &&
          !/\s/.test(path) && parsed.href.length <= 500) url = parsed.href;
    } catch { /* Show validation feedback below. */ }
    if (!url) return showError('Enter a valid HTTPS profile URL.');
    const existing = Array.from(list.querySelectorAll('input')).find(box => box.value === url);
    if (existing) {
      existing.focus();
      return showError('This account is already listed.');
    }
    if (selected.size >= 15) return showError('Untick a profile to make space for another.');
    if (manual.size >= 15) return showError('Remove a profile before adding another. You can add up to fifteen.');
    manual.add(url);
    selected.add(url);
    row(url);
    input.value = '';
    input.focus();
    refresh();
  }
  get('add-social').onclick = add;
  input.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault();
      add();
    }
  };
}
