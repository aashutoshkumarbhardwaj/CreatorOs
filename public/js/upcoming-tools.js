(() => {
  const trigger = document.getElementById('open-upcoming');
  const dialog = document.getElementById('upcoming-tools');
  const list = dialog.querySelector('.upcoming-list');
  list.addEventListener('keydown', event => {
    if (event.target !== list || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      list.scrollTop = event.key === 'Home' ? 0 : list.scrollHeight;
    }
  });
  trigger.addEventListener('click', () => {
    dialog.showModal();
    list.scrollTop = 0;
  });
  dialog.querySelector('button').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => {
    const target = trigger.getClientRects().length && getComputedStyle(trigger).visibility === 'visible'
      ? trigger : document.getElementById('sidebarToggle');
    target?.focus();
  });
})();
