const I18N = {
  en: {
    siteTitle: "man+tldr — Command Manual",
    skipLink: "Skip to main content",
    langLabel: "Interface language",
    themeToggleAria: "Toggle light or dark theme",
    switchToDark: "Switch to dark theme",
    switchToLight: "Switch to light theme",
    heroTitle: "Command Manual",
    heroSubtitleHTML:
      "Practical <strong>tldr</strong> examples, syntax, and full <strong>man page</strong> documentation in one place.",
    searchLabel: "Search command",
    searchPlaceholder: "Search a command (e.g. ls, grep, getent, open, tar, curl)...",
    suggestionsAria: "Command suggestions",
    popularAria: "Popular commands",
    popularLabel: "Popular:",
    secTldrTitle: "TLDR — Quick Examples",
    secSynopsisTitle: "Synopsis (Syntax)",
    secManTitle: "Full Description (Man Page)",
    platformAria: "Platform",
    manSectionAria: "Manual section",
    footerHTML:
      "Combined database: <strong>tldr-pages</strong> + <strong>Linux man-pages 6.19</strong>. Static web app optimized for GitHub Pages.",
    loadingStats: "Loading index...",
    statsError: "Failed to load index",
    commandsCount: (n) => `${n.toLocaleString("en-US")} commands`,
    suggestionsFound: (c, q) => `${c} suggestions found for ${q}`,
    suggestionsNone: (q) => `No commands found for ${q}`,
    copy: "Copy",
    copied: "Copied!",
    copyError: "Error",
    noTldr: "This command has no tldr-pages entry. See the Synopsis and Man Page sections below.",
    officialDocs: "Official documentation: ",
    noSyntax: "Syntax not available.",
    noMan:
      "This command is not part of the Linux man-pages 6.19 package (which covers syscalls, C library functions, and core utilities). Use the tldr examples above or the official documentation link.",
    noSynopsis: "This manual page has no SYNOPSIS section.",
    noExtraSections: "No additional sections available.",
    cmdNotFound: "Command not found in the database.",
    cmdLoadError: "Failed to load command data.",
    offlineDownload: "Save offline",
    offlineDownloading: (d, n) => `Offline (${d}/${n})`,
    offlineReady: "Offline ready",
  },
  "pt-BR": {
    siteTitle: "man+tldr — Manual de Comandos",
    skipLink: "Ir para o conteúdo principal",
    langLabel: "Idioma da interface",
    themeToggleAria: "Alternar tema claro ou escuro",
    switchToDark: "Mudar para tema escuro",
    switchToLight: "Mudar para tema claro",
    heroTitle: "Manual de Comandos",
    heroSubtitleHTML:
      "Exemplos práticos do <strong>tldr</strong>, sintaxe e documentação completa das <strong>man pages</strong> em um só lugar.",
    searchLabel: "Pesquisar comando",
    searchPlaceholder: "Buscar comando (ex: ls, grep, getent, open, tar, curl)...",
    suggestionsAria: "Sugestões de comandos",
    popularAria: "Comandos populares",
    popularLabel: "Populares:",
    secTldrTitle: "TLDR — Exemplos Rápidos",
    secSynopsisTitle: "Synopsis (Syntax)",
    secManTitle: "Descrição Completa (Man Page)",
    platformAria: "Plataforma",
    manSectionAria: "Seção do manual",
    footerHTML:
      "Base combinada: <strong>tldr-pages</strong> + <strong>Linux man-pages 6.19</strong>. Projeto estático otimizado para GitHub Pages.",
    loadingStats: "Carregando base...",
    statsError: "Erro ao carregar base",
    commandsCount: (n) => `${n.toLocaleString("pt-BR")} comandos`,
    suggestionsFound: (c, q) => `${c} sugestões encontradas para ${q}`,
    suggestionsNone: (q) => `Nenhum comando encontrado para ${q}`,
    copy: "Copiar",
    copied: "Copiado!",
    copyError: "Erro",
    noTldr: "Este comando não possui exemplos no tldr-pages. Consulte a Synopsis e a Man Page abaixo.",
    officialDocs: "Documentação oficial: ",
    noSyntax: "Sintaxe não disponível.",
    noMan:
      "Este comando não faz parte do pacote Linux man-pages 6.19 (que cobre syscalls, bibliotecas C e utilitários do núcleo). Use os exemplos do tldr acima ou o link de documentação oficial.",
    noSynopsis: "Esta página de manual não possui seção SYNOPSIS.",
    noExtraSections: "Sem seções adicionais disponíveis.",
    cmdNotFound: "Comando não encontrado na base de dados.",
    cmdLoadError: "Erro ao carregar dados do comando.",
    offlineDownload: "Baixar offline",
    offlineDownloading: (d, n) => `Offline (${d}/${n})`,
    offlineReady: "Offline pronto",
  },
};

