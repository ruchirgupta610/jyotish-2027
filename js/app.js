(function () {
  const ENABLE_RIPPLE_EFFECT = false;

  const ICONS = {
    sun: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`,
    moon: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>`,
    chevronLeft: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M15 18l-6-6 6-6"/></svg>`,
    chevronRight: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 18l6-6-6-6"/></svg>`,
    chevronDown: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`,
    chevronUp: `<svg class="ui-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="m18 15-6-6-6 6"/></svg>`,
    retro: `<svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/></svg>`,
    direct: `<svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12a9 9 0 1 1-9-9c2.52 0 4.93 1 6.74 2.74L21 8"/><path d="M21 3v5h-5"/></svg>`,
    combust: `<svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="m12 3-1.912 5.813a2 2 0 0 1-1.275 1.275L3 12l5.813 1.912a2 2 0 0 1 1.275 1.275L12 21l1.912-5.813a2 2 0 0 1 1.275-1.275L21 12l-5.813-1.912a2 2 0 0 1-1.275-1.275L12 3Z"/></svg>`,
    eclipse: `<svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 3a7 7 0 0 0 0 18 7 7 0 0 1 0-18Z" fill="currentColor" stroke="none"/></svg>`,
    arrowUp: `<svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg>`,
    arrowDown: `<svg class="ui-icon ui-icon-sm" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M19 12l-7 7-7-7"/></svg>`,
    dot: (color) => `<svg class="planet-dot-svg" viewBox="0 0 10 10" aria-hidden="true"><circle cx="5" cy="5" r="4.5" fill="${color}"/></svg>`
  };

  function easeInOutCubic(t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  }

  class JyotishEngine {
    constructor() {
      this.lang = this.resolveInitialLanguage();
      this.data = window.JYOTISH_DATA[this.lang] || window.JYOTISH_DATA.en;
      this.selectedLagna = this.resolveInitialLagna();
      this.filterPlanet = "all";
      this.filterMonth = this.resolveInitialMonth();
      const savedTimelineTop = this.getStorage("jyotish-timeline-top");
      this.timelineOnTop = savedTimelineTop === null ? true : savedTimelineTop === "true";
      this.tableExpanded = this.getStorage("jyotish-table-expanded") === "true";
      this.planetPositions = {};
      this.activeAnimations = {};
      this.pendingStyleTimers = {};
      this.currentState = JSON.parse(JSON.stringify(this.data.BASELINE_EPHEMERIS));

      this.initDOMElements();
      this.initTheme();
      this.applyTableState();
      this.applyStaticTranslations();
      this.renderHouseRashiLabels();
      this.renderEventsFeed();
      this.bindEvents();

      // Dynamically resolve initial active event based on runtime timestamp
      const initialIndex = this.resolveCurrentEventIndex();
      this.jumpToEvent(initialIndex);
    }

    resolveInitialMonth() {
      const now = new Date();
      const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
      if (ym >= "2026-11" && ym <= "2027-12") return ym;
      return "all";
    }

    getStorage(key) {
      try {
        return window.localStorage.getItem(key);
      } catch (_) {
        return null;
      }
    }

    setStorage(key, value) {
      try {
        window.localStorage.setItem(key, value);
      } catch (_) {
        // Ignore storage errors in restricted environments
      }
    }

    resolveInitialLagna() {
      const saved = parseInt(this.getStorage("jyotish-lagna"), 10);
      if (Number.isInteger(saved) && saved >= 1 && saved <= 12) return saved;
      return 1;
    }

    resolveInitialLanguage() {
      const params = new URLSearchParams(window.location.search);
      const urlLang = params.get("lang");
      if (urlLang === "hi" || urlLang === "en") return urlLang;
      const saved = this.getStorage("jyotish-lang");
      if (saved === "hi" || saved === "en") return saved;
      return "en";
    }

    initTheme() {
      const savedTheme = this.getStorage("jyotish-theme");
      const prefersLight = window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
      const initialTheme = (savedTheme === "light" || savedTheme === "dark")
        ? savedTheme
        : (prefersLight ? "light" : "dark");
      this.setTheme(initialTheme, false);
    }

    setTheme(theme, persist = true) {
      this.theme = theme;
      document.documentElement.setAttribute("data-theme", theme);
      if (persist) {
        this.setStorage("jyotish-theme", theme);
      }
      if (this.dom.themeToggleBtn) {
        const isLight = theme === "light";
        this.dom.themeToggleBtn.innerHTML = isLight ? ICONS.moon : ICONS.sun;
        this.dom.themeToggleBtn.setAttribute(
          "aria-label",
          isLight ? "Switch to dark theme" : "Switch to light theme"
        );
        this.dom.themeToggleBtn.setAttribute(
          "title",
          isLight ? "Switch to dark theme" : "Switch to light theme"
        );
      }
    }

    setLanguage(lang) {
      if (!window.JYOTISH_DATA[lang] || lang === this.lang) return;
      this.lang = lang;
      this.data = window.JYOTISH_DATA[lang];
      this.setStorage("jyotish-lang", lang);

      this.applyStaticTranslations();
      this.renderHouseRashiLabels();
      this.renderEventsFeed();
      this.renderKundliChart(false);
      this.renderPlanetaryTable();
      this.highlightActiveEventCard();
      this.renderSpotlightEventCard();
      this.updateActiveEventDisplay();
    }

    applyStaticTranslations() {
      const { UI_TEXT, RASHI_NAMES } = this.data;
      document.documentElement.lang = this.lang;
      document.title = UI_TEXT.pageTitle;

      document.querySelectorAll(".lang-btn").forEach((btn) => {
        const isActive = btn.dataset.lang === this.lang;
        btn.classList.toggle("active", isActive);
        btn.setAttribute("aria-pressed", String(isActive));
      });

      const setText = (id, text) => {
        const el = document.getElementById(id);
        if (el) el.textContent = text;
      };

      setText("brandTitleText", UI_TEXT.brandTitle);
      setText("lastEventLabel", UI_TEXT.lastEventLabel);
      if (this.dom.btnPrev) {
        this.dom.btnPrev.innerHTML = `${ICONS.chevronLeft}<span>${UI_TEXT.btnPrev}</span>`;
      }
      if (this.dom.btnNext) {
        this.dom.btnNext.innerHTML = `<span>${UI_TEXT.btnNext}</span>${ICONS.chevronRight}`;
      }
      setText("thPlanet", UI_TEXT.thPlanet);
      setText("thRashi", UI_TEXT.thRashi);
      setText("thHouse", UI_TEXT.thHouse);
      setText("thMotion", UI_TEXT.thMotion);
      setText("thCombust", UI_TEXT.thCombust);
      setText("thEclipse", UI_TEXT.thEclipse);
      setText("spotlightHeaderText", UI_TEXT.spotlightTitle);
      setText("eventsFeedHeaderText", UI_TEXT.eventsFeedTitle);

      if (this.dom.lagnaSelect) {
        Array.from(this.dom.lagnaSelect.options).forEach((opt) => {
          const rashiNum = parseInt(opt.value, 10);
          if (RASHI_NAMES[rashiNum]) {
            opt.textContent = RASHI_NAMES[rashiNum];
          }
        });
        this.dom.lagnaSelect.value = String(this.selectedLagna);
      }

      const spotlightSwapBtn = this.dom.panelSpotlight?.querySelector(".swap-panel-btn");
      if (spotlightSwapBtn) {
        spotlightSwapBtn.setAttribute("title", UI_TEXT.swapToTimelineTitle);
        spotlightSwapBtn.setAttribute("aria-label", UI_TEXT.swapToTimelineTitle);
      }
      const timelineSwapBtn = this.dom.panelTimeline?.querySelector(".swap-panel-btn");
      if (timelineSwapBtn) {
        timelineSwapBtn.setAttribute("title", UI_TEXT.swapToSpotlightTitle);
        timelineSwapBtn.setAttribute("aria-label", UI_TEXT.swapToSpotlightTitle);
      }

      this.populateFilterOptions();
      this.updateTableToggleButton();
    }

    updateTableToggleButton() {
      const { UI_TEXT } = this.data;
      if (!this.dom.toggleTableBtn) return;
      const label = this.tableExpanded ? UI_TEXT.hideTableLabel : UI_TEXT.showTableLabel;
      const icon = this.tableExpanded ? ICONS.chevronUp : ICONS.chevronDown;
      this.dom.toggleTableBtn.innerHTML = `<span>${label}</span>${icon}`;
      this.dom.toggleTableBtn.setAttribute("aria-expanded", String(this.tableExpanded));
    }

    applyTableState() {
      document.documentElement.setAttribute("data-table-expanded", String(this.tableExpanded));
      if (this.dom.tableContainer) {
        this.dom.tableContainer.hidden = !this.tableExpanded;
      }
      if (!this.tableExpanded) {
        this.timelineOnTop = true;
      }
      this.applyPanelOrder();
      document.querySelectorAll(".swap-panel-btn").forEach((btn) => {
        btn.disabled = !this.tableExpanded;
      });
      [this.dom.panelSpotlight, this.dom.panelTimeline].forEach((panel) => {
        if (panel) panel.setAttribute("draggable", String(this.tableExpanded));
      });
      this.updateTableToggleButton();
    }

    toggleTable() {
      this.tableExpanded = !this.tableExpanded;
      this.setStorage("jyotish-table-expanded", String(this.tableExpanded));
      this.applyTableState();
      requestAnimationFrame(() => this.highlightActiveEventCard(true));
    }

    populateFilterOptions() {
      const { UI_TEXT } = this.data;

      if (this.dom.filterPlanet) {
        const planets = ["Sun", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
        this.dom.filterPlanet.innerHTML = `<option value="all">${UI_TEXT.allPlanets}</option>` +
          planets.map((p) => `<option value="${p}">${UI_TEXT.getPlanetName(p)}</option>`).join("");
        this.dom.filterPlanet.value = this.filterPlanet;
      }

      if (this.dom.filterMonth) {
        const months = [
          "2026-11", "2026-12",
          "2027-01", "2027-02", "2027-03", "2027-04", "2027-05", "2027-06",
          "2027-07", "2027-08", "2027-09", "2027-10", "2027-11", "2027-12"
        ];
        this.dom.filterMonth.innerHTML = `<option value="all">${UI_TEXT.allMonths}</option>` +
          months.map((ym) => {
            const [y, m] = ym.split("-").map(Number);
            const label = `${UI_TEXT.monthNames[m - 1]} ${y}`;
            return `<option value="${ym}">${label}</option>`;
          }).join("");
        this.dom.filterMonth.value = this.filterMonth;
      }
    }

    applyPanelOrder() {
      const { slotTopRight, slotBottom, panelSpotlight, panelTimeline } = this.dom;
      if (!slotTopRight || !slotBottom || !panelSpotlight || !panelTimeline) return;
      document.documentElement.setAttribute("data-timeline-top", String(this.timelineOnTop));
      if (this.timelineOnTop) {
        slotTopRight.appendChild(panelTimeline);
        slotBottom.appendChild(panelSpotlight);
      } else {
        slotTopRight.appendChild(panelSpotlight);
        slotBottom.appendChild(panelTimeline);
      }
    }

    swapPanels() {
      if (!this.tableExpanded) return;
      this.timelineOnTop = !this.timelineOnTop;
      this.setStorage("jyotish-timeline-top", String(this.timelineOnTop));
      this.applyPanelOrder();
      requestAnimationFrame(() => this.highlightActiveEventCard(true));
    }

    parseEventDate(dateStr) {
      const parts = dateStr.trim().split(" ");
      const datePart = parts[0];
      const [year, month, day] = datePart.split("-").map(Number);
      let hours = 0, minutes = 0;

      if (parts.length >= 3) {
        const timePart = parts[1];
        const meridian = parts[2].toUpperCase();
        const [h, m] = timePart.split(":").map(Number);
        hours = (meridian === "PM" && h < 12) ? h + 12 : ((meridian === "AM" && h === 12) ? 0 : h);
        minutes = m || 0;
      }
      return new Date(year, month - 1, day, hours, minutes, 0);
    }

    resolveCurrentEventIndex() {
      const { PLANETARY_EVENTS } = this.data;
      const now = new Date();
      let targetIdx = -1;
      for (let i = 0; i < PLANETARY_EVENTS.length; i++) {
        const evDate = this.parseEventDate(PLANETARY_EVENTS[i].date);
        if (evDate <= now) {
          targetIdx = i;
        } else {
          break;
        }
      }
      return targetIdx;
    }

    initDOMElements() {
      this.dom = {
        themeToggleBtn: document.getElementById("themeToggleBtn"),
        lagnaSelect: document.getElementById("lagnaSelect"),
        btnPrev: document.getElementById("btnPrev"),
        btnNext: document.getElementById("btnNext"),
        displayDateTop: document.getElementById("displayDateTop"),
        eventCountBadge: document.getElementById("eventCountBadge"),
        eventsList: document.getElementById("eventsList"),
        kundliSvg: document.getElementById("kundliSvg"),
        houseRashiNumbers: document.getElementById("houseRashiNumbers"),
        grahaLayer: document.getElementById("grahaLayer"),
        rippleOverlay: document.getElementById("rippleOverlay"),
        grahaTableBody: document.getElementById("grahaTableBody"),
        activeGrahaHighlightBadge: document.getElementById("activeGrahaHighlightBadge"),
        currentEventBox: document.getElementById("currentEventBox"),
        spotlightIndexTag: document.getElementById("spotlightIndexTag"),
        filterPlanet: document.getElementById("filterPlanet"),
        filterMonth: document.getElementById("filterMonth"),
        slotTopRight: document.getElementById("slotTopRight"),
        slotBottom: document.getElementById("slotBottom"),
        panelSpotlight: document.getElementById("panelSpotlight"),
        panelTimeline: document.getElementById("panelTimeline"),
        toggleTableBtn: document.getElementById("toggleTableBtn"),
        tableContainer: document.getElementById("tableContainer")
      };
    }

    bindEvents() {
      document.querySelectorAll(".lang-btn").forEach((btn) => {
        btn.addEventListener("click", () => {
          this.setLanguage(btn.dataset.lang);
        });
      });

      if (this.dom.themeToggleBtn) {
        this.dom.themeToggleBtn.addEventListener("click", () => {
          this.setTheme(this.theme === "dark" ? "light" : "dark");
        });
      }

      if (this.dom.lagnaSelect) {
        this.dom.lagnaSelect.addEventListener("change", (e) => {
          this.selectedLagna = parseInt(e.target.value, 10);
          this.setStorage("jyotish-lagna", String(this.selectedLagna));
          this.renderHouseRashiLabels();
          this.renderKundliChart(true);
          this.renderPlanetaryTable();
        });
      }

      if (this.dom.filterPlanet) {
        this.dom.filterPlanet.addEventListener("change", (e) => {
          this.filterPlanet = e.target.value;
          this.onFilterChange();
        });
      }

      if (this.dom.filterMonth) {
        this.dom.filterMonth.addEventListener("change", (e) => {
          this.filterMonth = e.target.value;
          this.onFilterChange();
        });
      }

      if (this.dom.toggleTableBtn) {
        this.dom.toggleTableBtn.addEventListener("click", () => this.toggleTable());
      }

      document.querySelectorAll(".swap-panel-btn").forEach((btn) => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          this.swapPanels();
        });
      });

      this.bindDragAndDrop();

      if (this.dom.btnNext) this.dom.btnNext.addEventListener("click", () => this.navigateEvent(1));
      if (this.dom.btnPrev) this.dom.btnPrev.addEventListener("click", () => this.navigateEvent(-1));

      window.addEventListener("keydown", (e) => {
        if (e.target.tagName === "INPUT" || e.target.tagName === "SELECT") return;
        if (e.key === "ArrowRight") this.navigateEvent(1);
        else if (e.key === "ArrowLeft") this.navigateEvent(-1);
      });
    }

    getHouseFromRashi(rashi) {
      let house = (rashi - this.selectedLagna + 1);
      if (house <= 0) house += 12;
      return house;
    }

    renderHouseRashiLabels() {
      if (!this.dom.houseRashiNumbers) return;
      const { HOUSE_CENTROIDS } = this.data;
      this.dom.houseRashiNumbers.innerHTML = "";
      for (let house = 1; house <= 12; house++) {
        let rashi = (this.selectedLagna + house - 1);
        if (rashi > 12) rashi -= 12;

        const centroid = HOUSE_CENTROIDS[house];
        const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
        text.setAttribute("x", centroid.labelX);
        text.setAttribute("y", centroid.labelY);
        text.setAttribute("text-anchor", "middle");
        text.setAttribute("dominant-baseline", "central");
        text.setAttribute("class", "rashi-label-text");
        text.textContent = rashi;
        this.dom.houseRashiNumbers.appendChild(text);
      }
    }

    renderKundliChart(animate = true) {
      const { HOUSE_CENTROIDS, PLANETARY_EVENTS } = this.data;
      Object.values(this.pendingStyleTimers).forEach((timerId) => clearTimeout(timerId));
      this.pendingStyleTimers = {};

      const houseOccupants = {};
      for (let h = 1; h <= 12; h++) houseOccupants[h] = [];

      for (const [planetName, data] of Object.entries(this.currentState)) {
        const house = this.getHouseFromRashi(data.rashi);
        houseOccupants[house].push({ name: planetName, ...data });
      }

      const activeEv = this.activeEventIndex >= 0 ? PLANETARY_EVENTS[this.activeEventIndex] : null;
      const isSuryaGrahanActive = activeEv && activeEv.isSuryaGrahan === true;

      for (let house = 1; house <= 12; house++) {
        const occupants = houseOccupants[house];
        const count = occupants.length;
        const centroid = HOUSE_CENTROIDS[house];

        occupants.forEach((planet, index) => {
          const offset = this.calculateClusterOffset(index, count, house);
          const targetX = centroid.cx + offset.dx;
          const targetY = centroid.cy + offset.dy;

          const isEventSubject = (activeEv && activeEv.planet === planet.name);
          const eventChangeType = isEventSubject ? activeEv.changeType : null;
          const existingNode = document.getElementById(`graha-node-${planet.name}`);

          if (ENABLE_RIPPLE_EFFECT && animate && isEventSubject && eventChangeType && eventChangeType !== "TRANSIT" && existingNode) {
            // Keep existing style while converging ripples come in, then transform on impact
            this.glideGraha(planet.name, existingNode, targetX, targetY);
            this.triggerOrkutRipple(targetX, targetY, eventChangeType, () => {
              this.renderOrUpdateGrahaSVG(
                planet, targetX, targetY, false, isSuryaGrahanActive, true
              );
            });
          } else {
            this.renderOrUpdateGrahaSVG(
              planet, targetX, targetY, animate, isSuryaGrahanActive
            );
          }
        });
      }
      this.renderPlanetaryTable();
    }

    triggerOrkutRipple(svgX, svgY, changeType, onImpact = null) {
      if (!ENABLE_RIPPLE_EFFECT || !this.dom.rippleOverlay) {
        if (onImpact) onImpact();
        return;
      }

      const colorMap = {
        RETROGRADE: "239, 68, 68",
        DIRECT: "56, 189, 248",
        COMBUSTION_ON: "245, 158, 11",
        COMBUSTION_OFF: "16, 185, 129",
        GRAHAN: "220, 38, 38",
        GRAHAN_END: "52, 211, 153",
        TRANSIT: "212, 175, 55"
      };
      const rgb = colorMap[changeType] || "56, 189, 248";

      const posX = (svgX / 1000) * 100;
      const posY = (svgY / 1000) * 100;
      this.dom.rippleOverlay.innerHTML = "";

      // 1. Multiple staggered converging water ripples with elastic bounce
      const incomingWaves = [
        { size: 290, delay: 0,   duration: 680, peakOpacity: 0.72, ring: "62%, 71%, 80%", blur: 0.8 },
        { size: 245, delay: 130, duration: 640, peakOpacity: 0.84, ring: "58%, 68%, 78%", blur: 0.5 },
        { size: 200, delay: 260, duration: 600, peakOpacity: 0.92, ring: "54%, 65%, 76%", blur: 0.4 }
      ];

      incomingWaves.forEach((cfg) => {
        const ring = document.createElement("div");
        ring.className = "water-ripple-node";
        ring.style.left = `${posX}%`;
        ring.style.top = `${posY}%`;
        ring.style.width = `${cfg.size}px`;
        ring.style.height = `${cfg.size}px`;
        ring.style.opacity = "0";
        const [r0, r1, r2] = cfg.ring.split(",").map((s) => s.trim());
        ring.style.background = `radial-gradient(circle, rgba(${rgb}, 0) ${r0}, rgba(${rgb}, 0.48) ${r1}, rgba(${rgb}, 0.16) ${r2}, rgba(${rgb}, 0) 92%)`;
        ring.style.boxShadow = `inset 0 0 12px rgba(${rgb}, 0.28), 0 0 14px rgba(${rgb}, 0.25)`;
        ring.style.filter = `blur(${cfg.blur}px)`;
        this.dom.rippleOverlay.appendChild(ring);

        const anim = ring.animate([
          { transform: "translate(-50%, -50%) scale(1.22)", opacity: 0 },
          { transform: "translate(-50%, -50%) scale(0.58)", opacity: cfg.peakOpacity * 0.75, offset: 0.35 },
          { transform: "translate(-50%, -50%) scale(0.74)", opacity: cfg.peakOpacity, offset: 0.52 },
          { transform: "translate(-50%, -50%) scale(0.24)", opacity: cfg.peakOpacity * 0.95, offset: 0.78 },
          { transform: "translate(-50%, -50%) scale(0.32)", opacity: cfg.peakOpacity * 0.7, offset: 0.89 },
          { transform: "translate(-50%, -50%) scale(0.12)", opacity: 0 }
        ], {
          duration: cfg.duration,
          delay: cfg.delay,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards"
        });
        anim.onfinish = () => ring.remove();
      });

      // 2. Impact moment (~780ms): wait for incoming ripples to land, then transform planet style + core bounce
      const impactDelay = 780;
      const timerKey = `${changeType}-${svgX}-${svgY}`;
      this.pendingStyleTimers[timerKey] = setTimeout(() => {
        delete this.pendingStyleTimers[timerKey];
        if (onImpact) onImpact();

        if (!this.dom.rippleOverlay) return;
        const core = document.createElement("div");
        core.className = "water-ripple-node";
        core.style.left = `${posX}%`;
        core.style.top = `${posY}%`;
        core.style.width = "125px";
        core.style.height = "125px";
        core.style.background = `radial-gradient(circle, rgba(${rgb}, 0.65) 0%, rgba(${rgb}, 0.25) 45%, rgba(${rgb}, 0) 74%)`;
        core.style.filter = "blur(1.5px)";
        this.dom.rippleOverlay.appendChild(core);

        const coreAnim = core.animate([
          { transform: "translate(-50%, -50%) scale(0.18)", opacity: 0.95 },
          { transform: "translate(-50%, -50%) scale(1.15)", opacity: 0.5, offset: 0.35 },
          { transform: "translate(-50%, -50%) scale(0.92)", opacity: 0.35, offset: 0.58 },
          { transform: "translate(-50%, -50%) scale(1.55)", opacity: 0 }
        ], {
          duration: 680,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)",
          fill: "forwards"
        });
        coreAnim.onfinish = () => core.remove();
      }, impactDelay);
    }

    calculateClusterOffset(index, total, house) {
      if (total <= 1) return { dx: 0, dy: 0 };
      const radius = total <= 2 ? 34 : (total <= 4 ? 42 : 52);
      const angleStep = (2 * Math.PI) / total;
      const angleOffset = (house === 1 || house === 7 || house === 4 || house === 10) ? Math.PI / 4 : 0;
      const angle = index * angleStep + angleOffset;
      return {
        dx: Math.round(Math.cos(angle) * radius),
        dy: Math.round(Math.sin(angle) * radius)
      };
    }

    glideGraha(planetName, group, targetX, targetY) {
      if (this.activeAnimations[planetName]) {
        cancelAnimationFrame(this.activeAnimations[planetName]);
      }
      const currentPos = this.planetPositions[planetName] || { x: targetX, y: targetY };
      const startX = currentPos.x;
      const startY = currentPos.y;

      if (Math.abs(startX - targetX) < 1 && Math.abs(startY - targetY) < 1) {
        group.setAttribute("transform", `translate(${targetX}, ${targetY})`);
        this.planetPositions[planetName] = { x: targetX, y: targetY };
        return;
      }

      const duration = 760;
      const startTime = performance.now();

      const animateFrame = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = easeInOutCubic(progress);

        const curX = startX + (targetX - startX) * ease;
        const curY = startY + (targetY - startY) * ease;

        group.setAttribute("transform", `translate(${curX.toFixed(2)}, ${curY.toFixed(2)})`);
        this.planetPositions[planetName] = { x: curX, y: curY };

        if (progress < 1) {
          this.activeAnimations[planetName] = requestAnimationFrame(animateFrame);
        } else {
          delete this.activeAnimations[planetName];
        }
      };

      this.activeAnimations[planetName] = requestAnimationFrame(animateFrame);
    }

    renderOrUpdateGrahaSVG(planet, targetX, targetY, animate = true, isSuryaGrahanActive = false, pulseImpact = false) {
      if (!this.dom.grahaLayer) return;
      const { GRAHA_CONFIG, UCHCHA_RASHIS, NEECHA_RASHIS } = this.data;

      const id = `graha-node-${planet.name}`;
      let group = document.getElementById(id);

      if (!group) {
        group = document.createElementNS("http://www.w3.org/2000/svg", "g");
        group.setAttribute("id", id);
        group.setAttribute("class", "graha-group");
        this.dom.grahaLayer.appendChild(group);
        group.setAttribute("transform", `translate(${targetX}, ${targetY})`);
        this.planetPositions[planet.name] = { x: targetX, y: targetY };
      } else {
        if (animate) {
          this.glideGraha(planet.name, group, targetX, targetY);
        } else {
          group.setAttribute("transform", `translate(${targetX}, ${targetY})`);
          this.planetPositions[planet.name] = { x: targetX, y: targetY };
        }
      }

      const cfg = GRAHA_CONFIG[planet.name];
      const isCombust = planet.isCombust;
      const isRetro = planet.isRetrograde;
      const isSun = (planet.name === "Sun");
      const isNodal = (planet.name === "Rahu" || planet.name === "Ketu");
      const currentRashi = planet.rashi;
      const isUchcha = (UCHCHA_RASHIS[planet.name] === currentRashi);
      const isNeecha = (NEECHA_RASHIS[planet.name] === currentRashi);

      if (isCombust) group.classList.add("graha-combust");
      else group.classList.remove("graha-combust");

      let motionRingMarkup = "";
      let motionBadgeMarkup = "";

      if (isRetro) {
        motionRingMarkup = `
          <g class="ring-retro">
            <path d="M 25.4 -11.8 A 28 28 0 0 0 -25.4 -11.8" />
            <path d="M -20.5 -14.5 L -25.4 -11.8 L -27.5 -17.0" />
            <path d="M -25.4 11.8 A 28 28 0 0 0 25.4 11.8" />
            <path d="M 20.5 14.5 L 25.4 11.8 L 27.5 17.0" />
            <animateTransform attributeName="transform" type="rotate" from="360 0 0" to="0 0 0" dur="4s" repeatCount="indefinite"/>
          </g>`;
        motionBadgeMarkup = `
          <g transform="translate(15, -15)">
            <circle cx="0" cy="0" r="8.5" fill="#ef4444" stroke="#ffffff" stroke-width="1.2" />
            <text x="0" y="0" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="9" font-weight="700">R</text>
          </g>`;
      } else if (!isNodal) {
        motionRingMarkup = `
          <g class="ring-direct">
            <path d="M -25.4 -11.8 A 28 28 0 0 1 25.4 -11.8" />
            <path d="M 20.5 -14.5 L 25.4 -11.8 L 27.5 -17.0" />
            <path d="M 25.4 11.8 A 28 28 0 0 1 -25.4 11.8" />
            <path d="M -20.5 14.5 L -25.4 11.8 L -27.5 17.0" />
            <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="360 0 0" dur="5s" repeatCount="indefinite"/>
          </g>`;
      }

      let dignityBadgeMarkup = "";
      if (isUchcha) {
        dignityBadgeMarkup = `
          <g class="dignity-badge-uchha" transform="translate(26, 0)">
            <circle cx="0" cy="0" r="11" />
            <path d="M0 5V-5M-4 -1L0 -5L4 -1" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          </g>`;
      } else if (isNeecha) {
        dignityBadgeMarkup = `
          <g class="dignity-badge-neecha" transform="translate(26, 0)">
            <circle cx="0" cy="0" r="11" />
            <path d="M0 -5V5M-4 1L0 5L4 1" fill="none" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
          </g>`;
      }

      let grahanOverlayMarkup = "";
      if (isSun) {
        const discClass = isSuryaGrahanActive ? "eclipse-disc-overlay eclipse-disc-active" : "eclipse-disc-overlay";
        const coronaClass = isSuryaGrahanActive ? "eclipse-corona-ring eclipse-corona-active" : "eclipse-corona-ring";
        grahanOverlayMarkup = `
          <circle cx="0" cy="0" r="26" fill="none" stroke="#ef4444" stroke-width="3" class="${coronaClass}" />
          <circle cx="0" cy="0" r="22.5" fill="#04060a" stroke="#dc2626" stroke-width="2.2" class="${discClass}" />`;
      }

      const combustStarMarkup = isCombust
        ? `<g transform="translate(-14, -14)"><path d="M0 -6L1.8 -1.8L6 0L1.8 1.8L0 6L-1.8 1.8L-6 0L-1.8 -1.8Z" class="combust-star" /></g>`
        : "";

      group.innerHTML = `
        <g class="graha-visual">
          ${motionRingMarkup}
          <circle cx="0" cy="0" r="22" class="graha-circle" fill="${cfg.bg}" stroke="${cfg.stroke}" />
          <text x="0" y="0" class="graha-text">${cfg.abbr}</text>
          ${motionBadgeMarkup}
          ${dignityBadgeMarkup}
          ${combustStarMarkup}
          ${grahanOverlayMarkup}
        </g>
      `;

      if (pulseImpact && group.firstElementChild) {
        group.firstElementChild.animate([
          { transform: "scale(0.86)", opacity: 0.7 },
          { transform: "scale(1.16)", opacity: 1, offset: 0.45 },
          { transform: "scale(0.96)", opacity: 1, offset: 0.75 },
          { transform: "scale(1)", opacity: 1 }
        ], {
          duration: 460,
          easing: "cubic-bezier(0.22, 1, 0.36, 1)"
        });
      }
    }

    renderPlanetaryTable() {
      if (!this.dom.grahaTableBody) return;
      const { PLANETARY_EVENTS, GRAHA_CONFIG, RASHI_NAMES, UI_TEXT } = this.data;
      const activeEv = this.activeEventIndex >= 0 ? PLANETARY_EVENTS[this.activeEventIndex] : null;
      const activePlanetName = activeEv ? activeEv.planet : null;

      const grahaOrder = ["Sun", "Mars", "Mercury", "Jupiter", "Venus", "Saturn", "Rahu", "Ketu"];
      let html = "";

      grahaOrder.forEach(pName => {
        const state = this.currentState[pName];
        if (!state) return;

        const cfg = GRAHA_CONFIG[pName];
        const isHighlighted = (activePlanetName === pName);
        const house = this.getHouseFromRashi(state.rashi);
        const rashiName = RASHI_NAMES[state.rashi];
        const isRetro = state.isRetrograde;
        const motionBadge = isRetro
          ? `<span class="badge-status badge-retro-tbl">${ICONS.retro}<span>${UI_TEXT.motionRetro}</span></span>`
          : `<span class="badge-status badge-direct-tbl">${ICONS.direct}<span>${UI_TEXT.motionDirect}</span></span>`;

        const combustionBadge = state.isCombust
          ? `<span class="badge-status badge-combust-tbl">${ICONS.combust}<span>${UI_TEXT.combustOn}</span></span>`
          : `<span class="badge-status" style="color:var(--text-muted)">${UI_TEXT.combustOff}</span>`;

        let eclipseBadge = `<span class="badge-status" style="color:var(--text-muted)">—</span>`;
        if (activeEv && activeEv.isSuryaGrahan && pName === "Sun") {
          eclipseBadge = `<span class="badge-status badge-grahan-tbl">${ICONS.eclipse}<span>${UI_TEXT.eclipseSurya}</span></span>`;
        } else if (activeEv && activeEv.isGrahan && activeEv.planet === pName) {
          eclipseBadge = `<span class="badge-status badge-grahan-tbl">${ICONS.eclipse}<span>${UI_TEXT.eclipseOther}</span></span>`;
        }

        html += `
          <tr class="graha-row ${isHighlighted ? 'graha-row-highlight' : ''}">
            <td>
              <span style="display:inline-flex;align-items:center;gap:6px;">
                ${ICONS.dot(cfg?.stroke || '#fff')}
                <strong>${UI_TEXT.getPlanetName(pName)}</strong>
              </span>
            </td>
            <td>${rashiName}</td>
            <td><strong>${UI_TEXT.housePrefix}${house}</strong></td>
            <td>${motionBadge}</td>
            <td>${combustionBadge}</td>
            <td>${eclipseBadge}</td>
          </tr>`;
      });
      this.dom.grahaTableBody.innerHTML = html;
    }

    getBadgeClass(changeType) {
      return {
        TRANSIT: "badge-transit",
        RETROGRADE: "badge-retro",
        DIRECT: "badge-direct",
        COMBUSTION_ON: "badge-combust",
        COMBUSTION_OFF: "badge-combust",
        GRAHAN: "badge-grahan",
        GRAHAN_END: "badge-grahan-end"
      }[changeType] || "badge-transit";
    }

    getDignityTag(title) {
      const { UI_TEXT } = this.data;
      if (UI_TEXT.isUchchaTitle(title)) return `<span class="dignity-pill-uchha">${ICONS.arrowUp}<span>${UI_TEXT.pillUchcha}</span></span>`;
      if (UI_TEXT.isNeechaTitle(title)) return `<span class="dignity-pill-neecha">${ICONS.arrowDown}<span>${UI_TEXT.pillNeecha}</span></span>`;
      return "";
    }

    bindDragAndDrop() {
      const panels = [this.dom.panelSpotlight, this.dom.panelTimeline].filter(Boolean);
      const slots = [this.dom.slotTopRight, this.dom.slotBottom].filter(Boolean);
      let draggedPanelId = null;

      panels.forEach((panel) => {
        panel.addEventListener("dragstart", (e) => {
          if (!this.tableExpanded || (e.target && e.target.closest("select, button, .events-single-list"))) {
            e.preventDefault();
            return;
          }
          draggedPanelId = panel.id;
          panel.classList.add("dragging");
          if (e.dataTransfer) {
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", panel.id);
          }
        });

        panel.addEventListener("dragend", () => {
          panel.classList.remove("dragging");
          draggedPanelId = null;
          slots.forEach((s) => s.classList.remove("drag-over"));
        });
      });

      slots.forEach((slot) => {
        slot.addEventListener("dragover", (e) => {
          if (!draggedPanelId) return;
          e.preventDefault();
          if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
          slot.classList.add("drag-over");
        });

        slot.addEventListener("dragleave", (e) => {
          if (!slot.contains(e.relatedTarget)) {
            slot.classList.remove("drag-over");
          }
        });

        slot.addEventListener("drop", (e) => {
          e.preventDefault();
          slot.classList.remove("drag-over");
          const panelId = draggedPanelId || (e.dataTransfer && e.dataTransfer.getData("text/plain"));
          const draggedEl = panelId ? document.getElementById(panelId) : null;
          if (draggedEl && !slot.contains(draggedEl)) {
            this.swapPanels();
          }
        });
      });
    }

    getFilteredIndices() {
      const { PLANETARY_EVENTS } = this.data;
      const indices = [];
      PLANETARY_EVENTS.forEach((event, idx) => {
        const matchesPlanet = (this.filterPlanet === "all" || event.planet === this.filterPlanet);
        const eventYM = event.date.trim().slice(0, 7);
        const matchesMonth = (this.filterMonth === "all" || eventYM === this.filterMonth);
        if (matchesPlanet && matchesMonth) {
          indices.push(idx);
        }
      });
      return indices;
    }

    onFilterChange() {
      this.renderEventsFeed();
      const filtered = this.getFilteredIndices();
      if (filtered.length > 0 && !filtered.includes(this.activeEventIndex)) {
        this.jumpToEvent(filtered[0]);
      } else {
        this.updateActiveEventDisplay();
        requestAnimationFrame(() => this.highlightActiveEventCard(true));
      }
    }

    renderEventsFeed() {
      if (!this.dom.eventsList) return;
      const { PLANETARY_EVENTS, GRAHA_CONFIG, UI_TEXT } = this.data;
      this.dom.eventsList.innerHTML = "";

      const filteredIndices = this.getFilteredIndices();

      filteredIndices.forEach((idx) => {
        const event = PLANETARY_EVENTS[idx];

        const item = document.createElement("div");
        item.className = "event-item";
        item.id = `event-card-${idx}`;
        item.dataset.index = idx;

        const badgeClass = this.getBadgeClass(event.changeType);
        const dignityTag = this.getDignityTag(event.title);

        item.innerHTML = `
          <div class="event-meta-line">
            <span class="planet-chip">
              ${ICONS.dot(GRAHA_CONFIG[event.planet]?.stroke || '#fff')}
              ${UI_TEXT.getPlanetName(event.planet)}
              <span class="event-badge ${badgeClass}">${UI_TEXT.getChangeBadge(event.changeType)}</span>
              ${dignityTag}
            </span>
            <span class="event-date">#${idx + 1} • ${event.date}</span>
          </div>
          <div class="event-headline">${event.title}</div>
          <div class="event-subtext">${event.details}</div>`;

        item.addEventListener("click", () => this.jumpToEvent(idx));
        this.dom.eventsList.appendChild(item);
      });

      if (filteredIndices.length === 0) {
        this.dom.eventsList.innerHTML = `<div class="empty-events-msg">${UI_TEXT.noMatchingEvents}</div>`;
      }

      if (this.dom.eventCountBadge) {
        this.dom.eventCountBadge.textContent = UI_TEXT.filteredCount(filteredIndices.length, PLANETARY_EVENTS.length);
      }
    }

    navigateEvent(step) {
      const filtered = this.getFilteredIndices();
      if (filtered.length === 0) return;

      const pos = filtered.indexOf(this.activeEventIndex);
      let targetIdx;
      if (pos === -1) {
        targetIdx = step >= 0 ? filtered[0] : filtered[filtered.length - 1];
      } else {
        targetIdx = filtered[(pos + step + filtered.length) % filtered.length];
      }
      this.jumpToEvent(targetIdx);
    }

    jumpToEvent(targetIdx) {
      const { BASELINE_EPHEMERIS, PLANETARY_EVENTS } = this.data;
      this.activeEventIndex = targetIdx;
      this.currentState = JSON.parse(JSON.stringify(BASELINE_EPHEMERIS));

      for (let i = 0; i <= targetIdx; i++) {
        const ev = PLANETARY_EVENTS[i];
        if (!this.currentState[ev.planet]) continue;

        if (ev.changeType === "TRANSIT") this.currentState[ev.planet].rashi = ev.toRashi;
        else if (ev.changeType === "RETROGRADE") this.currentState[ev.planet].isRetrograde = true;
        else if (ev.changeType === "DIRECT") this.currentState[ev.planet].isRetrograde = false;
        else if (ev.changeType === "COMBUSTION_ON") this.currentState[ev.planet].isCombust = true;
        else if (ev.changeType === "COMBUSTION_OFF") this.currentState[ev.planet].isCombust = false;
        this.currentState[ev.planet].changeType = ev.changeType;
      }

      this.updateActiveEventDisplay();
      this.renderKundliChart(true);
      this.renderPlanetaryTable();
      requestAnimationFrame(() => this.highlightActiveEventCard(true));
      this.renderSpotlightEventCard();
    }

    renderSpotlightEventCard() {
      if (!this.dom.currentEventBox) return;
      const { PLANETARY_EVENTS, GRAHA_CONFIG, UI_TEXT } = this.data;

      if (this.activeEventIndex === -1) {
        if (this.dom.spotlightIndexTag) this.dom.spotlightIndexTag.textContent = UI_TEXT.spotlightBaselineTag;
        this.dom.currentEventBox.innerHTML = `
          <div class="event-item event-item-standalone">
            <div class="event-meta-line">
              <span class="planet-chip">
                ${ICONS.dot('#fbbf24')} ${UI_TEXT.spotlightBaselineChip}
                <span class="event-badge badge-transit">${UI_TEXT.spotlightBaselineBadge}</span>
              </span>
              <span class="event-date">2026-11-10 17:47 IST</span>
            </div>
            <div class="event-headline">${UI_TEXT.spotlightBaselineTitle}</div>
            <div class="event-subtext">${UI_TEXT.spotlightBaselineDesc}</div>
          </div>`;
        return;
      }

      const ev = PLANETARY_EVENTS[this.activeEventIndex];
      if (this.dom.spotlightIndexTag) {
        this.dom.spotlightIndexTag.textContent = UI_TEXT.spotlightEventTag(this.activeEventIndex + 1, PLANETARY_EVENTS.length);
      }

      const badgeClass = this.getBadgeClass(ev.changeType);
      const dignityTag = this.getDignityTag(ev.title);

      this.dom.currentEventBox.innerHTML = `
        <div class="event-item event-item-standalone active-event">
          <div class="event-meta-line">
            <span class="planet-chip">
              ${ICONS.dot(GRAHA_CONFIG[ev.planet]?.stroke || '#fff')}
              ${UI_TEXT.getPlanetName(ev.planet)}
              <span class="event-badge ${badgeClass}">${UI_TEXT.getChangeBadge(ev.changeType)}</span>
              ${dignityTag}
            </span>
            <span class="event-date">#${this.activeEventIndex + 1} • ${ev.date}</span>
          </div>
          <div class="event-headline">${ev.title}</div>
          <div class="event-subtext">${ev.details}</div>
        </div>`;
    }

    updateActiveEventDisplay() {
      const { PLANETARY_EVENTS } = this.data;
      const filtered = this.getFilteredIndices();
      const canStep = filtered.length > 1 || (filtered.length === 1 && this.activeEventIndex !== filtered[0]);
      if (this.dom.btnPrev) {
        this.dom.btnPrev.disabled = !canStep;
      }
      if (this.dom.btnNext) {
        this.dom.btnNext.disabled = !canStep;
      }

      if (this.activeEventIndex === -1) {
        if (this.dom.displayDateTop) this.dom.displayDateTop.textContent = "2026-11-10";
        return;
      }

      const ev = PLANETARY_EVENTS[this.activeEventIndex];
      if (this.dom.displayDateTop) {
        this.dom.displayDateTop.textContent = ev.date.trim().split(" ")[0];
      }
    }

    highlightActiveEventCard(instant = false) {
      document.querySelectorAll(".event-item").forEach(el => el.classList.remove("active-event"));
      const container = this.dom.eventsList;
      if (this.activeEventIndex >= 0) {
        const activeCard = document.getElementById(`event-card-${this.activeEventIndex}`);
        if (activeCard && container) {
          activeCard.classList.add("active-event");
          const targetTop = Math.max(0, activeCard.offsetTop - 10);
          if (instant) {
            container.scrollTop = targetTop;
          } else {
            container.scrollTo({ top: targetTop, behavior: "smooth" });
          }
        }
      } else if (this.activeEventIndex === -1 && container) {
        container.scrollTo({ top: 0, behavior: instant ? "auto" : "smooth" });
      }
    }
  }

  function startSimulator() {
    try {
      if (!window.astrologyApp) {
        window.astrologyApp = new JyotishEngine();
      }
    } catch (err) {
      console.error("Simulator initialization error:", err);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", startSimulator);
  } else {
    startSimulator();
  }
})();
