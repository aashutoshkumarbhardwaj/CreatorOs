(function () {
  'use strict';
  const registry = window.BioRegistry;
  const el = (tag, text, cls) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (cls) node.className = cls; return node; };
  function button(text, action, label) { const b = el('button', text, 'bio-button'); b.type = 'button'; if (label) b.setAttribute('aria-label', label); b.addEventListener('click', action); return b; }
  function create(api) {
    let dragging = null;
    const expandedIds = new Set();
    const root = document.getElementById('block-list');
    const find = id => api.getDraft().blocks.find(b => b.id === id);
    function field(def, value, onChange, onUpload, path) {
      const label = el('label', def.label);
      const input = el(def.kind === 'textarea' ? 'textarea' : 'input');
      if (input.tagName === 'INPUT') input.type = { url: 'url', image: 'url', email: 'email', tel: 'tel', number: 'number' }[def.kind] || 'text';
      if (def.kind === 'number') { input.min = 8; input.max = 160; }
      input.maxLength = def.kind === 'textarea' ? 4000 : def.kind === 'url' || def.kind === 'image' ? 2048 : 120;
      input.value = value ?? ''; if (path) input.dataset.bioPath = path; if (def.kind === 'datetime') input.placeholder = '2027-01-01T12:00:00+05:30';
      input.addEventListener('input', () => {
        if (def.key === 'title') {
          const trailing = /\s$/.test(input.value) ? ' ' : '';
          input.value = window.BioText.clean(input.value, 19) + trailing;
        }
        onChange(def.kind === 'number' ? Number(input.value) : input.value);
      });
      label.append(input);
      if (['title', 'text'].includes(def.key)) {
        label.classList.add('bio-counted-field');
        input.setAttribute('aria-description', input.maxLength + ' characters maximum');
        const refresh = () => {
          label.dataset.count = def.key === 'title' ? window.BioText.wordCount(input.value) + ' / 19 words' : input.value.length + ' / ' + input.maxLength;
        };
        input.addEventListener('input', refresh);
        refresh();
      }
      if (def.kind === 'image' && onUpload) label.append(button('Upload image', onUpload));
      return label;
    }
    function reorder(id, target) {
      const from = api.getDraft().blocks.findIndex(b => b.id === id);
      if (from < 0 || target < 0 || target >= api.getDraft().blocks.length || target === from) return;
      api.change(d => { const [b] = d.blocks.splice(from, 1); d.blocks.splice(target, 0, b); }); render();
      root.querySelector(`[data-block-id="${id}"] .bio-block-summary`)?.focus();
    }
    function renderItems(block, container, blockIndex) {
      const kind = block.type;
      const defs = kind === 'faq' ? [{ key: 'title', label: 'Question' }, { key: 'text', label: 'Answer', kind: 'textarea' }] : kind === 'testimonials' ? [{ key: 'title', label: 'Name and role' }, { key: 'text', label: 'Testimonial', kind: 'textarea' }] : kind === 'social' ? [{ key: 'url', label: 'Social URL', kind: 'url' }] : [{ key: 'title', label: 'Title' }, { key: 'text', label: 'Description', kind: 'textarea' }, { key: 'imageUrl', label: 'Image URL', kind: 'image' }, { key: 'alt', label: 'Image description' }, { key: 'url', label: 'Destination (optional)', kind: 'url' }];
      (block.content.items || []).forEach((item, index) => {
        const row = el('div', undefined, 'bio-item-editor'); row.append(el('h3', `Item ${index + 1}`));
        for (const def of defs) row.append(field(def, item[def.key], value => api.change(d => { d.blocks.find(b => b.id === block.id).content.items.find(i => i.id === item.id)[def.key] = value; }), def.kind === 'image' ? () => api.upload(url => { api.change(d => { d.blocks.find(b => b.id === block.id).content.items.find(i => i.id === item.id).imageUrl = url; }); render(); }) : null, `blocks.${blockIndex}.content.items.${index}.${def.key}`));
        const tools = el('div', undefined, 'bio-actions');
        const up = button('Move item up', () => { api.change(d => { const arr = d.blocks.find(b => b.id === block.id).content.items; [arr[index - 1], arr[index]] = [arr[index], arr[index - 1]]; }); render(); }); up.disabled = index === 0;
        tools.append(up, button('Remove item', () => { api.change(d => { d.blocks.find(b => b.id === block.id).content.items.splice(index, 1); }); render(); })); row.append(tools); container.append(row);
      });
      const add = button('Add item', () => { api.change(d => { d.blocks.find(b => b.id === block.id).content.items.push({ id: crypto.randomUUID(), title: '', text: '', url: '', imageUrl: '', alt: '', price: '' }); }); render(); }); add.disabled = (block.content.items || []).length >= 12; container.append(add);
    }
    function render() {
      root.replaceChildren();
      const blocks = api.getDraft().blocks;
      document.getElementById('blocks-empty').hidden = blocks.length > 0;
      blocks.forEach((block, index) => {
        const def = registry.blocks[block.type]; if (!def) return;
        const isOpen = expandedIds.has(block.id);
        const row = el('article', undefined, `bio-block-editor${block.enabled ? '' : ' is-hidden'}${isOpen ? ' is-open' : ' is-collapsed'}`);
        row.dataset.blockId = block.id;
        const header = el('div', undefined, 'bio-block-top');
        const drag = button('↕', () => {}, `Drag ${def.label} to reorder; use Move up or Move down with a keyboard`);
        drag.className = 'bio-drag-handle';
        drag.draggable = true;
        drag.addEventListener('dragstart', e => { dragging = block.id; e.dataTransfer.setData('text/plain', block.id); e.dataTransfer.effectAllowed = 'move'; });
        drag.addEventListener('dragend', () => { dragging = null; root.querySelectorAll('.drag-over').forEach(n => n.classList.remove('drag-over')); });
        row.addEventListener('dragover', e => { if (dragging) { e.preventDefault(); row.classList.add('drag-over'); } });
        row.addEventListener('dragleave', () => row.classList.remove('drag-over'));
        row.addEventListener('drop', e => { e.preventDefault(); if (dragging) reorder(dragging, index); dragging = null; });

        const summaryBtn = el('button', undefined, 'bio-block-summary');
        summaryBtn.type = 'button';
        summaryBtn.setAttribute('aria-expanded', String(isOpen));
        const previewText = (block.content?.title || block.content?.url || block.content?.text || '').trim();
        const heading = el('span', `${index + 1}. ${def.label}`, 'bio-block-kind');
        const sub = el('span', previewText || (block.enabled ? 'Click to edit' : 'Hidden from live page'), 'bio-block-preview-text');
        summaryBtn.append(heading, sub);
        summaryBtn.addEventListener('click', () => {
          if (expandedIds.has(block.id)) expandedIds.delete(block.id);
          else expandedIds.add(block.id);
          render();
        });

        const headRight = el('div', undefined, 'bio-block-head-actions');
        const toggle = el('label', undefined, `bio-vis-pill${block.enabled ? ' is-on' : ''}`);
        const checkbox = el('input');
        checkbox.type = 'checkbox';
        checkbox.checked = block.enabled;
        checkbox.addEventListener('change', () => {
          api.change(d => { d.blocks.find(b => b.id === block.id).enabled = checkbox.checked; });
          render();
        });
        toggle.append(checkbox, el('span', block.enabled ? 'Visible' : 'Hidden'));

        const expandBtn = button(isOpen ? 'Done' : 'Edit', () => {
          if (expandedIds.has(block.id)) expandedIds.delete(block.id);
          else expandedIds.add(block.id);
          render();
        }, `${isOpen ? 'Collapse' : 'Edit'} ${def.label}`);
        expandBtn.className = 'bio-button small';
        headRight.append(toggle, expandBtn);

        header.append(drag, summaryBtn, headRight);
        row.append(header);

        const body = el('div', undefined, 'bio-block-body');
        body.hidden = !isOpen;
        const fields = el('div', undefined, 'bio-block-fields');
        for (const f of def.fields) {
          if (f.kind === 'items') { renderItems(block, fields, index); continue; }
          fields.append(field(f, block.content[f.key], value => {
            api.change(d => { d.blocks.find(b => b.id === block.id).content[f.key] = value; });
            if (f.key === 'title' || f.key === 'url') {
              sub.textContent = (value || block.content?.title || block.content?.url || 'Click to edit').toString().trim();
            }
          }, f.kind === 'image' ? () => api.upload(url => { api.change(d => { d.blocks.find(b => b.id === block.id).content.imageUrl = url; }); render(); }) : null, `blocks.${index}.content.${f.key}`));
        }
        const spanLabel = el('label', undefined, 'bio-checkbox');
        const span = el('input');
        span.type = 'checkbox';
        span.checked = block.appearance?.span === 'wide';
        span.addEventListener('change', () => api.change(d => { d.blocks.find(b => b.id === block.id).appearance = { span: span.checked ? 'wide' : 'normal' }; }));
        spanLabel.append(span, el('span', 'Full width in grid layouts'));
        fields.append(spanLabel);
        if (!def.fields.length) fields.append(el('p', block.type === 'divider' ? 'A simple line to separate sections.' : 'Adjust the space between sections.'));
        body.append(fields);

        const tools = el('div', undefined, 'bio-block-tools');
        const up = button('↑ Up', () => reorder(block.id, index - 1), `Move ${def.label} up`); up.disabled = index === 0; up.className = 'bio-button small';
        const down = button('↓ Down', () => reorder(block.id, index + 1), `Move ${def.label} down`); down.disabled = index === blocks.length - 1; down.className = 'bio-button small';
        const dup = button('Duplicate', () => { if (blocks.length >= 60) return api.notify('A page can contain up to 60 blocks.'); const copy = structuredClone(find(block.id)); copy.id = crypto.randomUUID(); if (copy.content.items) copy.content.items.forEach(i => { i.id = crypto.randomUUID(); }); api.change(d => { d.blocks.splice(index + 1, 0, copy); }); expandedIds.add(copy.id); render(); }); dup.className = 'bio-button small';
        const del = button('Delete', () => { expandedIds.delete(block.id); api.change(d => { d.blocks.splice(index, 1); }); render(); api.notify('Block removed. Use Undo to restore it.'); }); del.className = 'bio-button small danger';
        tools.append(up, down, dup, del);
        body.append(tools);
        row.append(body);
        root.append(row);
      });
    }
    function add(type) {
      if (api.getDraft().blocks.length >= 60) return api.notify('A page can contain up to 60 blocks.');
      const newId = crypto.randomUUID();
      expandedIds.add(newId);
      api.change(d => d.blocks.push({ id: newId, type, enabled: true, appearance: {}, content: { title: ['spacer', 'divider'].includes(type) ? '' : registry.blocks[type].label, text: '', url: '', imageUrl: '', alt: '', email: '', phone: '', size: 32, endsAt: '', consentText: '', items: [] } }));
      render();
      root.querySelector(`[data-block-id="${newId}"] .bio-block-body input, [data-block-id="${newId}"] .bio-block-body textarea`)?.focus();
    }
    return { render, add };
  }
  window.BioBlockEditor = { create, el, button };
})();