function getInitialLang() {
  try {
    const saved = localStorage.getItem("ui-lang");
    if (saved === "pt-BR" || saved === "en") return saved;
  } catch {}
  return "en";
}

const state = {
  lang: getInitialLang(),
  totalEntries: null,
  index: [], // [slug, shard, summary, platformsCsv, manSectionsCsv]
  indexMap: new Map(),
  chunkCache: new Map(),
  activeSuggestion: -1,
  currentSuggestions: [],
  currentSlug: null,
  currentData: null,
  selectedPlatform: null,
  selectedManIdx: 0,
};

const els = {
  hero: document.getElementById("hero-section"),
  heroSubtitle: document.getElementById("hero-subtitle"),
  footerText: document.getElementById("footer-text"),
  stats: document.getElementById("dataset-stats"),
  offlineBtn: document.getElementById("offline-btn"),
  langSelect: document.getElementById("lang-select"),
  searchInput: document.getElementById("cmd-search"),
  suggestions: document.getElementById("search-suggestions"),
  quickPicks: document.getElementById("quick-picks"),
  liveStatus: document.getElementById("live-status"),
  commandView: document.getElementById("command-view"),
  cmdTitle: document.getElementById("cmd-title"),
  cmdBadges: document.getElementById("cmd-badges"),
  cmdSummary: document.getElementById("cmd-summary"),
  tldrPlatforms: document.getElementById("tldr-platforms"),
  tldrContent: document.getElementById("tldr-content"),
  manSectionsTabs: document.getElementById("man-sections-tabs"),
  synopsisContent: document.getElementById("synopsis-content"),
  manContent: document.getElementById("man-content"),
  themeToggle: document.getElementById("theme-toggle"),
};

function t(key, ...args) {
  const dict = I18N[state.lang] || I18N.en;
  const val = dict[key] ?? I18N.en[key];
  return typeof val === "function" ? val(...args) : val;
}

function applyLanguage(lang) {
  state.lang = lang === "pt-BR" ? "pt-BR" : "en";
  document.documentElement.lang = state.lang;
  if (els.langSelect) els.langSelect.value = state.lang;

  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.dataset.i18n;
    el.textContent = t(key);
  });
  document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder);
  });
  document.querySelectorAll("[data-i18n-aria]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAria));
  });

  if (els.heroSubtitle) els.heroSubtitle.innerHTML = t("heroSubtitleHTML");
  if (els.footerText) els.footerText.innerHTML = t("footerHTML");

  if (state.totalEntries !== null) {
    els.stats.textContent = t("commandsCount", state.totalEntries);
  } else {
    els.stats.textContent = t("loadingStats");
  }

  updateOfflineButtonText();

  if (state.currentData) {
    document.title = `${state.currentData.name} — man+tldr`;
    renderTldrSection(state.currentData.tldr);
    renderManAndSynopsis(state.currentData);
  } else {
    document.title = t("siteTitle");
  }
}

els.langSelect?.addEventListener("change", () => {
  const chosen = els.langSelect.value;
  try {
    localStorage.setItem("ui-lang", chosen);
  } catch {}
  applyLanguage(chosen);
});

