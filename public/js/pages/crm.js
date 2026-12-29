document.addEventListener("DOMContentLoaded", () => {
  initCrmTabs();
  initCrmSearchAndFilter();
  initCrmModals();
  initCrmForms();
  initCrmContactActions();
  initCrmActions();
  initCrmContacts();
  initCrmPayments();
});

function initCrmActions() {
  document.addEventListener("click", (event) => {
    const edit=event.target.closest('[data-edit-crm-type]');
    if(edit){openCrmRecordEditor(edit.dataset.editCrmType,JSON.parse(decodeURIComponent(edit.dataset.crmRecord)));return;}
    const lane=event.target.closest('[data-new-deal-stage]');
    if(lane){openCrmRecordEditor('deal',{stage:lane.dataset.newDealStage});return;}
    const complete=event.target.closest('[data-complete-task]');
    if(complete){completeCrmTask(complete);return;}
    const openButton = event.target.closest("[data-open-crm-modal]");
    if (openButton) {
      const kind=({'add-deal-modal':'deal','add-brand-modal':'brand','add-invoice-modal':'invoice'})[openButton.dataset.openCrmModal];
      if(openButton.dataset.openCrmModal==="add-contact-modal")openCrmContactEditor({});else if(kind)openCrmRecordEditor(kind,{});else window.openCrmModal(openButton.dataset.openCrmModal);
      return;
    }

    const deleteButton = event.target.closest("[data-delete-crm-type][data-crm-id]");
    if (deleteButton) {
      window.deleteCrmItem(deleteButton.dataset.deleteCrmType, deleteButton.dataset.crmId);
      return;
    }

    const paidButton = event.target.closest("[data-mark-invoice-paid]");
    if (paidButton) window.markInvoicePaid(paidButton.dataset.markInvoicePaid);

    const paymentButton = event.target.closest("[data-record-invoice-payment]");
    if (paymentButton) openInvoicePayment(paymentButton.dataset.recordInvoicePayment, paymentButton.dataset.invoiceBalance);

    const activityButton = event.target.closest("[data-crm-contact-activity]");
    if (activityButton) {
      document.querySelector('#form-crm-contact-activity [name="contactId"]').value = activityButton.dataset.crmContactActivity;
      window.openCrmModal("crm-contact-activity-modal");
    }

    const deleteContactButton = event.target.closest("[data-crm-delete-contact]");
    if (deleteContactButton) deleteCrmContact(deleteContactButton.dataset.crmDeleteContact);

    const contactFollowup = event.target.closest("[data-crm-followup-contact]");
    const dealFollowup = event.target.closest("[data-crm-followup-deal]");
    if (contactFollowup || dealFollowup) {
      const button = contactFollowup || dealFollowup;
      openCrmFollowup({ contactId: button.dataset.crmFollowupContact, dealId: button.dataset.crmFollowupDeal, title: button.dataset.crmFollowupTitle });
    }
  });
  document.addEventListener("change", (event) => {
    const stageSelect = event.target.closest("[data-update-deal-stage]");
    if (stageSelect) window.updateDealStage(stageSelect.dataset.updateDealStage, stageSelect.value);
  });
}

function initCrmPayments() {
  document.getElementById("form-record-invoice-payment")?.addEventListener("submit", submitInvoicePayment);
  document.getElementById("form-crm-followup")?.addEventListener("submit", submitCrmFollowup);
}

function openCrmFollowup({ contactId, dealId, title }) {
  const form = document.getElementById("form-crm-followup");
  form.elements.crmContactId.value = contactId || "";
  form.elements.crmDealId.value = dealId || "";
  form.elements.title.value = `Follow up: ${title || "CRM relationship"}`;
  form.elements.dueDate.value = new Date(Date.now() + 86400000).toISOString().slice(0, 10);
  document.getElementById("crm-followup-error").hidden = true;
  window.openCrmModal("crm-followup-modal");
}

