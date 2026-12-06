"use strict";

(() => {
  const thresholds = [
    { key: "easy", rank: 3, predKey: "easy_pred_skill", label: "EASY", predLabel: "イージーPred" },
    { key: "clear", rank: 4, predKey: "calibrated_pred_skill", label: "CLEAR", predLabel: "ノマゲPred" },
    { key: "hard", rank: 5, predKey: "hard_pred_skill", label: "HARD", predLabel: "ハードPred" },
  ];
  const statusRanks = Object.freeze({
    unregistered: 0,
    unowned: 0,
    "no-play": 0,
    failed: 1,
    assisted: 2,
    easy: 3,
    clear: 4,
    hard: 5,
  });
  const excludedSources = new Set([
    "updatedat-backfill",
    "backup-import",
    "backup-undo",
    "legacy-updatedat",
  ]);
  const displayTargetCount = 6;
  const milestoneRanks = Object.freeze({ major: 2, regular: 1 });

  function selectDailyAchievements(candidates, additionalMajorCount = 0) {
    const items = Array.isArray(candidates) ? candidates : [];
    const major = items.filter((candidate) => candidate.milestone?.kind === "major");
    const regular = items.filter((candidate) => candidate.milestone?.kind !== "major");
    const reserved = Number.isFinite(Number(additionalMajorCount))
      ? Math.max(0, Math.floor(Number(additionalMajorCount)))
      : 0;
    return [
      ...major,
      ...regular.slice(0, Math.max(0, displayTargetCount - major.length - reserved)),
    ];
  }

  function getNumber(value) {
    const text = String(value ?? "").trim();
    if (!text) return null;
    const number = Number(text);
    return Number.isFinite(number) ? number : null;
  }

  function normalizeStatus(value) {
    const status = String(value ?? "").trim().toLowerCase();
    return Object.hasOwn(statusRanks, status) ? status : "unregistered";
  }

  function normalizeFeature(value) {
    return String(value ?? "").trim().replace(/\+{1,2}$/, "");
  }

  function compareEvents(left, right) {
    const leftTime = new Date(left?.changedAt ?? left?.updatedAt).getTime();
    const rightTime = new Date(right?.changedAt ?? right?.updatedAt).getTime();
    const leftValid = Number.isFinite(leftTime);
    const rightValid = Number.isFinite(rightTime);
    if (leftValid && rightValid && leftTime !== rightTime) return leftTime - rightTime;
    if (leftValid !== rightValid) return leftValid ? -1 : 1;
    const leftId = Number(left?.id);
    const rightId = Number(right?.id);
    if (Number.isFinite(leftId) && Number.isFinite(rightId) && leftId !== rightId) {
      return leftId - rightId;
    }
    return String(left?.id ?? "").localeCompare(String(right?.id ?? ""));
  }

  function addCategory(categories, descriptorsByChart, chartId, category) {
    let current = categories.get(category.key);
    if (!current) {
      current = { ...category };
      categories.set(category.key, current);
    }
    if (!descriptorsByChart.has(chartId)) descriptorsByChart.set(chartId, []);
    descriptorsByChart.get(chartId).push(category);
  }

  function buildCatalog(rows, featureNone = "特徴なし") {
    const categories = new Map();
    const descriptorsByChart = new Map();
    const rowByChartId = new Map();
    const seenChartIds = new Set();

    for (const row of Array.isArray(rows) ? rows : []) {
      const chartId = String(row?.chart_id ?? row?.chartId ?? "").trim();
      const level = getNumber(row?.original_level ?? row?.level);
      if (!/^\d+$/.test(chartId) || level === null || seenChartIds.has(chartId)) continue;
      seenChartIds.add(chartId);
      rowByChartId.set(chartId, row);

      const features = [...new Set(String(row?.features ?? "")
        .split("、")
        .map(normalizeFeature)
        .filter((feature) => feature && feature !== featureNone))];

      for (const threshold of thresholds) {
        const pred = getNumber(row?.[threshold.predKey]);
        const levelKey = `level|${level}|${threshold.key}`;
        addCategory(categories, descriptorsByChart, chartId, {
          key: levelKey,
          family: "level",
          level,
          label: `☆${level} ${threshold.label}`,
          threshold: threshold.key,
          thresholdRank: threshold.rank,
          pred,
        });

        if (pred !== null) {
          const cents = Math.round(pred * 100);
          const band = Math.floor(cents / 20);
          const lower = band * 0.2;
          const upper = (band + 1) * 0.2;
          const predKey = `pred|${threshold.key}|${band}`;
          addCategory(categories, descriptorsByChart, chartId, {
            key: predKey,
            family: "pred",
            label: `${threshold.predLabel} ${lower.toFixed(1)}-${upper.toFixed(1)}`,
            threshold: threshold.key,
            thresholdRank: threshold.rank,
            pred,
          });
        }

        for (const feature of features) {
          const featureKey = `feature|${level}|${feature}|${threshold.key}`;
          addCategory(categories, descriptorsByChart, chartId, {
            key: featureKey,
            family: "feature",
            level,
            feature,
            label: `☆${level} ${feature} ${threshold.label}`,
            threshold: threshold.key,
            thresholdRank: threshold.rank,
            pred,
          });
        }
      }
    }

    return { categories, descriptorsByChart, rowByChartId };
  }

  function countCategories(catalog, statuses) {
    const counts = new Map();
    for (const [chartId, descriptors] of catalog.descriptorsByChart) {
      const rank = statusRanks[normalizeStatus(statuses.get(chartId))] ?? 0;
      if (!rank) continue;
      for (const descriptor of descriptors) {
        if (rank >= descriptor.thresholdRank) {
          counts.set(descriptor.key, (counts.get(descriptor.key) ?? 0) + 1);
        }
      }
    }
    return counts;
  }

  function getMilestone(before, after) {
    const important = [];
    if (before < 1 && after >= 1) important.push(1);
    for (let value = Math.max(50, Math.ceil((before + 1) / 50) * 50); value <= after; value += 50) {
      if (value > before) important.push(value);
    }
    if (important.length) return { kind: "major", value: Math.max(...important) };

    const regular = [];
    for (let value = Math.ceil((before + 1) / 10) * 10; value <= after; value += 10) {
      if (value > before && value % 50 !== 0) regular.push(value);
    }
    return regular.length ? { kind: "regular", value: Math.max(...regular) } : null;
  }

  function isExcludedSource(event) {
    return excludedSources.has(String(event?.source ?? "").trim().toLowerCase());
  }

  function groupDayEvents(events) {
    const groups = new Map();
    for (const event of events) {
      const chartId = String(event?.chartId ?? "").trim();
      const dateKey = String(event?.cycleKey ?? "").trim();
      if (!/^\d+$/.test(chartId) || !/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) continue;
      if (!groups.has(chartId)) groups.set(chartId, []);
      groups.get(chartId).push(event);
    }
    for (const list of groups.values()) list.sort(compareEvents);
    return groups;
  }

  function buildDayCandidates(catalog, beforeStatuses, afterStatuses, beforeCounts, afterCounts, dateKey, randomRank) {
    const gainedByCategory = new Map();
    const improvedCharts = new Set();

    for (const [chartId, descriptors] of catalog.descriptorsByChart) {
      const beforeRank = statusRanks[normalizeStatus(beforeStatuses.get(chartId))] ?? 0;
      const afterRank = statusRanks[normalizeStatus(afterStatuses.get(chartId))] ?? 0;
      if (afterRank > beforeRank) improvedCharts.add(chartId);
      if (beforeRank === afterRank) continue;

      for (const descriptor of descriptors) {
        const wasIncluded = beforeRank >= descriptor.thresholdRank;
        const isIncluded = afterRank >= descriptor.thresholdRank;
        if (wasIncluded || !isIncluded) continue;
        if (!gainedByCategory.has(descriptor.key)) gainedByCategory.set(descriptor.key, new Map());
        gainedByCategory.get(descriptor.key).set(chartId, descriptor.pred);
      }
    }

    const candidates = [];
    for (const [key, category] of catalog.categories) {
      const before = beforeCounts.get(key) ?? 0;
      const after = afterCounts.get(key) ?? 0;
      const delta = after - before;
      if (delta <= 0) continue;

      const gains = gainedByCategory.get(key) ?? new Map();
      if (!gains.size) continue;
      const milestone = getMilestone(before, after);
      if (!milestone) continue;

      const validPreds = [...gains.values()].filter((value) => value !== null);
      const maxPred = validPreds.length ? Math.max(...validPreds) : null;
      const coverage = gains.size / Math.max(1, improvedCharts.size);
      const candidate = {
        ...category,
        dateKey,
        before,
        after,
        gains: [...gains.keys()],
        milestone,
        milestoneRank: milestoneRanks[milestone.kind],
        coverage,
        maxPred,
      };
      candidate.tieRank = randomRank?.(dateKey, category.family, key) ?? "";
      candidates.push(candidate);
    }

    const firstLevelByLevel = new Map();
    const firstFeatureByCategory = new Map();
    for (const candidate of candidates) {
      if (candidate.milestone.value !== 1) continue;
      if (candidate.family === "level") {
        const previous = firstLevelByLevel.get(candidate.level);
        if (!previous || candidate.thresholdRank > previous.thresholdRank) {
          firstLevelByLevel.set(candidate.level, candidate);
        }
      }
      if (candidate.family === "feature") {
        const featureKey = `${candidate.level}|${candidate.feature}`;
        const previous = firstFeatureByCategory.get(featureKey);
        if (!previous || candidate.thresholdRank > previous.thresholdRank) {
          firstFeatureByCategory.set(featureKey, candidate);
        }
      }
    }

    const filteredCandidates = candidates.filter((candidate) => {
      if (candidate.family === "level" && candidate.milestone.value === 1) {
        return firstLevelByLevel.get(candidate.level) === candidate;
      }
      if (candidate.family === "feature" && candidate.milestone.value === 1) {
        const featureKey = `${candidate.level}|${candidate.feature}`;
        if (firstFeatureByCategory.get(featureKey) !== candidate) return false;
        const firstLevel = firstLevelByLevel.get(candidate.level);
        if (!firstLevel) return true;
        const firstLevelGainIds = new Set(firstLevel.gains);
        return !candidate.gains.some((chartId) => firstLevelGainIds.has(chartId));
      }
      return true;
    });

    const compareCandidates = (left, right) => {
      if (left.milestoneRank !== right.milestoneRank) return right.milestoneRank - left.milestoneRank;
      if (left.coverage !== right.coverage) return right.coverage - left.coverage;
      if (left.maxPred === null && right.maxPred !== null) return 1;
      if (left.maxPred !== null && right.maxPred === null) return -1;
      if (left.maxPred !== null && right.maxPred !== null && left.maxPred !== right.maxPred) {
        return right.maxPred - left.maxPred;
      }
      return String(left.tieRank).localeCompare(String(right.tieRank));
    };

    const ranked = filteredCandidates.sort(compareCandidates);
    return selectDailyAchievements(ranked);
  }

  function buildDailyAchievements({ rows, records, events, randomRank, featureNone } = {}) {
    const catalog = buildCatalog(rows, featureNone);
    const statuses = new Map();
    for (const record of Array.isArray(records) ? records : []) {
      const chartId = String(record?.chartId ?? record?.chart_id ?? "").trim();
      if (/^\d+$/.test(chartId)) statuses.set(chartId, normalizeStatus(record?.status));
    }

    const eventsByDate = new Map();
    for (const event of Array.isArray(events) ? events : []) {
      const dateKey = String(event?.cycleKey ?? "").trim();
      const chartId = String(event?.chartId ?? "").trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey) || !catalog.rowByChartId.has(chartId)) continue;
      if (!eventsByDate.has(dateKey)) eventsByDate.set(dateKey, []);
      eventsByDate.get(dateKey).push(event);
    }

    const results = new Map();
    const dateKeys = [...eventsByDate.keys()].sort((left, right) => right.localeCompare(left));
    for (const dateKey of dateKeys) {
      const dayEvents = eventsByDate.get(dateKey).slice().sort(compareEvents);
      const groups = groupDayEvents(dayEvents);
      const afterStatuses = new Map(statuses);
      for (const [chartId, group] of groups) {
        afterStatuses.set(chartId, normalizeStatus(group.at(-1)?.afterStatus));
      }

      const historicalBeforeStatuses = new Map(afterStatuses);
      const effectiveBeforeStatuses = new Map(afterStatuses);
      for (const [chartId, group] of groups) {
        for (let index = group.length - 1; index >= 0; index -= 1) {
          const event = group[index];
          const previous = String(event?.source ?? "").trim().toLowerCase() === "updatedat-backfill"
            ? normalizeStatus(event?.afterStatus)
            : normalizeStatus(event?.beforeStatus);
          historicalBeforeStatuses.set(chartId, previous);
        }

        let lastBarrier = -1;
        group.forEach((event, index) => {
          if (isExcludedSource(event)) lastBarrier = index;
        });
        if (lastBarrier < 0) {
          effectiveBeforeStatuses.set(chartId, normalizeStatus(group[0]?.beforeStatus));
          continue;
        }
        const afterBarrier = group.slice(lastBarrier + 1).filter((event) => !isExcludedSource(event));
        const baseline = afterBarrier.length
          ? normalizeStatus(afterBarrier[0]?.beforeStatus)
          : normalizeStatus(group[lastBarrier]?.afterStatus);
        effectiveBeforeStatuses.set(chartId, baseline);
      }

      const beforeCounts = countCategories(catalog, effectiveBeforeStatuses);
      const afterCounts = countCategories(catalog, afterStatuses);
      const candidates = buildDayCandidates(
        catalog,
        effectiveBeforeStatuses,
        afterStatuses,
        beforeCounts,
        afterCounts,
        dateKey,
        randomRank,
      );
      if (candidates.length) results.set(dateKey, candidates);
      statuses.clear();
      for (const [chartId, status] of historicalBeforeStatuses) statuses.set(chartId, status);
    }
    return results;
  }

  function hashTieRank(seed, value) {
    let hash = 14695981039346656037n;
    const text = String(seed) + "|" + String(value);
    for (let index = 0; index < text.length; index += 1) {
      hash ^= BigInt(text.charCodeAt(index));
      hash = BigInt.asUintN(64, hash * 1099511628211n);
    }
    return hash.toString(16).padStart(16, "0");
  }

  window.cpiGrowthAchievements = Object.freeze({
    buildDailyAchievements,
    hashTieRank,
    selectDailyAchievements,
  });
})();