// --- Theme Toggle (follows dark-mode-toggle guidance) ---
function getSystemDark() {
  return window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function getRenderedDark() {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta?.content === "dark") return true;
  if (meta?.content === "light") return false;
  return getSystemDark();
}

function applyThemeMeta(value) {
  const meta = document.querySelector('meta[name="color-scheme"]');
  if (meta) meta.content = value;
}

els.themeToggle?.addEventListener("click", () => {
  const target = getRenderedDark() ? "light" : "dark";
  const systemPref = getSystemDark() ? "dark" : "light";
  try {
    if (target === systemPref) {
      localStorage.removeItem("color-scheme");
      applyThemeMeta("light dark");
    } else {
      localStorage.setItem("color-scheme", target);
      applyThemeMeta(target);
    }
  } catch {
    applyThemeMeta(target === systemPref ? "light dark" : target);
  }
});

window.addEventListener("storage", (e) => {
  if (e.key === "color-scheme") {
    applyThemeMeta(e.newValue === "light" || e.newValue === "dark" ? e.newValue : "light dark");
  }
  if (e.key === "ui-lang") {
    applyLanguage(e.newValue === "pt-BR" ? "pt-BR" : "en");
  }
});

// --- Data Loading ---
async function init() {
  applyLanguage(state.lang);
  try {
    const [indexRes, statsRes] = await Promise.all([
      fetch("data/index.json"),
      fetch("data/stats.json"),
    ]);
    state.index = await indexRes.json();
    for (const item of state.index) {
      state.indexMap.set(item[0].toLowerCase(), item);
    }

    if (statsRes.ok) {
      const stats = await statsRes.json();
      state.totalEntries = stats.totalEntries;
      els.stats.textContent = t("commandsCount", stats.totalEntries);
    }
  } catch (err) {
    els.stats.textContent = t("statsError");
    console.error("Failed to load index:", err);
  }

  handleRoute();
  setupServiceWorker();
}

// --- PWA & Offline Caching ---
function updateOfflineButtonText() {
  if (!els.offlineBtn || els.offlineBtn.hidden) return;
  try {
    if (localStorage.getItem("offline-ready") === "1") {
      els.offlineBtn.textContent = t("offlineReady");
      els.offlineBtn.classList.add("is-ready");
      return;
    }
  } catch {}
  els.offlineBtn.textContent = t("offlineDownload");
  els.offlineBtn.classList.remove("is-ready");
}

function setupServiceWorker() {
  if (!("serviceWorker" in navigator)) return;

  navigator.serviceWorker
    .register("./sw.js")
    .then(() => {
      if (els.offlineBtn) {
        els.offlineBtn.hidden = false;
        updateOfflineButtonText();
      }
    })
    .catch((err) => {
      console.warn("Service worker registration failed:", err);
    });

  navigator.serviceWorker.addEventListener("message", (event) => {
    const msg = event.data;
    if (!msg || !els.offlineBtn) return;
    if (msg.type === "OFFLINE_PROGRESS") {
      els.offlineBtn.disabled = true;
      els.offlineBtn.textContent = t("offlineDownloading", msg.done, msg.total);
    } else if (msg.type === "OFFLINE_READY") {
      els.offlineBtn.disabled = false;
      try {
        localStorage.setItem("offline-ready", "1");
      } catch {}
      updateOfflineButtonText();
    }
  });
}

els.offlineBtn?.addEventListener("click", async () => {
  const reg = await navigator.serviceWorker.ready;
  const worker = reg.active || navigator.serviceWorker.controller;
  if (!worker) return;
  els.offlineBtn.disabled = true;
  els.offlineBtn.textContent = t("offlineDownloading", 0, 64);
  worker.postMessage({ type: "CACHE_ALL_CHUNKS", shards: 64 });
});

