(() => {
  'use strict';
  const root=document.getElementById('captionStudio');
  if(!root) return;
  const boot=JSON.parse(document.getElementById('captionStudioBootstrap').textContent);
  const $=id=>document.getElementById(id);
  const defaults={platform:'instagram',tone:'educational',length:'medium',language:'english',objective:'engagement',contentType:'reel',includeEmojis:true,includeCta:true};
  let options={...defaults,...boot.options}, result=null, snapshot=null, active=0, busy=false, epoch=0, aborter=null;
  let drafts=[], saves=[], history=[];
  const historyKey=`creatoros:caption-studio:${boot.account}:history`;
  const rememberKey=`creatoros:caption-studio:${boot.account}:remember`;
  const size=value=>value.length;
  const node=(tag,className,text)=>{const item=document.createElement(tag); if(className)item.className=className;if(text!==undefined)item.textContent=text;return item;};
  function button(text,action,className='') { const item=node('button',className,text);item.type='button';item.addEventListener('click',action);return item; }
  function feedback(message) { $('studioFeedback').textContent=message; }
  function notice(title,message,retry=false,error=false) {
    $('statusBanner').hidden=false;$('statusBanner').dataset.error=String(error);
    $('statusBannerTitle').textContent=title;$('statusBannerMessage').textContent=message;$('statusRetryBtn').hidden=!retry;
  }
  function readOptions() {
    return {topic:$('topicInput').value.trim(),platform:options.platform,tone:options.tone,length:$('lengthSelect').value,language:$('languageSelect').value,
      objective:$('contentObjective').value,contentType:$('contentType').value,includeEmojis:$('toggleEmojis').checked,includeCta:$('toggleCta').checked,
      ...($('brandProfileSelect').value ? {profileId:$('brandProfileSelect').value}:{})};
  }
  function preset(platform=options.platform) { return boot.presets[platform] || boot.presets.instagram; }
  function syncControls(value=options) {
    options={...defaults,...value};if(options.platform==='twitter')options.platform='x';
    $('extraPlatform').value=['facebook','reddit','youtube_shorts'].includes(options.platform) ? options.platform:'';
    $('extraTone').value=['witty','minimalist','persuasive'].includes(options.tone) ? options.tone:'';
    for(const [id,key] of [['lengthSelect','length'],['languageSelect','language'],['contentObjective','objective'],['contentType','contentType']]) $(id).value=options[key];
    $('toggleEmojis').checked=options.includeEmojis;$('toggleCta').checked=options.includeCta;
    root.querySelectorAll('[data-platform]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.platform===options.platform)));
    root.querySelectorAll('[data-tone]').forEach(item=>item.setAttribute('aria-pressed',String(item.dataset.tone===options.tone)));
    updateBudget();
  }
  function updateBudget() {
    const p=preset();$('studioBudget').textContent=`${p.label} · ${p.limit.toLocaleString('en-IN')} character draft budget · up to ${p.tags} tags`;
    $('charCount').textContent=`${size($('topicInput').value)} / 500`;
  }
  function controlsChanged() {
    updateBudget();
    if(result) notice('Controls changed',`Existing drafts still use ${preset(snapshot.platform).label} and their original brief. Regenerate to apply these settings.`);
  }
  function validDraft(index) { return Boolean(drafts[index]?.trim() && size(drafts[index].trim())<=preset(snapshot?.platform).limit && drafts[index].trim().length<=5000); }
  function setActive(index) {
    active=index;$('activeDraftLabel').textContent=`Editing Draft #${index+1}`;
    root.querySelectorAll('.studio-draft').forEach(card=>{card.dataset.active=String(Number(card.dataset.index)===index);});
    syncSaveButtons();
  }
  function syncSaveButtons() {
    $('saveCaptionDraftBtn').disabled=busy || !result || !validDraft(active) || Boolean(saves[active]?.done || saves[active]?.pending);
    $('saveCaptionDraftBtn').textContent=saves[active]?.done ? 'Saved to Content OS' : saves[active]?.pending ? 'Saving…' : 'Save to Content OS';
    root.querySelectorAll('[data-save-index]').forEach(item=>{
      const index=Number(item.dataset.saveIndex);item.disabled=busy || !validDraft(index) || Boolean(saves[index]?.pending || saves[index]?.done);
      item.textContent=saves[index]?.done ? 'Saved to Content OS' : saves[index]?.pending ? 'Saving…' : 'Save to Content OS';
    });
  }
  function updateDraft(index,text) {
    drafts[index]=text;saves[index]=null;
    const p=preset(snapshot.platform);const count=$(`caption-count-${index}`);const over=size(text)>p.limit;
    count.textContent=`${size(text)} / ${p.limit} chars${over ? ' · over budget':''}`;count.classList.toggle('studio-over-limit',over);
    $(`caption-draft-${index}`).setAttribute('aria-invalid',String(over));
    setActive(index);
  }
  async function copy(text) {
    if(!text?.trim()) return feedback('There is no text to copy yet.');
    try { await navigator.clipboard.writeText(text);feedback('Copied to clipboard.'); }
    catch { feedback('Clipboard access was blocked. Select the draft text and copy it manually.'); }
  }
  function copyWithTags(index) {
    const words=new Set(drafts[index].split(/\s+/).map(word=>word.toLowerCase()));
    const tags=(result.hashtags || []).filter(tag=>!words.has(tag.toLowerCase())).join(' ');
    const text=drafts[index]+(tags ? '\n\n'+tags:'');
    if(size(text)>preset(snapshot.platform).limit) return feedback('Caption plus tags exceeds the draft budget. Trim it before copying with tags.');
    return copy(text);
  }
  function append(text) {
    if(!result || !drafts.length || busy) return feedback('Generate a draft first.');
    const current=drafts[active];
    if(text.startsWith('#') && current.split(/\s+/).some(word=>word.toLowerCase()===text.toLowerCase())) return feedback('That hashtag is already in this draft.');
    const next=current.trimEnd()+(current.trim() ? '\n\n':'')+text;
    if(size(next)>preset(snapshot.platform).limit || next.length>5000) return feedback('This would exceed the draft budget. Trim the caption before inserting.');
    const editor=$(`caption-draft-${active}`);editor.value=next;updateDraft(active,next);editor.focus();editor.setSelectionRange(next.length,next.length);feedback('Added to your active draft.');
  }
  function renderDrafts() {
    const list=$('captionsList');list.replaceChildren();
    const angles=['Hook-First','Story & Breakdown','Short & Punchy'];
    drafts.forEach((text,index)=>{
      const card=node('article','studio-draft');card.dataset.index=index;card.dataset.active=String(index===active);
      const meta=node('div','studio-draft-meta');const label=node('label','',`Draft #${index+1} · ${angles[index] || 'Variation'}`);label.htmlFor=`caption-draft-${index}`;
      const count=node('span','studio-draft-count');count.id=`caption-count-${index}`;meta.append(label,count);
      const editor=node('textarea','caption-text-editor');editor.id=`caption-draft-${index}`;editor.dataset.captionIndex=index;editor.rows=4;editor.value=text;editor.setAttribute('aria-describedby',count.id);
      editor.addEventListener('focus',()=>setActive(index));editor.addEventListener('input',()=>updateDraft(index,editor.value));
      const actions=node('div','studio-draft-actions');
      actions.append(button('Copy',()=>copy(drafts[index])),button('Copy + tags',()=>copyWithTags(index)));
      const save=button('Save to Content OS',()=>saveDraft(index),'studio-primary');save.dataset.saveIndex=index;actions.append(save);
      card.append(meta,editor,actions);list.append(card);updateDraft(index,text);
    });
    setActive(0);
  }
  function renderSupport() {
    $('hashtagList').replaceChildren();
    (result.hashtags || []).forEach(tag=>$('hashtagList').append(button(tag,()=>append(tag))));
    if(!result.hashtags?.length) $('hashtagList').append(node('p','studio-hint','No hashtag suggestions for this result or platform.'));
    $('copyAllTags').disabled=!result.hashtags?.length;
    $('hashtagProvenance').textContent=result.hashtagGuidance || 'Topic relevance only. Search volume, competition, trends and reach are unavailable.';
    $('ctaList').replaceChildren();
    (result.ctas || []).forEach(cta=>{
      const item=button('',()=>append(cta),'studio-cta');item.append(node('span','',cta),node('span','','+'));item.setAttribute('aria-label',`Insert CTA: ${cta}`);$('ctaList').append(item);
    });
    if(!result.ctas?.length) $('ctaList').append(node('p','studio-hint','No CTAs returned. Write your own in the draft.'));
    $('keywordsList').replaceChildren();$('emojiPalette').replaceChildren();
    (result.keywords || []).forEach(word=>$('keywordsList').append(button(word,()=>append(word))));
    (result.emojis || []).forEach(emoji=>$('emojiPalette').append(button(emoji,()=>append(emoji))));
    $('keywordPanel').hidden=!$('toggleSeo').checked || !((result.keywords || []).length || (result.emojis || []).length);
  }
  function applyResult(data,brief,remember=true) {
    const clean=(values,max=6000)=>Array.isArray(values) ? values.filter(value=>typeof value==='string' && value.trim()).slice(0,8).map(value=>value.slice(0,max)) : [];
    result={...data.result,source:data.source || data.result.source,captions:clean(data.result.captions),hashtags:clean(data.result.hashtags,40).filter(tag=>/^#[\p{L}\p{N}_]{1,39}$/u.test(tag)).slice(0,preset(brief.platform).tags),ctas:clean(data.result.ctas,300),keywords:clean(data.result.keywords,80),emojis:clean(data.result.emojis,16)};snapshot={...brief};drafts=result.captions.slice(0,3);saves=[];active=0;
    renderDrafts();renderSupport();$('draftContext').textContent=`${preset(brief.platform).label} · ${brief.contentType || 'Post'}`;
    $('resultProvenance').hidden=false;$('resultProvenance').textContent=result.source==='template' ? 'Offline template suggestions. These are not AI-generated.' : `Generated draft suggestions · ${result.source || 'configured provider'}. Review facts before publishing.`;
    if(result.source==='template') notice('Template mode','These captions and tags are offline templates, not AI-generated results.');
    else $('statusBanner').hidden=true;
    if(remember) rememberResult();
    feedback(`${drafts.length} editable drafts ready.`);
  }
  function setBusy(value) {
    busy=value;$('studioFields').disabled=value;$('regenerateBtn').disabled=value;
    $('draftPanel').setAttribute('aria-busy',String(value));$('studioSkeleton').hidden=!value;$('captionsList').hidden=value;
    $('generateBtn').textContent=value ? 'Generating drafts…':'✧ Generate 3 drafts';
    syncSaveButtons();
  }
  async function generate() {
    if(busy || !$('studioForm').reportValidity()) return;
    const brief=readOptions();if(!brief.topic) return $('topicInput').focus();
    const version=++epoch;aborter=new AbortController();const timer=setTimeout(()=>aborter?.abort(),25000);
    setBusy(true);feedback('Generating original drafts…');
    try {
      const response=await fetch('/suggestions',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json','X-CSRF-Token':root.dataset.csrf},body:JSON.stringify(brief),signal:aborter.signal});
      const data=await response.json();if(version!==epoch) return;
      if(!response.ok || !data.success) throw Object.assign(new Error(data.message || 'Generation is unavailable. Please try again.'),{retryable:data.retryable!==false});
      applyResult(data,brief);
    } catch(error) {
      if(version!==epoch) return;
      const message=error.name==='AbortError' ? 'Generation timed out. Your edits are preserved; try again.' : error.message || 'Could not reach the generation service.';
      notice('Suggestions unavailable',message,error.retryable!==false,true);
      if(!result) { $('emptyState').querySelector('h3').textContent='Suggestions unavailable';$('emptyState').querySelector('.empty-sub').textContent=message; }
      feedback('Generation did not complete. Existing edits were preserved.');
    } finally { clearTimeout(timer);if(version===epoch)setBusy(false); }
  }
  async function saveDraft(index=active) {
    if(busy || !validDraft(index) || saves[index]?.pending || saves[index]?.done) return;
    const payload={topic:snapshot.topic,caption:drafts[index].trim(),platform:snapshot.platform,hashtags:result.hashtags || [],aiGenerated:result.source!=='template'};
    const state=saves[index] || {key:crypto.randomUUID()};state.pending=true;saves[index]=state;syncSaveButtons();
    try {
      const response=await fetch('/suggestions/drafts',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json',Accept:'application/json','X-CSRF-Token':root.dataset.csrf},body:JSON.stringify({...payload,requestKey:state.key}),signal:AbortSignal.timeout(15000)});
      const data=await response.json();if(!response.ok || !data.success) throw new Error(data.message || 'Could not save this draft.');
      state.done=true;feedback('Private draft saved to Content OS. Nothing was published.');
    } catch(error) { feedback(error.name==='TimeoutError' ? 'Save timed out. Retry safely; the same save will not create a second item.' : error.message || 'Could not save. Try again.'); }
    finally {state.pending=false;syncSaveButtons();}
  }
  function reset() {
    epoch++;aborter?.abort();setBusy(false);result=null;snapshot=null;drafts=[];saves=[];active=0;
    $('studioForm').reset();$('topicInput').value='';syncControls(defaults);$('brandProfileSelect').value='';$('statusBanner').hidden=true;
    $('captionsList').replaceChildren();const empty=node('div','studio-empty');empty.id='emptyState';empty.append(node('span','','✧'),node('h3','','Make room for your next idea.'),node('p','empty-sub','Add a topic and generate editable drafts. Your work stays private.'));$('captionsList').append(empty);
    $('hashtagList').replaceChildren(node('p','studio-hint','Relevant tags will appear after generation.'));
    $('ctaList').replaceChildren(node('p','studio-hint','Choose a draft to add a call to action.'));
    $('keywordPanel').hidden=true;$('resultProvenance').hidden=true;$('activeDraftLabel').textContent='No draft selected';$('draftContext').textContent='Your next post starts here';$('copyAllTags').disabled=true;
    try{$('rememberStudio').checked=localStorage.getItem(rememberKey)==='true';}catch{}
    syncSaveButtons();feedback('Studio reset. Saved Content OS items are unchanged.');$('topicInput').focus();
  }
  async function loadProfiles() {
    const select=$('brandProfileSelect');$('brandProfileStatus').textContent='Loading saved voices…';$('retryBrandProfiles').hidden=true;
    try {
      const response=await fetch('/services/content-os/api/brand-profiles',{headers:{Accept:'application/json'},signal:AbortSignal.timeout(10000)});const data=await response.json();
      if(!response.ok || !data.success) throw new Error();
      const chosen=select.value || options.profileId || '';select.replaceChildren(new Option('No saved profile',''));
      (data.profiles || []).forEach(profile=>select.add(new Option(`${profile.name}${profile.niche ? ' · '+profile.niche:''}`,profile._id)));
      select.value=chosen;$('brandProfileStatus').textContent='Saved brand guidance is optional.';
    } catch { $('brandProfileStatus').textContent='Brand voices could not load. You can generate without one or retry.';$('retryBrandProfiles').hidden=false; }
  }
  function renderHistory() {
    $('studioHistory').replaceChildren();$('clearStudioHistory').hidden=!history.length;
    history.forEach((entry,index)=>$('studioHistory').append(button(entry.brief.topic.slice(0,80),()=>{
      if(busy)return;syncControls(entry.brief);$('topicInput').value=entry.brief.topic;updateBudget();$('brandProfileSelect').value=entry.brief.profileId || '';
      applyResult(entry.data,entry.brief,false);feedback('Restored a previous result from this account’s device history.');
    })));
  }
  function rememberResult() {
    if(!$('rememberStudio').checked)return;
    try {
      history=[{brief:snapshot,data:{source:result.source,result}},...history].slice(0,5);
      localStorage.setItem(historyKey,JSON.stringify(history));renderHistory();
    } catch {feedback('Device history could not be saved. Draft editing still works.');}
  }
  $('rememberStudio').addEventListener('change',()=>{
    try {
      if($('rememberStudio').checked) {localStorage.setItem(rememberKey,'true');if(result)rememberResult();}
      else {localStorage.removeItem(rememberKey);localStorage.removeItem(historyKey);history=[];renderHistory();}
    } catch {feedback('Device storage is unavailable.');$('rememberStudio').checked=false;}
  });
  $('clearStudioHistory').addEventListener('click',()=>{try{localStorage.removeItem(historyKey);history=[];renderHistory();feedback('This account’s device history was cleared.');}catch{feedback('Device history could not be cleared.');}});
  $('studioForm').addEventListener('submit',event=>{event.preventDefault();generate();});
  $('regenerateBtn').addEventListener('click',generate);$('statusRetryBtn').addEventListener('click',generate);$('resetStudio').addEventListener('click',reset);
  $('saveCaptionDraftBtn').addEventListener('click',()=>saveDraft(active));$('copyAllTags').addEventListener('click',()=>copy((result?.hashtags || []).join(' ')));
  $('retryBrandProfiles').addEventListener('click',loadProfiles);
  $('extraPlatform').addEventListener('change',()=>{options.platform=$('extraPlatform').value || defaults.platform;syncControls(readOptions());controlsChanged();});
  $('extraTone').addEventListener('change',()=>{options.tone=$('extraTone').value || defaults.tone;syncControls(readOptions());controlsChanged();});
  $('toggleSeo').addEventListener('change',()=>{if(result)renderSupport();});
  $('studioForm').addEventListener('change',controlsChanged);$('topicInput').addEventListener('input',controlsChanged);
  $('topicInput').addEventListener('keydown',event=>{if(event.key==='Enter' && (event.ctrlKey || event.metaKey)){event.preventDefault();generate();}});
  root.querySelectorAll('[data-platform]').forEach(item=>item.addEventListener('click',()=>{options.platform=item.dataset.platform;syncControls({...readOptions(),platform:options.platform});controlsChanged();}));
  root.querySelectorAll('[data-tone]').forEach(item=>item.addEventListener('click',()=>{options.tone=item.dataset.tone;syncControls(readOptions());controlsChanged();}));
  root.querySelectorAll('[data-topic]').forEach(item=>item.addEventListener('click',()=>{$('topicInput').value=item.dataset.topic;controlsChanged();$('topicInput').focus();}));
  syncControls(options);loadProfiles();
  try {
    $('rememberStudio').checked=localStorage.getItem(rememberKey)==='true';
    if($('rememberStudio').checked) {
      const stored=JSON.parse(localStorage.getItem(historyKey) || '[]');
      if(Array.isArray(stored))history=stored.filter(entry=>typeof entry?.brief?.topic==='string' && boot.presets[entry.brief.platform] && Array.isArray(entry?.data?.result?.captions) && entry.data.result.captions.every(text=>typeof text==='string' && text.length<=6000)).slice(0,5);
      renderHistory();
    }
  } catch {history=[];}
  if(boot.result)applyResult({result:boot.result,source:boot.source},readOptions(),false);
  if(boot.error)notice('Suggestions unavailable',boot.error,boot.retryable,true);
})();
