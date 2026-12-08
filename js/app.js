(function () {
  function easeOutCubic(t) {
    return 1 - Math.pow(1 - t, 3);
  }

  class JyotishEngine {
    constructor() {
      this.lang = this.resolveInitialLanguage();
      this.data = window.JYOTISH_DATA[this.lang] || window.JYOTISH_DATA.en;
      this.selectedLagna = this.resolveInitialLagna();
      this.planetPositions = {};
      this.activeAnimations = {};
      this.currentState = JSON.parse(JSON.stringify(this.data.BASELINE_EPHEMERIS));

      this.initDOMElements();
      this.initTheme();
      this.applyStaticTranslations();
      this.renderHouseRashiLabels();
      this.renderEventsFeed();
      this.bindEvents();

      // Dynamically resolve initial active event based on runtime timestamp
      const initialIndex = this.resolveCurrentEventIndex();
      this.jumpToEvent(initialIndex);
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
        this.dom.themeToggleBtn.textContent = isLight ? "🌙" : "☀️";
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
      setText("brandBadgeText", UI_TEXT.brandBadge);
      setText("brandSubtitle", UI_TEXT.subtitle);
      setText("lastEventLabel", UI_TEXT.lastEventLabel);
      setText("chartTagText", UI_TEXT.chartTag);
      setText("legendRetroText", UI_TEXT.legendRetro);
      setText("legendDirectText", UI_TEXT.legendDirect);
      setText("legendCombustText", UI_TEXT.legendCombust);
      setText("legendUchchaText", UI_TEXT.legendUchcha);
      setText("legendNeechaText", UI_TEXT.legendNeecha);
      setText("legendGrahanText", UI_TEXT.legendGrahan);
      setText("lagnaLabel", UI_TEXT.lagnaLabel);
      setText("btnPrev", UI_TEXT.btnPrev);
      setText("btnNext", UI_TEXT.btnNext);
      setText("tableTitleText", UI_TEXT.tableTitle);
      setText("thPlanet", UI_TEXT.thPlanet);
      setText("thRashi", UI_TEXT.thRashi);
      setText("thHouse", UI_TEXT.thHouse);
      setText("thMotion", UI_TEXT.thMotion);
      setText("thDignity", UI_TEXT.thDignity);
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
        spotlightIndexTag: document.getElementById("spotlightIndexTag")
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

          this.renderOrUpdateGrahaSVG(
            planet, targetX, targetY, animate, isSuryaGrahanActive
          );

          if (animate && isEventSubject && eventChangeType && eventChangeType !== "TRANSIT") {
            this.triggerOrkutRipple(targetX, targetY, eventChangeType);
          }
        });
      }
      this.renderPlanetaryTable();
    }

    triggerOrkutRipple(svgX, svgY, changeType) {
      if (!this.dom.rippleOverlay) return;

      let rippleColor = "#38bdf8";
      if (changeType === "RETROGRADE") rippleColor = "#ef4444";
      else if (changeType === "DIRECT") rippleColor = "#38bdf8";
      else if (changeType === "COMBUSTION_ON") rippleColor = "#f59e0b";
      else if (changeType === "COMBUSTION_OFF") rippleColor = "#10b981";
      else if (changeType === "GRAHAN") rippleColor = "#dc2626";
      else if (changeType === "GRAHAN_END") rippleColor = "#34d399";

      const posX = (svgX / 1000) * 100;
      const posY = (svgY / 1000) * 100;
      this.dom.rippleOverlay.innerHTML = "";

      const wave = document.createElement("div");
      wave.style.position = "absolute";
      wave.style.borderRadius = "50%";
      wave.style.left = `${posX}%`;
      wave.style.top = `${posY}%`;
      wave.style.transform = "translate(-50%, -50%)";
      wave.style.pointerEvents = "none";
      wave.style.border = `1.5px solid ${rippleColor}`;
      wave.style.boxShadow = `0 0 6px ${rippleColor}`;

      this.dom.rippleOverlay.appendChild(wave);

      const animation = wave.animate([
        { width: "24px", height: "24px", opacity: 0.50 },
        { width: "140px", height: "140px", opacity: 0.20, offset: 0.6 },
        { width: "200px", height: "200px", opacity: 0 }
      ], {
        duration: 1300,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        fill: "forwards"
      });

      animation.onfinish = () => wave.remove();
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

      const duration = 650;
      const startTime = performance.now();

      const animateFrame = (now) => {
        const elapsed = now - startTime;
        const progress = Math.min(elapsed / duration, 1);
        const ease = easeOutCubic(progress);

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

    renderOrUpdateGrahaSVG(planet, targetX, targetY, animate = true, isSuryaGrahanActive = false) {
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
          <circle cx="0" cy="0" r="28" class="ring-retro">
            <animateTransform attributeName="transform" type="rotate" from="360 0 0" to="0 0 0" dur="4s" repeatCount="indefinite"/>
          </circle>`;
        motionBadgeMarkup = `
          <g transform="translate(15, -15)">
            <circle cx="0" cy="0" r="8.5" fill="#ef4444" stroke="#ffffff" stroke-width="1.2" />
            <text x="0" y="0" text-anchor="middle" dominant-baseline="central" fill="#ffffff" font-size="9" font-weight="700">R</text>
          </g>`;
      } else if (!isNodal) {
        motionRingMarkup = `
          <circle cx="0" cy="0" r="28" class="ring-direct">
            <animateTransform attributeName="transform" type="rotate" from="0 0 0" to="360 0 0" dur="5s" repeatCount="indefinite"/>
          </circle>`;
      }

      let dignityBadgeMarkup = "";
      if (isUchcha) {
        dignityBadgeMarkup = `
          <g class="dignity-badge-uchha" transform="translate(26, 0)">
            <circle cx="0" cy="0" r="11" />
            <text x="0" y="0" text-anchor="middle" dominant-baseline="central">⬆</text>
          </g>`;
      } else if (isNeecha) {
        dignityBadgeMarkup = `
          <g class="dignity-badge-neecha" transform="translate(26, 0)">
            <circle cx="0" cy="0" r="11" />
            <text x="0" y="0" text-anchor="middle" dominant-baseline="central">⬇</text>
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

      group.innerHTML = `
        ${motionRingMarkup}
        <circle cx="0" cy="0" r="22" class="graha-circle" fill="${cfg.bg}" stroke="${cfg.stroke}" />
        <text x="0" y="0" class="graha-text">${cfg.abbr}</text>
        ${motionBadgeMarkup}
        ${dignityBadgeMarkup}
        ${isCombust ? `<g transform="translate(-14, -14)"><text x="0" y="0" text-anchor="middle" dominant-baseline="central" class="combust-star">⋆</text></g>` : ''}
        ${grahanOverlayMarkup}
      `;
    }

    renderPlanetaryTable() {
      if (!this.dom.grahaTableBody) return;
      const { PLANETARY_EVENTS, GRAHA_CONFIG, RASHI_NAMES, UCHCHA_RASHIS, NEECHA_RASHIS, UI_TEXT } = this.data;
      const activeEv = this.activeEventIndex >= 0 ? PLANETARY_EVENTS[this.activeEventIndex] : null;
      const activePlanetName = activeEv ? activeEv.planet : null;

      if (this.dom.activeGrahaHighlightBadge) {
        this.dom.activeGrahaHighlightBadge.textContent = activePlanetName
          ? UI_TEXT.activeFocus(activePlanetName, this.activeEventIndex + 1)
          : UI_TEXT.baselineFocus;
      }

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
          ? `<span class="badge-status badge-retro-tbl">${UI_TEXT.motionRetro}</span>`
          : `<span class="badge-status badge-direct-tbl">${UI_TEXT.motionDirect}</span>`;

        let dignityBadge = `<span class="badge-status" style="color:var(--text-muted)">${UI_TEXT.dignityNormal}</span>`;
        if (UCHCHA_RASHIS[pName] === state.rashi) {
          dignityBadge = `<span class="badge-status badge-uchha-tbl">${UI_TEXT.dignityUchcha}</span>`;
        } else if (NEECHA_RASHIS[pName] === state.rashi) {
          dignityBadge = `<span class="badge-status badge-neecha-tbl">${UI_TEXT.dignityNeecha}</span>`;
        } else if (
          (pName === "Sun" && state.rashi === 5) ||
          (pName === "Mars" && (state.rashi === 1 || state.rashi === 8)) ||
          (pName === "Mercury" && state.rashi === 3) ||
          (pName === "Jupiter" && (state.rashi === 9 || state.rashi === 12)) ||
          (pName === "Venus" && (state.rashi === 2 || state.rashi === 7)) ||
          (pName === "Saturn" && (state.rashi === 10 || state.rashi === 11))
        ) {
          dignityBadge = `<span class="badge-status badge-swakshetra-tbl">${UI_TEXT.dignitySwakshetra}</span>`;
        }

        const combustionBadge = state.isCombust
          ? `<span class="badge-status badge-combust-tbl">${UI_TEXT.combustOn}</span>`
          : `<span class="badge-status" style="color:var(--text-muted)">${UI_TEXT.combustOff}</span>`;

        let eclipseBadge = `<span class="badge-status" style="color:var(--text-muted)">—</span>`;
        if (activeEv && activeEv.isSuryaGrahan && pName === "Sun") {
          eclipseBadge = `<span class="badge-status badge-grahan-tbl">${UI_TEXT.eclipseSurya}</span>`;
        } else if (activeEv && activeEv.isGrahan && activeEv.planet === pName) {
          eclipseBadge = `<span class="badge-status badge-grahan-tbl">${UI_TEXT.eclipseOther}</span>`;
        }

        html += `
          <tr class="graha-row ${isHighlighted ? 'graha-row-highlight' : ''}">
            <td>
              <span style="color:${cfg?.stroke || '#fff'}; font-weight:700; margin-right:5px;">●</span>
              <strong>${UI_TEXT.getPlanetName(pName)}</strong>
            </td>
            <td>${rashiName}</td>
            <td><strong>${UI_TEXT.housePrefix}${house}</strong></td>
            <td>${motionBadge}</td>
            <td>${dignityBadge}</td>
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
      if (UI_TEXT.isUchchaTitle(title)) return `<span class="dignity-pill-uchha">${UI_TEXT.pillUchcha}</span>`;
      if (UI_TEXT.isNeechaTitle(title)) return `<span class="dignity-pill-neecha">${UI_TEXT.pillNeecha}</span>`;
      return "";
    }

    renderEventsFeed() {
      if (!this.dom.eventsList) return;
      const { PLANETARY_EVENTS, GRAHA_CONFIG, UI_TEXT } = this.data;
      this.dom.eventsList.innerHTML = "";

      PLANETARY_EVENTS.forEach((event, idx) => {
        const item = document.createElement("div");
        item.className = "event-item";
        item.id = `event-card-${idx}`;
        item.dataset.index = idx;

        const badgeClass = this.getBadgeClass(event.changeType);
        const dignityTag = this.getDignityTag(event.title);

        item.innerHTML = `
          <div class="event-meta-line">
            <span class="planet-chip">
              <span style="color: ${GRAHA_CONFIG[event.planet]?.stroke || '#fff'}">●</span>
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

      if (this.dom.eventCountBadge) {
        this.dom.eventCountBadge.textContent = UI_TEXT.eventCount(PLANETARY_EVENTS.length);
      }
    }

    navigateEvent(step) {
      const { PLANETARY_EVENTS } = this.data;
      const nextIdx = this.activeEventIndex + step;
      if (nextIdx >= -1 && nextIdx < PLANETARY_EVENTS.length) {
        this.jumpToEvent(nextIdx);
      }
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
      this.highlightActiveEventCard();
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
                <span style="color: #fbbf24">●</span> ${UI_TEXT.spotlightBaselineChip}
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
              <span style="color: ${GRAHA_CONFIG[ev.planet]?.stroke || '#fff'}">●</span>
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
      if (this.dom.btnPrev) {
        this.dom.btnPrev.disabled = (this.activeEventIndex <= -1);
      }
      if (this.dom.btnNext) {
        this.dom.btnNext.disabled = (this.activeEventIndex >= PLANETARY_EVENTS.length - 1);
      }

      if (this.activeEventIndex === -1) {
        if (this.dom.displayDateTop) this.dom.displayDateTop.textContent = "2026-11-10";
        return;
      }

      const ev = PLANETARY_EVENTS[this.activeEventIndex];
      if (this.dom.displayDateTop) this.dom.displayDateTop.textContent = ev.date;
    }

    highlightActiveEventCard() {
      document.querySelectorAll(".event-item").forEach(el => el.classList.remove("active-event"));
      if (this.activeEventIndex >= 0) {
        const activeCard = document.getElementById(`event-card-${this.activeEventIndex}`);
        const container = this.dom.eventsList;
        if (activeCard && container) {
          activeCard.classList.add("active-event");
          const cardTop = activeCard.offsetTop;
          const containerTop = container.offsetTop;
          container.scrollTo({ top: cardTop - containerTop - 12, behavior: "smooth" });
        }
      } else if (this.activeEventIndex === -1 && this.dom.eventsList) {
        this.dom.eventsList.scrollTo({ top: 0, behavior: "smooth" });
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