async function fetchCommandData(slug) {
  const entry = state.indexMap.get(slug.toLowerCase());
  if (!entry) return null;

  const [canonicalSlug, shardId] = entry;
  if (!state.chunkCache.has(shardId)) {
    const res = await fetch(`data/chunks/${shardId}.json`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const chunk = await res.json();
    state.chunkCache.set(shardId, chunk);
  }
  return state.chunkCache.get(shardId)[canonicalSlug] ?? null;
}

// --- Search & Suggestions ---
function searchCommands(query, limit = 12) {
  const q = query.trim().toLowerCase();
  if (!q) return [];

  const exact = [];
  const prefix = [];
  const contains = [];
  const summaryMatch = [];

  for (const item of state.index) {
    const [slug, , summary] = item;
    const lower = slug.toLowerCase();
    if (lower === q) {
      exact.push(item);
    } else if (lower.startsWith(q)) {
      prefix.push(item);
    } else if (lower.includes(q)) {
      contains.push(item);
    } else if (summary.toLowerCase().includes(q)) {
      summaryMatch.push(item);
    }
  }

  const sortFn = (a, b) => {
    const aHasTldr = a[3] ? 0 : 1;
    const bHasTldr = b[3] ? 0 : 1;
    if (aHasTldr !== bHasTldr) return aHasTldr - bHasTldr;
    return a[0].length - b[0].length || a[0].localeCompare(b[0]);
  };

  prefix.sort(sortFn);
  contains.sort(sortFn);

  return [...exact, ...prefix, ...contains, ...summaryMatch].slice(0, limit);
}

let announceTimer = null;
function announceCount(count, query) {
  clearTimeout(announceTimer);
  announceTimer = setTimeout(() => {
    els.liveStatus.textContent = count
      ? t("suggestionsFound", count, query)
      : t("suggestionsNone", query);
  }, 250);
}

function renderSuggestions(items) {
  state.currentSuggestions = items;
  state.activeSuggestion = -1;
  els.searchInput.setAttribute("aria-activedescendant", "");

  if (!items.length) {
    els.suggestions.hidden = true;
    els.suggestions.innerHTML = "";
    els.searchInput.setAttribute("aria-expanded", "false");
    return;
  }

  const frag = document.createDocumentFragment();
  items.forEach((item, idx) => {
    const [slug, , summary, platformsCsv, manCsv] = item;
    const li = document.createElement("li");
    li.id = `sugg-${idx}`;
    li.className = "suggestion-item";
    li.setAttribute("role", "option");
    li.setAttribute("aria-selected", "false");
    li.dataset.slug = slug;

    const main = document.createElement("div");
    main.className = "suggestion-main";

    const nameSpan = document.createElement("span");
    nameSpan.className = "suggestion-name";
    nameSpan.textContent = slug;

    const sumSpan = document.createElement("span");
    sumSpan.className = "suggestion-summary";
    sumSpan.textContent = summary;

    main.append(nameSpan, sumSpan);

    const tags = document.createElement("div");
    tags.className = "suggestion-tags";
    if (platformsCsv) {
      const tTag = document.createElement("span");
      tTag.className = "mini-tag tldr";
      tTag.textContent = "tldr";
      tags.append(tTag);
    }
    if (manCsv) {
      const mTag = document.createElement("span");
      mTag.className = "mini-tag man";
      mTag.textContent = `man(${manCsv.split(",")[0]})`;
      tags.append(mTag);
    }

    li.append(main, tags);
    li.addEventListener("mousedown", (e) => {
      e.preventDefault();
      navigateToCommand(slug);
    });
    frag.append(li);
  });

  els.suggestions.innerHTML = "";
  els.suggestions.append(frag);
  els.suggestions.hidden = false;
  els.searchInput.setAttribute("aria-expanded", "true");
}

function setActiveSuggestion(idx) {
  const items = els.suggestions.querySelectorAll(".suggestion-item");
  if (!items.length) return;

  if (state.activeSuggestion >= 0 && items[state.activeSuggestion]) {
    items[state.activeSuggestion].setAttribute("aria-selected", "false");
  }

  state.activeSuggestion = idx;
  if (idx >= 0 && items[idx]) {
    items[idx].setAttribute("aria-selected", "true");
    items[idx].scrollIntoView({ block: "nearest" });
    els.searchInput.setAttribute("aria-activedescendant", items[idx].id);
  } else {
    els.searchInput.setAttribute("aria-activedescendant", "");
  }
}

function closeSuggestions() {
  els.suggestions.hidden = true;
  els.searchInput.setAttribute("aria-expanded", "false");
  els.searchInput.setAttribute("aria-activedescendant", "");
  state.activeSuggestion = -1;
}

els.searchInput.addEventListener("input", () => {
  const q = els.searchInput.value;
  if (!q.trim()) {
    closeSuggestions();
    return;
  }
  const results = searchCommands(q);
  renderSuggestions(results);
  announceCount(results.length, q);
});

els.searchInput.addEventListener("focus", () => {
  const q = els.searchInput.value;
  if (q.trim() && els.suggestions.children.length > 0) {
    els.suggestions.hidden = false;
    els.searchInput.setAttribute("aria-expanded", "true");
  }
});

els.searchInput.addEventListener("blur", () => {
  setTimeout(closeSuggestions, 120);
});

els.searchInput.addEventListener("keydown", (e) => {
  const count = state.currentSuggestions.length;
  if (e.key === "ArrowDown" && count) {
    e.preventDefault();
    const next = state.activeSuggestion + 1 >= count ? 0 : state.activeSuggestion + 1;
    setActiveSuggestion(next);
  } else if (e.key === "ArrowUp" && count) {
    e.preventDefault();
    const prev = state.activeSuggestion - 1 < 0 ? count - 1 : state.activeSuggestion - 1;
    setActiveSuggestion(prev);
  } else if (e.key === "Enter") {
    e.preventDefault();
    if (state.activeSuggestion >= 0 && state.currentSuggestions[state.activeSuggestion]) {
      navigateToCommand(state.currentSuggestions[state.activeSuggestion][0]);
    } else if (state.currentSuggestions.length > 0) {
      navigateToCommand(state.currentSuggestions[0][0]);
    }
  } else if (e.key === "Escape") {
    closeSuggestions();
  }
});

document.addEventListener("keydown", (e) => {
  if (
    e.key === "/" &&
    document.activeElement !== els.searchInput &&
    !e.ctrlKey &&
    !e.metaKey &&
    !e.altKey
  ) {
    e.preventDefault();
    els.searchInput.focus();
    els.searchInput.select();
  }
});

els.quickPicks.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-cmd]");
  if (btn) {
    navigateToCommand(btn.dataset.cmd);
  }
});