async function submitCrmFollowup(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const error = document.getElementById("crm-followup-error");
  const submit = form.querySelector('[type="submit"]');
  submit.disabled = true; submit.textContent = "Creating…"; error.hidden = true;
  try {
    const response = await fetch("/api/tasks", {
      method: "POST", headers: getHeaders(), body: JSON.stringify({
        ...values, category: "sponsorship", tags: ["crm-follow-up"], crmContactId: values.crmContactId || undefined,
        crmDealId: values.crmDealId || undefined,
      }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.error || "Follow-up could not be scheduled.");
    window.location.reload();
  } catch (failure) { error.textContent = failure.message; error.hidden = false; }
  finally { submit.disabled = false; submit.textContent = "Create reminder"; }
}

function openInvoicePayment(invoiceId, balance) {
  const form = document.getElementById("form-record-invoice-payment");
  form.elements.invoiceId.value = invoiceId;
  form.elements.amount.max = balance;
  form.elements.amount.value = balance;
  form.elements.recordedAt.value = new Date().toISOString().slice(0, 10);
  document.getElementById("crm-payment-error").hidden = true;
  window.openCrmModal("record-invoice-payment-modal");
}

async function submitInvoicePayment(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = Object.fromEntries(new FormData(form).entries());
  const error = document.getElementById("crm-payment-error");
  const button = form.querySelector('[type="submit"]');
  button.disabled = true; button.textContent = "Saving…"; error.hidden = true;
  try {
    const response = await fetch(`/api/crm/invoices/${encodeURIComponent(values.invoiceId)}/payments`, {
      method: "POST", headers: getHeaders(), body: JSON.stringify({ amount: Number(values.amount), method: values.method, recordedAt: values.recordedAt || undefined, note: values.note }),
    });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || "Payment could not be recorded.");
    window.location.reload();
  } catch (failure) { error.textContent = failure.message; error.hidden = false; }
  finally { button.disabled = false; button.textContent = "Save payment"; }
}

function initCrmContactActions() {
  document.addEventListener("click", (event) => {
    const historyButton = event.target.closest(".crm-contact-history");
    if (historyButton) {
      let history = [];
      try {
        history = JSON.parse(decodeURIComponent(historyButton.dataset.history || "%5B%5D"));
      } catch (error) {
        window.alert("This contact history could not be opened.");
        return;
      }
      window.openContactHistoryModal(historyButton.dataset.brandId, historyButton.dataset.company || "Company", history);
      return;
    }

    const outreachButton = event.target.closest("[data-crm-outreach]");
    if (outreachButton) {
      window.triggerIntegrationOutreach(
        outreachButton.dataset.crmOutreach,
        outreachButton.dataset.email || "",
        outreachButton.dataset.company || ""
      );
    }
  });
}

function getCsrfToken() {
  const meta = document.querySelector('meta[name="csrf-token"]');
  return meta ? meta.getAttribute("content") : "";
}

function getHeaders() {
  const headers = { "Content-Type": "application/json", Accept:"application/json" };
  const csrf = getCsrfToken();
  if (csrf) headers["X-CSRF-Token"] = csrf;
  return headers;
}

// ── TABS SWITCHER ──
function initCrmTabs() {
  const tabBtns = document.querySelectorAll(".crm-tab-btn");
  const tabPanes = document.querySelectorAll(".crm-tab-pane");

  tabBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.dataset.tab;
      tabBtns.forEach((b) => b.classList.remove("active"));
      tabPanes.forEach((p) => p.classList.remove("active"));

      btn.classList.add("active");
      const activePane = document.getElementById(`tab-${target}`);
      if (activePane) activePane.classList.add("active");
      if (target === "contacts") loadCrmContacts();
    });
  });
  const requested = new URLSearchParams(location.search).get('tab');
  if (['tasks', 'invoices', 'mediakit'].includes(requested)) {
    Array.from(tabBtns).find(btn => btn.dataset.tab === requested)?.click();
  }
}

// ── LIVE SEARCH & FILTER ──
function initCrmSearchAndFilter() {
  const searchInput = document.getElementById("crm-search-input");
  const categoryFilter = document.getElementById("crm-category-filter");

  if (searchInput) {
    let filterTimer;searchInput.addEventListener("input",()=>{clearTimeout(filterTimer);filterTimer=setTimeout(filterCrmContent,180);});
    searchInput.addEventListener("input", () => {
      clearTimeout(window.crmContactSearchTimer);
      window.crmContactSearchTimer = setTimeout(() => {
        if (document.getElementById("tab-contacts")?.classList.contains("active")) {
          contactListPage = 1;
          loadCrmContacts();
        }
      }, 250);
    });
  }
  document.getElementById("crm-priority-filter")?.addEventListener("change",filterCrmContent);
  if (categoryFilter) {
    categoryFilter.addEventListener("change", filterCrmContent);
  }
}

