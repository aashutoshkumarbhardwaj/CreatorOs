(() => {
  'use strict';
  const menu=document.getElementById('mobileMenu'),toggle=document.getElementById('navToggle');
  if(menu&&toggle) {
    const close=()=>{menu.hidden=true;toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-label','Open navigation');};
    toggle.addEventListener('click',()=>{const open=menu.hidden;menu.hidden=!open;toggle.setAttribute('aria-expanded',String(open));toggle.setAttribute('aria-label',open?'Close navigation':'Open navigation');});
    menu.addEventListener('click',event=>{if(event.target.closest('a'))close();});
    document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!menu.hidden){close();toggle.focus();}});
    window.matchMedia('(min-width:951px)').addEventListener('change',event=>{if(event.matches)close();});
  }
  for(const rail of document.querySelectorAll('[data-rail]')) {
    const previous=document.querySelector(`[data-rail-prev="${rail.id}"]`),next=document.querySelector(`[data-rail-next="${rail.id}"]`);
    const update=()=>{if(previous)previous.disabled=rail.scrollLeft<=8;if(next)next.disabled=rail.scrollLeft+rail.clientWidth>=rail.scrollWidth-2;};
    const move=direction=>rail.scrollBy({left:direction*Math.min(444,rail.clientWidth*.9),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'});
    previous?.addEventListener('click',()=>move(-1));next?.addEventListener('click',()=>move(1));
    rail.addEventListener('scroll',update,{passive:true});window.addEventListener('resize',update);
    rail.addEventListener('keydown',event=>{if(event.target!==rail||!['ArrowLeft','ArrowRight'].includes(event.key))return;event.preventDefault();move(event.key==='ArrowRight'?1:-1);});
    update();
  }
})();