// --- Routing ---
function navigateToCommand(slug) {
  closeSuggestions();
  window.location.hash = `#/cmd/${encodeURIComponent(slug)}`;
}

window.addEventListener("hashchange", handleRoute);

async function handleRoute() {
  const hash = window.location.hash;
  if (!hash || hash === "#/" || !hash.startsWith("#/cmd/")) {
    showHome();
    return;
  }

  const slug = decodeURIComponent(hash.slice("#/cmd/".length));
  await loadAndRenderCommand(slug);
}

function showHome() {
  state.currentSlug = null;
  state.currentData = null;
  els.searchInput.value = "";
  closeSuggestions();
  els.hero.classList.remove("is-compact");
  els.commandView.hidden = true;
  els.tldrContent.innerHTML = "";
  els.synopsisContent.innerHTML = "";
  els.manContent.innerHTML = "";
  document.title = t("siteTitle");
}

// --- Rendering ---
function createCopyButton(textToCopy) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "copy-btn";
  btn.textContent = t("copy");
  btn.addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(textToCopy);
      btn.textContent = t("copied");
      setTimeout(() => {
        btn.textContent = t("copy");
      }, 1400);
    } catch {
      btn.textContent = t("copyError");
    }
  });
  return btn;
}

function renderTldrCode(cmdStr) {
  const code = document.createElement("code");
  const parts = cmdStr.split(/(\{\{[^}]+\}\})/g);
  for (const part of parts) {
    if (part.startsWith("{{") && part.endsWith("}}")) {
      const span = document.createElement("span");
      span.className = "tldr-arg";
      span.textContent = part.slice(2, -2);
      code.append(span);
    } else if (part) {
      code.append(document.createTextNode(part));
    }
  }
  return code;
}