let contactListPage = 1;
let contactListPages = 1;
let contactRequestSequence = 0;

function initCrmContacts() {
  document.getElementById("form-add-contact")?.addEventListener("submit", saveCrmContact);
  document.getElementById("crm-contacts-prev")?.addEventListener("click", () => {
    if (contactListPage > 1) { contactListPage -= 1; loadCrmContacts(); }
  });
  document.getElementById("crm-contacts-next")?.addEventListener("click", () => {
    if (contactListPage < contactListPages) { contactListPage += 1; loadCrmContacts(); }
  });
  document.getElementById("form-import-contacts")?.addEventListener("submit", importCrmContacts);
  document.getElementById("form-crm-contact-activity")?.addEventListener("submit", saveCrmContactActivity);
}

async function loadCrmContacts() {
  const body = document.getElementById("crm-contacts-body");
  const status = document.getElementById("crm-contacts-status");
  if (!body || !status) return;
  const sequence = ++contactRequestSequence;
  status.textContent = "Loading contacts…";
  const params = new URLSearchParams({ page: String(contactListPage), limit: "25" });
  const query = document.getElementById("crm-search-input")?.value.trim();
  if (query) params.set("q", query);
  try {
    const response = await fetch(`/api/crm/contacts?${params}`, { headers: getHeaders() });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || "Contacts could not be loaded.");
    if (sequence !== contactRequestSequence) return;
    renderCrmContacts(result.data || []);
    contactListPages = Math.max(1, result.pagination?.pages || 1);
    status.textContent = `${result.pagination?.total || 0} ${result.pagination?.total === 1 ? "person" : "people"}`;
    document.getElementById("crm-contacts-page-status").textContent = `Page ${contactListPage} of ${contactListPages}`;
    document.getElementById("crm-contacts-prev").disabled = contactListPage <= 1;
    document.getElementById("crm-contacts-next").disabled = contactListPage >= contactListPages;
  } catch (error) {
    if (sequence !== contactRequestSequence) return;
    status.textContent = error.message || "Contacts could not be loaded. Try again.";
    body.replaceChildren();
  }
}

function renderCrmContacts(contacts) {
  const body = document.getElementById("crm-contacts-body");
  body.replaceChildren();
  if (!contacts.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 8; cell.className = "crm-contacts-empty";
    cell.textContent = "No people match this view yet. Add a contact or import a CSV.";
    row.appendChild(cell); body.appendChild(row); return;
  }
  contacts.forEach(contact => {
    const row = document.createElement("tr");
    row.className = "crm-contact-row";
    const values = [contact.name, contact.companyId?.companyName || "—", contact.jobTitle || "—", [contact.email, contact.phone].filter(Boolean).join(" · ") || "—", contact.leadSource || "—", contact.consent?.status || "unknown"];
    values.forEach((value, index) => {
      const cell = document.createElement("td"); cell.textContent = String(value);
      if (index === 0) cell.className = "contact-company";
      if (index === 5) cell.classList.add(`crm-consent-${contact.consent?.status || "unknown"}`);
      row.appendChild(cell);
    });
    const tagCell = document.createElement("td");
    (contact.tags || []).slice(0, 4).forEach(tag => {
      const chip = document.createElement("span"); chip.className = "crm-contact-tag"; chip.textContent = tag; tagCell.appendChild(chip);
    });
    row.appendChild(tagCell);
    const actionCell = document.createElement("td");
    const activity = document.createElement("button"); activity.type = "button"; activity.className = "crm-btn-secondary"; activity.textContent = "Log activity"; activity.dataset.crmContactActivity = contact._id;
    const followup = document.createElement("button"); followup.type = "button"; followup.className = "crm-btn-secondary"; followup.textContent = "Follow-up"; followup.dataset.crmFollowupContact = contact._id; followup.dataset.crmFollowupTitle = contact.name;
    const remove = document.createElement("button"); remove.type = "button"; remove.className = "crm-btn-secondary"; remove.textContent = "Delete"; remove.dataset.crmDeleteContact = contact._id;
    const edit=document.createElement('button');edit.type='button';edit.className='crm-btn-secondary';edit.textContent='Edit';edit.addEventListener('click',()=>openCrmContactEditor(contact));
    actionCell.append(edit,activity, followup, remove); row.appendChild(actionCell); body.appendChild(row);
  });
}

