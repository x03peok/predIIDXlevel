(function () {
  "use strict";

  document.addEventListener("DOMContentLoaded", () => {
    const core = window.CpiDifficultyPagesCore;
    const charts = window.__DIFFICULTY_CHARTS__;
    const groupsElement = document.getElementById("difficultyPageGroups");
    const emptyMessage = document.getElementById("difficultyPageEmpty");
    const countElement = document.getElementById("difficultyPageCount");
    const sortButton = document.getElementById("difficultyPageSort");
    const individualChartsInput = document.getElementById("difficultyIncludeIndividualCharts");
    const scrollTopButton = document.getElementById("scrollTopButton");
    const registerLink = document.querySelector("[data-difficulty-record-link]");
    if (!core || !Array.isArray(charts) || !groupsElement || !emptyMessage || !countElement || !sortButton || !scrollTopButton) return;

    const level = Number(document.body.dataset.difficultyLevel);
    const validLevels = new Set([8, 9, 10, 11, 12]);
    const validModes = new Set(["easy", "normal", "hard"]);
    const state = { platform: "ac", mode: "normal", sort: "asc" };

    function migrateLegacyLevelQuery() {
      const current = new URL(window.location.href);
      if (!current.searchParams.has("levels")) return false;
      const selected = current.searchParams.get("levels").split(",").map(Number)
        .filter(value => validLevels.has(value));
      current.searchParams.delete("levels");
      if (selected.length === 1 && selected[0] !== level) {
        current.pathname = current.pathname.replace(/sp(?:8|9|10|11|12)\.html$/, "sp" + selected[0] + ".html");
        window.location.replace(current.href);
        return true;
      }
      window.history.replaceState({}, "", current);
      return false;
    }

    function readUrl() {
      const params = new URL(window.location.href).searchParams;
      state.platform = params.get("platform") === "inf" ? "inf" : "ac";
      state.mode = validModes.has(params.get("mode")) ? params.get("mode") : "normal";
      state.sort = params.get("sort") === "desc" ? "desc" : "asc";
    }

    function writeUrl(push) {
      const next = new URL(window.location.href);
      if (state.platform === "ac") next.searchParams.delete("platform");
      else next.searchParams.set("platform", state.platform);
      if (state.mode === "normal") next.searchParams.delete("mode");
      else next.searchParams.set("mode", state.mode);
      if (state.sort === "asc") next.searchParams.delete("sort");
      else next.searchParams.set("sort", state.sort);
      next.searchParams.delete("levels");
      window.history[push ? "pushState" : "replaceState"]({}, "", next);
    }

    function navigateToLevel(nextLevel) {
      if (!validLevels.has(nextLevel) || nextLevel === level) return;
      const next = new URL(window.location.href);
      next.pathname = next.pathname.replace(/sp(?:8|9|10|11|12)\.html$/, "sp" + nextLevel + ".html");
      next.searchParams.delete("levels");
      window.location.assign(next.href);
    }

    function renderSongList(items, headingId) {
      const list = document.createElement("ul");
      list.className = "pred-summary__songs";
      list.setAttribute("aria-labelledby", headingId);
      for (const chart of items) {
        const difficulty = String(chart.difficulty).toUpperCase();
        const label = core.difficultyLabels[difficulty] ?? difficulty;
        const link = document.createElement("a");
        link.className = "pred-summary__song chart-link difficulty--" + difficulty.toLowerCase();
        const destination = new URL("../chart-pages/" + encodeURIComponent(String(chart.id)) + ".html", window.location.href);
        if (state.platform === "inf") destination.searchParams.set("platform", "inf");
        destination.searchParams.set("list", "sp" + level);
        destination.searchParams.set("listPlatform", state.platform);
        destination.searchParams.set("listLamp", state.mode);
        destination.searchParams.set("listSort", state.sort);
        link.href = destination.href;
        link.textContent = chart.title;
        link.setAttribute("aria-label", chart.title + " [" + label + "]");
        const item = document.createElement("li");
        item.append(link);
        const strongFeatures = core.getStrongFeatures(chart.features);
        if (strongFeatures.length) {
          const tooltipText = strongFeatures.join(" | ");
          const tooltipId = "difficultyFeatureTooltip" + chart.id;
          const warning = document.createElement("button");
          warning.type = "button";
          warning.className = "difficulty-page__feature-warning";
          warning.dataset.featureWarning = "";
          warning.textContent = "⚠️";
          warning.setAttribute("aria-label", "Feature: " + tooltipText);
          warning.setAttribute("aria-controls", tooltipId);
          warning.setAttribute("aria-expanded", "false");
          const tooltip = document.createElement("span");
          tooltip.id = tooltipId;
          tooltip.className = "difficulty-page__feature-tooltip";
          tooltip.setAttribute("role", "tooltip");
          tooltip.textContent = tooltipText;
          item.append(warning, tooltip);
        }
        list.append(item);
      }
      return list;
    }

    function renderGroups(selectedCharts) {
      const groups = core.buildGroups(selectedCharts, state.platform, state.mode, state.sort);
      const fragment = document.createDocumentFragment();
      groups.forEach(({ bin, charts: items }, index) => {
        const section = document.createElement("section");
        section.className = "pred-summary__group";
        const heading = document.createElement("h2");
        heading.className = "pred-summary__heading";
        heading.id = "difficultySummaryGroup" + index;
        heading.textContent = bin === null ? "未算出" : (bin / 10).toFixed(1);
        if (bin !== null) heading.style.setProperty("--numeric-color", core.getPredColor(bin / 10));
        section.setAttribute("aria-labelledby", heading.id);
        const binLabel = document.createElement("div");
        binLabel.className = "pred-summary__bin-label";
        const binCount = document.createElement("span");
        binCount.className = "pred-summary__bin-count";
        binCount.textContent = items.length.toLocaleString() + "譜面";
        binLabel.append(heading, binCount);
        section.append(binLabel, renderSongList(items, heading.id));
        fragment.append(section);
      });
      groupsElement.replaceChildren(fragment);
      emptyMessage.hidden = groups.length > 0;
      emptyMessage.textContent = "該当する譜面はありません。";
      return groups.reduce((total, group) => total + group.charts.length, 0);
    }

    function render() {
      document.body.dataset.platform = state.platform;
      if (registerLink) {
        const destination = new URL("../record.html", window.location.href);
        destination.searchParams.set("platform", state.platform);
        registerLink.href = destination.href;
      }
      document.querySelectorAll("[data-difficulty-platform]").forEach(button => {
        button.setAttribute("aria-pressed", String(button.dataset.difficultyPlatform === state.platform));
      });
      document.querySelectorAll("[data-difficulty-level]").forEach(input => {
        input.checked = Number(input.value) === level;
      });
      document.querySelectorAll("[data-difficulty-mode]").forEach(input => {
        input.checked = input.dataset.difficultyMode === state.mode;
      });

      const selectedCharts = charts.filter(chart => Number(chart.level) === level);
      const availableCharts = core.filterCharts(selectedCharts, state.platform);
      const displayedCharts = individualChartsInput?.checked === false
        ? selectedCharts.filter(chart => core.getStrongFeatures(chart.features).length === 0)
        : selectedCharts;
      const displayed = renderGroups(displayedCharts);
      countElement.textContent = displayed.toLocaleString() + "件表示 / " + availableCharts.length.toLocaleString() + "件中";
      const descending = state.sort === "desc";
      sortButton.textContent = "Pred " + (descending ? "降順↓" : "昇順↑");
      sortButton.setAttribute("aria-pressed", String(descending));
      sortButton.setAttribute("aria-label", "Predの並び順を" + (descending ? "昇順" : "降順") + "に切り替える");
    }

    document.querySelectorAll("[data-difficulty-platform]").forEach(button => {
      button.addEventListener("click", () => {
        state.platform = button.dataset.difficultyPlatform;
        writeUrl(true);
        render();
      });
    });
    document.querySelectorAll("[data-difficulty-level]").forEach(input => {
      input.addEventListener("change", () => navigateToLevel(Number(input.value)));
    });
    document.querySelectorAll("[data-difficulty-mode]").forEach(input => {
      input.addEventListener("change", () => {
        if (!input.checked) return;
        state.mode = input.dataset.difficultyMode;
        writeUrl(true);
        render();
      });
    });
    individualChartsInput?.addEventListener("change", render);
    sortButton.addEventListener("click", () => {
      state.sort = state.sort === "asc" ? "desc" : "asc";
      writeUrl(true);
      render();
    });
    function alignFeatureTooltip(button) {
      const item = button.closest("li");
      if (!item) return;
      item.dataset.featureTooltipAlign = button.getBoundingClientRect().left > window.innerWidth / 2 ? "right" : "left";
    }
    document.addEventListener("pointerover", event => {
      const trigger = event.target?.closest?.("[data-feature-warning]");
      if (trigger) alignFeatureTooltip(trigger);
    });
    document.addEventListener("click", event => {
      const trigger = event.target?.closest?.("[data-feature-warning]") ?? null;
      const opening = trigger && trigger.getAttribute("aria-expanded") !== "true";
      document.querySelectorAll("[data-feature-warning]").forEach(button => {
        button.setAttribute("aria-expanded", String(button === trigger && opening));
        if (button === trigger && opening) alignFeatureTooltip(button);
        else button.closest("li")?.removeAttribute("data-feature-tooltip-align");
      });
    });
    document.addEventListener("keydown", event => {
      if (event.key !== "Escape") return;
      document.querySelectorAll('[data-feature-warning][aria-expanded="true"]').forEach(button => {
        button.setAttribute("aria-expanded", "false");
        button.blur();
      });
    });
    scrollTopButton.addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    window.addEventListener("scroll", () => {
      scrollTopButton.hidden = window.scrollY <= 0;
    }, { passive: true });
    window.addEventListener("popstate", () => {
      readUrl();
      render();
    });

    if (migrateLegacyLevelQuery()) return;
    readUrl();
    render();
    writeUrl(false);
    scrollTopButton.hidden = window.scrollY <= 0;
  });
})();
