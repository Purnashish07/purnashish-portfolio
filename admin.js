(function () {
  let csrfToken = "";
  let currentAdmin = null;
  let currentPage = 1;
  let totalPages = 1;
  let selectedQueryId = null;
  let currentDetail = null;

  const loginView = document.getElementById("loginView");
  const dashboardView = document.getElementById("dashboardView");
  const loginForm = document.getElementById("loginForm");
  const loginBtn = document.getElementById("loginBtn");
  const loginError = document.getElementById("loginError");
  const logoutBtn = document.getElementById("logoutBtn");
  const refreshBtn = document.getElementById("refreshBtn");

  const inboxSearch = document.getElementById("inboxSearch");
  const filterCategory = document.getElementById("filterCategory");
  const filterStatus = document.getElementById("filterStatus");
  const filterArchived = document.getElementById("filterArchived");
  const filterSort = document.getElementById("filterSort");
  const inboxList = document.getElementById("inboxList");
  const prevPageBtn = document.getElementById("prevPageBtn");
  const nextPageBtn = document.getElementById("nextPageBtn");
  const pageInfo = document.getElementById("pageInfo");

  const detailEmpty = document.getElementById("detailEmpty");
  const detailContent = document.getElementById("detailContent");

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatDateTime(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString(undefined, {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  async function apiFetch(url, options = {}) {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers["Content-Type"]) {
      headers["Content-Type"] = "application/json";
    }
    if (csrfToken && options.method && options.method !== "GET") {
      headers["x-csrf-token"] = csrfToken;
    }

    const res = await fetch(url, {
      ...options,
      credentials: "same-origin",
      headers
    });
    const data = await res.json().catch(() => ({}));
    if (res.status === 401 && !url.endsWith("/login")) {
      showLogin();
      throw new Error(data.error || "Session expired. Please sign in again.");
    }
    return { res, data };
  }

  function showLogin() {
    currentAdmin = null;
    csrfToken = "";
    dashboardView.hidden = true;
    loginView.hidden = false;
  }

  function showDashboard(meData) {
    currentAdmin = meData.admin;
    csrfToken = meData.csrfToken;
    loginView.hidden = true;
    dashboardView.hidden = false;

    document.getElementById("adminIdentity").textContent = currentAdmin.email;
    const envBadge = document.getElementById("sysEnvBadge");
    const emailBadge = document.getElementById("sysEmailBadge");
    if (meData.system) {
      envBadge.textContent = `DB: ${meData.system.dbMode.toUpperCase()}`;
      envBadge.className = `sys-badge ${meData.system.dbMode === "postgres" ? "ok" : "warn"}`;

      emailBadge.textContent = meData.system.emailConfigured
        ? `EMAIL: ${meData.system.emailProvider.toUpperCase()}`
        : "EMAIL: NOT CONFIGURED";
      emailBadge.className = `sys-badge ${meData.system.emailConfigured ? "ok" : "warn"}`;
    }
  }

  async function checkSession() {
    try {
      const { res, data } = await apiFetch("/api/admin/me");
      if (res.ok && data.admin) {
        showDashboard(data);
        await Promise.all([loadStats(), loadInbox()]);
        return;
      }
    } catch {
      // Fall through to login view
    }
    showLogin();
  }

  loginForm.addEventListener("submit", async (e) => {
    e.preventDefault();
    loginError.hidden = true;
    loginBtn.disabled = true;
    loginBtn.textContent = "Verifying...";

    try {
      const email = document.getElementById("loginEmail").value.trim();
      const password = document.getElementById("loginPassword").value;
      const { res, data } = await apiFetch("/api/admin/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });

      if (!res.ok) {
        loginError.textContent = data.error || "Sign in failed.";
        loginError.hidden = false;
        return;
      }

      document.getElementById("loginPassword").value = "";
      await checkSession();
    } catch (err) {
      loginError.textContent = err.message || "Network error during login.";
      loginError.hidden = false;
    } finally {
      loginBtn.disabled = false;
      loginBtn.textContent = "Sign In Securely";
    }
  });

  logoutBtn.addEventListener("click", async () => {
    try {
      await apiFetch("/api/admin/logout", { method: "POST" });
    } catch {
      // Ignore error and clear view
    }
    showLogin();
  });

  async function loadStats() {
    const { res, data } = await apiFetch("/api/admin/stats");
    if (!res.ok || !data.stats) return;
    const s = data.stats;
    document.getElementById("statTotal").textContent = s.totalQueries;
    document.getElementById("statNew").textContent = s.newQueries;
    document.getElementById("statUnread").textContent = s.unreadQueries;
    document.getElementById("statReplied").textContent = s.repliedQueries;
    document.getElementById("statResolved").textContent = s.resolvedQueries;
    document.getElementById("statArchived").textContent = s.archivedQueries;
    document.getElementById("statPublished").textContent = s.publishedQna;
  }

  async function loadInbox() {
    const params = new URLSearchParams({
      q: inboxSearch.value.trim(),
      category: filterCategory.value,
      status: filterStatus.value,
      archived: filterArchived.value,
      sort: filterSort.value,
      page: String(currentPage),
      limit: "15"
    });
    const { res, data } = await apiFetch(`/api/admin/queries?${params.toString()}`);
    if (!res.ok) return;

    const items = data.items || [];
    const pag = data.pagination || { page: 1, totalPages: 1 };
    currentPage = pag.page;
    totalPages = pag.totalPages;
    pageInfo.textContent = `Page ${currentPage} of ${totalPages} (${pag.total || 0})`;
    prevPageBtn.disabled = currentPage <= 1;
    nextPageBtn.disabled = currentPage >= totalPages;

    if (items.length === 0) {
      inboxList.innerHTML = `<div class="detail-empty"><p>No queries match the current filters.</p></div>`;
      return;
    }

    inboxList.innerHTML = items
      .map((item) => {
        const activeClass = item.queryId === selectedQueryId ? "active" : "";
        return `<button type="button" class="inbox-item ${activeClass}" data-qid="${esc(item.queryId)}">
          <div class="inbox-item-top">
            <span class="inbox-id-wrap">
              ${!item.isRead ? '<span class="unread-dot" title="Unread"></span>' : ""}
              <span>${esc(item.queryId)}</span>
            </span>
            <span class="status-chip status-${esc(item.status)}">${esc(item.status)}</span>
          </div>
          <div class="inbox-subject">${esc(item.subject)}</div>
          <div class="inbox-sender">${esc(item.fullName)} · ${esc(item.email)}</div>
          <p class="inbox-preview">${esc(item.message)}</p>
          <div class="inbox-meta-bottom">
            <span>${esc(item.category)}</span>
            <span>${esc(formatDateTime(item.createdAt))}${item.isPublishedQna ? " · PUBLIC Q&A" : ""}</span>
          </div>
        </button>`;
      })
      .join("");
  }

  async function openQuery(queryId, markReadIfUnread = true) {
    selectedQueryId = queryId;
    const { res, data } = await apiFetch(`/api/admin/queries/${encodeURIComponent(queryId)}`);
    if (!res.ok || !data.query) return;

    // Automatically mark as read on first open
    if (markReadIfUnread && !data.query.isRead) {
      await apiFetch(`/api/admin/queries/${encodeURIComponent(queryId)}`, {
        method: "PATCH",
        body: JSON.stringify({ isRead: true })
      });
      return openQuery(queryId, false);
    }

    currentDetail = data;
    renderDetail(data);
    await Promise.all([loadStats(), loadInbox()]);
  }

  function renderDetail(data) {
    const { query: q, replies, publicQna } = data;
    detailEmpty.hidden = true;
    detailContent.hidden = false;

    document.getElementById("detQueryId").textContent = q.queryId;
    document.getElementById("detCategory").textContent = q.category;

    const pubBadge = document.getElementById("detPubBadge");
    if (publicQna && publicQna.isPublished) {
      pubBadge.textContent = `PUBLISHED PUBLICLY (${publicQna.qnaId})`;
      pubBadge.className = "pub-badge is-pub";
    } else if (publicQna) {
      pubBadge.textContent = `UNPUBLISHED (${publicQna.qnaId})`;
      pubBadge.className = "pub-badge";
    } else {
      pubBadge.textContent = "PRIVATE ONLY";
      pubBadge.className = "pub-badge";
    }

    document.getElementById("detSubject").textContent = q.subject;
    document.getElementById("detFullName").textContent = q.fullName;
    const emailLink = document.getElementById("detEmailLink");
    emailLink.textContent = q.email;
    emailLink.href = `mailto:${q.email}`;
    document.getElementById("detCreatedAt").textContent = `Submitted: ${formatDateTime(q.createdAt)}`;
    document.getElementById("detMessage").textContent = q.message;

    document.getElementById("detStatusSelect").value = q.status;
    document.getElementById("toggleReadBtn").textContent = q.isRead ? "Mark Unread" : "Mark Read";
    document.getElementById("toggleArchiveBtn").textContent = q.isArchived ? "Restore from Archive" : "Archive";

    // Conversation History (original message + replies chronologically)
    const threadEl = document.getElementById("detThread");
    const itemsHtml = [
      `<div class="thread-item">
        <div class="thread-item-head">
          <span>VISITOR · ${esc(q.fullName)} (${esc(q.email)})</span>
          <span>${esc(formatDateTime(q.createdAt))}</span>
        </div>
        <div class="thread-item-body">${esc(q.message)}</div>
      </div>`
    ];

    for (const r of replies || []) {
      const statusLabel =
        r.deliveryStatus === "sent"
          ? `SENT (${r.deliveryProvider || "email"})`
          : r.deliveryStatus === "not_configured"
          ? "EMAIL NOT CONFIGURED"
          : "DELIVERY FAILED";
      itemsHtml.push(`<div class="thread-item is-admin">
        <div class="thread-item-head">
          <span>PURNASHISH ATROLIYA · ${esc(r.replyId)}</span>
          <span>
            <span class="delivery-pill delivery-${esc(r.deliveryStatus)}">${esc(statusLabel)}</span>
            · ${esc(formatDateTime(r.sentAt || r.createdAt))}
          </span>
        </div>
        <div class="thread-item-body">${esc(r.message)}</div>
        ${r.deliveryError ? `<p class="mono-text" style="color:#ff9aa6;margin:8px 0 0;">Delivery note: ${esc(r.deliveryError)}</p>` : ""}
      </div>`);
    }
    threadEl.innerHTML = itemsHtml.join("");

    // Reset reply alert
    document.getElementById("replyBanner").hidden = true;
    document.getElementById("replyHint").textContent = `To: ${q.email}`;

    // Populate Public Q&A publishing form
    document.getElementById("publishBanner").hidden = true;
    document.getElementById("pubPreviewBox").hidden = true;
    if (publicQna) {
      document.getElementById("pubQuestion").value = publicQna.publicQuestion;
      document.getElementById("pubAnswer").value = publicQna.publicAnswer;
      document.getElementById("pubCategory").value = publicQna.category;
      document.getElementById("pubTags").value = (publicQna.tags || []).join(", ");
      document.getElementById("publishSubmitBtn").textContent = publicQna.isPublished
        ? "Update Public Q&A"
        : "Publish as Public Q&A";
      document.getElementById("unpublishBtn").hidden = !publicQna.isPublished;
    } else {
      document.getElementById("pubQuestion").value = q.subject;
      const latestAdminReply = [...(replies || [])].reverse().find((r) => r.senderType === "admin");
      document.getElementById("pubAnswer").value = latestAdminReply ? latestAdminReply.message : "";
      document.getElementById("pubCategory").value = q.category;
      document.getElementById("pubTags").value = "";
      document.getElementById("publishSubmitBtn").textContent = "Publish as Public Q&A";
      document.getElementById("unpublishBtn").hidden = true;
    }
  }

  inboxList.addEventListener("click", (e) => {
    const btn = e.target.closest(".inbox-item[data-qid]");
    if (!btn) return;
    openQuery(btn.dataset.qid);
  });

  document.getElementById("detStatusSelect").addEventListener("change", async (e) => {
    if (!selectedQueryId) return;
    await apiFetch(`/api/admin/queries/${encodeURIComponent(selectedQueryId)}`, {
      method: "PATCH",
      body: JSON.stringify({ status: e.target.value })
    });
    await openQuery(selectedQueryId, false);
  });

  document.getElementById("toggleReadBtn").addEventListener("click", async () => {
    if (!selectedQueryId || !currentDetail) return;
    await apiFetch(`/api/admin/queries/${encodeURIComponent(selectedQueryId)}`, {
      method: "PATCH",
      body: JSON.stringify({ isRead: !currentDetail.query.isRead })
    });
    await openQuery(selectedQueryId, false);
  });

  document.getElementById("toggleArchiveBtn").addEventListener("click", async () => {
    if (!selectedQueryId || !currentDetail) return;
    await apiFetch(`/api/admin/queries/${encodeURIComponent(selectedQueryId)}`, {
      method: "PATCH",
      body: JSON.stringify({ isArchived: !currentDetail.query.isArchived })
    });
    await openQuery(selectedQueryId, false);
  });

  // Reply form
  document.getElementById("replyForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedQueryId) return;
    const msgEl = document.getElementById("replyMessage");
    const btn = document.getElementById("sendReplyBtn");
    const banner = document.getElementById("replyBanner");
    const message = msgEl.value.trim();

    if (message.length < 2) {
      banner.hidden = false;
      banner.className = "alert alert-error";
      banner.textContent = "Please write a reply message before sending.";
      return;
    }

    btn.disabled = true;
    btn.textContent = "Sending email...";
    banner.hidden = true;

    try {
      const { res, data } = await apiFetch(`/api/admin/queries/${encodeURIComponent(selectedQueryId)}/reply`, {
        method: "POST",
        body: JSON.stringify({ message })
      });

      if (!res.ok) {
        banner.hidden = false;
        banner.className = "alert alert-error";
        banner.textContent = data.error || "Failed to send reply.";
        return;
      }

      msgEl.value = "";
      await openQuery(selectedQueryId, false);

      const postBanner = document.getElementById("replyBanner");
      postBanner.hidden = false;
      if (data.delivery?.deliveryStatus === "sent") {
        postBanner.className = "alert alert-success";
        postBanner.textContent = `Email delivered via ${data.delivery.provider} and saved to conversation history.`;
      } else if (data.delivery?.deliveryStatus === "not_configured") {
        postBanner.className = "alert alert-warn";
        postBanner.textContent = `Reply saved in database history, but NO email was sent: ${data.delivery.error}`;
      } else {
        postBanner.className = "alert alert-error";
        postBanner.textContent = `Reply saved in history, but email delivery FAILED: ${data.delivery?.error || "Unknown error"}`;
      }
    } catch (err) {
      banner.hidden = false;
      banner.className = "alert alert-error";
      banner.textContent = err.message || "Error sending reply.";
    } finally {
      btn.disabled = false;
      btn.textContent = "Send Email Reply ↗";
    }
  });

  // Publishing controls
  document.getElementById("prefillPublishBtn").addEventListener("click", () => {
    if (!currentDetail) return;
    const { query: q, replies } = currentDetail;
    document.getElementById("pubQuestion").value = q.subject;
    const latestAdminReply = [...(replies || [])].reverse().find((r) => r.senderType === "admin");
    document.getElementById("pubAnswer").value = latestAdminReply ? latestAdminReply.message : "";
    document.getElementById("pubCategory").value = q.category;
  });

  document.getElementById("previewPublishBtn").addEventListener("click", () => {
    const box = document.getElementById("pubPreviewBox");
    const qText = document.getElementById("pubQuestion").value.trim();
    const aText = document.getElementById("pubAnswer").value.trim();
    const cat = document.getElementById("pubCategory").value;
    const tags = document
      .getElementById("pubTags")
      .value.split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    box.hidden = !box.hidden;
    if (!box.hidden) {
      box.innerHTML = `
        <span class="cat-badge">${esc(cat)}</span>
        <h4>${esc(qText || "(No public question entered)")}</h4>
        <p>${esc(aText || "(No public answer entered)")}</p>
        <p class="mono-text" style="margin-top:10px;">Answered by Purnashish Atroliya ${tags.length ? "· Tags: " + tags.map((t) => "#" + esc(t)).join(" ") : ""}</p>
      `;
    }
  });

  document.getElementById("publishForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!selectedQueryId) return;
    const banner = document.getElementById("publishBanner");
    const btn = document.getElementById("publishSubmitBtn");
    banner.hidden = true;
    btn.disabled = true;

    try {
      const payload = {
        publicQuestion: document.getElementById("pubQuestion").value.trim(),
        publicAnswer: document.getElementById("pubAnswer").value.trim(),
        category: document.getElementById("pubCategory").value,
        tags: document.getElementById("pubTags").value
      };

      const { res, data } = await apiFetch(
        `/api/admin/queries/${encodeURIComponent(selectedQueryId)}/publish`,
        {
          method: "PUT",
          body: JSON.stringify(payload)
        }
      );

      if (!res.ok) {
        banner.hidden = false;
        banner.className = "alert alert-error";
        banner.textContent = data.error || "Failed to publish Q&A.";
        return;
      }

      await openQuery(selectedQueryId, false);
      const postBanner = document.getElementById("publishBanner");
      postBanner.hidden = false;
      postBanner.className = "alert alert-success";
      postBanner.textContent = `Published publicly as ${data.publicQna.qnaId}. Sender identity remains strictly private.`;
    } catch (err) {
      banner.hidden = false;
      banner.className = "alert alert-error";
      banner.textContent = err.message || "Publish failed.";
    } finally {
      btn.disabled = false;
    }
  });

  document.getElementById("unpublishBtn").addEventListener("click", async () => {
    if (!selectedQueryId) return;
    const banner = document.getElementById("publishBanner");
    const { res, data } = await apiFetch(
      `/api/admin/queries/${encodeURIComponent(selectedQueryId)}/unpublish`,
      { method: "POST" }
    );
    if (!res.ok) {
      banner.hidden = false;
      banner.className = "alert alert-error";
      banner.textContent = data.error || "Failed to unpublish.";
      return;
    }
    await openQuery(selectedQueryId, false);
    const postBanner = document.getElementById("publishBanner");
    postBanner.hidden = false;
    postBanner.className = "alert alert-warn";
    postBanner.textContent = "Removed from public Q&A immediately. Private query & replies remain intact.";
  });

  // Filters & Pagination
  let searchTimer = null;
  inboxSearch.addEventListener("input", () => {
    currentPage = 1;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(loadInbox, 220);
  });

  [filterCategory, filterStatus, filterArchived, filterSort].forEach((el) => {
    el.addEventListener("change", () => {
      currentPage = 1;
      loadInbox();
    });
  });

  prevPageBtn.addEventListener("click", () => {
    if (currentPage > 1) {
      currentPage -= 1;
      loadInbox();
    }
  });

  nextPageBtn.addEventListener("click", () => {
    if (currentPage < totalPages) {
      currentPage += 1;
      loadInbox();
    }
  });

  refreshBtn.addEventListener("click", async () => {
    await Promise.all([loadStats(), loadInbox()]);
    if (selectedQueryId) {
      await openQuery(selectedQueryId, false);
    }
  });

  checkSession();
})();
