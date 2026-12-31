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
      remove.onclick=() => {profiles=profiles.filter(value=>value!==url);if(address.dataset.editing===url)resetEntry();render();status.textContent='Profile removed from this list. Save profiles to apply.';address.focus();};
      row.append(link,remove); list.append(row);
      const edit=document.createElement('button');edit.type='button';edit.textContent='Edit';edit.setAttribute('aria-label','Edit '+platform+' '+url);
      edit.onclick=()=>{network.value='';address.value=url;address.dataset.editing=url;address.focus();document.getElementById('shared-social-add').textContent='Update link';document.getElementById('shared-social-cancel-edit').hidden=false;status.textContent='Edit the URL, update it, then save profiles. Existing published pages keep their snapshot.';};
      row.insertBefore(edit,remove);
    }
    document.getElementById('shared-social-empty').hidden=profiles.length>0;
  }
  function add() {
    const url=window.ProfileFields.profileURL(network.value,address.value);
    if (!url) {status.textContent='Choose a platform and enter a handle, or use a full HTTPS profile or website URL.';address.focus();return;}
    const editing=address.dataset.editing;
    if (profiles.includes(url) && url!==editing) {status.textContent='That profile is already saved in this list.';return;}
    if (!profiles.includes(editing) && profiles.length>=60) {status.textContent='You can save up to 60 profiles. Remove one before adding another.';return;}
    if(editing && profiles.includes(editing))profiles=profiles.map(value=>value===editing?url:value);else profiles.push(url);
    resetEntry();render();address.focus();status.textContent='Link updated in this list. Save profiles to reuse it across your workspace.';
  }
  function resetEntry(){delete address.dataset.editing;address.value='';document.getElementById('shared-social-add').textContent='Add profile';document.getElementById('shared-social-cancel-edit').hidden=true;}
  document.getElementById('shared-social-cancel-edit').onclick=()=>{resetEntry();address.focus();status.textContent='Edit canceled.';};
  document.getElementById('shared-social-add').onclick=add;
  document.getElementById('shared-social-import').onclick=()=>window.SharedProfileLibrary.open({selected:profiles,limit:60,persist:false,discover:true,onApply(urls){profiles=urls;render();status.textContent='Import selected. Save profiles to apply this library; published pages stay unchanged.';}});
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
