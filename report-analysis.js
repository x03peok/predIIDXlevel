"use strict";

window.cpiReportAnalysis = (function createReportAnalysis() {
  const pred = window.cpiPrediction;
  const search = window.cpiSimilarSearch;
  const featureData = window.__FEATURE_DATA__;
  const names = featureData.features;
  const levels = [8, 9, 10, 11, 12];
  const statuses = ["failed", "assisted", "easy", "clear", "hard"];
  const thresholds = { easy: "easy", normal: "clear", hard: "hard" };
  const versions = platform => platform === "both" ? ["ac", "inf"] : [platform];
  const vector = (row, mode) => pred.featureVector(row, mode, names);
  const baseName = tag => tag.replace(/\++$/, "");
  const rawBand = x => Math.floor(Math.round(x.raw * 100) / 20);
  const has = (item, name) => item.r.tags.includes(name);
  const modeKeys = Object.fromEntries(search.modes.map(key => [key, { key }]));

  function profile(catalog, byVersion, platform, excludedPacks) {
    const records = new Map();
    const order = ["unowned", "unregistered", "no-play", ...statuses];
    const rows = [];
    for (const row of catalog) {
      const valid = versions(platform).filter(v => row.platforms.includes(v) &&
        (v !== "inf" || !excludedPacks.has(row.id)));
      if (!valid.length) continue;
      const lamp = v => byVersion[v].get(row.id)?.status ?? "unregistered";
      valid.sort((a, b) => order.indexOf(lamp(b)) - order.indexOf(lamp(a)));
      const best = byVersion[valid[0]].get(row.id);
      if (best) records.set(row.id, best);
      const playable = valid.filter(v => lamp(v) !== "unowned");
      const tags = row.features.split("、").map(baseName).filter(name => names.includes(name));
      rows.push({ ...row, playable, tags, chart_id: row.id, ...row.pred });
    }
    const analyze = window.cpiCreateTargetAnalysis({
      rows, featureNames: names, featureVector: vector, predModes: modeKeys,
      number: value => Number.isFinite(value) ? value : null,
    });
    const hasData = [...records.values()].some(r => statuses.includes(r.status) || r.status === "no-play");
    return { rows, platform, records, analyze, hasData };
  }

  // Match My Target's difficulty bands. A missing model is not a zero chance.
  function band(probability) {
    if (!Number.isFinite(probability)) return -1;
    return probability > .75 ? 0 : probability >= .6 ? 1 : probability >= .4 ? 2 : probability >= .25 ? 3 : 4;
  }

  function summarize(items) {
    const done = items.filter(x => x.done);
    const remaining = items.filter(x => !x.done);
    const lower = remaining.filter(x => x.played);
    const noPlay = remaining.filter(x => x.st === "no-play").length;
    const unregistered = items.filter(x => x.st === "unregistered").length;
    const unknown = unregistered;
    const byLevel = levels.map(level => {
      const group = items.filter(x => x.r.level === level);
      return { level, total: group.length, done: group.filter(x => x.done).length };
    }).filter(row => row.total);
    const largest = Math.max(0, ...byLevel.map(row => row.total));
    const mainLevels = byLevel.filter(row => row.total === largest).map(row => row.level);
    return { total: items.length, done, remaining, lower, noPlay, unregistered, unknown, byLevel, mainLevels };
  }

  // Same lamp, same unadjusted 0.2-Pred band. Balance the two groups within each
  // band so a different mix of easy/hard charts cannot create a spurious gap.
  function compareTraits(played, analysis) {
    return names.map((name, index) => {
      const bins = new Map();
      for (const x of played) {
        const key = rawBand(x);
        if (!bins.has(key)) bins.set(key, [[0, 0], [0, 0]]);
        const counts = bins.get(key)[Number(has(x, name))];
        counts[0] += Number(x.done);
        counts[1]++;
      }
      let weight = 0, on = 0, off = 0, withCount = 0, withoutCount = 0;
      for (const [[a, countA], [b, countB]] of bins.values()) {
        const w = Math.min(countA, countB);
        if (!w) continue;
        weight += w;
        on += w * b / countB;
        off += w * a / countA;
        withCount += countB;
        withoutCount += countA;
      }
      const delta = Number.isFinite(analysis.deltas?.[index]) ? analysis.deltas[index] : 0;
      const score = analysis.model ? Math.max(0, Math.min(100, 50 - delta * 100)) : 50;
      if (!weight) return { name, weight, gap: null, sign: "missing", score };
      const withRate = Math.round(100 * on / weight);
      const withoutRate = Math.round(100 * off / weight);
      const gap = withRate - withoutRate;
      // A rate gap alone is descriptive. Require corroboration by My Page's
      // 45/55 feature score and don't generalize from a single comparison.
      let sign = "mixed";
      if (weight > 1 && gap < 0 && score <= 45) sign = "weak";
      if (weight > 1 && gap > 0 && score >= 55) sign = "strong";
      return { name, weight, withRate, withoutRate, withCount, withoutCount, gap, sign, score };
    }).sort((a, b) => b.score - a.score);
  }

  function readMode(profile, mode, answers) {
    const { rows, records, analyze } = profile;
    let data = records;
    if (!analyze(records).modelsByMode[mode] && Object.keys(answers).length) {
      data = new Map(records);
      for (const row of rows) {
        if (!data.has(row.id) && statuses.includes(answers[row.id])) data.set(row.id, { status: answers[row.id] });
      }
    }
    const analysis = analyze(data);
    const model = analysis.modelsByMode[mode];
    const bounds = analysis.boundsByMode[mode];
    const goal = statuses.indexOf(thresholds[mode]);
    const items = rows.map(r => {
      const st = data.get(r.id)?.status || "unregistered";
      const index = statuses.indexOf(st);
      const raw = r.pred[mode];
      const adj = model ? pred.adjustPred(raw, vector(r, mode), analysis.deltas) : null;
      const probability = pred.probability(model, adj);
      return { r, st, raw, adj, probability, b: band(probability), played: index >= 0, done: index >= goal };
    });
    const usable = items.filter(x => x.r.playable.length && Number.isFinite(x.raw));
    const played = usable.filter(x => x.played);
    const traits = compareTraits(played, analysis);
    const near = summarize(usable.filter(x => x.b === 2));
    const stretch = summarize(usable.filter(x => x.b === 3));
    const ranges = [null, pred.probabilityRange(model, bounds, .6, .75),
      pred.probabilityRange(model, bounds), pred.probabilityRange(model, bounds, .25, .4)];
    return {
      mode, model, ranges, near, stretch, traits, usable, played, items, deltas: analysis.deltas,
      sampleCount: data.size - records.size,
      stepUp: !!model && (stretch.done.length > 0 || (near.total > 0 && !near.remaining.length)),
    };
  }

  function referenceItem(row, z) {
    if (!row) return null;
    const r = {
      ...row,
      id: String(row.id ?? row.chart_id),
      chart_id: String(row.chart_id ?? row.id),
      tags: row.tags || String(row.features || "").split("、").map(baseName).filter(name => names.includes(name)),
      playable: row.playable || row.platforms || [],
    };
    const raw = row.pred?.[z.mode] ?? row[z.mode];
    const adj = z.model && Number.isFinite(raw) ? pred.adjustPred(raw, vector(r, z.mode), z.deltas) : null;
    const probability = pred.probability(z.model, adj);
    return { r, st: "unregistered", raw, adj, probability, b: band(probability), played: false, done: false, referenceOnly: true };
  }

  function goalsFor(z, state, course, referenceRows) {
    const target = z.items.find(x => x.r.id === state.chart);
    // Stage Pred is a course benchmark, never a chart to adjust for the player.
    const limit = z.ranges[2]?.max;
    const chartById = new Map(referenceRows.map(row => [String(row.id ?? row.chart_id), row]));
    const stages = course.map(c => {
      const id = String(c.chart_id);
      const x = z.items.find(item => item.r.id === id) || referenceItem(chartById.get(id), z);
      const benchmark = Number(c.pred) > 0 && Number.isFinite(+c.pred) ? +c.pred : null;
      const adjustment = Number.isFinite(x?.adj) && Number.isFinite(x.raw)
        ? Math.round(x.adj * 100) - Math.round(x.raw * 100) : null;
      const weakTags = z.traits.filter(t => t.sign === "weak" && x && has(x,t.name)).map(t => t.name);
      return { c, x, benchmark, adjustment, weakTags, marked: state.stages.includes(c.stage),
        high: benchmark !== null && Number.isFinite(limit) && benchmark > limit };
    });
    const high = stages.filter(t => t.high);
    const broad = high.length >= 2;
    const priorities = stages.filter(t => t.marked || t.weakTags.length || t.high)
      .sort((a,b) => Number(b.marked)-Number(a.marked) || b.weakTags.length-a.weakTags.length ||
        Number(b.high)-Number(a.high) || (b.adjustment ?? 0)-(a.adjustment ?? 0) || b.benchmark-a.benchmark);
    const refs = state.goal === 1 ? [target].filter(Boolean)
      : [...priorities, ...stages.filter(t => !priorities.includes(t))].map(t => t.x).filter(Boolean);
    const weak = z.traits.filter(t => t.sign === "weak");
    const requested = state.goal === 3 && !state.traits.includes("?");
    const selected = requested ? z.traits.filter(t => state.traits.includes(t.name))
      : state.goal === 3 ? [weak.at(-1)].filter(Boolean)
      : weak.filter(t => refs.some(x => has(x, t.name)));
    const targetBefore = target ? band(pred.probability(z.model, target.raw)) : -1;
    return { target, targetBefore, stages, high, priorities, broad, refs, selected, requested };
  }

  function similarScores(profile, z, ref) {
    const scores = new Map();
    const midpoint = z.model ? (z.ranges[2].min + z.ranges[2].max) / 2 : ref.raw;
    const featureWeight = z.selected.some(t => t.sign === "weak" && has(ref, t.name)) ? "high" : "normal";
    const stage = z.stages.find(t => t.x === ref);
    const references = stage ? [["same", midpoint], ["same", stage.benchmark],
      ["same", stage.high ? (z.ranges[2].max + stage.benchmark)/2 : null]]
      : [["same", midpoint], ["easier", ref.raw]];
    for (const version of versions(profile.platform)) {
      for (const [direction, referencePred] of references) {
        if (!Number.isFinite(referencePred)) continue;
        // The exam chart may belong to another platform. Keep it as the reference,
        // while search.search filters candidate charts to the practice platform.
        const base = stage ? { ...ref.r, platforms: [version] } : ref.r;
        const hits = search.search(profile.rows, featureData, base, {
          platform: version, baseMode: z.mode, targetMode: z.mode, direction, referencePred, levels, featureWeight,
        });
        for (const hit of hits) {
          if (!hit.chart.playable.includes(version)) continue;
          scores.set(hit.chart.id, Math.min(scores.get(hit.chart.id) ?? Infinity, hit.score));
        }
      }
    }
    return scores;
  }

  function practicePair(pool, z, name) {
    const k = names.indexOf(name);
    const rows = pool.filter(x => featureData.charts[x.r.id]?.[featureData.modes.indexOf(z.mode)])
      .map(x => ({ x, v: vector(x.r, z.mode), raw: Math.round(x.raw * 100) }));
    const controls = rows.filter(a => !has(a.x, name));
    let best = null;
    for (const a of rows) {
      if (!has(a.x, name)) continue;
      for (const b of controls) {
        const distance = Math.abs(a.raw - b.raw);
        const contrast = a.v[k] - b.v[k];
        // Compare charts in the same unadjusted 0.2 Pred band.
        if (rawBand(a.x) !== rawBand(b.x) || contrast < 1) continue;
        let squared = 0, largest = 0, otherImpact = 0;
        for (let i = 0; i < names.length; i++) {
          if (i === k) continue;
          const diff = Math.abs(a.v[i] - b.v[i]);
          squared += diff * diff;
          largest = Math.max(largest, diff);
          otherImpact += diff * Math.abs(z.deltas[i] ?? 0);
        }
        if (largest >= contrast) continue;
        const impact = contrast * (z.deltas[k] ?? 0);
        // Don't let unrelated adjustments or the starting difficulty mask the contrast.
        if (impact && (otherImpact >= Math.abs(impact) ||
            (Math.round(a.x.adj * 100) - Math.round(b.x.adj * 100)) * impact <= 0)) continue;
        const adjustedGap = Math.abs(Math.round(a.x.adj * 100) - Math.round(b.x.adj * 100));
        const score = distance * 100 + otherImpact * 10 + Math.sqrt(squared) - adjustedGap * 2;
        if (!best || score < best.score) best = { high:a.x, low:b.x, score };
      }
    }
    return best;
  }

  // Pick for a purpose, not the first five entries in a sorted pool. The last
  // question is deliberately absent here: it changes the explanation only.
  function practice(profile, z, state) {
    const { goal } = state;
    const { target, stages, selected, near, stretch } = z;
    if (goal === 4 || (goal === 1 && (!target || target.done))) return [];
    const taken = new Set(stages.map(({ c }) => String(c.chart_id)));
    if (target) taken.add(target.r.id);
    const picks = [];
    const add = (item, purpose, details = {}) => {
      if (!item || taken.has(item.r.id)) return;
      taken.add(item.r.id);
      picks.push({ item, purpose, ...details });
    };
    const unused = list => list.filter(x => !taken.has(x.r.id));
    const middle = x => Math.abs(x.probability - .5);
    const byOpportunity = (a, b) => Number(a.done) - Number(b.done) ||
      middle(a) - middle(b) || a.r.id.localeCompare(b.r.id);
    const fit = z.usable.filter(x => x.b === 2);
    const gentle = z.usable.filter(x => x.b === 1);
    const above = z.usable.filter(x => x.b === 3);
    const fallback = state.baseChosen ? z.usable.filter(x => x.r.level === Number(state.base))
      .sort((a,b)=>a.raw-b.raw) : [];
    const anchor = fallback[Math.floor(fallback.length * ({start:.2,half:.5,most:.8}[state.progress] ?? .5))]?.raw;
    const best = list => unused(list).sort(byOpportunity)[0];

    if (goal === 0) {
      if (state.concern === "fill") {
        const unopened = near.remaining.filter(x => !x.played);
        for (const x of unopened.sort(byOpportunity).slice(0, 3)) add(x, "explore");
        return picks;
      }
      if (!z.model) {
        const nearby = unused(fallback).sort((a,b)=>Number(a.done)-Number(b.done) ||
          Math.abs(a.raw-anchor)-Math.abs(b.raw-anchor));
        for (const x of nearby.slice(0, 3)) add(x, "level");
        return picks;
      }
      const first = best(near.lower) || best(near.remaining);
      add(first, "fit");
      if (z.stepUp) add(best(stretch.remaining), "stretch");
      const newChart = best(near.remaining.filter(x => !x.played));
      if (first?.played && newChart) add(newChart, "explore");
      const different = best(near.remaining.filter(x => x.r.tags.some(t => !first?.r.tags.includes(t))));
      if (picks.length < 3) add(different || best(near.remaining), "variety");
      if (!near.remaining.length) add(best(fit), "review");
      if (!picks.length) add(best(gentle) || best(above), "alternate");
      return picks;
    }

    if (goal === 3) {
      const pool = z.model ? [...fit, ...gentle] : fallback;
      const chosen = selected.map(t => t.name);
      if (state.concern === "traits") {
        const focus = selected.find(t => t.weight) || selected[0];
        if (!z.model || !focus) return picks;
        const pair = practicePair(unused(fit), z, focus.name);
        if (pair) {
          add(pair.high, "trait", { name:focus.name, paired:true, pair:true });
          add(pair.low, "compare", { name:focus.name, pair:true });
        }
        return picks;
      }
      if (state.concern === "difficulty") {
        for (const name of chosen) {
          const candidates = gentle.filter(x => has(x, name));
          const used = new Set(state.excludeChartIds || []);
          const example = best(candidates.filter(x => !used.has(x.r.id))) || best(candidates);
          if (example) {
            add(example, "trait", { name, step:"gentle" });
            break;
          }
        }
        return picks;
      }
      if (!chosen.length) {
        const first = best(pool);
        add(first, "fit");
        const differentLevel = pool.filter(x => x.r.level !== first?.r.level);
        add(best(differentLevel) || best(pool), "variety");
        return picks;
      }
      for (const name of chosen) {
        const candidates = pool.filter(x => has(x, name));
        const item = best(candidates);
        if (item) add(item, "trait", { name });
        else {
          const shared = picks.find(p => has(p.item,name));
          if (shared) shared.name += "・" + name;
        }
        if (picks.length >= 3) break;
      }
      if (picks.length === 1 && chosen.length === 1) {
        const name = picks[0].name;
        add(best(pool.filter(x => has(x, name) && !x.done)), "trait", { name });
      }
      return picks;
    }

    if (goal === 1 && target.b >= 0 && target.b < 2 && target.r.playable.length) {
      return [{ item: target, purpose: "target" }];
    }
    const scores = z.refs.map(ref => similarScores(profile, z, ref));
    function addRelated(index, candidates, purpose, aim, step, horizon) {
      const ref = z.refs[index];
      const score = x => scores[index].get(x.r.id) ?? Infinity;
      const shared = x => ref.r.tags.filter(name => has(x, name));
      const focus = x => selected.some(t => has(ref, t.name) && has(x, t.name));
      const related = unused(candidates).filter(x => Number.isFinite(score(x)) || shared(x).length);
      related.sort((a, b) => Number(a.done) - Number(b.done) || Number(focus(b)) - Number(focus(a))
        || Number(Number.isFinite(score(b))) - Number(Number.isFinite(score(a)))
        || (Number.isFinite(aim) ? Math.abs(a.adj-aim) - Math.abs(b.adj-aim) : 0)
        || shared(b).length - shared(a).length || score(a) - score(b) || byOpportunity(a, b));
      const item = related[0];
      if (item) add(item, purpose, {
        shared: shared(item), similar: Number.isFinite(score(item)),
        stage: stages.find(t => t.x === ref)?.c.stage, step, horizon,
      });
    }
    if (goal === 1) {
      const base = z.model ? fit : state.baseChosen ? fallback : z.usable.filter(x => scores[0].has(x.r.id));
      addRelated(0, base, "related");
      if (!picks.length) add(best(z.model ? fit : fallback), z.model ? "fit" : "level");
      if (target.b >= 3) {
        const between = above.filter(x => x.adj < target.adj);
        addRelated(0, between, "bridge");
        if (!picks.some(p => p.purpose === "bridge")) add(best(between.filter(x => !x.done)), "bridge");
      }
      if (target.b === 2 && target.r.playable.length) add(target, "target");
      if (picks.length < 2 && target.b !== 2) addRelated(0, base, "related");
    } else if (goal === 2) {
      const pool = z.model ? [...fit, ...gentle] : fallback;
      const limit = z.ranges[2]?.max;
      const midpoint = z.model ? (z.ranges[2].min + limit) / 2 : null;
      const orderedRefs = z.refs.map((ref,index) => ({ ref,index,
        stage: stages.find(t => t.x === ref) }))
        .sort((a,b) => Number(b.stage?.marked)-Number(a.stage?.marked) ||
          Number(b.stage?.high)-Number(a.stage?.high) ||
          (a.stage?.c.stage === "FINAL" ? 1 : 0) - (b.stage?.c.stage === "FINAL" ? 1 : 0));
      // First reserve one present-day candidate per relevant stage; only then
      // spend remaining slots on future, harder bridges.
      for (const {index,stage} of orderedRefs) {
        if (picks.length >= 3) break;
        const before = picks.length;
        addRelated(index, pool, "stage", midpoint,
          z.model ? "今の適正付近" : "参考候補", "current");
        if (picks.length === before && stage?.high) {
          add(best(fit) || best(pool), z.model ? "fit" : "level", {stage:stage.c.stage,horizon:"current"});
        }
      }
      for (const {index,stage} of orderedRefs) {
        if (picks.length >= 3) break;
        if (!stage?.high || !z.model || !Number.isFinite(limit)) continue;
        const ref = z.refs[index];
        const [low,high] = search.bands.same;
        const between = z.usable.filter(x => x.adj > limit && x.adj < stage.benchmark + low);
        addRelated(index, between, "stage", (limit + stage.benchmark)/2, "段位曲より易しめ", "future");
        if (picks.length < 3) {
          const around = z.usable.filter(x => x.adj > limit && x.adj >= stage.benchmark + low && x.adj <= stage.benchmark + high);
          addRelated(index, around, "stage", stage.benchmark, "Stage適正付近", "future");
        }
      }
      if (!picks.length || (z.broad && picks.length < 2)) {
        if (!picks.length) add(best(pool), z.model ? "fit" : "level", { horizon: "current" });
        const others = pool.filter(x => x.r.tags.some(t => !picks[0]?.item.r.tags.includes(t)));
        add(best(others) || best(pool), z.model ? "variety" : "level", { horizon: "current" });
      }
      const order = p => p.step === "Stage適正付近" ? 2 : p.step === "段位曲より易しめ" ? 1 : 0;
      picks.sort((a,b) => order(a)-order(b) || a.item.adj-b.item.adj);
    }
    return picks;
  }

  function build(profile, state, course = [], referenceRows = profile.rows) {
    const z = readMode(profile, state.lamp, state.answers || {});
    if (state.goal === 2) {
      const analysis = profile.analyze(profile.records);
      z.courseRanges = search.modes.map(mode => [mode, mode === z.mode ? z.ranges[2]
        : pred.probabilityRange(analysis.modelsByMode[mode], analysis.boundsByMode[mode])]);
    }
    Object.assign(z, goalsFor(z, state, course, referenceRows));
    if (state.concern === "example" && z.model) {
      const best = z.played.filter(x=>x.done).sort((a,b)=>b.raw-a.raw)[0];
      const low = z.played.filter(x=>!x.done && Number.isFinite(x.raw) && Number.isFinite(x.adj))
        .sort((a,b)=>a.raw-b.raw || a.r.id.localeCompare(b.r.id))[0];
      z.examples = {best, low};
      if (best && low) {
        const before = Math.round(best.raw*100)-Math.round(low.raw*100);
        const after = Math.round(best.adj*100)-Math.round(low.adj*100);
        if (before > 0 && after < before) {
          const a = vector(best.r,z.mode), b = vector(low.r,z.mode);
          const {deltas} = profile.analyze(profile.records);
          const [factor] = names.map((name,i)=>({name,effect:(b[i]-a[i])*deltas[i]})).sort((x,y)=>y.effect-x.effect);
          if (factor?.effect > 0) z.examples.gap = {before,after,name:factor.name};
        }
      }
    }
    if (state.goal === 3 && state.concern === "weak" && z.selected.length) {
      const focus = z.selected.find(trait => trait.name === state.traitFocus) || z.selected[0];
      z.focusedTrait = focus;
      z.picks = practice(profile, {...z, selected:[focus]}, state);
    } else if (state.goal === 3 && state.concern === "others") {
      const weak = z.traits.filter(trait => trait.sign === "weak" && !state.traits.includes(trait.name));
      const focus = weak.at(-1);
      z.focusedTrait = focus || null;
      z.picks = focus ? practice(profile, {...z, selected:[focus]}, state) : [];
    } else if (state.goal === 3 && state.concern === "practice") {
      z.practiceSuggestions = search.modes.map(mode => {
        const data = mode === z.mode ? z : readMode(profile, mode, state.answers || {});
        data.stages = [];
        data.selected = state.traits.includes("?")
          ? [data.traits.filter(trait => trait.sign === "weak").at(-1)].filter(Boolean)
          : data.traits.filter(trait => state.traits.includes(trait.name));
        const picks = practice(profile, data, {...state, lamp:mode});
        return {mode, picks, available:!!data.model};
      });
      z.picks = z.practiceSuggestions.find(entry => entry.mode === z.mode)?.picks || [];
    } else if (state.goal === 3 && state.concern === "traits") {
      const focus = z.selected.find(t => t.weight) || z.selected[0];
      const suggestions = search.modes.map(mode => {
        const data = mode === z.mode ? z : readMode(profile, mode, state.answers || {});
        data.stages = [];
        data.selected = focus ? data.traits.filter(t => t.name === focus.name) : [];
        const picks = practice(profile, data, { ...state, lamp:mode });
        return { mode, picks, available:!!data.model };
      });
      z.traitSuggestions = suggestions;
      z.picks = suggestions.flatMap(entry => entry.picks);
    } else if (state.goal === 3 && state.concern === "difficulty") {
      z.traitSuggestionsByFeature = z.selected.map(trait => {
        const used = new Set();
        const entries = search.modes.map(mode => {
          const data = mode === z.mode ? z : readMode(profile, mode, state.answers || {});
          const pick = practice(profile, {...data, stages:[], selected:[trait]},
            {...state, lamp:mode, excludeChartIds:[...used]})[0];
          if (pick) used.add(pick.item.r.id);
          return {mode, pick:pick ? {...pick,mode} : null, available:!!data.model};
        });
        return {name:trait.name, entries};
      });
      const focus = z.traitSuggestionsByFeature.find(entry => entry.name === state.traitFocus)
        || z.traitSuggestionsByFeature[0];
      z.traitSuggestions = focus?.entries || [];
      z.picks = z.traitSuggestions.flatMap(entry => entry.pick ? [entry.pick] : []);
    } else {
      z.picks = practice(profile, z, state);
    }
    if (["updates", "gauges"].includes(state.concern)) {
      const modes = state.concern === "updates" ? ["easy", "hard"] : ["easy", "normal", "hard"];
      z.comparison = modes.map(mode => {
        const data = mode === z.mode ? z : readMode(profile, mode, state.answers || {});
        return { mode, range: data.ranges[2], remaining: data.near.remaining.length,
          played: data.near.lower.length, done: data.near.done.length };
      });
    }
    return z;
  }

  return { statuses, versions, profile, build, band, readMode };
})();
