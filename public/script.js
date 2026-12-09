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
})();
