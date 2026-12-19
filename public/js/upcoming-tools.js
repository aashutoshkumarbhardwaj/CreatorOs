(() => {
  const trigger = document.getElementById('open-upcoming');
  const dialog = document.getElementById('upcoming-tools');
  const list = dialog.querySelector('.upcoming-list');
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
