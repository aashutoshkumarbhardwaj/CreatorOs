(() => {
  const panel=document.getElementById('instagramConversation');
  if(!panel)return;
  const byId=id=>document.getElementById(id),status=byId('instagramThreadStatus'),history=byId('instagramHistory');
  const csrf=document.querySelector('.inbox-page').dataset.csrf;
  let threadId='',generation=0,nonce='',page=1,busy=false;
  async function api(path,method='GET',body){
    const response=await fetch('/inbox/instagram/threads/'+threadId+path,{method,credentials:'same-origin',headers:{'Content-Type':'application/json','X-CSRF-Token':csrf},...(body?{body:JSON.stringify(body)}:{})});
    if(!response.ok){let data;try{data=await response.json();}catch{}throw new Error(data?.message||data?.error||'Could not load or save this conversation.');}return response.json();
  }
  function invalidate(){nonce='';byId('instagramReplyPreview').hidden=true;}
  async function load(older=false){
    const token=++generation;status.textContent='Loading conversation…';
    try{
      const result=await api('?page='+page);if(token!==generation)return;
      if(!older)history.replaceChildren();
      const fragment=document.createDocumentFragment();
      for(const row of result.messages){const item=document.createElement('li'),label=document.createElement('small'),text=document.createElement('p');
        label.textContent=(row.direction==='incoming'?'Incoming':row.source==='manual'?'Human reply':'Automated reply')+' · '+(row.status==='accepted'?'API accepted':row.status)+' · '+new Date(row.occurredAt).toLocaleString();
        text.textContent=row.text;item.append(label,text);fragment.append(item);}
      if(older)history.prepend(fragment);else history.append(fragment);
      byId('instagramOlder').hidden=!result.hasMore;
      byId('instagramHandover').checked=result.thread.handedOff;byId('instagramTags').value=result.thread.tags.join(', ');
      byId('instagramFields').value=Object.entries(result.thread.customFields||{}).map(([k,v])=>k+': '+v).join('\n');
      status.textContent=result.thread.lastInboundAt&&Date.now()-new Date(result.thread.lastInboundAt)<86400000?'Reply window open. Sending requires review and confirmation.':'Reply window closed; wait for a new incoming message.';
    }catch(error){if(token===generation)status.textContent=error.message;}
  }
  function open(event){if(busy){event.preventDefault();event.stopImmediatePropagation();return;}const card=event.target.closest('.message-card');if(!card)return;if(event.type==='keydown'&&!['Enter',' '].includes(event.key))return;
    threadId=card.dataset.thread||'';panel.hidden=!threadId;invalidate();byId('instagramReply').value='';page=1;if(threadId)load();}
  byId('messageCards').addEventListener('click',open,true);byId('messageCards').addEventListener('keydown',open,true);
  byId('instagramReply').addEventListener('input',invalidate);
  byId('instagramRefresh').addEventListener('click',()=>{page=1;load();});
  byId('instagramOlder').addEventListener('click',()=>{page++;load(true);});
  async function action(fn){if(busy)return;busy=true;const controls=[...panel.querySelectorAll('button,input,textarea')];controls.forEach(el=>el.disabled=true);try{await fn();}catch(error){status.textContent=error.message;}finally{busy=false;controls.forEach(el=>el.disabled=false);}}
  byId('instagramHandover').addEventListener('change',()=>action(async()=>{const value=byId('instagramHandover').checked;await api('','PATCH',{handedOff:value});status.textContent=value?'Human handling on. Automation is paused for this contact.':'Automation may respond to future eligible messages.';}));
  byId('instagramSaveTags').addEventListener('click',()=>action(async()=>{await api('','PATCH',{tags:byId('instagramTags').value.split(',').map(s=>s.trim()).filter(Boolean),customFields:Object.fromEntries(byId('instagramFields').value.split('\n').filter(s=>s.trim()).map(line=>{const at=line.indexOf(':');if(at<1)throw new Error('Use name: value for each custom field.');return [line.slice(0,at).trim(),line.slice(at+1).trim()];}))});status.textContent='Contact tags saved.';}));
  byId('instagramReviewReply').addEventListener('click',()=>action(async()=>{const result=await api('/reply-preview','POST',{text:byId('instagramReply').value});nonce=result.nonce;byId('instagramReviewedText').textContent=result.text;byId('instagramReplyPreview').hidden=false;status.textContent='Review the exact reply below, then confirm to queue it.';}));
  byId('instagramSendReply').addEventListener('click',()=>action(async()=>{if(!nonce)return;await api('/reply','POST',{nonce,approve:true});invalidate();byId('instagramHandover').checked=true;status.textContent='Reply queued. Refresh this conversation to check API acceptance or read status.';}));
})();
