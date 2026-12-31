/* Shared, demand-loaded owner library. Published visitors never load this file. */
(() => {
  'use strict';
  let active;
  const node=(tag,text,className)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;if(className)el.className=className;return el;};
  async function open(options={}) {
    if(active){active.focus();return;}
    const trigger=document.activeElement,dialog=node('dialog',undefined,'profile-library');
    active=dialog;
    const controller=new AbortController(),selected=new Set(options.selected || []);
    const limit=options.limit || 15,rows=new Map(),sourceRows=new Map();let state,source='',next=null,generation=0,busy=false;
    dialog.setAttribute('aria-labelledby','profile-library-title');
    const heading=node('header'),title=node('h2','Your link library'),close=node('button','Close');title.id='profile-library-title';close.type='button';heading.append(title,close);
    const description=node('p','Choose links to show as icons below your name. Unchecking here hides an icon on this page; manage permanent removals in Settings.');
    const controls=node('div',undefined,'profile-library-controls'),sourceLabel=node('label','Source'),sourceSelect=node('select'),searchLabel=node('label','Search links'),search=node('input');
    for(const [value,label]of [['','Saved links'],['bio','Smart Bio'],['pages','Pages & Files'],['links','Link Library']]){const option=node('option',label);option.value=value;sourceSelect.append(option);}
    sourceSelect.setAttribute('aria-label','Source');sourceLabel.append(sourceSelect);search.type='search';search.placeholder='Platform, username or website';searchLabel.append(search);controls.append(sourceLabel,searchLabel);
    const status=node('p','Loading your saved links…','profile-library-status');status.setAttribute('role','status');status.setAttribute('aria-live','polite');
    const list=node('div',undefined,'profile-library-list');list.setAttribute('role','group');list.setAttribute('aria-label','Reusable links');
    const more=node('button','Load more'),retry=node('button','Retry');more.type=retry.type='button';more.hidden=retry.hidden=true;
    const footer=node('footer'),manage=node('a','Edit or remove in Settings ↗'),count=node('span'),apply=node('button','Use selected links');manage.href='/settings#social-profiles';manage.target='_blank';manage.rel='noopener';apply.type='button';apply.className='profile-library-apply';apply.disabled=true;footer.append(manage,count,apply);
    dialog.append(heading,description,controls,status,list,more,retry,footer);document.body.append(dialog);dialog.showModal();
    function addRows(items){for(const item of items)if(!rows.has(item.url))rows.set(item.url,item);}
    async function request(path,method='GET',body) {
      const response=await fetch('/api/settings/social-profiles'+path,{method,signal:AbortSignal.any([controller.signal,AbortSignal.timeout(15000)]),headers:{Accept:'application/json','Content-Type':'application/json','X-CSRF-Token':document.querySelector('meta[name="csrf-token"]')?.content || ''},...(body?{body:JSON.stringify(body)}:{})});
      const data=await response.json();if(!response.ok)throw Error(response.status===409?'Your library changed in another tab. Close and reopen this picker to review the latest links.':data.error?.message || data.message || (typeof data.error==='string'?data.error:'The library is unavailable. Try again.'));return data;
    }
    function render() {
      list.replaceChildren();const query=search.value.trim().toLowerCase();let visible=0;
      for(const item of rows.values()) {
        if(!source && !state?.profiles.includes(item.url) && !selected.has(item.url))continue;
        if(source && !sourceRows.get(source)?.has(item.url) && !selected.has(item.url))continue;
        if(!(item.url+' '+item.label+' '+window.BioRegistry.recognizeSocial(item.url)).toLowerCase().includes(query))continue;
        visible++;
        const row=node('label',undefined,'profile-library-row'),check=node('input'),icon=node('span'),copy=node('span'),name=node('strong',window.BioRegistry.recognizeSocial(item.url)),detail=node('small',item.url),origin=node('small',item.label || 'Saved link');
        check.type='checkbox';check.value=item.url;check.checked=selected.has(item.url);check.setAttribute('aria-label','Show '+item.url);
        check.onchange=()=>{
          if(check.checked && selected.size>=limit){check.checked=false;status.textContent='Choose up to '+limit+' links. Uncheck one to make space.';return;}
          if(check.checked)selected.add(item.url);else selected.delete(item.url);count.textContent=selected.size+' / '+limit+' selected';
        };
        icon.innerHTML=window.BioRegistry.socialGlyph(window.BioRegistry.recognizeSocial(item.url));icon.setAttribute('aria-hidden','true');copy.append(name,detail,origin);row.append(check,icon,copy);list.append(row);
      }
      if(!visible)list.append(node('p',query?'No matching links. Try another search.':'No links found here. Choose another source or add a profile in Settings.'));
      count.textContent=selected.size+' / '+limit+' selected';
    }
    async function loadSource(append=false) {
      const ticket=++generation;source=sourceSelect.value;retry.hidden=true;more.hidden=true;status.textContent=source?'Finding your existing links…':'Your saved links are ready.';
      if(!source){render();return;}
      try{
        const data=await request('/discover?source='+encodeURIComponent(source)+(append && next?'&before='+encodeURIComponent(next):''));
        if(ticket!==generation || !dialog.open)return;
        if(!append)sourceRows.set(source,new Set());
        for(const item of data.candidates)sourceRows.get(source).add(item.url);
        addRows(data.candidates);next=data.next;more.hidden=!next;render();status.textContent='Review the links to import. Only selected links are added to your saved library.';
      }catch(error){if(controller.signal.aborted || ticket!==generation)return;status.textContent=error.message;retry.hidden=false;}
    }
    async function load() {
      retry.hidden=true;
      try{
        state=await request('');addRows(state.profiles.map(url=>({url,label:'Saved in Settings',source:''})));
        addRows([...selected].map(url=>({url,label:'Selected on this page',source:''})));render();apply.disabled=false;
        if(options.discover){sourceSelect.value='bio';await loadSource();}else status.textContent='Choose saved links or find links in Smart Bio, Pages & Files or the Link Library.';
      }catch(error){if(controller.signal.aborted)return;status.textContent=error.message;retry.hidden=false;}
    }
    sourceSelect.onchange=()=>loadSource();search.oninput=render;more.onclick=()=>loadSource(true);retry.onclick=()=>state?loadSource():load();close.onclick=()=>{if(!busy)dialog.close();};
    apply.onclick=async()=>{
      if(!state || busy)return;busy=true;apply.disabled=true;close.disabled=true;status.textContent='Applying your selection…';
      try{
        const urls=[...selected],profiles=[...new Set([...state.profiles,...urls])];
        if(options.persist!==false && profiles.length>60)throw Error('Your library holds up to 60 links. Remove unused links in Settings first.');
        if(options.persist!==false && profiles.length!==state.profiles.length)state=await request('','PUT',{revision:state.revision,profiles});
        await options.onApply?.(urls,state);
        window.dispatchEvent(new CustomEvent('creatoros:social-profiles-applied',{detail:{urls,state}}));
        dialog.close();
      }catch(error){status.textContent=error.message;}
      finally{busy=false;apply.disabled=false;close.disabled=false;}
    };
    dialog.addEventListener('cancel',event=>{if(busy)event.preventDefault();});
    dialog.addEventListener('close',()=>{controller.abort();active=null;dialog.remove();if(trigger?.isConnected)trigger.focus({preventScroll:true});},{once:true});
    await load();
  }
  window.SharedProfileLibrary={open};
})();
