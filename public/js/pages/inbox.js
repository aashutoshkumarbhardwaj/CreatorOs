document.addEventListener("DOMContentLoaded", () => {
  const cards = [...document.querySelectorAll(".message-card")];
  const search = document.getElementById("messageSearch");
  const filters = [...document.querySelectorAll("[data-filter]")];
  const status = document.getElementById("inboxStatus");
  const csrf = document.querySelector(".inbox-page")?.dataset.csrf;
  let selected = null;
  let filter = "all";
  let query = "";

  function visible(card) {
    const channel = card.dataset.channel.toLowerCase();
    const matchesFilter = filter === "all" ? card.dataset.archived !== "true"
      : filter === "unread" ? card.dataset.read !== "true"
      : filter === "important" ? card.dataset.important === "true"
      : filter === "archived" ? card.dataset.archived === "true"
      : channel === filter;
    const haystack = [card.dataset.sender, card.dataset.title, card.dataset.channel, card.dataset.body].join(" ").toLowerCase();
    card.hidden = !matchesFilter || !haystack.includes(query);
  }

  function showMessage(card) {
    selected = card;
    for (const item of cards) item.classList.toggle("active", item === card);
    document.getElementById("conversationTitle").textContent = card.dataset.title || "Message";
    document.getElementById("conversationChannel").textContent = card.dataset.channel;
    document.getElementById("conversationSender").textContent = card.dataset.sender;
    document.getElementById("conversationTime").textContent = card.dataset.time;
    document.getElementById("conversationBody").textContent = card.dataset.body || "No message content.";
    document.getElementById("conversation").hidden = false;
    document.getElementById("readBtn").textContent = card.dataset.read === "true" ? "Mark unread" : "Mark read";
    document.getElementById("importantBtn").textContent = card.dataset.important === "true" ? "Remove important" : "Mark important";
    document.getElementById("archiveBtn").textContent = card.dataset.archived === "true" ? "Restore message" : "Archive message";
  }

  async function update(field, value) {
    if (!selected) return;
    status.textContent = "Saving…";
    for (const button of document.querySelectorAll("#conversation button")) button.disabled = true;
    try {
      const response = await fetch(`/inbox/${encodeURIComponent(selected.dataset.id)}`, {
        method: "PATCH", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrf },
        body: JSON.stringify({ [field]: value }), credentials: "same-origin"
      });
      if (!response.ok) throw new Error(response.status === 404 ? "Message not found." : "Could not save this change.");
      const result = await response.json();
      selected.dataset[field] = String(result.message[field]);
      if (field === "archived") {
        visible(selected);
        const next = cards.find(card => !card.hidden);
        if (next) showMessage(next);
        else { selected = null; document.getElementById("conversation").hidden = true; }
      } else showMessage(selected);
      const count = document.querySelector(".inbox-count");
      if (count && field === "archived") count.textContent = String(cards.filter(item => item.dataset.archived !== "true").length);
      status.textContent = "Saved";
    } catch (error) {
      status.textContent = error.message || "Could not save this change. Try again.";
    } finally {
      for (const button of document.querySelectorAll("#conversation button")) button.disabled = false;
    }
  }

  search.addEventListener("input", () => { query = search.value.trim().toLowerCase(); cards.forEach(visible); });
  filters.forEach(button => button.addEventListener("click", () => {
    filter = button.dataset.filter;
    filters.forEach(item => item.setAttribute("aria-pressed", String(item === button)));
    cards.forEach(visible);
  }));
  cards.forEach(card => {
    card.addEventListener("click", () => showMessage(card));
    card.addEventListener("keydown", event => {
      if (event.key === "Enter" || event.key === " ") { event.preventDefault(); showMessage(card); }
    });
  });
  document.getElementById("readBtn").addEventListener("click", () => update("read", selected.dataset.read !== "true"));
  document.getElementById("importantBtn").addEventListener("click", () => update("important", selected.dataset.important !== "true"));
  document.getElementById("archiveBtn").addEventListener("click", () => update("archived", selected.dataset.archived !== "true"));
  const first = cards.find(card => !card.hidden);
  if (first) showMessage(first);
});
