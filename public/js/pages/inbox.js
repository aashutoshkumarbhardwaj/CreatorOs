document.addEventListener("DOMContentLoaded", () => {
  const cards = [...document.querySelectorAll(".message-card")];
  const search = document.getElementById("messageSearch");
  const filters = [...document.querySelectorAll("[data-filter]")];
  const status = document.getElementById("inboxStatus");
  const csrf = document.querySelector(".inbox-page")?.dataset.csrf;
  let selected = null;
  let filter = "all";
  let query = "";

  const conversation = document.getElementById("conversation");
  const actionStatus = document.getElementById("actionStatus");
  const noResults = document.getElementById("noSearchResults");
  let saving = false;

  function visible(card) {
    const channel = card.dataset.channel.toLowerCase();
    const archived = card.dataset.archived === "true";
    const matchesFilter = filter === "archived" ? archived : !archived && (
      filter === "all" || (filter === "unread" && card.dataset.read !== "true") ||
      (filter === "important" && card.dataset.important === "true") || channel === filter
    );
    const haystack = [card.dataset.sender, card.dataset.title, card.dataset.channel, card.dataset.body].join(" ").toLowerCase();
    card.hidden = !matchesFilter || !haystack.includes(query);
  }

  function showMessage(card) {
    selected = card;
    for (const item of cards) {
      item.classList.toggle("active", item === card);
      item.setAttribute("aria-pressed", String(item === card));
    }
    conversation.hidden = !card;
    if (!card) return;
    document.getElementById("conversationTitle").textContent = card.dataset.title || "Message";
    document.getElementById("conversationChannel").textContent = card.dataset.channel;
    document.getElementById("conversationSender").textContent = card.dataset.sender;
    document.getElementById("conversationTime").textContent = card.dataset.time;
    document.getElementById("conversationBody").textContent = card.dataset.body || "No message content.";
    document.getElementById("readBtn").textContent = card.dataset.read === "true" ? "Mark unread" : "Mark read";
    document.getElementById("importantBtn").textContent = card.dataset.important === "true" ? "Remove important" : "Mark important";
    document.getElementById("archiveBtn").textContent = card.dataset.archived === "true" ? "Restore message" : "Archive message";
  }

  function refresh() {
    cards.forEach(visible);
    const first = cards.find(card => !card.hidden);
    noResults.hidden = Boolean(first) || cards.length === 0;
    noResults.textContent = query ? "No messages match this search." :
      filter === "archived" ? "No archived messages." : "No messages in this view.";
    document.querySelector(".inbox-count").textContent = String(cards.filter(card => card.dataset.archived !== "true").length);
    showMessage(selected && !selected.hidden ? selected : first);
  }

  async function update(field, value) {
    if (!selected || saving) return;
    const target = selected;
    const previousValue = target.dataset[field];
    saving = true;
    status.textContent = "";
    actionStatus.textContent = "Saving…";
    // Optimistically reflect reversible toggle state immediately, rolling back on failure.
    target.dataset[field] = String(value);
    target.querySelector(".message-star").hidden = target.dataset.important !== "true";
    target.querySelector(".unread-dot").hidden = target.dataset.read === "true";
    refresh();
    for (const button of document.querySelectorAll("#conversation button")) button.disabled = true;
    try {
      const response = await fetch(`/inbox/${encodeURIComponent(target.dataset.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ [field]: value }), credentials: "same-origin"
      });
      if (!response.ok) throw new Error(response.status === 404 ? "Message not found." : "Could not save this change.");
      const result = await response.json();
      target.dataset[field] = String(result.message[field]);
      target.querySelector(".message-star").hidden = target.dataset.important !== "true";
      target.querySelector(".unread-dot").hidden = target.dataset.read === "true";
      refresh();
      actionStatus.textContent = "";
      if (selected === target) actionStatus.textContent = "Saved";
      else status.textContent = "Saved";
    } catch (error) {
      target.dataset[field] = previousValue;
      target.querySelector(".message-star").hidden = target.dataset.important !== "true";
      target.querySelector(".unread-dot").hidden = target.dataset.read === "true";
      refresh();
      actionStatus.textContent = "";
      const feedback = target === selected ? actionStatus : status;
      feedback.textContent = error.message || "Could not save this change. Try again.";
    } finally {
      saving = false;
      for (const button of document.querySelectorAll("#conversation button")) button.disabled = false;
    }
  }

  function changeView() {
    if (!saving) status.textContent = actionStatus.textContent = "";
    refresh();
  }
  let searchTimer = null;
  search.addEventListener("input", () => {
    clearTimeout(searchTimer);
    const next = search.value.trim().toLowerCase();
    if (!next) {
      query = "";
      changeView();
      return;
    }
    searchTimer = setTimeout(() => {
      query = next;
      changeView();
    }, 200);
  });
  filters.forEach(button => button.addEventListener("click", () => {
    filter = button.dataset.filter;
    filters.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    changeView();
  }));
  cards.forEach(card => {
    card.addEventListener("click", () => {
      if (!saving) status.textContent = actionStatus.textContent = "";
      showMessage(card);
      if (window.matchMedia("(max-width:900px)").matches) {
        document.getElementById("conversationTitle").focus({ preventScroll: true });
        conversation.scrollIntoView({ block: "start" });
      }
    });
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); card.click(); }
    });
  });
  document.getElementById("readBtn").addEventListener("click", () => update("read", selected.dataset.read !== "true"));
  document.getElementById("importantBtn").addEventListener("click", () => update("important", selected.dataset.important !== "true"));
  document.getElementById("archiveBtn").addEventListener("click", () => update("archived", selected.dataset.archived !== "true"));
  document.getElementById("backToMessages").addEventListener("click", () => selected?.focus());
  refresh();
});
