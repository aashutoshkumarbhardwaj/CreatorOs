const get = id => document.getElementById(id);
import { platforms, profileURL } from '../../public/js/social-profile-fields';
import { MAX_PAGE_SOCIALS, profileLinks } from './limits';

export function setupAccounts(page, scheduleSave) {
  const list = get('social-list');
  const input = get('social-address');
  const network = get('social-network');
  const error = get('social-error');
  const registry = window.BioRegistry;
  const useSaved = get('use-saved-profiles');
  const visibleCount = urls => profileLinks({socials:urls,website:profileURL('',get('creator-website').value)}).length;
  get('choose-library-profiles').onclick=()=>window.SharedProfileLibrary.open({selected:[...selected],limit:MAX_PAGE_SOCIALS,onApply(urls,state){
    if (visibleCount(urls)>MAX_PAGE_SOCIALS) throw Error('Choose up to six icons including your website. Uncheck one before applying.');
    selected.clear();for(const url of urls)selected.add(url);
    suggested.clear();for(const url of state.profiles)suggested.add(url);
    page.suggestedSocials=state.profiles;
    for(const url of urls)if(!suggested.has(url))manual.add(url);
    list.replaceChildren();for(const url of new Set([...selected,...manual,...suggested]))row(url);
    page.useSavedProfiles=false;useSaved.checked=false;page.selectedSocials=[...selected];refresh();
  }});
  for (const [name,prefix] of platforms) {
    const option=document.createElement('option'); option.value=prefix; option.textContent=name; network.append(option);
  }
  useSaved.checked=page.useSavedProfiles;
  const website=get('creator-website');
  website.addEventListener('input',()=>{page.useSavedProfiles=false;useSaved.checked=false;updateSummary();});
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
    const count=visibleCount([...selected]);
    get('account-summary').textContent = count>MAX_PAGE_SOCIALS ? count+' selected · six shown; reduce to six before publishing' : count ? count + ' / '+MAX_PAGE_SOCIALS+' icons on this page' : 'Choose up to six icons from your library';
  }
  function refresh() {
    updateSummary();
    error.hidden = true;
    page.socialOptions = [...manual];
    page.selectedSocials = [...selected];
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
      if (tick.checked && visibleCount([...selected,url]) > MAX_PAGE_SOCIALS) {
        tick.checked = false;
        showError('Choose up to six icons including your website. Untick one to make space.');
        return;
      }
      if (tick.checked) selected.add(url);
      else selected.delete(url);
      page.useSavedProfiles=false; useSaved.checked=false;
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
  useSaved.onchange=() => {
    if (useSaved.checked && website.value.trim()) {
      const url=profileURL('',website.value);
      if (url && !list.querySelector('input[value="'+CSS.escape(url)+'"]')) {
        if (manual.size>=15) {useSaved.checked=false;return showError('Remove an unused profile option before using saved defaults.');}
        manual.add(url);row(url);
      }
      website.value='';
    }
    page.useSavedProfiles=useSaved.checked;
    if (useSaved.checked) {
      selected.clear(); for (const url of [...suggested].slice(0,MAX_PAGE_SOCIALS)) selected.add(url);
      for (const url of selected) {
        if (!list.querySelector('input[value="'+CSS.escape(url)+'"]')) row(url);
      }
      for (const tick of list.querySelectorAll('input')) tick.checked=selected.has(tick.value);
    }
    refresh();
  };
  updateSummary();
  input.oninput = () => { error.hidden = true; };
  network.onchange = () => {
    input.placeholder = network.value ? '@yourname' : 'instagram.com/yourname';
    error.hidden = true;
    input.focus();
  };
  function add() {
    const raw = input.value.trim();
    const url=profileURL(network.value,raw);
    if (!url) return showError('Enter a valid HTTPS profile URL.');
    const existing = Array.from(list.querySelectorAll('input')).find(box => box.value === url);
    if (existing) {
      existing.focus();
      return showError('This account is already listed.');
    }
    if (visibleCount([...selected,url]) > MAX_PAGE_SOCIALS) return showError('Choose up to six icons including your website. Untick one to make space.');
    if (manual.size >= 15) return showError('Remove a profile before adding another. You can add up to fifteen.');
    manual.add(url);
    selected.add(url);
    page.useSavedProfiles=false; useSaved.checked=false;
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
  return function restoreChoices() {
    selected.clear(); for (const url of page.selectedSocials || []) selected.add(url);
    manual.clear(); for (const url of page.socialOptions || []) manual.add(url);
    for (const url of selected) if (!suggested.has(url)) manual.add(url);
    useSaved.checked = page.useSavedProfiles;
    list.replaceChildren();
    for (const url of new Set([...selected, ...manual, ...suggested])) row(url);
    updateSummary();
    error.hidden = true;
  };
}
