(() => {
  'use strict';

  const root = document.getElementById('analytics-workspace');
  if (!root || root.dataset.ready) return;
  root.dataset.ready = 'true';
  const data = JSON.parse(document.getElementById('analytics-data').textContent);
  const tabs = [...root.querySelectorAll('[data-analytics-tab]')];
  const valid = new Set(tabs.map(tab => tab.dataset.analyticsTab));
  function activate(view, push = false) {
    if (!valid.has(view)) view = 'all';
    tabs.forEach(tab => {
      const selected = tab.dataset.analyticsTab === view;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      tab.classList.toggle('is-active', selected);
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !selected;
    });
    document.getElementById('analytics-view').value = view;
    if (push) {
      const url = new URL(location.href);
      url.searchParams.set('view', view);
      history.pushState({
        analyticsView: true
      }, '', url);
    }
  }
  activate(document.getElementById('analytics-view').value);
  root.addEventListener('click', event => {
    const link = event.target.closest('[data-analytics-tab],[data-open-view]');
    if (!link || event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return;
    event.preventDefault();
    event.stopPropagation();
    activate(link.dataset.analyticsTab || link.dataset.openView, true);
  });
  root.querySelector('.ax-tabs').addEventListener('keydown', event => {
    const current = tabs.indexOf(document.activeElement);
    if (current < 0) return;
    let next;
    if (event.key === 'ArrowRight') next = (current + 1) % tabs.length;else if (event.key === 'ArrowLeft') next = (current + tabs.length - 1) % tabs.length;else if (event.key === 'Home') next = 0;else if (event.key === 'End') next = tabs.length - 1;else if (event.key === ' ') {
      event.preventDefault();
      tabs[current].click();
      return;
    } else return;
    event.preventDefault();
    tabs[next].focus();
    activate(tabs[next].dataset.analyticsTab, true);
    tabs[next].scrollIntoView({
      block: 'nearest',
      inline: 'nearest'
    });
  });
  // The workspace shell owns page navigation; local tab history stays in this document.
  addEventListener('popstate', event => {
    const url = new URL(location.href);
    const sameReport = url.pathname.replace(/\/$/, '') === '/services/analytics-dashboard' && (url.searchParams.get('range') || '30') === data.selectedRange && (url.searchParams.get('link') || '') === data.scope.shortLinkId && (url.searchParams.get('creatorId') || '') === data.scope.creatorId;
    if (root.isConnected && sameReport) {
      event.stopImmediatePropagation();
      activate(url.searchParams.get('view') || 'all');
    }
  }, true);
  const form = document.getElementById('analytics-filters');
  form.addEventListener('submit', () => form.setAttribute('aria-busy', 'true'));
  for (const select of form.querySelectorAll('select')) select.addEventListener('change', () => form.requestSubmit());
  addEventListener('pageshow', () => form.removeAttribute('aria-busy'));
  function draw(series) {
    const host = document.getElementById('trafficChartHost'),
      values = data.charts[series] || [];
    const max = Math.max(1, ...values.filter(Number.isFinite));
    const names = {
      clicks: 'Short-link clicks',
      bioViews: 'Smart Bio views',
      bioClicks: 'Smart Bio clicks',
      pageViews: 'Resource page views'
    };
    host.replaceChildren();
    if (!values.some(value => value > 0)) {
      const state = document.createElement('div');
      state.className = 'ax-chart-empty';
      state.setAttribute('role', 'status');
      const heading = document.createElement('strong');
      const missing=!values.some(Number.isFinite);
      const source=series==='clicks'?'links':series==='pageViews'?'pages':'bio';
      const failed=data.issues.includes(source);
      heading.textContent = missing ? failed?'Data temporarily unavailable':'No retained history for this period' : 'No activity recorded yet';
      const note = document.createElement('p');
      note.textContent = missing ? failed?'Use Refresh data to try this source again. Unavailable values are not zeros.':'Dated events are unavailable for this window. Lifetime counts are separate.' : 'No ' + names[series].toLowerCase() + ' recorded in this window.';
      state.append(heading, note);
      host.append(state);
      return;
    }
    const ns = 'http://www.w3.org/2000/svg';
    const node = (tag, attributes) => {
      const element = document.createElementNS(ns, tag);
      for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
      return element;
    };
    const svg = node('svg', {
      viewBox: '0 0 720 220',
      role: 'img',
      'aria-label': names[series] + ' by UTC day. Gaps mean unavailable history.'
    });
    const grid = node('g', {
      class: 'ax-grid'
    });
    grid.append(node('path', {
      d: 'M40 32H700 M40 110H700 M40 188H700'
    }));
    svg.append(grid);
    let path = '',
      drawing = false;
    values.forEach((value, i) => {
      if (!Number.isFinite(value)) {
        drawing = false;
        return;
      }
      path += (drawing ? 'L' : 'M') + (40 + i * 660 / Math.max(1, values.length - 1)).toFixed(1) + ',' + (188 - value / max * 156).toFixed(1) + ' ';
      drawing = true;
    });
    svg.append(node('path', {
      class: 'ax-trend-line',
      d: path
    }));
    for (const [text, x, y, anchor] of [[new Intl.NumberFormat('en', {notation:'compact'}).format(max), 32, 36, 'end'], ['0', 32, 192, 'end'], [data.charts.labels[0], 40, 216, 'start'], [data.charts.labels.at(-1), 700, 216, 'end']]) {
      const label = node('text', {
        x,
        y,
        'text-anchor': anchor
      });
      label.textContent = text;
      svg.append(label);
    }
    host.append(svg);
  }
  document.getElementById('overview-series').addEventListener('change', event => draw(event.target.value));
  async function json(url, init = {}) {
    const response = await fetch(url, {
      credentials: 'same-origin',
      ...init,
      signal: init.signal || AbortSignal.timeout(12000),
      headers: {
        Accept: 'application/json',
        ...init.headers
      }
    });
    if (response.status === 401 || response.redirected) throw Error('Your session expired. Reload this page to sign in.');
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || !payload.success) throw Error(payload.error?.message || payload.message || 'This request could not be completed. Please try again.');
    return payload.data;
  }
  const analyzer = document.getElementById('contentAnalyzerForm');
  analyzer.addEventListener('submit', async event => {
    event.preventDefault();
    const button = document.getElementById('contentAnalyzerSubmit'),
      result = document.getElementById('contentAnalyzerResult');
    button.disabled = true;
    button.textContent = 'Analyzing…';
    result.hidden = false;
    result.textContent = 'Checking the platform and available public signals…';
    try {
      const resultData = await json('/api/analytics/analyze-url', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-CSRF-Token': document.getElementById('contentAnalyzerCsrf').value
        },
        body: JSON.stringify({
          url: document.getElementById('contentAnalyzerUrl').value.trim()
        })
      });
      result.replaceChildren();
      const title = document.createElement('h3');
      title.textContent = resultData.content.platform + ' · ' + resultData.content.resourceType;
      result.append(title);
      for (const text of [resultData.content.title, ...(resultData.metrics || []).map(metric => metric.name + ': ' + Number(metric.value).toLocaleString()), ...(resultData.findings || []), ...(resultData.nextSteps || [])]) if (text) {
        const p = document.createElement('p');
        p.textContent = text;
        result.append(p);
      }
      try {
        const url = new URL(resultData.content.canonicalUrl);
        if (['https:', 'http:'].includes(url.protocol)) {
          const link = document.createElement('a');
          link.href = url.href;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          link.textContent = 'Open original content ↗';
          result.append(link);
        }
      } catch {}
    } catch (error) {
      result.textContent = error.name === 'TimeoutError' ? 'The provider took too long. Your URL is preserved; try again.' : error.message;
    } finally {
      button.disabled = false;
      button.textContent = 'Analyze link →';
    }
  });
  let leadPage = null,
    leadCursor = null,
    leadRequest = null;
  const leadPanel = document.getElementById('bio-submissions'),
    leadStatus = document.getElementById('bio-submissions-status'),
    leadList = document.getElementById('bio-submissions-list'),
    more = document.getElementById('bio-submissions-more');
  async function leads(pageId, append = false) {
    leadRequest?.abort();
    const request = new AbortController();
    leadRequest = request;
    const timeout = setTimeout(() => request.abort(), 12000);
    more.disabled = true;
    leadPanel.hidden = false;
    leadStatus.textContent = 'Loading submissions…';
    if (!append) leadList.replaceChildren();
    try {
      const query = new URLSearchParams({
        pageId
      });
      if (append && leadCursor) query.set('before', leadCursor);
      const result = await json('/bio/api/leads?' + query, {
        signal: request.signal
      });
      if (request !== leadRequest) return;
      for (const item of result.items || []) {
        const row = document.createElement('article');
        row.className = 'ax-submission';
        const title = document.createElement('strong');
        title.textContent = item.name ? item.name + ' · ' + item.email : item.email;
        const message = document.createElement('p');
        message.textContent = item.message || 'Newsletter subscription';
        row.append(title, message);
        leadList.append(row);
      }
      leadCursor = result.next || null;
      more.hidden = !leadCursor;
      leadStatus.textContent = leadList.children.length ? leadList.children.length + ' submissions loaded.' : 'No messages or subscribers for this page yet.';
    } catch (error) {
      if (request !== leadRequest) return;
      leadStatus.textContent = error.name === 'AbortError' ? 'The request timed out. Select View submissions to try again.' : error.message;
    } finally {
      clearTimeout(timeout);
      if (request === leadRequest) more.disabled = false;
    }
  }
  for (const button of root.querySelectorAll('[data-bio-leads]')) button.addEventListener('click', () => {
    for (const other of root.querySelectorAll('[data-bio-leads]')) other.setAttribute('aria-expanded', String(other === button));
    leadPage = button.dataset.bioLeads;
    leadCursor = null;
    more.hidden = true;
    leads(leadPage);
    leadPanel.focus();
  });
  more.addEventListener('click', () => {
    if (leadPage && leadCursor) leads(leadPage, true);
  });
})();
