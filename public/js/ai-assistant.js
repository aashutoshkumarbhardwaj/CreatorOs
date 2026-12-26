document.addEventListener("DOMContentLoaded", () => {
    const chatThread = document.getElementById("messages-thread");
    const chatInput = document.getElementById("chat-input");
    const btnSend = document.getElementById("btn-send-chat");
    const platformSelect = document.getElementById("select-platform");
    const toneSelect = document.getElementById("select-tone");
    const lengthSelect = document.getElementById("select-length");
    const historyList = document.getElementById("history-list");
    const btnNewChat = document.getElementById("btn-new-chat");
    const csrfToken = document.querySelector('meta[name="csrf-token"]')?.getAttribute("content") || "";

    let currentChatId = null;

    // --- Tab Switching ---
    const tabBtns = document.querySelectorAll(".tab-btn");
    const tabContents = document.querySelectorAll(".tab-content");

    tabBtns.forEach((btn) => {
        btn.addEventListener("click", () => {
            const tabTarget = btn.getAttribute("data-tab");
            tabBtns.forEach((b) => b.classList.remove("active"));
            tabContents.forEach((c) => (c.style.display = "none"));

            btn.classList.add("active");
            const targetEl = document.getElementById(`tab-${tabTarget}`);
            if (targetEl) targetEl.style.display = "block";
        });
    });

    // --- Prompt Chips ---
    const chipBtns = document.querySelectorAll(".chip-btn");
    chipBtns.forEach((chip) => {
        chip.addEventListener("click", () => {
            if (chatInput) {
                chatInput.value = chip.getAttribute("data-prompt") || chip.textContent;
                chatInput.focus();
            }
        });
    });

    // --- Helper: Scroll Chat to Bottom ---
    function scrollToBottom() {
        if (chatThread) {
            chatThread.scrollTop = chatThread.scrollHeight;
        }
    }

    // --- Helper: Escape HTML ---
    function escapeHtml(str) {
        if (!str) return "";
        return str
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;")
            .replace(/'/g, "&#039;");
    }

    // --- Helper: Append Message Bubble ---
    function appendMessage({ role, content, structuredData }) {
        if (!chatThread) return;

        const bubble = document.createElement("div");
        bubble.className = `chat-bubble ${role}`;

        const avatar = document.createElement("div");
        avatar.className = "avatar-badge";
        avatar.textContent = role === "user" ? "YOU" : "AI";

        const bubbleContent = document.createElement("div");
        bubbleContent.className = "bubble-content";
        bubbleContent.innerHTML = escapeHtml(content).replace(/\n/g, "<br>");

        if (role === "assistant" && structuredData) {
            const widget = document.createElement("div");
            widget.className = "structured-widget";

            let metricsHtml = `<div class="widget-metrics-row">`;
            if (typeof structuredData.seoScore === "number") {
                metricsHtml += `<span class="metric-pill">🔍 SEO: <strong>${structuredData.seoScore}/100</strong></span>`;
            }
            if (typeof structuredData.viralityScore === "number") {
                metricsHtml += `<span class="metric-pill">🚀 Virality: <strong>${structuredData.viralityScore}%</strong></span>`;
            }
            metricsHtml += `</div>`;

            if (structuredData.hashtags && structuredData.hashtags.length > 0) {
                metricsHtml += `<div style="font-size:0.8rem; color:#475569;"><strong>Hashtags:</strong> ${structuredData.hashtags.map(h => `<span style="background:#e0e7ff; color:#3730a3; padding:0.15rem 0.4rem; border-radius:0.25rem; margin-right:0.25rem;">${escapeHtml(h)}</span>`).join(" ")}</div>`;
            }

            metricsHtml += `
                <div class="action-buttons-group">
                    <button type="button" class="btn-action-sm btn-copy-content">📋 Copy Text</button>
                    <button type="button" class="btn-action-sm primary btn-save-content-os">🧠 Save to Content OS</button>
                </div>
            `;

            widget.innerHTML = metricsHtml;

            // Copy handler
            widget.querySelector(".btn-copy-content")?.addEventListener("click", () => {
                navigator.clipboard.writeText(content);
                alert("Text copied to clipboard!");
            });

            // Save to Content OS handler
            widget.querySelector(".btn-save-content-os")?.addEventListener("click", async () => {
                try {
                    const res = await fetch("/services/ai-assistant/api/export-content-os", {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                            "X-CSRF-Token": csrfToken,
                        },
                        body: JSON.stringify({
                            title: content.slice(0, 50),
                            description: content,
                            platform: platformSelect?.value || "general",
                            type: "idea",
                        }),
                    });
                    const data = await res.json();
                    if (data.success) {
                        alert("Successfully exported item to Content OS! 🧠");
                    } else {
                        alert(data.message || "Export failed.");
                    }
                } catch (err) {
                    alert("Failed to export to Content OS.");
                }
            });

            bubbleContent.appendChild(widget);
        }

        bubble.appendChild(avatar);
        bubble.appendChild(bubbleContent);
        chatThread.appendChild(bubble);
        scrollToBottom();
    }

    async function executeApprovalAction(action, button) {
        button.disabled = true; button.textContent = "Executing…";
        try {
            const response = await fetch(`/services/ai-assistant/api/agent/approvals/${encodeURIComponent(action.approvalId)}`, {
                method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json", "X-CSRF-Token": csrfToken },
                body: JSON.stringify({ decision: "approve" }),
            });
            const result = await response.json().catch(() => ({}));
            if (!response.ok || !result.success) throw new Error(result.message || "Action could not be approved.");
            button.textContent = "Completed";
            appendMessage({ role: "assistant", content: `Approved action completed.\n${JSON.stringify(result.data, null, 2)}` });
        } catch (error) { button.disabled = false; button.textContent = error.message || "Retry approval"; }
    }

    // --- Send Message Handler ---
    async function handleSendMessage() {
        const prompt = chatInput.value.trim();
        if (!prompt) return;

        chatInput.value = "";
        appendMessage({ role: "user", content: prompt });

        // Show typing indicator
        const typingIndicator = document.createElement("div");
        typingIndicator.className = "chat-bubble assistant typing-indicator";
        typingIndicator.innerHTML = `
            <div class="avatar-badge">AI</div>
            <div class="bubble-content" style="color: #64748b; font-style: italic;">AI Assistant is thinking... ✨</div>
        `;
        chatThread.appendChild(typingIndicator);
        scrollToBottom();

        try {
            const response = await fetch("/services/ai-assistant/api/agent/run", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    "Accept": "application/json",
                    "X-CSRF-Token": csrfToken,
                },
                body: JSON.stringify({
                    prompt,
                    chatId: currentChatId,
                    context: { service: platformSelect?.value || "general", route: location.pathname },
                }),
            });

            chatThread.removeChild(typingIndicator);

            const result = await response.json();
            if (result.success && result.data) {
                currentChatId = result.data.chatId;
                appendMessage({ role: "assistant", content: result.data.reply || "Task completed." });
                (result.data.actions || []).forEach(action => {
                    if (action.status !== "approval_required") {
                        appendMessage({ role: "assistant", content: `${action.tool} completed.\n${JSON.stringify(action.result, null, 2)}` });
                        return;
                    }
                    const preview = document.createElement("div"); preview.className = "chat-bubble assistant";
                    const body = document.createElement("div"); body.className = "bubble-content";
                    const title = document.createElement("strong"); title.textContent = `Approval required · ${action.tool}`;
                    const details = document.createElement("pre"); details.textContent = JSON.stringify(action.input, null, 2);
                    const approve = document.createElement("button"); approve.type = "button"; approve.className = "btn-action-sm primary"; approve.textContent = "Approve exact action";
                    approve.addEventListener("click", () => executeApprovalAction(action, approve));
                    const reject = document.createElement("button"); reject.type = "button"; reject.className = "btn-action-sm"; reject.textContent = "Reject";
                    reject.addEventListener("click", async () => {
                        const response = await fetch(`/services/ai-assistant/api/agent/approvals/${encodeURIComponent(action.approvalId)}`, { method: "POST", headers: { "Content-Type": "application/json", "Accept": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify({ decision: "reject" }) });
                        const data = await response.json().catch(() => ({}));
                        if (response.ok && data.success) { reject.remove(); approve.remove(); details.textContent = "Rejected. No changes were made."; }
                        else details.textContent = data.message || "Could not reject this approval.";
                    });
                    body.append(title, details, approve, reject); preview.appendChild(body); chatThread.appendChild(preview);
                });
                refreshHistoryList();
            } else {
                appendMessage({
                    role: "assistant",
                    content: `⚠️ Error: ${result.message || "Failed to generate AI response."}`,
                });
            }
        } catch (err) {
            if (typingIndicator.parentNode) chatThread.removeChild(typingIndicator);
            appendMessage({
                role: "assistant",
                content: "⚠️ Network connection error. Please try again.",
            });
        }
    }

    if (btnSend) btnSend.addEventListener("click", handleSendMessage);
    if (chatInput) {
        chatInput.addEventListener("keydown", (e) => {
            if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                handleSendMessage();
            }
        });
    }

    // --- New Chat Button ---
    if (btnNewChat) {
        btnNewChat.addEventListener("click", () => {
            currentChatId = null;
            if (chatThread) chatThread.innerHTML = "";
            appendMessage({
                role: "assistant",
                content: "Hello! I am your AI Creator Assistant. How can I help you elevate your content strategy today?",
            });
        });
    }

    // --- Refresh History List ---
    async function refreshHistoryList() {
        if (!historyList) return;
        try {
            const res = await fetch("/services/ai-assistant/api/chats");
            const data = await res.json();
            if (data.success && Array.isArray(data.data)) {
                historyList.innerHTML = "";
                data.data.forEach((chat) => {
                    const item = document.createElement("div");
                    item.className = `history-item ${chat._id === currentChatId ? "active" : ""}`;
                    item.innerHTML = `
                        <span class="history-item-title">${escapeHtml(chat.title)}</span>
                        <button type="button" class="btn-delete-chat" data-id="${chat._id}">🗑️</button>
                    `;

                    item.addEventListener("click", (e) => {
                        if (e.target.classList.contains("btn-delete-chat")) return;
                        loadChatThread(chat._id);
                    });

                    item.querySelector(".btn-delete-chat")?.addEventListener("click", async (e) => {
                        e.stopPropagation();
                        if (confirm("Delete this conversation?")) {
                            await fetch(`/services/ai-assistant/api/chats/${chat._id}`, {
                                method: "DELETE",
                                headers: { "X-CSRF-Token": csrfToken },
                            });
                            if (currentChatId === chat._id) {
                                currentChatId = null;
                                if (chatThread) chatThread.innerHTML = "";
                            }
                            refreshHistoryList();
                        }
                    });

                    historyList.appendChild(item);
                });
            }
        } catch (e) {
            console.error("Failed to load history list:", e);
        }
    }

    // --- Load Specific Chat Thread ---
    async function loadChatThread(chatId) {
        try {
            const res = await fetch(`/services/ai-assistant/api/chats/${chatId}`);
            const data = await res.json();
            if (data.success && data.data) {
                currentChatId = chatId;
                if (chatThread) chatThread.innerHTML = "";
                data.data.messages.forEach((msg) => {
                    appendMessage({
                        role: msg.role,
                        content: msg.content,
                        structuredData: msg.structuredData,
                    });
                });
                refreshHistoryList();
            }
        } catch (err) {
            console.error("Failed to load chat thread:", err);
        }
    }

    // --- Power Tools Execution Handlers ---
    const btnRunSeo = document.getElementById("btn-run-seo");
    if (btnRunSeo) {
        btnRunSeo.addEventListener("click", async () => {
            const text = document.getElementById("seo-input-text")?.value;
            const output = document.getElementById("seo-output");
            if (!text || !output) return;

            output.innerHTML = "Checking text structure…";
            try {
                const res = await fetch("/services/ai-assistant/api/tools/seo", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
                    body: JSON.stringify({ text, platform: platformSelect?.value || "general" }),
                });
                const data = await res.json();
                if (data.success && data.data) {
                    const r = data.data;
                    output.innerHTML = `
                        <strong>Search ranking:</strong> Unavailable (text-only checks)<br>
                        <strong>Word count:</strong> ${r.checks.wordCount}<br>
                        <strong>Keywords:</strong> ${r.keywords.join(", ")}<br>
                        <strong>Suggested Title:</strong> "${r.titleSuggestions[0]}"<br>
                        <strong>Tips:</strong> ${r.optimizationTips.join(" ")}
                    `;
                }
            } catch (err) {
                output.innerHTML = "Failed to run SEO analysis.";
            }
        });
    }

    const btnRunPredictor = document.getElementById("btn-run-predictor");
    if (btnRunPredictor) {
        btnRunPredictor.addEventListener("click", async () => {
            const text = document.getElementById("predictor-input-text")?.value;
            const output = document.getElementById("predictor-output");
            if (!text || !output) return;

            output.innerHTML = "Checking text elements…";
            try {
                const res = await fetch("/services/ai-assistant/api/tools/predict", {
                    method: "POST",
                    headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken },
                    body: JSON.stringify({ text, platform: platformSelect?.value || "general" }),
                });
                const data = await res.json();
                if (data.success && data.data) {
                    const r = data.data;
                    output.innerHTML = `
                        <strong>Performance metrics:</strong> Unavailable without authorized account analytics<br>
                        <strong>Word count:</strong> ${r.checks.wordCount}<br>
                        <strong>Question hook:</strong> ${r.checks.hasOpeningQuestion ? "Present" : "Not found"}<br>
                        <strong>Concrete call to action:</strong> ${r.checks.hasConcreteCallToAction ? "Present" : "Not found"}<br>
                        ${r.explanation}
                    `;
                }
            } catch (err) {
                output.innerHTML = "Failed to run performance prediction.";
            }
        });
    }

    const memoryForm = document.getElementById("assistant-memory-form");
    const memoryList = document.getElementById("assistant-memory-list");
    const memoryStatus = document.getElementById("assistant-memory-status");
    async function loadAgentControls() {
        const providerStatus = document.getElementById("agent-provider-status");
        try {
            const [providerResponse, memoryResponse, executionResponse, usageResponse, taskResponse] = await Promise.all([
                fetch("/services/ai-assistant/api/agent/status"),
                fetch("/services/ai-assistant/api/agent/memory"),
                fetch("/services/ai-assistant/api/agent/executions?limit=15"),
                fetch("/services/ai-assistant/api/agent/usage"),
                fetch("/services/ai-assistant/api/agent/tasks?limit=15"),
            ]);
            const [provider, memories, executions, usage, tasks] = await Promise.all([providerResponse.json(), memoryResponse.json(), executionResponse.json(), usageResponse.json(), taskResponse.json()]);
            if (providerStatus) providerStatus.textContent = provider.data?.configured ? `Provider configured: ${provider.data.provider} · ${provider.data.model}` : "No AI model provider configured. Actions requiring model reasoning are unavailable; direct validated tools remain usable.";
            const usageSummary = document.getElementById("agent-usage-summary");
            if (usageSummary && usage.success) usageSummary.textContent = `Last 30 days · ${usage.data.totals.calls} model calls · ${usage.data.totals.inputTokens + usage.data.totals.outputTokens} reported tokens · provider cost unavailable`;
            if (memoryList && memories.success) {
                memoryList.replaceChildren();
                memories.data.forEach(entry => {
                    const row = document.createElement("div"); row.className = "history-item";
                    const label = document.createElement("span"); label.className = "history-item-title"; label.textContent = `${entry.category} · ${entry.key}: ${entry.value}${entry.enabled ? "" : " (disabled)"}`;
                    const edit = document.createElement("button"); edit.type = "button"; edit.className = "btn-action-sm"; edit.textContent = "Edit";
                    edit.addEventListener("click", () => { memoryForm.elements.category.value = entry.category; memoryForm.elements.key.value = entry.key; memoryForm.elements.value.value = entry.value; memoryForm.elements.enabled = entry.enabled; memoryForm.elements.key.focus(); });
                    const toggle = document.createElement("button"); toggle.type = "button"; toggle.className = "btn-action-sm"; toggle.textContent = entry.enabled ? "Disable" : "Enable";
                    toggle.addEventListener("click", async () => { await saveMemory({ category: entry.category, key: entry.key, value: entry.value, enabled: !entry.enabled }); });
                    const remove = document.createElement("button"); remove.type = "button"; remove.className = "btn-action-sm"; remove.textContent = "Delete";
                    remove.addEventListener("click", async () => { await fetch(`/services/ai-assistant/api/agent/memory/${entry._id}`, { method: "DELETE", headers: { "X-CSRF-Token": csrfToken } }); await loadAgentControls(); });
                    row.append(label, edit, toggle, remove); memoryList.appendChild(row);
                });
                if (!memories.data.length) memoryList.textContent = "No persistent memory saved.";
            }
            const executionList = document.getElementById("assistant-execution-list");
            if (executionList && executions.success) {
                executionList.replaceChildren();
                executions.data.forEach(entry => { const row = document.createElement("p"); row.textContent = `${new Date(entry.createdAt).toLocaleString()} · ${entry.tool} · ${entry.status}${entry.errorCode ? ` · ${entry.errorCode}` : ""}`; executionList.appendChild(row); });
                if (!executions.data.length) executionList.textContent = "No tool actions recorded yet.";
            }
            const taskList = document.getElementById("assistant-task-list");
            if (taskList && tasks.success) {
                taskList.replaceChildren();
                tasks.data.forEach(task => {
                    const row = document.createElement("div"); row.className = "history-item";
                    const label = document.createElement("span"); label.className = "history-item-title"; label.textContent = `${task.status} · ${task.prompt.slice(0, 100)}${task.status === "failed" ? ` · ${task.errorCode}` : ""}`;
                    row.appendChild(label);
                    if (task.result) {
                        const details = document.createElement("details");
                        const summary = document.createElement("summary"); summary.textContent = "View result";
                        const output = document.createElement("pre"); output.textContent = JSON.stringify(task.result, null, 2);
                        details.append(summary, output); row.appendChild(details);
                    }
                    if (["queued", "running", "cancel_requested"].includes(task.status)) {
                        const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "btn-action-sm"; cancel.textContent = "Cancel";
                        cancel.addEventListener("click", async () => { await fetch(`/services/ai-assistant/api/agent/tasks/${task.id}/cancel`, { method: "POST", headers: { "X-CSRF-Token": csrfToken, "Accept": "application/json" } }); await loadAgentControls(); });
                        row.appendChild(cancel);
                    }
                    taskList.appendChild(row);
                });
                if (!tasks.data.length) taskList.textContent = "No background tasks yet.";
            }
        } catch (_) { if (providerStatus) providerStatus.textContent = "Agent controls could not be loaded."; }
    }
    async function saveMemory(input) {
        try {
            const response = await fetch("/services/ai-assistant/api/agent/memory", { method: "PUT", headers: { "Content-Type": "application/json", "X-CSRF-Token": csrfToken }, body: JSON.stringify(input) });
            const result = await response.json(); if (!response.ok || !result.success) throw new Error(result.message || "Memory could not be saved.");
            if (memoryStatus) memoryStatus.textContent = "Memory saved.";
            await loadAgentControls();
        } catch (error) { if (memoryStatus) memoryStatus.textContent = error.message; }
    }
    if (memoryForm) memoryForm.addEventListener("submit", event => { event.preventDefault(); saveMemory({ category: memoryForm.elements.category.value, key: memoryForm.elements.key.value, value: memoryForm.elements.value.value, enabled: true }); });
    if (memoryList) loadAgentControls();
});
