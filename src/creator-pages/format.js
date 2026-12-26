import { Mark } from '@tiptap/core';
const get = id => document.getElementById(id);

export const Highlight = Mark.create({
  name: 'highlight', inclusive: false, keepOnSplit: false,
  parseHTML: () => [{ tag: 'mark' }],
  renderHTML: () => ['mark', 0],
  addKeyboardShortcuts() {
    return {
      'Mod-Shift-h': () => this.editor.commands.toggleMark('highlight'),
      'Mod-k': () => { document.querySelector('.format [data-command=link]').click(); return true; },
    };
  },
});

function setupMedia(editor) {
  const dialog = get('media');
  const address = get('address');
  const caption = get('caption');
  const unlink = get('unlink');
  let mode;
  address.oninput = () => address.setCustomValidity('');
  unlink.onclick = () => {
    dialog.close();
    editor.chain().focus().extendMarkRange('link').unsetLink().run();
  };
  dialog.querySelector('form').onsubmit = event => {
    event.preventDefault();
    let url;
    const raw = address.value.trim();
    try { url = new URL(/^[a-z][\w+.-]*:/i.test(raw) ? raw : 'https://' + raw); } catch { /* validate below */ }
    const src = url?.href;
    const web = url && ['https:', 'http:'].includes(url.protocol) && !url.username && !url.password && src.length <= 1000;
    const video = mode === 'youtube' && src?.match(/^https:\/\/(?:(?:www\.)?youtube(?:-nocookie)?\.com\/(?:watch\?v=|embed\/)|youtu\.be\/)([\w-]{11})(?:[?&#]|$)/i);
    if (!web || (mode === 'image' && (url.protocol !== 'https:' || src.length > 500)) || (mode === 'youtube' && !video)) {
      address.setCustomValidity(mode === 'youtube' ? 'Enter a valid YouTube URL.' : 'Enter a valid web address. Use HTTPS for images.');
      return address.reportValidity();
    }
    dialog.close();
    const chain = editor.chain().focus();
    if (mode === 'image') chain.setImage({ src, alt: caption.value.trim() }).run();
    else if (mode === 'youtube') chain.setYoutubeVideo({ src: 'https://www.youtube.com/watch?v=' + video[1] }).run();
    else if (editor.state.selection.empty && !editor.isActive('link')) {
      chain.insertContent({ type: 'text', text: caption.value.trim() || src, marks: [{ type: 'link', attrs: { href: src } }] }).unsetLink().run();
    } else chain.extendMarkRange('link').setLink({ href: src }).run();
  };
  return command => {
    mode = command;
    const linked = command === 'link' && editor.isActive('link');
    unlink.hidden = !linked;
    get('media-title').textContent = linked ? 'Edit link' : ({ link: 'Add link', image: 'Insert image', youtube: 'YouTube video' })[mode];
    get('caption-field').hidden = command === 'youtube' || (command === 'link' && (linked || !editor.state.selection.empty));
    get('caption-field').querySelector('span').textContent = mode === 'link' ? 'Link text' : 'Image description';
    caption.value = '';
    address.setCustomValidity('');
    address.value = linked ? editor.getAttributes('link').href : '';
    dialog.showModal();
    address.focus();
    address.select();
  };
}

export function setupFormatting(editor) {
  const media = setupMedia(editor);
  const quick = get('quick-edit');
  const blocks = get('blocks');
  const commands = {
    bold: c => c.toggleBold(), italic: c => c.toggleItalic(), highlight: c => c.toggleMark('highlight'),
    heading: c => c.toggleHeading({ level: 2 }), bulletList: c => c.toggleBulletList(),
    orderedList: c => c.toggleOrderedList(), taskList: c => c.toggleTaskList(),
    blockquote: c => c.toggleBlockquote(), codeBlock: c => c.toggleCodeBlock(),
    table: c => c.insertTable({ rows: 2, cols: 2, withHeaderRow: true }), divider: c => c.setHorizontalRule(),
  };
  const buttons = document.querySelectorAll('[data-command]');
  buttons.forEach(button => {
    const command = button.dataset.command;
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => commands[command] ? commands[command](editor.chain().focus()).run() : media(command);
  });
  get('undo-edit').onclick = () => editor.chain().focus().undo().run();
  get('redo-edit').onclick = () => editor.chain().focus().redo().run();
  function block(command) {
    const { $from } = editor.state.selection;
    const chain = editor.chain().focus().deleteRange({ from: $from.start(), to: $from.end() });
    commands[command](chain).run();
  }
  blocks.querySelectorAll('button').forEach(button => {
    button.onmousedown = event => event.preventDefault();
    button.onclick = () => block(button.dataset.block);
  });
  function position(menu, pos) {
    const box = editor.view.coordsAtPos(pos);
    menu.hidden = false;
    menu.style.left = Math.max(8, Math.min(box.left - 32, innerWidth - menu.offsetWidth - 8)) + 'px';
    const above = box.top - menu.offsetHeight - 10;
    const toolbar = document.querySelector('.format').getBoundingClientRect();
    const below = editor.view.coordsAtPos(editor.state.selection.to).bottom + 10;
    const fitsBelow = below + menu.offsetHeight < innerHeight;
    menu.style.top = Math.max(6, Math.min(innerHeight - menu.offsetHeight - 6,
      above < toolbar.bottom && fitsBelow ? below : above)) + 'px';
  }
  function update() {
    const { from, to, $from, empty } = editor.state.selection;
    const editing = editor.isFocused || quick.contains(document.activeElement) || blocks.contains(document.activeElement);
    quick.hidden = blocks.hidden = true;
    if (!editing || document.querySelector('dialog[open]')) return;
    if (!empty && editor.state.doc.textBetween(from, to).trim()) position(quick, from);
    if (empty && $from.parent.type.name === 'paragraph' && $from.parent.textContent === '/' && $from.parentOffset === 1) position(blocks, from);
    buttons.forEach(button => button.setAttribute('aria-pressed', String(editor.isActive(button.dataset.command))));
  }
  editor.on('selectionUpdate', update);
  editor.on('focus', () => requestAnimationFrame(update));
  editor.on('blur', () => requestAnimationFrame(update));
  editor.on('update', () => {
    const { $from } = editor.state.selection;
    if ($from.parent.type.name === 'paragraph' && $from.parentOffset === $from.parent.content.size) {
      const alias = $from.parent.textContent.match(/^\/(heading|h2|h3|bullets|numbered|quote|divider|code|checklist|table)\s$/i)?.[1].toLowerCase();
      if (alias === 'h3') editor.chain().deleteRange({ from: $from.start(), to: $from.end() }).toggleHeading({ level: 3 }).run();
      else if (alias) block(({ h2: 'heading', bullets: 'bulletList', numbered: 'orderedList', quote: 'blockquote', code: 'codeBlock', checklist: 'taskList' })[alias] || alias);
    }
    update();
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') quick.hidden = blocks.hidden = true;
  });
  const reposition = () => { if (!quick.hidden || !blocks.hidden) update(); };
  window.addEventListener('scroll', reposition, { passive: true });
  window.addEventListener('resize', reposition);
}
