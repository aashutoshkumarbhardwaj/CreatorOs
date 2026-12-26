import { closeHistory } from '@tiptap/pm/history';

const get = id => document.getElementById(id);
export function setupAgent(editor, page, csrf) {
  const dialog = get('agent-edit');
  const scope = get('scope');
  const prompt = get('instruction');
  const message = get('agent-message');
  const suggest = get('suggest');
  const apply = get('apply-edit');
  const output = get('suggestion');
  let target, choices, pending, documentAtOpen;
  let undoField;
  function reset() {
    pending?.abort();
    pending = null;
    suggest.disabled = false;
    get('proposal').hidden = apply.hidden = true;
    message.textContent = output.value = '';
  }
  dialog.onclose = reset;
  prompt.oninput = reset;
  scope.onchange = () => {
    reset();
    target = choices.get(scope.value);
    get('source-text').textContent = target.text;
    output.maxLength = target.field?.maxLength || 9000;
    if (target.text.length > 9000) {
      message.textContent = 'Select a shorter passage of up to 9,000 characters.';
      suggest.disabled = true;
    }
  };
  get('prompts').querySelectorAll('button').forEach(button => button.onclick = () => {
    prompt.value = button.textContent;
    reset();
    prompt.focus();
  });
  function open() {
    const { doc, selection } = editor.state;
    documentAtOpen = doc;
    const { from, to, $from } = selection;
    choices = new Map();
    const addRange = (id, label, start, end) => {
      let hasMedia = false;
      doc.nodesBetween(start, end, node => { if (['image','youtube','table','horizontalRule'].includes(node.type)) hasMedia = true; });
      if (!hasMedia) choices.set(id, { label, from: start, to: end, text: doc.textBetween(start, end, '\n') });
    };
    if (!selection.empty) addRange('selection', 'Selected text', from, to);
    if ($from.parent.isTextblock && $from.parent.textContent) addRange('paragraph', 'Current paragraph', $from.start(), $from.end());
    choices.set('insert', { label: 'Write at cursor', from: to, to, text: doc.textBetween(Math.max(0, to - 1000), to, '\n') });
    for (const [id, label] of [['title','Page title'],['description','Short description']]) {
      const field = get('page-' + id);
      choices.set(id, { label, field, text: field.value });
    }
    if (!editor.isEmpty) addRange('body', 'Replace page body with plain text', 0, doc.content.size);
    scope.replaceChildren(...Array.from(choices, ([id, value]) => new Option(value.label, id)));
    prompt.value = '';
    scope.onchange();
    dialog.showModal();
    prompt.focus();
  }
  document.querySelectorAll('[data-agent]').forEach(button => button.onclick = open);
  suggest.onclick = async () => {
    reset();
    if (!prompt.value.trim()) { message.textContent = 'Describe the change you want.'; prompt.focus(); return; }
    if (target.text.length > 9000) { scope.onchange(); return; }
    suggest.disabled = true;
    message.textContent = 'Preparing an edit…';
    const request = pending = new AbortController();
    try {
      const response = await fetch('/services/ai-assistant/api/tools/execute', {
        method: 'POST', signal: request.signal,
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': csrf, Accept: 'application/json' },
        body: JSON.stringify({ tool: 'suggest_resource_edit', input: { pageId: page._id, target: scope.value, text: target.text, instruction: prompt.value } }),
      });
      const data = await response.json().catch(() => ({}));
      if (pending !== request) return;
      if (!response.ok || !data.data?.result?.text) {
        throw new Error(response.status === 503 ? 'AI editing needs a configured provider and model. Your draft is unchanged.' :
          response.status === 429 ? 'AI usage limit reached. Try again later.' : 'Could not prepare an edit. Your draft is unchanged.');
      }
      output.value = data.data.result.text;
      get('proposal').hidden = apply.hidden = false;
      message.textContent = 'Review or adjust the suggestion below.';
      output.focus();
    } catch (err) {
      if (pending === request) message.textContent = err.name === 'TypeError' ? 'Connection failed. Please retry.' : err.message;
    } finally {
      if (pending === request) suggest.disabled = false;
    }
  };
  apply.onclick = () => {
    const text = output.value.trim();
    if (!text) { message.textContent = 'Enter some text to apply.'; return; }
    if (editor.state.doc !== documentAtOpen || (target.field && target.field.value !== target.text)) {
      message.textContent = 'The draft changed. Reopen the AI editor to start again.';
      return;
    }
    if (target.field) {
      const field = target.field;
      field.value = text.replace(/[\r\n]+/g, ' ');
      field.dispatchEvent(new Event('input', { bubbles: true }));
      undoField = { field, original: target.text, edited: field.value };
      get('undo-field').hidden = false;
      dialog.close();
      field.focus();
      return;
    }
    const lines = text.split(/\r?\n/);
    const content = lines.length === 1 && scope.value !== 'body' ? [{ type: 'text', text }] :
      lines.map(line => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line }] : [] }));
    // Send text nodes, never parse model output as HTML. Isolate this undo step.
    editor.view.dispatch(closeHistory(editor.state.tr));
    const { from, to } = target;
    editor.commands.insertContentAt({ from, to }, content);
    editor.view.dispatch(closeHistory(editor.state.tr));
    dialog.close();
    editor.commands.focus();
  };
  get('undo-field').onclick = () => {
    const { field, original, edited } = undoField;
    if (field.value === edited) {
      field.value = original;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    get('undo-field').hidden = true;
  };
  for (const id of ['page-title','page-description']) get(id).addEventListener('input', () => {
    if (undoField?.field === get(id)) get('undo-field').hidden = true;
  });
}