async function saveCrmContact(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const errorBox = document.getElementById("crm-contact-form-error");
  const submit = form.querySelector('[type="submit"]');
  errorBox.hidden = true; submit.disabled = true; submit.textContent = "Saving…";
  const values = Object.fromEntries(new FormData(form).entries());
  const customFields = String(values.customFields || "").split("\n").map(line => line.trim()).filter(Boolean).map(line => {
    const divider = line.indexOf("=");
    return divider < 1 ? null : { key: line.slice(0, divider).trim(), value: line.slice(divider + 1).trim() };
  }).filter(Boolean);
  const data = {
    ...(values.updatedAt?{updatedAt:values.updatedAt}:{}),
    name: values.name, jobTitle: values.jobTitle, email: values.email, phone: values.phone,
    companyId: values.companyId || null, leadSource: values.leadSource, industry: values.industry, niche: values.niche,
    website: values.website, tags: String(values.tags || "").split(",").map(tag => tag.trim()).filter(Boolean),
    socialProfiles: { instagram: values.instagram, youtube: values.youtube, linkedin: values.linkedin, x: values.x },
    customFields, notes: values.notes, consent: { status: values.consentStatus, source: values.consentSource },
  };
  try {
    const response = await fetch("/api/crm/contacts"+(values.recordId?"/"+values.recordId:""), { method: values.recordId?"PUT":"POST", headers: getHeaders(), body: JSON.stringify(data) });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.duplicateId ? `${result.message} Existing contact ID: ${result.duplicateId}` : result.message || "Contact could not be saved.");
    form.reset(); window.closeCrmModal("add-contact-modal"); contactListPage = 1; await loadCrmContacts();
  } catch (error) { errorBox.textContent = error.message; errorBox.hidden = false; }
  finally { submit.disabled = false; submit.textContent = "Save person"; }
}

async function importCrmContacts(event) {
  event.preventDefault();
  const file = document.getElementById("crm-contact-csv").files[0];
  const resultBox = document.getElementById("crm-import-result");
  if (!file) return;
  resultBox.textContent = "Importing…";
  try {
    const response = await fetch("/api/crm/contacts/import", { method: "POST", headers: getHeaders(), body: JSON.stringify({ csv: await file.text() }) });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || "CSV import failed.");
    resultBox.textContent = `Imported ${result.importedCount} contacts. ${result.duplicates.length} duplicate rows were skipped.`;
    document.getElementById("form-import-contacts").reset(); contactListPage = 1; await loadCrmContacts();
  } catch (error) { resultBox.textContent = error.message; }
}

async function saveCrmContactActivity(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const errorBox = document.getElementById("crm-activity-error");
  const values = Object.fromEntries(new FormData(form).entries());
  try {
    const response = await fetch(`/api/crm/contacts/${encodeURIComponent(values.contactId)}/activity`, { method: "POST", headers: getHeaders(), body: JSON.stringify(values) });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || "Activity could not be saved.");
    form.reset(); errorBox.hidden = true; window.closeCrmModal("crm-contact-activity-modal"); await loadCrmContacts();
  } catch (error) { errorBox.textContent = error.message; errorBox.hidden = false; }
}

async function deleteCrmContact(id) {
  if (!window.confirm("Delete this contact? Linked deals and tasks will remain, with their contact link removed.")) return;
  try {
    const response = await fetch(`/api/crm/contacts/${encodeURIComponent(id)}`, { method: "DELETE", headers: getHeaders() });
    const result = await response.json();
    if (!response.ok || !result.success) throw new Error(result.message || "Contact could not be deleted.");
    await loadCrmContacts();
  } catch (error) { window.alert(error.message); }
}