function renderTldrSection(tldrObj) {
  els.tldrPlatforms.innerHTML = "";
  els.tldrContent.innerHTML = "";

  if (!tldrObj) {
    const p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = t("noTldr");
    els.tldrContent.append(p);
    return;
  }

  const platforms = Object.keys(tldrObj);
  if (!state.selectedPlatform || !tldrObj[state.selectedPlatform]) {
    state.selectedPlatform = platforms[0];
  }

  if (platforms.length > 1) {
    platforms.forEach((plat) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab-btn";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(plat === state.selectedPlatform));
      btn.textContent = plat;
      btn.addEventListener("click", () => {
        state.selectedPlatform = plat;
        renderTldrSection(tldrObj);
      });
      els.tldrPlatforms.append(btn);
    });
  }

  const platData = tldrObj[state.selectedPlatform];
  const ul = document.createElement("ul");
  ul.className = "tldr-list";

  platData.examples.forEach((ex) => {
    const li = document.createElement("li");

    if (ex.desc) {
      const p = document.createElement("p");
      p.className = "tldr-item-desc";
      p.textContent = ex.desc;
      li.append(p);
    }

    const row = document.createElement("div");
    row.className = "code-row";
    row.append(renderTldrCode(ex.cmd));
    row.append(createCopyButton(ex.cmd.replace(/\{\{|\}\}/g, "")));
    li.append(row);

    ul.append(li);
  });

  els.tldrContent.append(ul);

  if (platData.moreInfo) {
    const more = document.createElement("p");
    more.className = "tldr-more";
    more.append(document.createTextNode(t("officialDocs")));
    const a = document.createElement("a");
    a.href = platData.moreInfo;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = platData.moreInfo;
    more.append(a);
    els.tldrContent.append(more);
  }
}

function linkifyManRefs(text) {
  const frag = document.createDocumentFragment();
  const re = /\b([a-zA-Z0-9._-]+)\(([0-9][a-z]*)\)/g;
  let lastIndex = 0;
  let m;

  while ((m = re.exec(text)) !== null) {
    if (m.index > lastIndex) {
      frag.append(document.createTextNode(text.slice(lastIndex, m.index)));
    }
    const targetName = m[1];
    const fullRef = m[0];
    if (state.indexMap.has(targetName.toLowerCase())) {
      const a = document.createElement("a");
      a.className = "man-ref-link";
      a.href = `#/cmd/${encodeURIComponent(state.indexMap.get(targetName.toLowerCase())[0])}`;
      a.textContent = fullRef;
      frag.append(a);
    } else {
      frag.append(document.createTextNode(fullRef));
    }
    lastIndex = re.lastIndex;
  }

  if (lastIndex < text.length) {
    frag.append(document.createTextNode(text.slice(lastIndex)));
  }
  return frag;
}

