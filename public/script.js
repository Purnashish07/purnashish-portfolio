(function () {
  const grid = document.getElementById("projectGrid");
  const filters = document.getElementById("filters");
  const menuToggle = document.getElementById("menuToggle");
  const nav = document.getElementById("nav");
  const yearEl = document.getElementById("year");

  if (yearEl) {
    yearEl.textContent = new Date().getFullYear();
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function projectCard(p) {
    const caseStudyUrl = `/project.html?id=${encodeURIComponent(p.id)}`;
    return `<article class="project-card">
      <a class="project-visual-link" href="${caseStudyUrl}" aria-label="Open ${esc(p.name)} case study">
        <div class="project-visual visual-${esc(p.category)}">
          <span class="visual-grid" aria-hidden="true"></span>
          <span class="visual-mark">${esc(p.mark)}</span>
          <span class="visual-type">${esc(p.type)}</span>
          ${p.statusLabel ? `<span class="visual-status">${esc(p.statusLabel)}</span>` : ""}
        </div>
      </a>
      <div class="project-info">
        <div class="project-meta"><span>${esc(p.type)}</span><span>CASE STUDY</span></div>
        <h3><a href="${caseStudyUrl}">${esc(p.name)}</a></h3>
        <p>${esc(p.summary)}</p>
        <div class="tag-row">${(p.stack || []).slice(0, 4).map((t) => `<span>${esc(t)}</span>`).join("")}</div>
        <div class="project-links-bar">
          <a class="card-action card-action-primary" href="${caseStudyUrl}">Case Study ↗</a>
          <a class="card-action" href="${esc(p.repo)}" target="_blank" rel="noreferrer">GitHub ↗</a>
          ${p.demo ? `<a class="card-action" href="${esc(p.demo)}" target="_blank" rel="noreferrer">Live Demo ↗</a>` : ""}
        </div>
      </div>
    </article>`;
  }

  function renderProjects(filter = "all") {
    if (!grid || !window.PORTFOLIO_PROJECTS) return;
    const items = window.PORTFOLIO_PROJECTS.filter((p) => filter === "all" || p.category === filter);
    grid.innerHTML = items.map(projectCard).join("");
  }

  if (filters) {
    filters.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-filter]");
      if (!btn) return;
      filters.querySelectorAll("button").forEach((b) => b.classList.toggle("active", b === btn));
      renderProjects(btn.dataset.filter);
    });
  }

  if (menuToggle && nav) {
    menuToggle.addEventListener("click", () => {
      const isOpen = nav.classList.toggle("open");
      menuToggle.setAttribute("aria-expanded", String(isOpen));
    });
    nav.querySelectorAll("a").forEach((a) =>
      a.addEventListener("click", () => {
        nav.classList.remove("open");
        menuToggle.setAttribute("aria-expanded", "false");
      })
    );
  }

  renderProjects();

  // ---------- Query Submission Form ----------
  const queryForm = document.getElementById("queryForm");
  const querySubmitBtn = document.getElementById("querySubmitBtn");
  const queryStatusBanner = document.getElementById("queryStatusBanner");
  const msgInput = document.getElementById("qMessage");
  const charCounter = document.getElementById("qCharCounter");
  let pendingSubmissionKey = "";

  const fieldMap = {
    fullName: document.getElementById("qFullName"),
    email: document.getElementById("qEmail"),
    category: document.getElementById("qCategory"),
    subject: document.getElementById("qSubject"),
    message: document.getElementById("qMessage")
  };

  if (msgInput && charCounter) {
    const updateCounter = () => {
      charCounter.textContent = `${msgInput.value.length} / 5000`;
    };
    msgInput.addEventListener("input", updateCounter);
    updateCounter();
  }

  function clearFieldErrors() {
    Object.entries(fieldMap).forEach(([name, el]) => {
      if (!el) return;
      el.removeAttribute("aria-invalid");
      const errEl = document.getElementById(`err-${name}`);
      if (errEl) errEl.textContent = "";
    });
  }

  function setFieldErrors(errors) {
    Object.entries(errors).forEach(([name, msg]) => {
      const el = fieldMap[name];
      const errEl = document.getElementById(`err-${name}`);
      if (el) el.setAttribute("aria-invalid", "true");
      if (errEl) errEl.textContent = msg;
    });
  }

  function validateClientQuery(data) {
    const errors = {};
    const emailPattern = /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9-]+(?:\.[a-zA-Z0-9-]+)+$/;
    if (data.fullName.length < 2 || data.fullName.length > 100) {
      errors.fullName = "Please enter your full name (2 to 100 characters).";
    }
    if (!emailPattern.test(data.email) || data.email.length > 180) {
      errors.email = "Please enter a valid email address.";
    }
    if (!data.category) {
      errors.category = "Please choose a category.";
    }
    if (
      data.subject.length < 4 ||
      data.subject.length > 160 ||
      /[\u0000-\u001f\u007f]/.test(data.subject)
    ) {
      errors.subject = "Please enter a subject (4 to 160 characters).";
    }
    if (data.message.length < 15 || data.message.length > 5000) {
      errors.message = "Please provide a detailed message (15 to 5,000 characters).";
    }
    return errors;
  }

  function showBanner(type, html) {
    if (!queryStatusBanner) return;
    queryStatusBanner.hidden = false;
    queryStatusBanner.className = `status-banner ${type === "success" ? "is-success" : "is-error"}`;
    queryStatusBanner.innerHTML = html;
  }

  if (queryForm) {
    queryForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      clearFieldErrors();
      if (queryStatusBanner) queryStatusBanner.hidden = true;

      const payload = {
        fullName: (fieldMap.fullName?.value || "").trim(),
        email: (fieldMap.email?.value || "").trim(),
        category: (fieldMap.category?.value || "").trim(),
        subject: (fieldMap.subject?.value || "").trim(),
        message: (fieldMap.message?.value || "").trim(),
        website: (document.getElementById("hpWebsite")?.value || "").trim()
      };

      const clientErrors = validateClientQuery(payload);
      if (Object.keys(clientErrors).length > 0) {
        setFieldErrors(clientErrors);
        const firstInvalid = Object.keys(clientErrors)[0];
        fieldMap[firstInvalid]?.focus();
        return;
      }

      if (querySubmitBtn) {
        querySubmitBtn.disabled = true;
        querySubmitBtn.querySelector(".btn-label").textContent = "Submitting query...";
      }

      try {
        if (!pendingSubmissionKey) {
          const randomBytes = new Uint8Array(16);
          window.crypto.getRandomValues(randomBytes);
          pendingSubmissionKey = Array.from(randomBytes, (byte) =>
            byte.toString(16).padStart(2, "0")
          ).join("");
        }

        const res = await fetch("/api/queries", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "Idempotency-Key": pendingSubmissionKey
          },
          body: JSON.stringify(payload)
        });
        const body = await res.json().catch(() => ({}));

        if (!res.ok) {
          if (res.status === 400 || res.status === 409) {
            pendingSubmissionKey = "";
          }
          if (body.fields) {
            setFieldErrors(body.fields);
          }
          showBanner(
            "error",
            `<strong>Submission failed:</strong> ${esc(body.error || "Unable to save your query right now. Please try again.")}`
          );
          return;
        }

        pendingSubmissionKey = "";
        queryForm.reset();
        if (charCounter) charCounter.textContent = "0 / 5000";
        showBanner(
          "success",
          `<strong>Query submitted privately.</strong><br/>Your tracking ID is <code>${esc(body.queryId)}</code>. Your message is stored securely and remains private unless you receive a response or an anonymized version is approved for public Q&amp;A.`
        );
      } catch (err) {
        showBanner(
          "error",
          `<strong>Network error:</strong> Could not reach the backend server. Please verify the server is running and try again.`
        );
      } finally {
        if (querySubmitBtn) {
          querySubmitBtn.disabled = false;
          querySubmitBtn.querySelector(".btn-label").textContent = "Submit Private Query ↗";
        }
      }
    });
  }

  // ---------- Public Q&A: ASK. LEARN. BUILD. ----------
  const qnaListEl = document.getElementById("qnaList");
  const qnaSearchEl = document.getElementById("qnaSearch");
  const qnaCategoryEl = document.getElementById("qnaCategoryFilter");

  function formatDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" });
  }

  function renderQnaItems(items) {
    if (!qnaListEl) return;
    if (!items || items.length === 0) {
      qnaListEl.innerHTML = `<div class="qna-empty">
        <strong>No public Q&amp;A entries published yet.</strong>
        Approved questions and answers from technical discussions will appear here once reviewed and published.
        In the meantime, feel free to <a href="#query" class="text-link">submit a question above ↗</a>.
      </div>`;
      return;
    }

    qnaListEl.innerHTML = items
      .map((item, idx) => {
        const panelId = `qna-panel-${esc(item.qnaId)}`;
        const tagsHtml = (item.tags || []).map((t) => `<span>#${esc(t)}</span>`).join("");
        const openByDefault = idx === 0;
        return `<article class="qna-card" data-open="${openByDefault}">
          <button type="button" class="qna-trigger" aria-expanded="${openByDefault}" aria-controls="${panelId}">
            <div>
              <div class="qna-meta-top">
                <span class="qna-cat-badge">${esc(item.category)}</span>
                <span class="qna-date">${esc(formatDate(item.publishedAt))}</span>
              </div>
              <h3 class="qna-question">${esc(item.publicQuestion)}</h3>
            </div>
            <span class="qna-toggle-icon" aria-hidden="true">+</span>
          </button>
          <div id="${panelId}" class="qna-answer-panel" ${openByDefault ? "" : "hidden"}>
            <p class="qna-answer-label">ANSWERED BY PURNASHISH ATROLIYA</p>
            <p class="qna-answer-body">${esc(item.publicAnswer)}</p>
            <div class="qna-footer">
              <span class="qna-author">Q&amp;A ID · ${esc(item.qnaId)}</span>
              ${tagsHtml ? `<div class="qna-tags">${tagsHtml}</div>` : ""}
            </div>
          </div>
        </article>`;
      })
      .join("");
  }

  async function loadPublicQna() {
    if (!qnaListEl) return;
    const q = encodeURIComponent((qnaSearchEl?.value || "").trim());
    const cat = encodeURIComponent(qnaCategoryEl?.value || "all");
    try {
      const res = await fetch(`/api/qna?q=${q}&category=${cat}`);
      if (!res.ok) throw new Error("Failed to load Q&A");
      const data = await res.json();
      renderQnaItems(data.items || []);
    } catch {
      qnaListEl.innerHTML = `<div class="qna-empty">Unable to load public Q&amp;A right now. Please refresh or try again later.</div>`;
    }
  }

  if (qnaListEl) {
    qnaListEl.addEventListener("click", (e) => {
      const trigger = e.target.closest(".qna-trigger");
      if (!trigger) return;
      const card = trigger.closest(".qna-card");
      const panelId = trigger.getAttribute("aria-controls");
      const panel = panelId ? document.getElementById(panelId) : null;
      if (!card || !panel) return;
      const isOpen = card.getAttribute("data-open") === "true";
      card.setAttribute("data-open", String(!isOpen));
      trigger.setAttribute("aria-expanded", String(!isOpen));
      panel.hidden = isOpen;
    });

    let searchTimer = null;
    qnaSearchEl?.addEventListener("input", () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(loadPublicQna, 240);
    });
    qnaCategoryEl?.addEventListener("change", loadPublicQna);

    loadPublicQna();
  }
})();
