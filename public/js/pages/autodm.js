/* global composeDm */
(() => {
  'use strict';
  const el = (name) => document.getElementById('ad-' + name);
  const dialog = el('dialog');
  const root = document.getElementById('auto');
  const labels = {
    feed: 'Post or reel comment',
    post: 'Post comment',
    reel: 'Reel comment',
    dm: 'Direct message',
    story: 'Story reply',
    live: 'Live comment',
    share: 'Post or reel sent by DM',
    mention: 'Story mention',
  };
  const icons = {
    post: 'M3 3H21V21H3Z M3 16L9 10L14 15L17 12L21 16 M16 7h.1',
    reel: 'M3 4H21V20H3Z M3 9H21 M7 4L10 9 M14 4L17 9 M10 12V17L15 14.5Z',
    dm: 'M3 3 22 12 3 21 6 12Z M6 12H21',
    story: 'M12 2a10 10 0 1 1-10 10 M3 7L4 6 M7 3L8 3 M8 12L11 15L16 9',
    live: 'M8 7Q3 12 8 17 M16 7Q21 12 16 17 M5 4Q-3 12 5 20 M19 4Q27 12 19 20 M12 10a2 2 0 1 1 0 4 2 2 0 1 1 0-4',
  };
  icons.feed = icons.post;
  icons.share = 'M3 4H14V15H3Z M7 20H20V7 M8 11L11 8 M8 8H11V11';
  icons.mention = 'M16 12a4 4 0 1 1-4-4 4 4 0 0 1 4 4V9v5c0 5 6 2 6-2a10 10 0 1 0-5 9';
  const icon = (kind) =>
    `<svg aria-hidden="true" class="ad-${kind}" viewBox="0 0 24 24"><path d="${icons[kind]}"/></svg>`;
  const esc = (value) =>
    String(value ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
  const count = (n) => n.toLocaleString('en-IN');
  const connect = '<a class="ad-btn ad-primary" href="/api/instagram/oauth/connect">Connect Instagram ↗</a>';
  let data = { accounts: [], rules: [] },
    rule,
    step,
    media = [],
    cursor,
    request = 0,
    busy = false;
  const account = (id) => data.accounts.find((a) => a.id === id);
  const handle = (id) => (account(id) ? '@' + account(id).username : 'Account unavailable');
  const path = (r) => '/studio/rules/' + (r.comment ? 'comment/' : 'direct/') + r.id;
  const isFeed = () => ['post', 'reel', 'feed'].includes(rule.kind);
  const connected = () => data.accounts.filter((a) => a.status === 'connected');
  const problem = (r) =>
    account(r.accountId)?.problems[r.kind] ||
    (r.intent && !data.intentReady ? 'Configure the AI provider and enable comment matching.' : '') ||
    (data.worker !== 'healthy' ? 'Delivery worker offline. You can save drafts.' : '');
  async function api(path, method = 'GET', body) {
    const response = await fetch('/api/instagram' + path, {
      method,
      headers: { 'Content-Type': 'application/json', 'x-csrf-token': root.dataset.token },
      body: JSON.stringify(body),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || !result)
      throw new Error(result?.message || 'Could not complete this request. Reload and try again.');
    return result;
  }
  let pageNumber = 1;
  let commentOnly = false;
  function filtered() {
    const query = el('search').value.trim().toLowerCase();
    return data.rules
      .filter(
        (r) =>
          (!commentOnly || Boolean(r.publicReply)) &&
          (!el('status').value || el('status').value === r.status) &&
          (!el('filter').value || el('filter').value === r.accountId) &&
          [
            r.name,
            r.responseText,
            r.caption,
            r.publicReply,
            r.followUp,
            ...(r.alternatives || []),
            ...r.keywords,
            handle(r.accountId),
            labels[r.kind],
          ]
            .join(' ')
            .toLowerCase()
            .includes(query),
      )
      .sort((a, b) =>
        el('sort').value === 'new'
          ? b.created - a.created
          : el('sort').value === 'old'
            ? a.created - b.created
            : el('sort').value === 'clicks'
              ? (b.stats?.clicks || 0) - (a.stats?.clicks || 0)
              : el('sort').value === 'name'
                ? a.name.localeCompare(b.name)
                : el('sort').value === 'sent'
                  ? (b.stats?.sent || 0) - (a.stats?.sent || 0)
                  : b.version - a.version,
      );
  }
  function list() {
    const all = filtered(),
      size = Number(el('size').value),
      pages = Math.ceil(all.length / size);
    pageNumber = Math.max(1, Math.min(pageNumber, pages));
    const rows = all.slice((pageNumber - 1) * size, pageNumber * size);
    el('pages').hidden = all.length <= 12;
    el('prev').disabled = pageNumber === 1;
    el('forward').disabled = pageNumber >= pages;
    el('page').textContent = pageNumber + ' of ' + pages;
    el('home').textContent = 'Automations (' + data.rules.length + ')';
    el('export').disabled = !rows.length;
    el('list').innerHTML = rows.length
      ? `<table class="ad-table"><caption class="sr-only">${commentOnly ? 'Automations with public comment replies' : 'Saved automations'} · All-time recorded results</caption><thead><tr><th scope="col">Automation</th><th scope="col">Trigger &amp; keywords</th><th scope="col">Follows observed</th><th scope="col">Runs</th><th scope="col">Clicks</th><th scope="col">Status &amp; actions</th></tr></thead><tbody>` + rows
          .map(
            (r) => `<tr class="ad-row" data-id="${r.id}">
      <td class="ad-identity"><div class="ad-identity-main">${icon(r.kind)}<div><h3>${esc(r.name)}</h3><p>${esc(handle(r.accountId))} · <span class="${r.gate ? 'ad-follow' : ''}">${r.gate === 'follow' ? 'Follow-gate on' : r.gate === 'email' ? 'Email gate on' : 'Direct delivery'}</span></p>
      ${r.status === 'active' && problem(r) ? '<small class="ad-blocked">Delivery blocked</small>' : ''}</div></div>
      <details class="ad-details"><summary>More options</summary><div class="ad-record-metrics">${r.stats?.sent != null ? count(r.stats.sent) : r.legacy ? '—' : '0'} API-accepted DMs · ${r.stats?.emails ?? (r.legacy ? '—' : 0)} emails · ${r.stats?.publicSent ?? (r.legacy ? '—' : 0)} public replies</div><div class="ad-actions">
      ${!r.legacy ? `<button data-action="copy" aria-label="Duplicate automation">Duplicate</button>
      <button data-action="rename">Rename</button>
      ${r.publicReply ? '<button data-action="silence">Disable comment replies</button>' : ''}
      ${r.permalink ? `<a class="ad-btn" target="_blank" rel="noopener noreferrer" href="${esc(r.permalink)}">View on Instagram ↗</a>` : ''}
      ${r.gate === 'email' ? '<button data-action="contacts">View collected emails</button>' : ''}` : '<span>Legacy record · Copy to use the guided editor.</span>'}
      </div></details></td>
      <td data-label="Trigger &amp; keywords"><span class="ad-trigger-label">${labels[r.kind]}</span><div class="ad-keywords">${r.kind === 'mention' ? '<span>Mentioned you</span>' : r.kind === 'share' ? '<span>Shared media</span>' : r.any ? '<span>Any text</span>' : r.keywords.map((k) => `<span>${esc(k)}</span>`).join('')}</div></td>
      ${['followers','runs','clicks'].map((key) => `<td class="ad-number" data-label="${{followers:'Follows observed', runs:'Runs', clicks:'Clicks'}[key]}">${r.stats?.[key] != null ? count(r.stats[key]) : r.legacy ? '—' : '0'}</td>`).join('')}
      <td class="ad-status-cell" data-label="Status"><div class="ad-status-line"><b class="ad-tag ${r.status}">${r.status}</b>
      ${r.status === 'active' || !r.legacy ? `<button class="ad-switch" type="button" role="switch" aria-checked="${r.status === 'active'}" aria-label="${r.status === 'active' ? 'Pause' : 'Review activation for'} ${esc(r.name)}" data-action="${r.status === 'active' ? 'pause' : 'review'}"><span></span></button>` : ''}</div><div class="ad-actions ad-edit-actions">
      ${r.status !== 'active' && !r.legacy ? '<button data-action="review">Review</button>' : ''}<button data-action="edit" aria-label="${r.legacy ? 'Copy' : 'Edit'} ${esc(r.name)}">${r.legacy ? 'Copy' : 'Edit'} <span aria-hidden="true">›</span></button>
      ${r.status !== 'active' ? '<button data-action="delete">Delete</button>' : ''}
      </div></td></tr>`,
          )
          .join('') + '</tbody></table>'
      : `<div class="ad-empty">${icon('dm')}<h2>${data.rules.length ? 'No matching automations' : 'Create your first reply'}</h2><p>${data.rules.length ? 'Try another keyword or status.' : 'Pick a trigger, write your message and preview it before sending.'}</p>
        ${data.rules.length ? '<button data-action="clear">Clear filters</button>' : connected().length ? '<button data-action="new" class="ad-primary">Create automation</button>' : connect}</div>`;
  }
  async function load(focusRuleId) {
    const focused = document.activeElement?.closest('[data-action]');
    const focusId = typeof focusRuleId === 'string' ? focusRuleId : focused?.closest('[data-id]')?.dataset.id;
    el('error').textContent = '';
    el('reload').hidden = true;
    el('list').setAttribute('aria-busy', 'true');
    try {
      data = await api('/studio');
      const filter = el('filter').value;
      el('filter').innerHTML =
        '<option value="">All accounts</option>' +
        data.accounts.map((a) => `<option value="${a.id}">${esc(handle(a.id))}</option>`).join('');
      el('filter').value = filter;
      const active = data.rules.filter((r) => r.status === 'active');
      const blocks = active.filter((r) => problem(r)).length;
      const { sent, publicSent, unknown, publicIssues } = data.totals;
      for (const [id, n] of Object.entries({
        sent,
        emails: data.totals.emails,
        followers: data.totals.followers,
      })) {
        el(id).textContent = count(n);
        el(id).classList.toggle('long', n >= 1000);
      }
      for (const [key, values] of Object.entries(data.series || {})) {
        const parent = el(key).closest('.ad-stats > div');
        parent.querySelector('.ad-trend')?.remove();
        const peak = Math.max(...values);
        if (!peak) continue;
        const info = data.days.map((day, i) => day + ' · ' + values[i]).join(', ');
        const points = values.map((v, i) => [2 + i * 14, 32 - (28 * v) / peak]);
        parent.insertAdjacentHTML(
          'beforeend',
          `<svg role="img" aria-label="Seven days UTC. ${esc(info)}" class="ad-trend" viewBox="0 0 90 36"><title>${esc(info)}</title><polyline points="${points.map((p) => p.join(',')).join(' ')}"/><circle cx="${points.at(-1)[0]}" cy="${points.at(-1)[1]}" r="2"/></svg>`,
        );
      }
      el('summary').textContent =
        active.length +
        ' active · ' +
        data.totals.runs +
        ' runs · ' +
        publicSent +
        ' public replies · ' +
        connected().length +
        ' connected account' +
        (connected().length === 1 ? '' : 's');
      el('health').textContent =
        active.length + ' active · ' + (data.worker !== 'healthy'
          ? 'Worker offline'
          : blocks
            ? 'Check account permissions'
            : 'Worker online');
      el('health').classList.toggle('ad-healthy', data.worker === 'healthy' && !blocks);
      el('account-state').textContent = connected().length === 1
        ? handle(connected()[0].id) + ' · Connected'
        : connected().length ? connected().length + ' accounts connected' : 'No account connected';
      el('account-state').classList.toggle('ad-healthy', connected().length > 0);
      el('note').textContent = [
        'All-time results. Trends show the last seven UTC days, including today. Runs count API-accepted first messages. Follows are observed changes, not attributed growth. Clicks count tracked visits, not unique people. Older results may lack a rule ID.',
        unknown && unknown + ' DM outcomes unknown.',
        publicIssues && publicIssues + ' public replies unconfirmed.',
      ]
        .filter(Boolean)
        .join(' ');
      el('connections').innerHTML =
        `<section class="ad-safety ad-card"><h2>Safety &amp; delivery limits</h2><p>Activation requires a separate review of the exact saved reply. Sending stays blocked while permissions, Meta review or the delivery worker are unavailable.</p><ul><li>Only qualifying user-initiated conversations are eligible.</li><li>Private comment replies expire after seven days; DM conversations use the 24-hour window. Live replies require an active broadcast.</li><li>STOP opts the sender out. Follow-ups, quotas and duplicate-send checks remain enforced by the delivery worker.</li><li>Email replies are resource opt-ins. Request separate consent before marketing.</li></ul><a href="?mode=simulator" class="ad-btn">Test in the simulator</a></section>` +
        `<div class="ad-line"><div><h2>Instagram accounts</h2><p>Connect a Business or Creator account using Meta Unified Login.</p></div>${connect}</div>` +
        data.accounts
          .map(
            (a) => `<article class="ad-line ad-card" data-account="${a.id}">
        <div><h3>${esc(handle(a.id))}</h3><p>${esc(a.status.replaceAll('_', ' '))}${a.accessMode === 'test_only' ? ' · App-role test access' : ''}${a.migrationPending ? ' · Migration awaiting a verified event' : ''} · ${data.rules.filter((r) => r.accountId === a.id).length} automations</p>
        <p>Webhooks · ${esc(a.subscribed.join(', ') || 'Not subscribed')} · Token expiry ${esc(a.expiresAt ? new Date(a.expiresAt).toLocaleDateString() : 'No scheduled expiry; revocation still applies')}</p>
        <p>${esc([...new Set(Object.values(a.problems).filter(Boolean))].join(' '))}</p></div>
        <div class="ad-actions"><a class="ad-btn" href="/api/instagram/oauth/connect">Reconnect</a>
        ${a.preferred ? '<strong>Default account</strong>' : a.status === 'connected' ? '<button data-action="default">Set as default</button>' : ''}
        ${a.status === 'connected' ? '<button data-action="health">Check connection</button>' + (a.loginMode === 'unified' ? '' : ' <button data-action="refresh">Refresh token</button>') : ''}
        ${a.status !== 'disconnected' ? '<button data-action="disconnect">Disconnect</button>' : ''}</div>
        ${
          a.status === 'connected'
            ? `<details class="ad-signup"><summary>Email integrations · Hosted forms</summary>
          <p>Save public signup links to reuse in a reply. Each person subscribes on the provider’s form. Collected addresses stay in Audience.</p>
          ${['Kit', 'Mailchimp', 'Klaviyo'].map((key) => `<label>${key}<input type="url" data-provider="${key}" value="${esc(a.signupForms[key])}" placeholder="Public HTTPS signup URL"></label>`).join('')}
          <button data-action="forms">Save signup links</button></details>`
            : ''
        }</article>`,
          )
          .join('') +
        '<p>Facebook Messenger and WhatsApp are unavailable. Only verified Instagram permissions are used for delivery.</p>';
      list();
      if (focusId && !dialog.open) {
        const row = el('list').querySelector(`[data-id="${focusId}"]`);
        (row?.querySelector('.ad-edit-actions button') || el(commentOnly ? 'comments' : 'home')).focus({ preventScroll: true });
      }
    } catch (e) {
      el('error').textContent = e.message;
      el('health').textContent = 'Status unavailable';
      el('health').classList.remove('ad-healthy');
      el('account-state').textContent = 'Account status unavailable';
      el('account-state').classList.remove('ad-healthy');
      el('reload').hidden = false;
      if (el('list').querySelector('.ad-loading')) el('list').textContent = 'Automations could not be loaded. Use Retry loading to try again.';
    } finally {
      el('list').setAttribute('aria-busy', 'false');
    }
  }
  const presets = [
    ['post', 'Send a guide', 'guide', 'Thanks for asking! Here’s my guide.', {}],
    [
      'reel',
      'Grow an email list',
      'join',
      'Welcome! Here’s your resource.',
      { gate: 'email', opening: 'Would you like my starter pack?' },
    ],
    ['story', 'Share booking details', 'book', 'Here are the booking details you requested.', {}],
    ['dm', 'Answer a pricing question', 'price', 'What project do you have in mind?', {}],
    ['live', 'Send a replay', 'replay', 'Thanks for joining the Live! Here’s the replay.', {}],
    ['mention', 'Thank a story mention', '', 'Thank you for mentioning me in your story!', { any: true }],
    ['dm', 'Welcome a follower', 'hello', 'Welcome, {{name}}! Thanks for being here.', { gate: 'follow' }],
  ];
  const sections = ['home', 'comments', 'agents', 'basics', 'audience', 'settings'];
  let audienceRule,
    audience = [],
    after = null;
  async function leads(append = false) {
    const panel = el('extra');
    try {
      const result = await api(
        '/studio/audience?' +
          new URLSearchParams({
            ...(append ? { after } : {}),
            ...(audienceRule ? { rule: audienceRule } : {}),
          }),
      );
      if (el('audience').getAttribute('aria-pressed') !== 'true') return;
      audience = append ? audience.concat(result.items) : result.items;
      after = result.after;
      panel.innerHTML =
        `<div class="ad-line"><div><h2>Audience ${audienceRule ? '· ' + esc(data.rules.find((r) => r.id === audienceRule)?.name) : ''}</h2><p>People who shared their address for a resource. Request separate consent before marketing.</p></div>
      <button id="ad-leads-export" ${audience.length ? '' : 'disabled'}>Export visible emails</button></div>` +
        (audience.length
          ? audience
              .map(
                (
                  item,
                ) => `<div class="ad-card ad-line"><div><h3>${esc(item.email)}</h3><p>${esc(item.name)} · ${esc(handle(item.accountId))} · ${esc(new Date(item.consentAt).toLocaleString())}</p></div>
        <button data-forget="${item.id}">Remove</button></div>`,
              )
              .join('')
          : '<div class="ad-empty">No email replies yet.</div>') +
        (after ? '<button id="ad-leads-more">Load more</button>' : '');
    } catch (e) {
      el('error').textContent = e.message;
    }
  }
  el('extra').onclick = async (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.dataset.tool) {
      await toolAction(b);
      return;
    }
    if (b.dataset.template) {
      const [kind, name, word, responseText, options] = presets[Number(b.dataset.template)];
      return start({ kind, name, keywords: [word], responseText, ...options });
    }
    if (b.id === 'ad-leads-more') return leads(true);
    if (b.id === 'ad-leads-export')
      return download(
        [
          ['Email', 'Rule', 'Account', 'Consent time'],
          ...audience.map((item) => [item.email, item.name, handle(item.accountId), item.consentAt]),
        ],
        'autodm-audience.csv',
      );
    if (b.dataset.forget && confirm('Remove this saved email and consent record?')) {
      try {
        await api('/studio/audience/' + b.dataset.forget, 'DELETE', {});
        await load();
        await leads();
      } catch (e) {
        el('error').textContent = e.message;
      }
    }
    if (b.id === 'ad-generate') {
      const text = el('brief').value.trim();
      if (!text) {
        el('brief').focus();
        return;
      }
      b.disabled = true;
      b.textContent = 'Drafting…';
      try {
        const kind = el('source').value;
        const result = await api('/studio/assist', 'POST', { text, kind });
        if (b.isConnected)
          start({
            kind,
            name: text.slice(0, 80),
            keywords: result.keywords,
            responseText: result.suggestion,
          });
      } catch (e) {
        el('error').textContent = e.message;
      } finally {
        b.disabled = false;
        b.textContent = 'Draft with AI';
      }
    }
  };
  const toolAccount = () => account(el('tool-account')?.value);
  function tools(id) {
    if (!connected().length)
      return `<section class="ad-card"><h2>Connect an Instagram account</h2><p>${id === 'agents' ? 'Sort incoming enquiries, brand offers and flagged comments.' : 'Set up a persistent DM menu and ice breakers.'}</p>${connect}</section>`;
    return `<section class="ad-card ad-fields"><label>Instagram account<select id="ad-tool-account">${connected()
      .map((a) => `<option value="${a.id}">${esc(handle(a.id))}</option>`)
      .join(
        '',
      )}</select></label><div id="ad-tools-body"></div><p role="status" id="ad-feedback"></p></section>`;
  }
  const toolButton = (key, label) => `<button data-tool="${key}">${label}</button>`;
  function renderTools() {
    const a = toolAccount();
    if (!a) return;
    const t = a.triage || {},
      p = a.profile;
    const isAgents = el('agents').getAttribute('aria-pressed') === 'true';
    const active = data.rules.filter(
      (r) => r.accountId === a.id && r.kind === 'dm' && r.status === 'active' && !r.legacy,
    );
    el('feedback').textContent = '';
    el('tools-body').innerHTML = isAgents
      ? `<h2>Review inbox</h2>
      <p>Local rules sort new, unmatched DMs and flag comments for your review. They never negotiate or send messages. Encrypted excerpts expire after 30 days.</p>
      <div class="ad-agent-grid">${[
        [
          'leads',
          'Lead qualifier',
          'Hot for buying intent, Warm for pricing and Cold for general enquiries.',
        ],
        ['brands', 'Brand offers', 'Look for campaign details, budgets and deliverables.'],
        [
          'comments',
          'Comment moderator',
          'Hold automatic replies to promotions, links and flagged words. Review before hiding.',
        ],
      ]
        .map(
          ([key, title, help]) =>
            `<div><label><input id="ad-${key}-on" type="checkbox" ${checked(t[key])}> ${title}</label><p>${help}</p></div>`,
        )
        .join('')}</div>
      <label>Flagged terms<input id="ad-terms" value="${esc(t.terms?.join(', '))}" placeholder="Separate words with commas"></label>
      <label>Skip moderation on these media IDs<input id="ad-except" value="${esc(t.except?.join(', '))}" placeholder="Comma-separated IDs"></label>
      <div class="ad-actions">${toolButton('triage', 'Review settings')}<select id="ad-family" aria-label="Review category"><option value="">All flagged items</option><option value="leads">Leads</option><option value="brands">Brand offers</option><option value="comments">Comments</option></select>${toolButton('read', 'Show inbox')}</div>
      <div id="ad-reviews" aria-live="polite"></div>`
      : `<h2>Instagram chat tools</h2><p>Publishing replaces the entire selected section on Instagram. Clear every row to remove it. ${a.profileReady ? '' : 'Publishing needs verified Instagram profile permissions and postbacks.'}</p>
      ${['menu', 'questions']
        .map((section) => {
          const menu = section === 'menu';
          return `<details><summary>${menu ? 'Persistent DM menu' : 'Ice breakers'} · ${p[section].length}</summary>
       <p>${menu ? 'Add up to three permanent links in chat.' : 'Connect up to four starter questions to active direct message rules. Choosing a question triggers that reply without keyword matching. Republish after changing a linked rule.'}</p>
       ${Array.from({ length: menu ? 3 : 4 }, (_, i) => {
         const item = p[section][i] || {};
         return `<div class="ad-pair" data-section="${section}"><label>${menu ? 'Title' : 'Question'} ${i + 1}<input maxlength="${menu ? 30 : 80}" value="${esc(item.title)}"></label>
        ${
          menu
            ? `<label>Link<input type="url" placeholder="https://…" value="${esc(item.url)}"></label>`
            : `<label>Reply<select><option value="">Choose an active rule</option>${active.map((r) => `<option value="${r.id}" ${r.id === item.rule && item.version === r.version ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>`
        }</div>`;
       }).join('')}
       <button data-tool="${section}" ${a.profileReady ? '' : 'disabled'}>Review and publish</button></details>`;
        })
        .join('')}`;
    if (isAgents)
      el('family').onchange = () => {
        el('reviews').replaceChildren();
      };
  }
  async function toolAction(b) {
    const a = toolAccount(),
      key = b.dataset.tool,
      feedback = el('feedback');
    const base = '/studio/accounts/' + a.id;
    b.disabled = true;
    feedback.textContent = '';
    try {
      if (key === 'read' || key === 'more') {
        const box = el('reviews'),
          family = el('family').value;
        const result = await api(
          base +
            '/reviews?' +
            new URLSearchParams({ family, ...(b.dataset.after ? { after: b.dataset.after } : {}) }),
        );
        if (!box.isConnected || family !== el('family').value) return;
        if (key === 'read') box.replaceChildren();
        else b.remove();
        box.insertAdjacentHTML(
          'beforeend',
          result.items
            .map(
              (r) =>
                `<article class="ad-card" data-review="${r.id}"><h3>${esc(r.category)}</h3><small>${esc(new Date(r.received).toLocaleString())} · Sender ${esc(r.senderId)}</small><p>${esc(r.text)}</p><div class="ad-actions">${r.mediaId ? toolButton(r.hidden ? 'restore' : 'hide', r.hidden ? 'Restore comment' : 'Hide comment') : ''}${toolButton('forget', 'Remove from inbox')}</div></article>`,
            )
            .join('') || '<p>No matching items yet.</p>',
        );
        if (result.after)
          box.insertAdjacentHTML(
            'beforeend',
            `<button data-tool="more" data-after="${result.after}">Load more</button>`,
          );
        return;
      }
      if (b.closest('[data-review]')) {
        const item = b.closest('[data-review]'),
          path = '/studio/reviews/' + item.dataset.review;
        if (key === 'forget') {
          if (!confirm('Remove the local excerpt? Instagram visibility will stay unchanged.')) return;
          await api(path, 'DELETE', {});
          item.remove();
        } else {
          if (!confirm(b.textContent + ' on Instagram for ' + handle(a.id) + '?')) return;
          await api(path + '/visibility', 'POST', { approve: true, hidden: key === 'hide' });
          b.dataset.tool = key === 'hide' ? 'restore' : 'hide';
          b.textContent = key === 'hide' ? 'Restore comment' : 'Hide comment';
        }
        return;
      }
      if (key === 'triage') {
        const csv = (id) =>
          el(id)
            .value.split(',')
            .map((x) => x.trim())
            .filter(Boolean);
        const settings = { approve: true, terms: csv('terms'), except: csv('except') };
        for (const k of ['leads', 'brands', 'comments']) settings[k] = el(k + '-on').checked;
        if (
          !confirm(
            'Apply to ' +
              handle(a.id) +
              '? Enabled categories will store matching excerpts for up to 30 days. Flagged comments will skip automatic replies.',
          )
        )
          return;
        await api(base + '/triage', 'PUT', settings);
      } else {
        const items = Array.from(el('tools-body').querySelectorAll('[data-section="' + key + '"]'), (row) => {
          const [field, value] = row.querySelectorAll('input,select');
          const title = field.value.trim();
          return key === 'menu'
            ? { title, url: value.value.trim() }
            : { title, rule: value.value, version: data.rules.find((r) => r.id === value.value)?.version };
        }).filter((item) => item.title || item.url || item.rule);
        const review = items
          .map(
            (i) => i.title + ' → ' + (i.url || data.rules.find((r) => r.id === i.rule)?.responseText || ''),
          )
          .join('\n');
        if (
          !confirm(
            'Replace Instagram ' + key + ' for ' + handle(a.id) + '?\n' + (review || 'Remove all entries'),
          )
        )
          return;
        await api(base + '/profile', 'PUT', {
          approve: true,
          revision: a.profile.revision,
          section: key,
          items,
        });
      }
      await load();
      if (b.isConnected && toolAccount()?.id === a.id) {
        renderTools();
        feedback.textContent = 'Settings updated.';
      }
    } catch (e) {
      feedback.textContent = e.message;
    } finally {
      b.disabled = false;
    }
  }
  function extra(id, filterRule) {
    audienceRule = filterRule;
    tab(false);
    el('library').hidden = true;
    const panel = el('extra');
    panel.hidden = false;
    sections.forEach((name) => el(name).setAttribute('aria-pressed', name === id));
    if (id === 'basics')
      panel.innerHTML =
        '<h2>Start from a template</h2><p>Choose a starting point, then customize the audience, link and copy.</p><div class="ad-presets">' +
        presets
          .map(
            ([kind, name, word], i) =>
              `<button data-template="${i}">${icon(kind)}<span>${name}<small>${labels[kind]} · ${word}</small></span> →</button>`,
          )
          .join('') +
        '</div>';
    if (id === 'agents')
      panel.innerHTML = `<div class="ad-card ad-fields"><h2>Automation assistant</h2><p>Describe what you want to send. AI suggests keywords and reply text for your review. Leave personal details out of your instructions.</p>
      <label>Trigger<select id="ad-source">${Object.entries(labels)
        .map(([kind, label]) => `<option value="${kind}">${label}</option>`)
        .join('')}</select></label>
      <label>What should your automation do?<textarea id="ad-brief" rows="4" maxlength="800" placeholder="When someone comments GUIDE, thank them and offer my photography checklist."></textarea></label>
      <button class="ad-primary" id="ad-generate">Draft with AI</button></div>`;
    if (id === 'agents' || id === 'basics') {
      panel.insertAdjacentHTML('afterbegin', tools(id));
      if (el('tool-account')) {
        el('tool-account').onchange = renderTools;
        renderTools();
      }
    }
    if (id === 'audience') {
      panel.textContent = 'Loading audience…';
      leads();
    }
  }
  for (const id of ['agents', 'basics', 'audience']) el(id).onclick = () => extra(id);
  function tab(settings) {
    commentOnly = false;
    el('extra').hidden = true;
    el('extra').textContent = '';
    audience = [];
    for (const id of ['agents', 'basics', 'audience', 'comments']) el(id).setAttribute('aria-pressed', false);
    el('connections').hidden = !settings;
    el('library').hidden = settings;
    el('home').setAttribute('aria-pressed', !settings);
    el('settings').setAttribute('aria-pressed', settings);
  }
  el('home').onclick = () => { tab(false); list(); };
  el('comments').onclick = () => {
    tab(false);
    commentOnly = true;
    el('home').setAttribute('aria-pressed', false);
    el('comments').setAttribute('aria-pressed', true);
    pageNumber = 1;
    list();
  };
  el('settings').onclick = () => tab(true);
  el('reload').onclick = load;
  el('ask-form').onsubmit = (event) => {
    event.preventDefault();
    extra('agents');
    el('brief').value = el('ask').value.trim();
    el('brief').focus();
  };
  for (const id of ['search', 'status', 'sort', 'filter', 'size'])
    el(id).oninput = () => {
      pageNumber = 1;
      list();
    };
  el('prev').onclick = () => {
    pageNumber--;
    list();
  };
  el('forward').onclick = () => {
    pageNumber++;
    list();
  };
  el('export').onclick = () => {
    const rows = [
      [
        'Name',
        'Account',
        'Trigger',
        'Status',
        'Confirmed DMs',
        'Public replies',
        'Runs',
        'Clicks',
        'Emails',
        'Follows',
      ],
      ...filtered().map((r) => [
        r.name,
        handle(r.accountId),
        labels[r.kind],
        r.status,
        r.stats?.sent ?? (r.legacy ? '' : 0),
        r.stats?.publicSent || 0,
        ...['runs', 'clicks', 'emails', 'followers'].map((k) => r.stats?.[k] ?? (r.legacy ? '' : 0)),
      ]),
    ];
    download(rows, 'automations.csv');
  };
  function download(rows, filename) {
    const cell = (x) =>
      '"' +
      String(x)
        .replace(/^\s*[=+@-]/, "'$&")
        .replaceAll('"', '""') +
      '"';
    const url = URL.createObjectURL(
      new Blob([rows.map((row) => row.map(cell).join(',')).join('\r\n')], { type: 'text/csv;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  function start(existing, review = false) {
    rule = {
      name: '',
      kind: 'post',
      scope: 'any',
      accountId: connected()[0]?.id || '',
      matchType: 'exact',
      keywords: [],
      delay: 0,
      any: false,
      publicReply: '',
      responseText: '',
      form: '',
      link: '',
      ...existing,
    };
    if (rule.legacy) {
      delete rule.id;
      rule.status = 'draft';
      rule.name = rule.name.slice(0, 80);
    }
    if (!review) {
      rule.boundMediaId = null;
      rule.caption = '';
    }
    if (!review && !connected().some((a) => a.id === rule.accountId)) rule.accountId = '';
    rule.words = rule.keywords.join(', ');
    rule.exclusions = (rule.excluded || []).join(', ');
    rule.alt1 = rule.alternatives?.[0] || '';
    rule.alt2 = rule.alternatives?.[1] || '';
    rule.buttonCount = 1 + (rule.extraButtons?.length || 0);
    for (const i of [2, 3]) {
      rule['title' + i] = rule.extraButtons?.[i - 2]?.title || '';
      rule['url' + i] = rule.extraButtons?.[i - 2]?.url || '';
    }
    rule.format ||= 'text';
    rule.retries ??= 1;
    if (['share', 'mention'].includes(rule.kind)) {
      rule.any = true;
      rule.scope = rule.kind === 'share' ? 'one' : 'any';
    }
    rule.useButton = Boolean(rule.button);
    rule.later = Boolean(rule.followUp);
    rule.reminderCount = rule.reminders?.length || 0;
    for (const i of [0, 1]) {
      rule['note' + i] = rule.reminders?.[i]?.text || '';
      rule['wait' + i] = rule.reminders?.[i]?.minutes || 60;
    }
    rule.minutes ||= 30;
    rule.ask = Boolean(rule.form);
    rule.publish = Boolean(rule.publicReply);
    media = [];
    cursor = null;
    dialog.showModal();
    render(review ? 4 : existing ? 1 : 0);
  }
  el('create').onclick = () => start();
  root.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button || busy) return;
    const action = button.dataset.action;
    const r = data.rules.find((item) => item.id === button.closest('[data-id]')?.dataset.id);
    const id = button.closest('[data-account]')?.dataset.account;
    if (action === 'contacts') {
      extra('audience', r.id);
      return;
    }
    if (action === 'rename' || action === 'silence') {
      const name = action === 'rename' ? prompt('Automation name', r.name)?.trim() : undefined;
      if (
        action === 'rename'
          ? !name || name === r.name
          : !confirm(
              'Disable future public replies? This also cancels pending messages for the previous revision.',
            )
      )
        return;
      button.disabled = true;
      try {
        await api(path(r) + '/details', 'PATCH', {
          version: r.version,
          name,
          disablePublic: action === 'silence',
        });
        await load(r.id);
      } catch (e) {
        el('error').textContent = e.message;
      } finally {
        button.disabled = false;
      }
      return;
    }
    if (action === 'copy')
      return start({ ...r, id: undefined, status: 'draft', name: ('Copy of ' + r.name).slice(0, 80) });
    if (action === 'new') return start();
    if (action === 'clear') {
      el('search').value = el('status').value = el('filter').value = '';
      pageNumber = 1;
      return list();
    }
    if (action === 'edit' || action === 'review') return start(r, action === 'review');
    if (action === 'delete' && !confirm('Delete this saved automation?')) return;
    if (
      action === 'disconnect' &&
      !confirm(
        'Disconnect this account and pause its automations? Published menus on Instagram remain until removed.',
      )
    )
      return;
    button.disabled = true;
    try {
      if (action === 'forms') {
        const inputs = button.closest('article').querySelectorAll('[data-provider]');
        await api(
          '/studio/accounts/' + id + '/forms',
          'PUT',
          Object.fromEntries(Array.from(inputs, (x) => [x.dataset.provider, x.value.trim()])),
        );
      } else if (action === 'default') await api('/studio/accounts/' + id + '/default', 'POST', {});
      else if (id)
        await api(
          '/accounts/' + id + (action === 'refresh' ? '/refresh' : action === 'health' ? '/health' : ''),
          ['refresh','health'].includes(action) ? 'POST' : 'DELETE',
          {},
        );
      else
        await api(path(r) + (action === 'pause' ? '/pause' : ''), action === 'pause' ? 'POST' : 'DELETE', {
          version: r.version,
        });
      await load(r?.id);
    } catch (e) {
      el('error').textContent = e.message;
    } finally {
      button.disabled = false;
    }
  });

  const titles = [
    'What starts the conversation?',
    'Choose your audience',
    'Write your reply',
    'Check your draft',
    'Review activation',
  ];
  const checked = (value) => (value ? 'checked' : '');
  const choices = (key, options) =>
    `<div class="ad-actions">${Object.entries(options)
      .map(
        ([id, label]) =>
          `<button data-key="${key}" data-choice="${id}" aria-pressed="${String(rule[key]) === id}">${label}</button>`,
      )
      .join('')}</div>`;
  function targetingFields() {
    if (!connected().length && !rule.previewOnly)
      return `<div class="ad-empty">${icon('story')}<h3>Connect Instagram to continue</h3><p>Use your professional account, or try a browser-only draft in the simulator.</p>${connect} <button id="ad-demo">Preview without an account</button></div>`;
    const mediaLabel = rule.kind === 'feed' ? 'post or reel' : rule.kind;
    return `${rule.previewOnly ? '<p class="ad-info">Preview only · Connect an account to select media or save this rule.</p>' : ''}<label ${rule.previewOnly ? 'hidden' : ''}>Instagram account<select data-field="accountId"><option value="">Select an account</option>${connected()
      .map(
        (a) =>
          `<option value="${a.id}" ${a.id === rule.accountId ? 'selected' : ''}>${esc(handle(a.id))}</option>`,
      )
      .join('')}</select></label>
      ${
        rule.kind === 'share' && !rule.previewOnly
          ? '<div><h3>Which post or reel will they send?</h3><div id="ad-media"></div></div>'
          : !rule.previewOnly && (isFeed() || rule.kind === 'story')
            ? `<div><h3>Which ${mediaLabel}?</h3>${choices('scope', { one: 'Specific ' + mediaLabel, any: 'Any ' + mediaLabel, ...(isFeed() ? { next: 'Next ' + mediaLabel } : {}) })}
        ${rule.scope === 'next' ? '<p>Targets the first one published after activation.</p>' : rule.scope === 'one' ? '<div id="ad-media"></div>' : ''}</div>`
            : ''
      }
      ${
        isFeed() && !rule.any
          ? `<details ${rule.intent ? 'open' : ''}><summary>Also match by meaning with AI</summary><label>Request to recognize<textarea data-field="intent" maxlength="300" placeholder="Someone is asking for my starter guide">${esc(rule.intent)}</textarea></label>
      <small>Optional. Activation allows the configured AI provider to classify unmatched public comments. Uses your AI quota. Only approved reply text can be sent.</small></details>`
          : ''
      }
      <label>Excluded words (optional)<input data-field="exclusions" placeholder="refund, complaint" value="${esc(rule.exclusions)}"><small>Skip this rule if the text contains any of these terms. Separate up to 10 with commas.</small></label>
      ${
        ['share', 'mention'].includes(rule.kind)
          ? '<p>Only matching attachments trigger this reply.</p>'
          : `<div><h3>Respond to</h3>${choices('any', { false: 'Specific keywords', true: rule.kind === 'dm' || rule.kind === 'story' ? 'Any text reply' : 'Any comment' })}</div>
      ${rule.any ? '<p>Every eligible text can trigger a reply. Use keywords for a more targeted response.</p>' : `<label>Keywords<input data-field="words" placeholder="guide, checklist, link" value="${esc(rule.words)}"><small>Separate up to 10 keywords with commas.</small></label>${choices('matchType', { contains: 'Contains keyword', exact: 'Exact match' })}`}`
      }`;
  }
  async function fetchPage(after = '') {
    const generation = ++request;
    const panel = el('media');
    panel.innerHTML = '<p role="status">Loading Instagram media…</p>';
    try {
      const page = await api(
        '/studio/media?' + new URLSearchParams({ accountId: rule.accountId, kind: rule.kind, after }),
      );
      if (generation !== request) return;
      media.push(...page.items);
      cursor = page.after;
      showMedia();
    } catch (e) {
      if (generation === request)
        panel.innerHTML = `<p>${esc(e.message)}</p><button id="ad-more">Retry</button>`;
    }
  }
  function showMedia() {
    const items = media.filter(
      (m) =>
        ['feed', 'share'].includes(rule.kind) ||
        m.type === (rule.kind === 'story' ? 'STORY' : rule.kind === 'post' ? 'FEED' : 'REELS'),
    );
    el('media').innerHTML =
      `<p>${rule.mediaId ? 'Selected media #' + esc(rule.mediaId) : 'Choose one item below.'}</p><div class="ad-grid">` +
      items
        .map(
          (m) =>
            `<button data-key="mediaId" data-choice="${esc(m.id)}" aria-pressed="${rule.mediaId === m.id}">${m.preview ? `<img alt="" loading="lazy" referrerpolicy="no-referrer" src="${esc(m.preview)}">` : icon(rule.kind)}<span>${esc(m.caption || m.date || m.id)}</span></button>`,
        )
        .join('') +
      '</div>' +
      (items.length ? '' : '<p>No matching items on this page.</p>') +
      (cursor ? '<button id="ad-more">Load more</button>' : '');
  }
  const rewrite = (key) =>
    `<button class="ad-ai" data-rewrite="${key}">✦ Rewrite with AI</button><div id="ad-suggest-${key}"></div>`;
  const mediaOnly = () => ['image', 'audio', 'video'].includes(rule.format);
  function library(field) {
    if (rule.previewOnly) return '';
    const type = field === 'link' ? '' : rule.format === 'card' ? 'image' : rule.format;
    const accept = {
      pdf: 'application/pdf',
      video: 'video/mp4,video/webm',
      image: 'image/jpeg,image/png,image/gif',
      audio: 'audio/mp4,audio/wav',
    }[type];
    return `<details class="ad-library"><summary>Choose a public ${type || 'page or file'}</summary>
      <button data-resources="${field}" data-type="${accept || ''}">Browse Creator Pages &amp; Files</button>
      <div role="status"></div>
      ${
        accept && data.vaultUpload
          ? `<label>Upload and share · 8 MB max<input type="file" accept="${accept}" data-asset-upload="${field}"></label>
      ${type === 'audio' ? '<button id="ad-record">Record voice</button>' : ''}`
          : ''
      }
    </details>`;
  }
  function setResource(field, url) {
    rule[field] = url;
    el('body').querySelector('[data-field="' + field + '"]').value = url;
    preview();
  }
  async function upload(file, input) {
    const panel = input.closest('details').querySelector('div');
    if (file.size > 8 * 1024 * 1024 || !input.accept.split(',').includes(file.type)) {
      panel.textContent = 'Choose a supported file up to 8 MB.';
      return;
    }
    if (!location.origin.startsWith('https://') && !data.publicOrigin) {
      panel.textContent = 'Set a public HTTPS APP_URL before uploading a deliverable file.';
      return;
    }
    if (
      !confirm(
        'Upload ' +
          file.name +
          ' to Creator Pages and make it public to anyone with the link? It will remain public even if you close this draft.',
      )
    )
      return;
    busy = true;
    el('body').inert = true;
    panel.textContent = 'Uploading…';
    try {
      const body = new FormData();
      body.append('file', file);
      const headers = { 'x-csrf-token': root.dataset.token };
      const endpoint = '/services/creator-pages/files/';
      const first = await fetch(endpoint + 'upload', { method: 'POST', headers, body });
      const saved = await first.json();
      if (!first.ok || !saved.file) throw Error(saved.error?.message || 'Could not upload.');
      const published = await fetch(endpoint + saved.file._id, {
        method: 'PATCH',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({ visibility: 'public' }),
      });
      const result = await published.json();
      if (!published.ok || !result.shareUrl)
        throw Error('File saved privately. Open Creator Pages to share it.');
      setResource(input.dataset.assetUpload, (data.publicOrigin || location.origin) + result.shareUrl);
      panel.textContent = 'Public file added. Manage access under Creator Pages & Files.';
    } catch (e) {
      panel.textContent = e.message;
    } finally {
      el('body').inert = false;
      busy = false;
    }
  }
  let recorder;
  function stopRecording() {
    if (!recorder) return;
    const current = recorder;
    recorder = null;
    if (current.state === 'recording') current.stop();
    current.stream.getTracks().forEach((t) => t.stop());
  }
  async function voice(b) {
    if (recorder) {
      stopRecording();
      return;
    }
    const panel = b.closest('details').querySelector('div');
    if (!window.MediaRecorder?.isTypeSupported('audio/mp4') || !navigator.mediaDevices?.getUserMedia) {
      panel.textContent =
        'Recording requires a secure browser with MP4 audio support. Choose an audio file instead.';
      return;
    }
    b.disabled = true;
    let stream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!b.isConnected || !dialog.open || !b.closest('details').open) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const current = new MediaRecorder(stream, { mimeType: 'audio/mp4' });
      const parts = [];
      current.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      b.closest('details').ontoggle = () => {
        if (!b.closest('details').open && recorder === current) stopRecording();
      };
      current.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        if (recorder === current) recorder = null;
        if (b.isConnected && dialog.open) {
          b.textContent = 'Record voice';
          if (parts.length)
            upload(
              new File(parts, 'voice.m4a', { type: 'audio/mp4' }),
              b.closest('details').querySelector('input'),
            );
        }
      };
      current.start();
      recorder = current;
      b.textContent = 'Stop recording';
      setTimeout(() => {
        if (recorder === current) stopRecording();
      }, 120000);
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      panel.textContent = 'Recording unavailable. Check microphone permissions or select a file.';
    } finally {
      b.disabled = false;
    }
  }
  el('body').onchange = (e) => {
    if (e.target.dataset.assetUpload && e.target.files.length) upload(e.target.files[0], e.target);
  };
  dialog.onclose = stopRecording;
  function message() {
    const plain = !mediaOnly() && rule.format !== 'card';
    return `<label>Automation name<input data-field="name" maxlength="80" placeholder="Free guide delivery" value="${esc(rule.name)}"></label>
      <label>Message format<select data-field="format">${Object.entries({
        text: 'Text and buttons',
        card: 'Image card',
        image: 'Image',
        video: 'Video',
        audio: 'Voice or audio',
        pdf: 'PDF link',
      })
        .map(([id, name]) => `<option value="${id}" ${rule.format === id ? 'selected' : ''}>${name}</option>`)
        .join('')}</select></label>
      ${rule.format === 'text' ? '' : `<label>Public ${rule.format === 'card' ? 'image' : rule.format.toUpperCase()} URL<input type="url" data-field="asset" value="${esc(rule.asset)}" placeholder="https://…"><small>${rule.format === 'pdf' ? 'Delivered as a clickable link.' : 'Use a public file. Instagram retrieves it after the recipient replies.'}</small></label>`}
      ${rule.format !== 'text' ? library('asset') : ''}
      ${rule.format === 'card' ? `<label>Card title<input data-field="cardTitle" maxlength="80" value="${esc(rule.cardTitle)}"></label>` : ''}
      <label>Conversation starter<select data-field="gate">${[
        ['', 'Standard reply'],
        ['email', 'Collect email in Instagram'],
        ['follow', 'Check follow status'],
      ]
        .map(([v, label]) => `<option value="${v}" ${v === rule.gate ? 'selected' : ''}>${label}</option>`)
        .join('')}</select></label>
      ${rule.gate || !plain || rule.useButton || rule.later || /\{\{(name|followers)\}\}/i.test(rule.responseText) ? `<label>Opening message<input data-field="opening" placeholder="Would you like the details?" maxlength="300" value="${esc(rule.opening)}"><small>We wait for a reply before delivering your message.</small></label>` : ''}
      ${rule.gate ? `<label>Retry prompt<input data-field="retry" maxlength="220" value="${esc(rule.retry)}" placeholder="Let’s try that again."><small>${rule.gate === 'email' ? 'Addresses are saved to Audience only after an explicit EMAIL reply.' : 'Instagram verifies the follow when they reply CHECK.'} Anyone can reply SKIP.</small></label>` : ''}
      ${rule.gate ? `<label>Retry prompts<select data-field="retries">${[1, 2, 3].map((i) => `<option ${+rule.retries === i ? 'selected' : ''}>${i}</option>`).join('')}</select></label><label><input type="checkbox" data-field="fallback" ${checked(rule.fallback)}> Deliver anyway after another unsuccessful reply</label>` : ''}
      <label>${plain ? 'Private message' : mediaOnly() ? 'Attachment introduction' : 'Card subtitle (80 characters)'}<textarea data-field="responseText" maxlength="1000" rows="4" placeholder="Thanks for reaching out! Here’s the guide you asked for.">${esc(rule.responseText)}</textarea></label>
      <div class="ad-actions">${rewrite('responseText')}<button ${plain ? '' : 'hidden'} data-insert="name">+ Name</button><button ${plain ? '' : 'hidden'} data-insert="followers">+ Followers</button>${plain && rule.gate === 'email' ? '<button data-insert="email">+ Email</button>' : ''}</div>
      <label ${mediaOnly() ? 'hidden' : ''}>Resource link (optional)<input type="url" data-field="link" placeholder="https://…" value="${esc(rule.link)}"></label>
      ${!mediaOnly() ? library('link') : ''}
      ${
        isFeed()
          ? `<label><input type="checkbox" data-field="publish" ${checked(rule.publish)}> Also reply publicly after DM confirmation</label>
        ${
          rule.publish
            ? `<label>Public reply<textarea data-field="publicReply" maxlength="300" rows="2" placeholder="Just sent it to your inbox!">${esc(rule.publicReply)}</textarea></label>${rewrite('publicReply')}
         <details ${rule.alt1 || rule.alt2 ? 'open' : ''}><summary>Alternate public replies</summary><p>One of the approved replies is chosen at random.</p>
         ${[1, 2].map((i) => `<label>Alternative ${i}<input data-field="alt${i}" maxlength="300" value="${esc(rule['alt' + i])}"></label>${rewrite('alt' + i)}`).join('')}</details>`
            : ''
        }`
          : ''
      }
      <label ${mediaOnly() ? 'hidden' : ''}><input type="checkbox" data-field="useButton"  ${checked(rule.useButton)}> Show resource as an Instagram button</label>
      ${
        rule.useButton && !mediaOnly()
          ? `<label>Button label<input maxlength="20" data-field="button" placeholder="Get the guide" value="${esc(rule.button)}"></label>
      ${[2, 3]
        .filter((i) => i <= rule.buttonCount)
        .map(
          (i) =>
            `<label>Button ${i} label<input maxlength="20" data-field="title${i}" value="${esc(rule['title' + i])}"></label><label>Destination ${i}<input type="url" data-field="url${i}" value="${esc(rule['url' + i])}"></label>`,
        )
        .join('')}
      <div class="ad-actions">${rule.buttonCount < 3 ? '<button data-count="1">+ Add another button</button>' : ''}${rule.buttonCount > 1 ? '<button data-count="-1">Remove last button</button>' : ''}</div>
      <label><input type="checkbox" data-field="track"  ${checked(rule.track)}> Track link clicks</label>`
          : ''
      }
      <label><input type="checkbox" data-field="later" ${checked(rule.later)}> Send follow-ups after they reply</label>
      ${
        rule.later
          ? `<label>Follow-up message<textarea rows="2" data-field="followUp" maxlength="600">${esc(rule.followUp)}</textarea></label>${rewrite('followUp')}${rule.track && rule.useButton ? `<label><input type="checkbox" data-field="ifUnclicked" ${checked(rule.ifUnclicked)}> Only if no tracked button was clicked</label>` : ''}<label>Minutes after delivery<input type="number" data-field="minutes" min="1" max="1380" value="${rule.minutes}"><small>Only within 24 hours of their reply. The click condition applies to the whole sequence.</small></label>
      ${[0, 1]
        .slice(0, rule.reminderCount)
        .map(
          (
            i,
          ) => `<label>Follow-up ${i + 2}<textarea rows="2" data-field="note${i}" maxlength="600">${esc(rule['note' + i])}</textarea></label>${rewrite('note' + i)}
      <label>Minutes after previous message<input type="number" data-field="wait${i}" min="1" max="1380" value="${esc(rule['wait' + i])}"></label>`,
        )
        .join('')}
      <div class="ad-actions">${rule.reminderCount < 2 ? '<button data-reminder="1">+ Add follow-up</button>' : ''}${rule.reminderCount ? '<button data-reminder="-1">Remove last follow-up</button>' : ''}</div>`
          : ''
      }
      <label ${!plain || rule.gate === 'follow' ? 'hidden' : ''}><input type="checkbox" data-field="follow"  ${checked(rule.follow)}> Invite them to follow (optional)</label>
      <label ${!plain || rule.gate === 'email' ? 'hidden' : ''}><input type="checkbox" data-field="ask"  ${checked(rule.ask)}> Invite email sign-ups</label>
      ${
        plain && rule.ask
          ? `<div class="ad-actions">${Object.entries(account(rule.accountId)?.signupForms || {})
              .filter(([, url]) => url)
              .map(([k]) => `<button data-use-form="${esc(k)}">Use ${esc(k)} form</button>`)
              .join(
                '',
              )}</div><label>Email consent form URL<input type="url" data-field="form" value="${esc(rule.form)}" placeholder="https://…"><small>Sign-ups stay with your form provider.</small></label>`
          : ''
      }
      ${rule.kind !== 'live' ? `<label>Delay in seconds<input data-field="delay" type="number" min="0" max="3600" value="${rule.delay}"><small>0 for immediate delivery, up to 3,600 seconds.</small></label>` : '<p>Live replies are immediate and only available during the broadcast.</p>'}
      <details><summary>Automation schedule (optional)</summary><p>Only incoming events inside this period can trigger a reply. Messaging windows still apply.</p><label>Start (your local time)<input data-field="startsAt" type="datetime-local" value="${esc(scheduleValue(rule.startsAt))}"></label><label>End (your local time)<input data-field="endsAt" type="datetime-local" value="${esc(scheduleValue(rule.endsAt))}"></label></details>`;
  }
  function scheduleValue(value) {
    if (!value) return '';
    const date = new Date(value);
    return Number.isFinite(+date) ? new Date(+date - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '';
  }
  function payload() {
    return {
      ...rule,
      intent: isFeed() && !rule.any ? (rule.intent || '').trim() : '',
      excluded: rule.exclusions
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      alternatives: rule.publish && isFeed() ? [rule.alt1.trim(), rule.alt2.trim()].filter(Boolean) : [],
      keywords: rule.any
        ? []
        : rule.words
            .split(',')
            .map((k) => k.trim())
            .filter(Boolean),
      publicReply: rule.publish && isFeed() ? rule.publicReply.trim() : '',
      asset: rule.format === 'text' ? '' : (rule.asset || '').trim(),
      assetText: mediaOnly() ? rule.responseText.trim() : '',
      retries: Number(rule.retries),
      extraButtons: rule.useButton
        ? [2, 3]
            .filter((i) => i <= rule.buttonCount)
            .map((i) => ({ title: rule['title' + i].trim(), url: rule['url' + i].trim() }))
        : [],
      ifUnclicked: Boolean(rule.later && rule.useButton && rule.track && rule.ifUnclicked),
      link: mediaOnly() ? '' : (rule.link || '').trim(),
      follow: !mediaOnly() && rule.format !== 'card' && rule.gate !== 'follow' && rule.follow,
      button: rule.useButton ? (rule.button || '').trim() : '',
      track: rule.useButton && rule.track,
      reminders: rule.later
        ? [0, 1]
            .slice(0, rule.reminderCount)
            .map((i) => ({ text: rule['note' + i].trim(), minutes: Number(rule['wait' + i]) }))
        : [],
      followUp: rule.later ? (rule.followUp || '').trim() : '',
      minutes: Number(rule.minutes),
      personalize: /\{\{(name|followers)\}\}/i.test(
        rule.responseText +
          ' ' +
          (rule.later
            ? [rule.followUp, rule.note0, rule.note1].slice(0, 1 + rule.reminderCount).join(' ')
            : ''),
      ),
      form: !mediaOnly() && rule.format !== 'card' && rule.ask ? rule.form.trim() : '',
      delay: Number(rule.delay),
      startsAt: rule.startsAt ? new Date(rule.startsAt).toISOString() : '',
      endsAt: rule.endsAt ? new Date(rule.endsAt).toISOString() : '',
    };
  }
  function review() {
    const r = payload();
    const reason = rule.previewOnly ? 'Preview only. No automation will be saved or sent.' : problem(r);
    return `<div class="ad-card"><h3>${esc(r.name)}</h3><p>${esc(handle(r.accountId))} · ${labels[r.kind]}</p>
      <p>${isFeed() || r.kind === 'story' ? esc(r.boundMediaId ? 'Bound to #' + r.boundMediaId : r.scope === 'one' ? 'Media #' + r.mediaId : r.scope + ' ' + (r.kind === 'feed' ? 'post or reel' : r.kind)) + ' · ' : ''}${r.kind === 'mention' ? 'Mentioned you' : r.kind === 'share' ? 'Shared your media' : r.any ? 'Any text' : r.matchType === 'exact' ? 'Exact match' : 'Contains'} ${esc(r.keywords.join(', '))}</p>
      <p>${r.excluded.length ? 'Skip if text contains ' + esc(r.excluded.join(', ')) : ''}${r.kind === 'share' ? ' · Shared media #' + esc(r.mediaId) : ''}</p>
      ${r.intent ? `<p>AI matching · ${esc(r.intent)}. Unmatched public comment text goes to the configured provider and uses your AI quota.</p>` : ''}
      ${r.caption ? `<p>${esc(r.caption)}</p>` : ''}
      <p>${r.delay ? r.delay + 's delay' : 'Immediate'} · ${composeDm.starter(r) ? 'Wait for their reply before delivery' : 'One private message'}${r.track ? ' · Tracked link' : ''}${r.publicReply ? ' and one public reply' : ''}</p></div>
      <p>${isFeed() ? 'Private replies expire seven days after the comment.' : rule.kind === 'live' ? 'Replies require an active broadcast.' : 'Only user-initiated messages within 24 hours qualify.'} STOP opts the sender out.</p>
      ${r.gate ? `<p>Up to ${r.retries} retry prompts. ${r.fallback ? 'Deliver on the next failed attempt.' : 'Wait for a valid response or SKIP.'}</p>` : ''}
      ${reason ? `<p class="ad-info">${esc(reason)}</p>` : ''}
      ${rule.previewOnly ? '' : step === 3 ? `<p>Saving ${rule.status === 'active' ? 'pauses this automation and ' : ''}creates a draft. You’ll review it separately before activation.</p>` : reason ? '' : `<label><input type="checkbox" id="ad-approve"> I approve these automatic replies from ${esc(handle(r.accountId))}.</label>`}`;
  }
  function preview() {
    if (!el('preview')) return;
    const r = payload(),
      reply = composeDm(r.responseText, r);
    const size = new TextEncoder().encode(reply).length;
    const top = el('preview').querySelector('.ad-phone')?.scrollTop || 0;
    el('preview').innerHTML = `<small>Instagram · Preview</small>
      ${composeDm.starter(r) ? `<div class="ad-actions ad-jumps"><button data-jump="first">Opening</button>${r.gate ? '<button data-jump="retry">Retry</button>' : ''}<button data-jump="delivery">Delivery</button></div>` : ''}
      <div class="ad-phone" tabindex="0" aria-label="Conversation preview">
      <h3 id="ad-first">${rule.previewOnly ? 'Instagram preview' : esc(handle(r.accountId))}</h3><p>${labels[r.kind]} · Example</p>
      <div class="ad-bubble">${esc(r.kind === 'mention' ? 'Mentioned you in a story' : r.kind === 'share' ? 'Shared your post or reel' : r.any ? 'Tell me more!' : r.keywords[0] || 'Guide')}</div>
      <small>${r.delay ? 'After ' + r.delay + ' seconds' : 'Immediately'} · Private</small>
      ${composeDm.starter(r) ? `<div class="ad-bubble ad-out">${esc(composeDm.starter(r))}</div>${r.gate ? `<details id="ad-retry"><summary>Retry preview</summary><div class="ad-bubble ad-out">${esc(composeDm.retry(r, account(r.accountId)?.username || 'yourprofile'))}</div></details>` : ''}<div class="ad-bubble">${r.gate === 'email' ? 'EMAIL sam@example.org' : r.gate === 'follow' ? 'CHECK' : 'YES'}</div>` : ''}
      <div id="ad-delivery" class="ad-bubble ad-out">${mediaOnly() || r.format === 'card' ? esc((r.format === 'card' ? r.cardTitle + ' · ' + r.responseText : r.format) + ' · ' + r.asset) : esc(r.responseText.trim() ? composeDm.fill(reply, 'Sam', 'sam@example.org', 1240) : 'Your message will appear here.')}</div>
      ${r.button ? `<div class="ad-cta">${esc(r.button)} ↗<small>${esc(r.link)}</small></div>` : ''}
      ${r.extraButtons.map((b) => `<div class="ad-cta">${esc(b.title)} ↗<small>${esc(b.url)}</small></div>`).join('')}
      ${r.followUp ? `<small>${r.ifUnclicked ? 'If unclicked · ' : ''}After ${r.minutes} minutes</small><div class="ad-bubble ad-out">${esc(composeDm.fill(r.followUp, 'Sam', 'sam@example.org', 1240))}<br>Reply STOP to opt out.</div>` : ''}
      ${r.reminders.map((n) => `<small>${n.minutes} minutes later</small><div class="ad-bubble ad-out">${esc(composeDm.fill(n.text, 'Sam', 'sam@example.org', 1240))}<br>Reply STOP to opt out.</div>`).join('')}
      ${r.alternatives.map((t) => `<small>Alternate public reply</small><div class="ad-bubble">${esc(t)}</div>`).join('')}
      ${r.publicReply ? `<small>Public comment</small><div class="ad-bubble">${esc(r.publicReply)}</div>` : ''}
      </div><small>${size} / 1,000 bytes</small>`;
    el('preview').querySelector('.ad-phone').scrollTop = top;
  }
  function render(n) {
    stopRecording();
    step = n;
    request++;
    el('step').textContent = n === 4 ? 'Saved automation' : 'Instagram  /  ' + (n + 1) + ' of 4';
    el('title').textContent = titles[n];
    el('warning').textContent = '';
    el('back').textContent = n === 0 || n === 4 || (n === 1 && rule.id) ? 'Close' : '← Back';
    el('next').hidden = n === 0 || (n === 1 && !connected().length && !rule.previewOnly);
    el('next').disabled = n === 4;
    el('next').textContent =
      n === 3 && rule.previewOnly
        ? 'Finish preview'
        : n === 3
          ? 'Save draft'
          : n === 4
            ? 'Activate'
            : 'Continue →';
    el('body').classList.toggle('split', n >= 2);
    el('body').innerHTML =
      n === 0
        ? `<div class="ad-triggers">${Object.entries(labels)
            .map(
              ([kind, label]) =>
                `<button data-key="kind" data-choice="${kind}">${icon(kind)}<span>${label}</span> →</button>`,
            )
            .join('')}</div><p>Instagram professional accounts only. Messenger is unavailable.</p>`
        : `<div class="ad-fields">${n === 1 ? targetingFields() : n === 2 ? message() : review()}</div>${n >= 2 ? '<aside id="ad-preview"></aside>' : ''}`;
    if (el('media')) {
      if (!rule.accountId) el('media').textContent = 'Choose an account first.';
      else if (!media.length) fetchPage();
      else showMedia();
    }
    preview();
    el('body').scrollTop = 0;
    el('title').focus();
  }
  el('body').oninput = (e) => {
    const field = e.target.dataset.field;
    if (e.target.id === 'ad-approve') el('next').disabled = !e.target.checked;
    if (!field) return;
    rule[field] = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
    if (field === 'accountId') {
      media = [];
      cursor = null;
      rule.mediaId = '';
      rule.boundMediaId = null;
      rule.caption = '';
    }
    if (field === 'gate') {
      if (rule.gate === 'email') rule.ask = false;
      if (rule.gate === 'follow') rule.follow = false;
    }
    if (field === 'format' && mediaOnly()) {
      rule.useButton = false;
      rule.ask = false;
    }
    if (field === 'format' && rule.format === 'card') rule.ask = false;
    if (['accountId', 'format', 'track', 'ask', 'publish', 'gate', 'useButton', 'later'].includes(field)) {
      const top = el('body').scrollTop;
      render(step);
      el('body').scrollTop = top;
      el('body')
        .querySelector('[data-field="' + field + '"]')
        .focus();
    }
    preview();
  };
  el('body').onclick = async (e) => {
    const b = e.target.closest('button');
    if (!b || busy) return;
    const { key, choice, rewrite } = b.dataset;
    if (b.dataset.useForm) {
      setResource('form', account(rule.accountId).signupForms[b.dataset.useForm]);
      return;
    }
    if (b.id === 'ad-record') return voice(b);
    if (b.dataset.resources) {
      const panel = b.nextElementSibling;
      panel.textContent = 'Loading…';
      try {
        const { items } = await api('/studio/resources');
        const results = items.filter((x) => !b.dataset.type || b.dataset.type.split(',').includes(x.type));
        panel.textContent = results.length ? '' : 'No matching published pages or public files.';
        for (const item of results) {
          const pick = document.createElement('button');
          pick.textContent = item.name;
          pick.onclick = () => {
            setResource(b.dataset.resources, (data.publicOrigin || location.origin) + item.path);
            b.closest('details').open = false;
          };
          panel.append(pick);
        }
      } catch (e) {
        panel.textContent = e.message;
      }
      return;
    }
    if (b.id === 'ad-demo') {
      rule.previewOnly = true;
      rule.scope = 'any';
      render(1);
      return;
    }
    if (b.dataset.count || b.dataset.reminder) {
      if (b.dataset.reminder) rule.reminderCount += Number(b.dataset.reminder);
      else rule.buttonCount += Number(b.dataset.count);
      const top = el('body').scrollTop;
      render(step);
      el('body').scrollTop = top;
      return;
    }
    if (b.dataset.jump) {
      const target = el(b.dataset.jump);
      if (b.dataset.jump === 'retry') target.open = true;
      const phone = target.closest('.ad-phone');
      if (phone.scrollHeight > phone.clientHeight) {
        phone.scrollTop += target.getBoundingClientRect().top - phone.getBoundingClientRect().top - 20;
      } else {
        target.scrollIntoView({ block: 'nearest' });
      }
      return;
    }
    if (b.dataset.insert) {
      const area = el('body').querySelector('[data-field="responseText"]');
      area.setRangeText('{{' + b.dataset.insert + '}}', area.selectionStart, area.selectionEnd, 'end');
      rule.responseText = area.value;
      area.focus();
      preview();
      return;
    }
    if (key) {
      rule[key] = key === 'any' ? choice === 'true' : choice;
      if (key === 'scope') rule.caption = '';
      if (key === 'kind') {
        rule.scope = choice === 'share' ? 'one' : 'any';
        rule.any = ['share', 'mention'].includes(choice);
        rule.mediaId = '';
        rule.delay = 0;
        media = [];
        cursor = null;
      }
      if (key === 'mediaId') {
        rule.caption = media.find((m) => m.id === rule.mediaId)?.caption || '';
        showMedia();
        return;
      }
      render(1);
    } else if (b.id === 'ad-more') fetchPage(cursor || '');
    else if (rewrite) {
      const panel = el('suggest-' + rewrite);
      b.disabled = true;
      panel.textContent = 'Rewriting…';
      try {
        const { suggestion } = await api('/studio/rewrite', 'POST', {
          text: rule[rewrite] || (rewrite.startsWith('alt') ? rule.publicReply : ''),
        });
        panel.innerHTML = `<p>${esc(suggestion)}</p><button>Use suggestion</button>`;
        panel.querySelector('button').onclick = () => {
          rule[rewrite] = suggestion;
          el('body').querySelector('[data-field="' + rewrite + '"]').value = suggestion;
          panel.textContent = '';
          preview();
        };
      } catch (error) {
        panel.textContent = error.message;
      } finally {
        b.disabled = false;
      }
    }
  };
  el('close').onclick = () => {
    if (!busy) dialog.close();
  };
  dialog.oncancel = (e) => {
    if (busy) e.preventDefault();
  };
  el('back').onclick = () => {
    if (!busy) step === 4 || step === 0 || (step === 1 && rule.id) ? dialog.close() : render(step - 1);
  };
  el('next').onclick = async () => {
    if (busy) return;
    const r = payload();
    const warn = (text) => {
      el('warning').textContent = text;
    };
    warn('');
    if (step === 3 && rule.previewOnly) return dialog.close();
    if (step === 1) {
      if (!rule.previewOnly && !connected().some((a) => a.id === r.accountId))
        return warn('Choose a connected account.');
      if (r.scope === 'one' && !r.mediaId && !r.previewOnly) return warn('Choose a post, Reel or Story.');
      if (r.excluded.length > 10 || r.excluded.some((k) => k.length > 80))
        return warn('Use up to 10 excluded terms of up to 80 characters.');
      if (!r.any && (!r.keywords.length || r.keywords.length > 10 || r.keywords.some((k) => k.length > 80)))
        return warn('Enter 1–10 keywords of up to 80 characters each.');
      return render(2);
    }
    if (step === 2) {
      if ((r.format === 'card' && /[{}]/.test(r.responseText)) || (r.assetText && /[{}]/.test(r.assetText)))
        return warn('Use plain text for attachments and cards.');
      if (!r.name.trim() || !r.responseText.trim() || (r.publish && !r.publicReply))
        return warn('Add a name and fill in each enabled reply.');
      if (
        /\{\{email\}\}/i.test(
          r.responseText + ' ' + r.followUp + ' ' + r.reminders.map((n) => n.text).join(' '),
        ) &&
        r.gate !== 'email'
      )
        return warn('Choose email collection before using the email variable.');
      if (r.format !== 'text' && !/^https:\/\/\S+$/i.test(r.asset))
        return warn('Add a public HTTPS file URL.');
      if (
        r.format === 'card' &&
        (!r.cardTitle?.trim() || r.responseText.length > 80 || (r.link && !r.button))
      )
        return warn('Add a card title, a short subtitle and a button for any resource link.');
      if (r.extraButtons.some((b) => !b.title || !/^https:\/\/\S+$/i.test(b.url)))
        return warn('Add a label and HTTPS URL to each button.');
      if (r.format !== 'text' && r.format !== 'pdf' && r.form)
        return warn('Select a text message to include a signup form.');
      if (r.useButton && (!r.link || !r.button)) return warn('Add a resource URL and a button label.');
      if (
        r.reminders.some((n) => !n.text || !Number.isInteger(n.minutes) || n.minutes < 1) ||
        r.reminders.reduce((n, x) => n + x.minutes, r.minutes) > 1380
      )
        return warn('Fill each follow-up and keep the total delay within 1,380 minutes.');
      if (r.later && (!r.followUp || !Number.isInteger(r.minutes) || r.minutes < 1 || r.minutes > 1380))
        return warn('Write your follow-up and choose 1–1,380 minutes.');
      if ((r.ask && !r.form) || [r.form, r.link].some((url) => url && !/^https:\/\/\S+$/i.test(url)))
        return warn('Use complete HTTPS links.');
      if (!Number.isInteger(r.delay) || r.delay < 0 || r.delay > 3600)
        return warn('Use a delay of 0–3,600 whole seconds.');
      if (new TextEncoder().encode(composeDm(r.responseText, r)).length > 1000)
        return warn('Shorten your message to 1,000 bytes including prompts.');
      return render(3);
    }
    busy = true;
    el('next').disabled = true;
    try {
      if (step === 3) {
        await api(rule.id ? path(rule) : '/studio/rules', rule.id ? 'PATCH' : 'POST', r);
      } else if (step === 4 && el('approve')?.checked)
        await api(path(r) + '/activate', 'POST', { approve: true, version: r.version });
      dialog.close();
      tab(false);
      el('search').value = el('status').value = el('filter').value = '';
      pageNumber = 1;
      await load();
    } catch (e) {
      warn(e.message);
    } finally {
      busy = false;
      el('next').disabled = false;
    }
  };
  tab(new URLSearchParams(location.search).has('instagram'));
  load();
})();