function renderManAndSynopsis(data) {
  els.manSectionsTabs.innerHTML = "";
  els.synopsisContent.innerHTML = "";
  els.manContent.innerHTML = "";

  const manList = data.man;

  if (!manList || !manList.length) {
    const tldr = data.tldr;
    if (tldr) {
      const plat = state.selectedPlatform || Object.keys(tldr)[0];
      const examples = tldr[plat]?.examples || [];
      if (examples.length) {
        const pre = document.createElement("pre");
        pre.className = "synopsis-pre";
        pre.textContent = examples.map((e) => e.cmd).join("\n");
        els.synopsisContent.append(pre);
      } else {
        const p = document.createElement("p");
        p.className = "empty-note";
        p.textContent = t("noSyntax");
        els.synopsisContent.append(p);
      }
    }

    const pMan = document.createElement("p");
    pMan.className = "empty-note";
    pMan.textContent = t("noMan");
    els.manContent.append(pMan);
    return;
  }

  if (state.selectedManIdx >= manList.length) {
    state.selectedManIdx = 0;
  }

  if (manList.length > 1) {
    manList.forEach((entry, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "tab-btn";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-selected", String(idx === state.selectedManIdx));
      btn.textContent = entry.title;
      btn.addEventListener("click", () => {
        state.selectedManIdx = idx;
        renderManAndSynopsis(data);
      });
      els.manSectionsTabs.append(btn);
    });
  }

  const activeMan = manList[state.selectedManIdx];

  if (activeMan.synopsis) {
    const pre = document.createElement("pre");
    pre.className = "synopsis-pre";
    pre.textContent = activeMan.synopsis;
    els.synopsisContent.append(pre);
  } else {
    const p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = t("noSynopsis");
    els.synopsisContent.append(p);
  }

  if (activeMan.sections && activeMan.sections.length) {
    activeMan.sections.forEach((sec) => {
      const block = document.createElement("section");
      block.className = "man-subsection";

      const h4 = document.createElement("h4");
      h4.className = "man-subsection-title";
      h4.textContent = sec.title;

      const body = document.createElement("pre");
      body.className = "man-text";
      if (sec.title === "SEE ALSO" || sec.title === "DESCRIPTION") {
        body.append(linkifyManRefs(sec.body));
      } else {
        body.textContent = sec.body;
      }

      block.append(h4, body);
      els.manContent.append(block);
    });
  } else {
    const p = document.createElement("p");
    p.className = "empty-note";
    p.textContent = t("noExtraSections");
    els.manContent.append(p);
  }
}

async function loadAndRenderCommand(slug) {
  if (!state.index.length) return;

  els.hero.classList.add("is-compact");
  els.commandView.hidden = false;
  els.searchInput.value = slug;

  try {
    const data = await fetchCommandData(slug);
    if (!data) {
      els.cmdTitle.textContent = slug;
      els.cmdBadges.innerHTML = "";
      els.cmdSummary.textContent = t("cmdNotFound");
      els.tldrContent.innerHTML = "";
      els.synopsisContent.innerHTML = "";
      els.manContent.innerHTML = "";
      return;
    }

    state.currentSlug = data.name;
    state.currentData = data;
    state.selectedPlatform = null;
    state.selectedManIdx = 0;

    document.title = `${data.name} — man+tldr`;
    els.cmdTitle.textContent = data.name;

    els.cmdBadges.innerHTML = "";
    if (data.tldr) {
      const b = document.createElement("span");
      b.className = "source-badge tldr";
      b.textContent = `tldr (${Object.keys(data.tldr).length})`;
      els.cmdBadges.append(b);
    }
    if (data.man) {
      data.man.forEach((m) => {
        const b = document.createElement("span");
        b.className = "source-badge man";
        b.textContent = m.title;
        els.cmdBadges.append(b);
      });
    }

    const entryMeta = state.indexMap.get(data.name.toLowerCase());
    let summary = "";
    if (data.tldr) {
      const firstPlat = Object.keys(data.tldr)[0];
      summary = data.tldr[firstPlat]?.summary || "";
    }
    if (!summary && data.man?.length) {
      summary = data.man[0].summary || data.man[0].nameLine || "";
    }
    if (!summary && entryMeta) {
      summary = entryMeta[2];
    }
    els.cmdSummary.textContent = summary;

    renderTldrSection(data.tldr);
    renderManAndSynopsis(data);
    window.scrollTo({ top: 0, behavior: "instant" });
  } catch (err) {
    console.error("Failed to render command:", err);
    els.cmdSummary.textContent = t("cmdLoadError");
  }
}

init();