function filterCrmContent() {
  const query = (document.getElementById("crm-search-input")?.value || "").toLowerCase();
  const category = (document.getElementById("crm-category-filter")?.value || "all").toLowerCase();

  const priority=document.getElementById("crm-priority-filter")?.value||"all";
  // Filter Deal Cards
  const dealCards = document.querySelectorAll(".deal-card");
  dealCards.forEach((card) => {
    const text = card.textContent.toLowerCase();
    const cardCategory = (card.dataset.category || "").toLowerCase();

    const matchesQuery = !query || text.includes(query);
    const matchesCategory = category === "all" || cardCategory === category;

    if (matchesQuery && matchesCategory && (priority==="all" || card.dataset.priority===priority)) {
      card.style.display = "";
    } else {
      card.style.display = "none";
    }
  });

  document.querySelectorAll('.pipeline-col').forEach(lane=>{
    const visible=[...lane.querySelectorAll('.deal-card')].filter(card=>card.style.display!=='none');
    lane.querySelector('.lane-count').textContent=visible.length;
    const totals={};for(const card of visible){const currency=card.dataset.currency||'Unspecified';totals[currency]=(totals[currency]||0)+Number(card.dataset.amount||0);}
    lane.querySelector('.lane-total').textContent=Object.entries(totals).map(([currency,amount])=>crmFilteredMoney(amount,currency)).join(' · ')||'₹0';
  });
  // Filter Brand Rows
  const brandRows = document.querySelectorAll(".brand-row");
  brandRows.forEach((row) => {
    const text = row.textContent.toLowerCase();
    const rowCategory = (row.dataset.category || "").toLowerCase();

    const matchesQuery = !query || text.includes(query);
    const matchesCategory = category === "all" || rowCategory === category;

    if (matchesQuery && matchesCategory) {
      row.style.display = "";
    } else {
      row.style.display = "none";
    }
  });

  // Filter Invoice Items
  const invoiceItems = document.querySelectorAll(".invoice-item");
  invoiceItems.forEach((item) => {
    const text = item.textContent.toLowerCase();
    if (!query || text.includes(query)) {
      item.style.display = "";
    } else {
      item.style.display = "none";
    }
  });
}

// ── MODALS ──
function initCrmModals() {
  document.querySelectorAll(".crm-modal-close").forEach(button=>button.setAttribute("aria-label","Dismiss dialog"));
  document.addEventListener('keydown',event=>{
    const modal=document.querySelector('.crm-modal-overlay.active');if(!modal)return;
    if(event.key==='Escape'){event.preventDefault();window.closeCrmModal(modal.id);return;}
    if(event.key==='Tab'){const controls=[...modal.querySelectorAll('button,input,select,textarea,a')].filter(el=>!el.disabled&&el.getClientRects().length);const first=controls[0],last=controls.at(-1);if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}}
  });
  document.querySelectorAll("[data-close-modal]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const modal = btn.closest(".crm-modal-overlay");
      if (modal) window.closeCrmModal(modal.id);
    });
  });

  document.querySelectorAll(".crm-modal-overlay").forEach((overlay) => {
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) window.closeCrmModal(overlay.id);
    });
  });
}

let crmReturnFocus=null;
window.openCrmModal = function (modalId) {
  const modal = document.getElementById(modalId);
  if (modal){crmReturnFocus=document.activeElement;modal.classList.add("active");modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');const heading=modal.querySelector('h3');if(heading){if(!heading.id)heading.id=modalId+'-title';modal.setAttribute('aria-labelledby',heading.id);}modal.querySelector('input:not([type=hidden]),select,textarea,button')?.focus();}
};

window.closeCrmModal = function (modalId) {
  const modal = document.getElementById(modalId);
  if (modal) modal.classList.remove("active");
  crmReturnFocus?.focus();
};

// ── FORMS & AJAX ──
function initCrmForms() {
  for(const [kind,endpoint] of [['deal','deals'],['brand','brands'],['invoice','invoices']]) {
    const form=document.getElementById('form-add-'+kind);if(!form)continue;
    form.addEventListener('submit',async event=>{
      event.preventDefault();const button=form.querySelector('[type=submit]');if(button.disabled)return;
      const data=Object.fromEntries(new FormData(form));const recordId=data.recordId;delete data.recordId;
      if(!data.updatedAt)delete data.updatedAt;
      if(recordId && data.currency==='')delete data.currency;
      if(kind==='brand'){
        data.socialLinks={linkedin:data.linkedin||'',instagram:data.instagram||'',twitter:data.twitter||''};
        delete data.linkedin;delete data.instagram;delete data.twitter;
      }
      const feedback=form.querySelector('.crm-save-feedback');feedback.textContent='Saving…';button.disabled=true;
      try {
        const response=await fetch('/api/crm/'+endpoint+(recordId?'/'+encodeURIComponent(recordId):''),{method:recordId?'PUT':'POST',headers:getHeaders(),signal:AbortSignal.timeout(15000),body:JSON.stringify(data)});
        const result=await response.json();if(!response.ok||!result.success)throw new Error(result.message||'Could not save '+kind+'.');
        window.location.reload();
      }catch(error){feedback.textContent=error.message||'Save failed. Your inputs are still here.';button.disabled=false;}
    });
  }

  // Contact History Form
  const historyForm = document.getElementById("form-add-history");
  if (historyForm) {
    historyForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const brandId = historyForm.dataset.brandId;
      const formData = new FormData(historyForm);
      const data = Object.fromEntries(formData.entries());

      try {
        const res = await fetch(`/api/crm/brands/${brandId}/contact-history`, {
          method: "POST",
          headers: getHeaders(),
          body: JSON.stringify(data),
        });
        const result = await res.json();
        if (result.success) {
          window.location.reload();
        } else {
          alert(result.message || "Failed to add contact note");
        }
      } catch (err) {
        console.error(err);
        alert("Error adding contact note");
      }
    });
  }
}

