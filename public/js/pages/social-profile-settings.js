(() => {
  const form=document.getElementById('social-profiles-form');
  if (!form) return;
  const fields=form.querySelector('fieldset'), network=document.getElementById('shared-social-network');
  const address=document.getElementById('shared-social-address'), list=document.getElementById('shared-social-list');
  const status=document.getElementById('shared-social-status'), retry=document.getElementById('shared-social-retry');
  const guest=document.body.dataset.user && JSON.parse(document.body.dataset.user).isGuestContributor;
  let profiles=[], revision=0;
  for (const [name,prefix] of window.ProfileFields.platforms) {
    const option=document.createElement('option'); option.value=prefix; option.textContent=name; network.append(option);
  }
  async function request(method,body) {
    const response=await fetch('/api/settings/social-profiles',{method,signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json',Accept:'application/json','X-CSRF-Token':document.querySelector('meta[name="csrf-token"]')?.content || ''},...(body ? {body:JSON.stringify(body)} : {})});
    const data=await response.json();
    if (!response.ok) throw new Error(data.error?.message || data.message || (typeof data.error==='string' ? data.error : 'Profiles could not be saved.'));
    return data;
  }
  function render() {
    list.replaceChildren();
    for (const url of profiles) {
      const row=document.createElement('li'), link=document.createElement('a'), icon=document.createElement('span'), text=document.createElement('span'), remove=document.createElement('button');
      const platform=window.BioRegistry.recognizeSocial(url);
      icon.innerHTML=window.BioRegistry.socialGlyph(platform); icon.setAttribute('aria-hidden','true');
      link.href=url; link.target='_blank'; link.rel='noopener noreferrer';
      text.textContent=platform+' · '+new URL(url).host+new URL(url).pathname;
      link.append(icon,text); remove.type='button'; remove.textContent='Remove'; remove.setAttribute('aria-label','Remove '+platform+' '+url);
      remove.onclick=() => {profiles=profiles.filter(value=>value!==url);render();status.textContent='Profile removed from this list. Save profiles to apply.';address.focus();};
      row.append(link,remove); list.append(row);
    }
    document.getElementById('shared-social-empty').hidden=profiles.length>0;
  }
  function add() {
    const url=window.ProfileFields.profileURL(network.value,address.value);
    if (!url) {status.textContent='Choose a platform and enter a handle, or use a full HTTPS profile or website URL.';address.focus();return;}
    if (profiles.includes(url)) {status.textContent='That profile is already saved in this list.';return;}
    if (profiles.length>=60) {status.textContent='You can save up to 60 profiles. Remove one before adding another.';return;}
    profiles.push(url);render();address.value='';address.focus();status.textContent='Profile added. Save profiles to reuse it across your workspace.';
  }
  document.getElementById('shared-social-add').onclick=add;
  address.onkeydown=event => {if(event.key==='Enter' && !event.isComposing){event.preventDefault();add();}};
  network.onchange=() => {address.placeholder=network.value ? '@yourname' : 'https://example.com';address.focus();};
  async function load() {
    fields.disabled=true;retry.hidden=true;status.textContent='Loading saved profiles…';
    try {const state=await request('GET');profiles=state.profiles;revision=state.revision;render();fields.disabled=!!guest;status.textContent='These profiles are reused by default in Pages & Files.';}
    catch(error){status.textContent=error.message;retry.hidden=false;}
  }
  form.onsubmit=async event => {
    event.preventDefault();fields.disabled=true;status.textContent='Saving profiles…';
    try {const state=await request('PUT',{profiles,revision});profiles=state.profiles;revision=state.revision;render();status.textContent='Profiles saved. Reopen a draft to use the latest defaults. Published pages change only when you republish.';}
    catch(error){status.textContent=error.message;retry.hidden=false;}
    finally {fields.disabled=!!guest;}
  };
  retry.onclick=load;
  load();
})();
