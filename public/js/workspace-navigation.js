(() => {
  'use strict';
  const main=document.getElementById('main-content');
  const loading=document.getElementById('workspace-navigation-loading');
  if(!main || !loading || !document.getElementById('workspace-navigation-shape'))return;
  const shape=document.getElementById('workspace-navigation-shape');
  const title=document.getElementById('workspace-navigation-title');
  const message=document.getElementById('workspace-navigation-message');
  let busy=false,previousBusy;
  const inert=new Map();
  const element=(className,children=[])=>{
    const node=document.createElement('div');node.className=className;node.append(...children);return node;
  };
  const line=(size='medium')=>element('workspace-skeleton-line workspace-skeleton-line-'+size);
  const panel=(kind='panel')=>element('workspace-skeleton-panel workspace-skeleton-'+kind,[line('short'),line(),line('long')]);
  const metrics=count=>element('workspace-skeleton-metrics',Array.from({length:count},()=>panel('metric')));
  const toolbar=()=>element('workspace-skeleton-toolbar',[line('long'),line('short')]);
  const rows=(count=4)=>element('workspace-skeleton-list',Array.from({length:count},()=>element('workspace-skeleton-list-row',[
    element('workspace-skeleton-avatar'),element('workspace-skeleton-copy',[line(),line('short')]),element('workspace-skeleton-action')
  ])));
  const table=kind=>{
    const counts=kind==='automations' ? 4:2;
    return element('workspace-skeleton-table workspace-skeleton-table-'+kind,Array.from({length:5},()=>element('workspace-skeleton-table-row',[
      element('workspace-skeleton-table-title',[element('workspace-skeleton-avatar'),element('workspace-skeleton-copy',[line(),line('short')])]),
      ...Array.from({length:counts},()=>element('workspace-skeleton-table-cell',[line('short')])),
      element(kind==='automations' ? 'workspace-skeleton-toggle':'workspace-skeleton-action')
    ])));
  };
  const form=(fields=4)=>element('workspace-skeleton-panel workspace-skeleton-form',Array.from({length:fields},()=>element('workspace-skeleton-field',[line('short'),element('workspace-skeleton-input')])));
  const columns=(...children)=>element('workspace-skeleton-columns',children);
  const phone=()=>element('workspace-skeleton-phone',[element('workspace-skeleton-avatar'),line('short'),line(),...Array.from({length:4},()=>element('workspace-skeleton-input'))]);
  const board=()=>element('workspace-skeleton-board',Array.from({length:5},(_,index)=>element('workspace-skeleton-lane',[line('short'),...Array.from({length:index%2 ? 1:2},()=>panel('card'))])));
  const chart=()=>element('workspace-skeleton-panel workspace-skeleton-chart',Array.from({length:8},()=>element('workspace-skeleton-bar')));
  const calendar=()=>element('workspace-skeleton-calendar',Array.from({length:28},()=>element('workspace-skeleton-day',[line('short')])));

  function layoutFor(url) {
    const path=url.pathname.replace(/\/$/,'') || '/';
    if(path==='/dashboard')return 'dashboard';
    if(path==='/my-links')return 'links';
    if(['/services/url-shortener','/services/qr-code-generator'].includes(path))return 'shortener';
    if(['/file-upload','/services/file-upload','/services/creator-pages'].includes(path))return 'library';
    if(/^\/services\/creator-pages\/pages\/[a-f0-9]{24}\/edit$/.test(path))return 'page-editor';
    if(path==='/bio/analytics' || path==='/services/analytics-dashboard')return 'analytics';
    if(path==='/bio/templates')return 'templates';
    if(path==='/bio/settings')return 'settings';
    if(path==='/bio' || path.startsWith('/bio/') || path==='/services/smart-bio')return 'bio-editor';
    if(path==='/services/dm-automation')return 'automations';
    if(path==='/services/creator-crm')return 'crm-board';
    if(path==='/services/content-calendar' || (path==='/services/content-os' && url.searchParams.get('tab')==='calendar'))return 'calendar';
    if(path==='/services/content-os')return 'content-board';
    if(path==='/suggestions' || path==='/services/suggestion-tool')return 'caption-studio';
    if(path==='/services/sponsorship-calculator')return 'calculator';
    if(path==='/integrations')return 'integrations';
    if(['/settings','/profile'].includes(path))return 'settings';
    if(path==='/inbox' || path==='/services/ai-assistant')return 'conversation';
    return 'document';
  }
  function renderShape(layout) {
    const fragment=document.createDocumentFragment();
    const append=(...nodes)=>fragment.append(...nodes);
    switch(layout) {
      case 'dashboard':append(metrics(4),columns(chart(),rows(4)),metrics(4));break;
      case 'analytics':append(metrics(4),toolbar(),chart(),columns(rows(3),rows(3)));break;
      case 'links':append(metrics(3),toolbar(),table('links'));break;
      case 'shortener':append(columns(form(3),element('workspace-skeleton-panel workspace-skeleton-qr',[element('workspace-skeleton-qr-box'),line('short')])),rows(2));break;
      case 'library':append(element('workspace-skeleton-create-actions',[panel('card'),panel('card'),panel('card')]),toolbar(),rows(4));break;
      case 'page-editor':append(toolbar(),columns(element('workspace-skeleton-panel workspace-skeleton-document',[line('long'),line(),...Array.from({length:8},()=>line('long'))]),phone()));break;
      case 'bio-editor':append(toolbar(),columns(form(5),phone()));break;
      case 'templates':append(toolbar(),element('workspace-skeleton-gallery',Array.from({length:6},phone)));break;
      case 'automations':append(metrics(3),toolbar(),table('automations'));break;
      case 'crm-board':append(metrics(6),rows(2),toolbar(),board());break;
      case 'content-board':append(metrics(4),toolbar(),board());break;
      case 'calendar':append(metrics(4),toolbar(),calendar());break;
      case 'caption-studio':append(columns(form(6),element('workspace-skeleton-drafts',[form(1),form(1),form(1)])));break;
      case 'calculator':append(columns(form(6),element('workspace-skeleton-quote',[panel('metric'),rows(3),panel('card')])));break;
      case 'integrations':append(toolbar(),columns(form(2),rows(3)),element('workspace-skeleton-create-actions',[panel('card'),panel('card'),panel('card')]));break;
      case 'settings':append(columns(element('workspace-skeleton-settings-nav',[line(),line(),line(),line()]),form(5)));break;
      case 'conversation':append(columns(rows(5),element('workspace-skeleton-chat',[panel('card'),panel('card'),form(1)])));break;
      default:append(toolbar(),form(3));
    }
    shape.dataset.layout=layout;
    shape.replaceChildren(fragment);
  }
  const knownPage=path=>/^\/(?:dashboard|my-links|file-upload|settings|profile|inbox|integrations|suggestions|billing)\/?$/.test(path) ||
    /^\/services\/[a-z0-9-]+\/?$/.test(path) || /^\/services\/creator-pages\/pages\/[a-f0-9]{24}\/edit\/?$/.test(path) ||
    /^\/bio(?:\/(?:editor|templates|appearance|analytics|settings))?\/?$/.test(path);
  function bounds() {
    loading.style.top=Math.max(0,main.querySelector('.topbar')?.getBoundingClientRect().bottom || 0)+'px';
    loading.style.left=Math.max(0,main.getBoundingClientRect().left)+'px';
  }
  function reset() {
    if(!busy)return;
    busy=false;document.body.classList.remove('workspace-navigating');loading.hidden=true;
    if(previousBusy===null)main.removeAttribute('aria-busy');else main.setAttribute('aria-busy',previousBusy);
    for(const [node,value] of inert)node.inert=value;
    inert.clear();shape.replaceChildren();
  }
  function show(link,url) {
    reset();renderShape(layoutFor(url));
    busy=true;previousBusy=main.getAttribute('aria-busy');main.setAttribute('aria-busy','true');
    title.textContent=(link.getAttribute('aria-label') || link.textContent).trim().replace(/\s+/g,' ').slice(0,100) || 'Loading page…';
    message.textContent='Loading this page’s content.';
    for(const child of main.children) {
      if(child===loading || child.classList.contains('topbar') || child.tagName==='SCRIPT')continue;
      inert.set(child,child.inert);child.inert=true;
    }
    bounds();document.body.classList.add('workspace-navigating');loading.hidden=false;
  }
  // Presentation only: leave the anchor's native navigation completely intact.
  // No scheduled redirect, animation-frame wait, minimum duration or prefetch.
  window.addEventListener('click',event=>{
    if(event.defaultPrevented || event.button!==0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)return;
    const link=event.target.closest?.('a[href]');
    if(!link || link.hasAttribute('download') || (link.target && link.target!=='_self'))return;
    const url=new URL(link.href,location.href);
    if(url.origin!==location.origin || !knownPage(url.pathname))return;
    if(url.pathname===location.pathname && url.search===location.search && url.hash)return;
    show(link,url);
    // Later in-page handlers can still cancel a click; never leave their page inert.
    setTimeout(()=>{if(event.defaultPrevented)reset();},0);
  });
  window.addEventListener('beforeunload',event=>{
    // Cleanup after all native unsaved-edit handlers and their browser prompt.
    // This schedules no navigation or data work and imposes no display duration.
    setTimeout(()=>{if(event.defaultPrevented)reset();},0);
  });
  window.addEventListener('pageshow',reset);
  // A suspended/restored tab must never keep its previous page inert.
  document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')reset();});
  window.addEventListener('online',reset);
  window.addEventListener('keydown',event=>{if(event.key==='Escape')reset();});
  window.addEventListener('resize',()=>{if(busy)bounds();});
})();