// ── ACTION HELPERS ──
window.updateDealStage = async function (dealId, stage) {
  if (!dealId || !stage) return;
  try {
    const res = await fetch(`/api/crm/deals/${dealId}`, {
      method: "PUT",
      headers: getHeaders(),
      body: JSON.stringify({ stage, updatedAt:document.querySelector(`[data-update-deal-stage="${dealId}"]`)?.dataset.version }),
    });
    const result = await res.json();
    if (result.success) {
      window.location.reload();
    } else {
      window.alert(result.message || "Could not update deal stage");
      window.location.reload();
    }
  } catch (err) {
    console.error(err);
    window.alert("Could not update deal stage. Please try again.");
    window.location.reload();
  }
};

window.markInvoicePaid = async function (invoiceId) {
  try {
    const res = await fetch(`/api/crm/invoices/${invoiceId}/paid`, {
      method: "PATCH",
      headers: getHeaders(),
    });
    const result = await res.json();
    if (result.success) {
      window.location.reload();
    } else {
      alert(result.message || "Failed to mark invoice as paid");
    }
  } catch (err) {
    console.error(err);
    alert("Error marking invoice paid");
  }
};

window.deleteCrmItem = async function (type, id) {
  if (!confirm(`Are you sure you want to delete this ${type}?`)) return;

  try {
    const res = await fetch(`/api/crm/${type}s/${id}`, {
      method: "DELETE",
      headers: getHeaders(),
    });
    const result = await res.json();
    if (result.success) {
      window.location.reload();
    } else {
      alert(result.message || "Failed to delete item");
    }
  } catch (err) {
    console.error(err);
  }
};

window.openContactHistoryModal = function (brandId, companyName, historyJson) {
  const modal = document.getElementById("contact-history-modal");
  const title = document.getElementById("history-modal-title");
  const list = document.getElementById("history-modal-list");
  const form = document.getElementById("form-add-history");

  if (!modal) return;
  title.textContent = `Contact History: ${companyName}`;
  form.dataset.brandId = brandId;

  let history = [];
  try {
    history = typeof historyJson === "string" ? JSON.parse(historyJson) : historyJson || [];
  } catch (e) {
    history = [];
  }

  list.replaceChildren();
  if (history.length === 0) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    emptyState.textContent = `No contact history recorded yet for ${companyName}.`;
    list.appendChild(emptyState);
  } else {
    history.forEach((entry) => {
      const item = document.createElement("div");
      item.className = "history-item";
      const header = document.createElement("div");
      header.className = "history-head";
      const type = document.createElement("span");
      const safeType = ["email", "call", "meeting", "note"].includes(entry.type) ? entry.type : "note";
      type.className = `history-type type-${safeType}`;
      type.textContent = safeType.toUpperCase();
      const date = document.createElement("span");
      date.className = "history-date";
      const timestamp = new Date(entry.date);
      date.textContent = Number.isNaN(timestamp.getTime()) ? "Date unavailable" : timestamp.toLocaleDateString();
      header.append(type, date);
      const note = document.createElement("div");
      note.className = "history-body";
      note.textContent = String(entry.note || "");
      item.append(header, note);
      list.appendChild(item);
    });
  }

  modal.classList.add("active");
};

window.triggerIntegrationOutreach = function (platform, email, companyName) {
  const pitch = encodeURIComponent(
    `Hi ${companyName || "Team"},\n\nI'd love to explore a sponsorship collaboration between your brand and my audience. Check out my media kit and let's connect!\n\nBest,\nCreator`
  );

  if (platform === "email") {
    window.location.href = `mailto:${email || ""}?subject=CreatorOS Partnership Inquiry - ${companyName}&body=${pitch}`;
  } else if (platform === "linkedin") {
    window.open(`https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(companyName)}`, "_blank");
  } else if (platform === "instagram") {
    window.open(`https://www.instagram.com/explore/search/keyword/?q=${encodeURIComponent(companyName || "")}`, "_blank", "noopener,noreferrer");
  } else if (platform === "twitter") {
    window.open(`https://x.com/search?q=${encodeURIComponent(companyName || "")}`, "_blank", "noopener,noreferrer");
  }
};

function openCrmRecordEditor(kind,record) {
  const form=document.getElementById('form-add-'+kind);if(!form)return;
  form.reset();form.querySelector('.crm-save-feedback').textContent='';
  for(const control of form.elements){
    const key=control.name;if(!key)continue;
    let value=record[key];if(['linkedin','instagram','twitter'].includes(key))value=record.socialLinks?.[key];
    if(value!==undefined && value!==null){if(control.tagName==='SELECT' && ![...control.options].some(option=>option.value===String(value))){const option=new Option(String(value),String(value));control.add(option);}if(control.type==='date')value=String(value).slice(0,10);control.value=value;}
  }
  form.elements.recordId.value=record._id||'';form.elements.updatedAt.value=record.updatedAt||'';
  if(record._id && form.elements.currency && !record.currency){if(![...form.elements.currency.options].some(option=>option.value===''))form.elements.currency.add(new Option('Currency not recorded · keep unchanged',''));form.elements.currency.value='';}
  const title=document.querySelector('#add-'+kind+'-modal .crm-modal-header h3');
  if(title)title.textContent=(record._id?'Edit ':'New ')+kind;
  form.querySelector('[type=submit]').textContent=record._id?'Save changes':({'deal':'Create Deal','brand':'Add Brand','invoice':'Create Invoice'})[kind];
  window.openCrmModal('add-'+kind+'-modal');
}
async function completeCrmTask(button){
  button.disabled=true;const feedback=document.getElementById('crm-workspace-status');
  try{
    const response=await fetch('/api/tasks/'+button.dataset.completeTask+'/status',{method:'PATCH',headers:getHeaders(),signal:AbortSignal.timeout(15000),body:JSON.stringify({status:'completed'})});
    const result=await response.json();if(!response.ok||!result.success)throw new Error(result.error||result.message||'Could not complete reminder.');
    window.location.reload();
  }catch(error){feedback.textContent=error.message;button.disabled=false;}
}

function openCrmContactEditor(contact){
  const form=document.getElementById('form-add-contact');form.reset();
  for(const control of form.elements){let value=contact[control.name];if(['instagram','youtube','linkedin','x'].includes(control.name))value=contact.socialProfiles?.[control.name];if(control.name==='consentStatus')value=contact.consent?.status;if(control.name==='consentSource')value=contact.consent?.source;if(control.name==='companyId')value=contact.companyId?._id||contact.companyId||'';if(control.name==='customFields')value=(contact.customFields||[]).map(field=>field.key+'='+field.value).join('\n');if(control.name==='tags')value=(contact.tags||[]).join(', ');if(value!==undefined&&value!==null)control.value=value;}
  form.elements.recordId.value=contact._id||'';form.elements.updatedAt.value=contact.updatedAt||'';
  document.getElementById('crm-contact-form-error').hidden=true;
  window.openCrmModal('add-contact-modal');
}

function crmFilteredMoney(amount,currency){if(currency==='Unspecified')return 'Currency not recorded · '+amount.toLocaleString('en-IN');try{return new Intl.NumberFormat('en-IN',{style:'currency',currency,maximumFractionDigits:0}).format(amount);}catch{return currency+' '+amount.toLocaleString('en-IN');}}
