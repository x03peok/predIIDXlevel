"use strict";

window.cpiCreateReportView = function createReportView({ lamps, editions, core, esc }) {
  const labels = ["狙い目", "やや狙い目", "適正", "やや挑戦", "挑戦"];
  const lampName = st => ({
    "no-play": "NO PLAY", unowned: "未所持・未解禁", unregistered: "未登録", assisted: "ASSIST",
  }[st] || st.toUpperCase());
  const statusChip = st => `<span class="rr-status" data-status="${esc(st)}">${esc(lampName(st))}</span>`;
  const goalChip = mode => statusChip(mode === "normal" ? "clear" : mode);
  const fmt = value => Number.isFinite(value) ? value.toFixed(2) : "未算出";
  const span = bounds => bounds ? `${fmt(bounds.min)}〜${fmt(bounds.max)}` : "推定保留";
  const lampGoal = mode => mode === "hard" ? "HARD" : lamps[mode] + "以上";
  const levels = zone => zone.mainLevels.map(level => "☆" + level).join("・");
  const textTitle = row => `${row.title} [${core.labels[row.difficulty]}]`;
  const bandLabel = x => labels[x.b] || "判定保留";
  const bandKey = x => x.b < 0 ? "unknown" : x.b < 2 ? "lower" : x.b === 2 ? "fit" : "upper";
  const count = n => n.toLocaleString("ja-JP") + "譜面";

  function insufficient(z) {
    const cleared = z.played.filter(x => x.done).length;
    const reason = !z.played.length ? "難しさを比較できる譜面に、プレイ記録がありません。"
      : !cleared ? `記録のある${count(z.played.length)}に、${lampGoal(z.mode)}の譜面がありません。`
      : cleared === z.played.length ? `記録のある${count(cleared)}はすべて${lampGoal(z.mode)}です。`
      : `記録のある${count(z.played.length)}では、難易度と達成状況の関係を十分に推定できません。`;
    return { headline: `${lamps[z.mode]}で今の実力に合う曲はまだ分かりません。`, reason, visual: "missing" };
  }

  function advance(z) {
    const { near, stretch } = z;
    if (!z.model) return insufficient(z);
    if (stretch.done.length) {
      return {
        headline: "少し難しい曲にも挑戦できそうです。",
        reason: `今の実力より少し難しい曲でも、${count(stretch.done.length)}で${lampGoal(z.mode)}を達成しています。`,
        visual: "zones",
      };
    }
    if (!near.total) return {
      headline: "今の記録では、難易度を上げる目安が分かりません",
      reason: "選んだ環境で、今の実力に近い曲は見つかりませんでした。", visual: "zones",
    };
    if (!near.remaining.length) return {
      headline: stretch.total ? "一つ上の難易度を試すのに良いタイミングです" : "一つ上の難易度には候補がありません",
      reason: `${count(near.total)}すべてで${lampGoal(z.mode)}を達成しています。${stretch.total ? "少し難しい曲にも候補があります。" : "一つ上の範囲には該当譜面がありません。"}`,
      visual: "zones",
    };
    return {
      headline: stretch.lower.length ? "少し難しい曲は、まだクリアの記録がありません。" : "一つ上がどのくらい狙えるかは、まだ分かりません",
      reason: stretch.lower.length
        ? `少し難しい曲で${lampGoal(z.mode)}の記録はまだありません。今の実力に合う曲なら${count(near.remaining.length)}の候補があります。`
        : `少し難しい曲には${stretch.total ? "プレイ結果の登録がなく、今の記録だけでは判断できません。" : "該当譜面がありません。"}`,
      visual: "zones",
    };
  }

  function fill(z) {
    const { near } = z;
    if (!z.model) return insufficient(z);
    if (!near.total) return {
      headline: "今の実力に近い曲は見つかりませんでした。",
      reason: "この環境に、適正帯として比較できる譜面がありません。",
      visual: "fill",
    };
    const unplayed = near.unregistered + near.noPlay;
    if (!unplayed) return {
      headline: "適正帯の譜面は、すべてランプ登録済みです。",
      reason: `適正帯の${count(near.total)}に、未登録・NO PLAYはありません。`,
      visual: "fill",
    };
    return {
      headline: `適正帯に、未登録・NO PLAYが${count(unplayed)}あります。`,
      reason: `内訳は未登録${count(near.unregistered)}、NO PLAY${count(near.noPlay)}です。ランプ登録済みで目標ランプ未満の譜面は、未プレイ数に含めていません。`,
      visual: "fill",
    };
  }

  function traitAnswer(z, personal) {
    if (personal && z.selected.length > 1) {
      const weak = z.selected.filter(t=>t.sign==="weak").map(t=>t.name);
      return {headline:weak.length ? weak.join("・")+"で苦戦する傾向があります。" : z.selected.some(t=>t.weight<=1) ? "苦手かどうかを判断するには、まだ記録が足りません。" : "選んだ特徴に明確な苦手傾向は見られません。",
        reason:"同じくらいの難しさの譜面で、特徴ごとにクリア状況を比べました。", visual:"traits"};
    }
    const results = personal ? z.selected : z.traits;
    const t = results.find(t => t.weight);
    if (!t) return {
      headline: personal && !z.requested ? "今は苦手を一つに絞れません" : "まだ比べられる記録が足りません",
      reason: personal && !z.requested
        ? "同じくらいの難しさで比べても、特にクリアしにくい特徴は見つかりませんでした。"
        : "同じ難易度で、その特徴がある譜面とない譜面の両方にプレイ結果が必要です。",
      visual: "traits",
    };
    const fact = `同じくらいの難しさでも、${t.name}がある曲のほうが${lampGoal(z.mode)}の割合が${t.gap > 0 ? "高め" : "低め"}です。`;
    if (t.weight === 1) return {
      headline: `${t.name}の得意・苦手はまだ判断できません`,
      reason: "比較できる記録が片方に1譜面しかないため、今の差だけでは判断できません。", visual: "traits",
    };
    if (t.sign === "weak") return {
      headline: personal && z.requested ? `${t.name}は実績でも苦戦気味です` : `${t.name}のある曲で苦戦する傾向があります`,
      reason: fact, visual: "traits",
    };
    if (t.sign === "strong") return {
      headline: personal ? `${t.name}は、実績ではむしろ得意寄りです` : `${t.name}のある曲が狙い目です`,
      reason: fact, visual: "traits",
    };
    return {
      headline: personal ? `${t.name}が苦手とは言い切れません` : "はっきりした得意・苦手は見えません",
      reason: t.gap ? fact
        : `同じ難易度で比べると、${t.name}の有無で${lampGoal(z.mode)}の割合に差は見られません。`,
      visual: "traits",
    };
  }

  function targetShift(z) {
    const {target:x, targetBefore:before} = z;
    if (!x || x.done || !x.r.playable.length || !(before >= 0) || x.b < 0 || before === x.b) return "";
    if (x.b > before) return [
      "", "やや苦手な譜面傾向ですが、今の実力でも十分に狙えそうです。",
      "やや苦手な譜面傾向ですが、それを加味しても適正範囲内です。",
      "苦手な譜面傾向を考えると、今の実力より少し上の難しさです。",
      "苦手な譜面傾向があり、今の実力では手ごわい一曲になりそうです。"
    ][x.b];
    return [
      "得意な譜面傾向があり、今の実力ならクリアを狙いやすい曲です。",
      "得意な譜面傾向が、クリアの後押しになりそうです。",
      "一般的には難しめの曲ですが、得意な譜面傾向を考えると適正範囲内です。",
      "得意な譜面傾向があるので、今の実力から少し背伸びすれば届きそうです。"
    ][x.b];
  }

  function targetAnswer(z) {
    const x = z.target;
    if (!x) return { headline: "この環境では目標譜面を分析できません", reason: "別の譜面を選ぶと、今の実力との距離を確認できます。", visual: "missing" };
    if (x.done) return {
      headline: "目標のランプは達成済みです",
      reason: `現在は${statusChip(x.st)}です。別の目標を選ぶと、その目標までの距離を確認できます。`, visual: "target",
    };
    if (!x.r.playable.length) return {
      headline: "目標曲は未所持・未解禁です",
      reason: "今の環境でプレイできる譜面から、練習候補を探しています。", visual: "target",
    };
    if (!Number.isFinite(x.raw)) return {
      headline: "目標までの距離はまだ分かりません",
      reason: `この譜面はまだ${lamps[z.mode]}の難しさを推定できません。`, visual: "target",
    };
    if (!z.model || x.b < 0 || !z.ranges[2]) return insufficient(z);
    const reason = targetShift(z) || [
      "同じくらいの難しさの譜面では、クリアの見込みが高めです。",
      "得意・苦手を考慮しても、今の実力に合う範囲より少し易しい曲です。",
      "得意・苦手を考慮しても、今の実力にちょうど合う難しさです。",
      "今の実力に合う範囲を少し上回っています。",
      "得意・苦手を考慮しても、今の実力に合う範囲より難しい曲です。"
    ][x.b];
    return {
      headline: ["クリアを狙いやすい曲です。", "クリアの見込みはやや高めです。", "クリアの見込みは五分五分です。",
        "少し背伸びすれば狙えそうです。", "今の実力に対しては「挑戦」レベルです。"][x.b],
      reason, visual: "target",
    };
  }

  function stageAnswer(z) {
    const focus = z.priorities[0];
    const marked = z.stages.filter(t => t.marked);
    if (!focus) return {
      headline: z.model ? "特定の課題曲だけに絞らなくてもよさそうです。" : "重点的に対策する曲はまだ分かりません",
      reason: "段位での苦戦は、通常のクリアランプだけでは判断できません。", visual:"stages",
    };
    const label = (marked.length ? marked : [focus]).map(t => t.c.stage).join("・");
    const facts = [];
    if (focus.marked) facts.push("苦戦すると回答した曲を優先しています。");
    if (focus.high) facts.push(`${focus.c.stage}は、普段のEASYの適正範囲を上回ります。`);
    if (focus.weakTags.length) facts.push(`${focus.c.stage}の${focus.weakTags.join("・")}は普段の記録でも苦戦気味です。`);
    else if (focus.adjustment > 0) facts.push(`${focus.c.stage}は、普段のEASYでも少し苦戦しやすい譜面です。`);
    else if (focus.marked) facts.push("普段の記録では、段位での苦戦と共通する苦手傾向は確認できません。");
    return {headline: `重点的に対策するなら${label}が候補です`, reason:facts.join(""), visual:"stages"};
  }

  function courseAnswer(z, distance) {
    const fit = z.ranges[2];
    const known = z.stages.filter(t => t.benchmark !== null);
    if (!fit || !known.length) return {
      headline:"段位との距離はまだ分かりません",
      reason: !fit ? insufficient(z).reason : "各ステージの難しさはまだ分かりません。", visual:"stages",
    };
    const hardest = known.reduce((a,b) => a.benchmark >= b.benchmark ? a : b);
    const below = hardest.benchmark < fit.min;
    const summary = `EASYの適正範囲を上回るのは、${known.length}曲のうち${z.high.length}曲です。`;
    if (distance) return {
      headline: hardest.high ? (hardest.benchmark <= z.ranges[3]?.max ? `${hardest.c.stage}は今の実力より少し上です。` : `${hardest.c.stage}は今の実力より難しめです。`)
        : below ? "全ステージが今の実力より易しめです。" : "最も難しいステージも今の実力に近いです。",
      reason: summary, visual:"stages",
    };
    const t = z.high[0];
    if (z.broad) return { headline:"今は幅広い曲で実力を伸ばすのがおすすめです。", reason: summary + "今の実力に近い曲を中心に、課題曲に似た曲も取り入れられます。", visual:"stages" };
    if (t) return { headline:`普段の練習に${t.c.stage}の対策を加えるのがおすすめです。`, reason:`${t.c.stage}だけが、EASYの適正範囲を上回っています。`,visual:"stages" };
    if (z.priorities.length) {
      const focus = stageAnswer(z);
      return { ...focus, headline: "地力上げより、気になる課題曲の対策が合いそうです",
        reason: `${focus.headline}。${focus.reason}` };
    }
    return {headline:"今の練習方針を続けてもよさそうです", reason: summary + "通常プレイの実績からも、特に対策が必要な傾向は見当たりません。",visual:"stages"};
  }

  function goalAnswer(z, state) {
    if (state.goal === 1) return targetAnswer(z);
    if (state.goal === 2) return state.concern === "auto" ? courseAnswer(z, false) : stageAnswer(z);
    if (state.goal === 3) return traitAnswer(z, true);
    if (!z.model) return insufficient(z);
    const main = levels(z.near);
    if (state.goal === 4) return {
      headline: main ? `${lamps[z.mode]}で今の実力に合う譜面は、${main}に最も多くあります` : "今の実力にぴったり合う譜面がありません",
      reason: main ? "得意・苦手を考慮して、クリアの見込みが五分五分の譜面を数えました。" : "選択した環境では、難しさが近い譜面を参考にしてください。",
      visual: "strength",
    };
    if (state.concern === "level" && !main) return {
      headline: "今の実力を☆の数で示すのは難しそうです",
      reason: "今の環境にはこの範囲の譜面がないため、公式レベルには置き換えられません。", visual:"zones",
    };
    if (state.concern === "level" && main) return {
      headline: `今の実力に合う曲が最も多いのは${main}です。`,
      reason: `クリアの見込みが五分五分の${count(z.near.total)}のうち、${main}に${z.near.mainLevels.length > 1 ? "それぞれ" : ""}${count(Math.max(...z.near.byLevel.map(l => l.total)))}あります。`,
      visual: "levels",
    };
    return advance(z);
  }

  function gaugeAnswer(z, updates) {
    const rows = z.comparison;
    const known = rows.filter(r => r.range);
    const chart = updates ? updateGraph(rows) : rangeGraph(rows);
    if (known.length < rows.length) return {
      headline: "今の記録では、まだ比べられません。",
      reason: "各ランプで、達成済みと未達成の両方の記録があると比べやすくなります。", chart };
    if (updates) {
      const [easy, hard] = known;
      const more = easy.remaining > hard.remaining ? easy : hard;
      return {
        headline: !easy.remaining && !hard.remaining ? "今の実力に近い曲には、どちらも更新候補がありません。"
          : easy.remaining === hard.remaining ? "更新候補の多さなら、どちらも同じです"
          : "更新候補の多さで選ぶなら、" + (more === easy ? "EASY挑戦" : "HARD埋め") + "です",
        reason: "それぞれクリアが五分五分で、まだそのランプがついていない曲を数えました。", chart };
    }
    const highest = Math.max(...known.map(r => Number(fmt(r.range.min))));
    const leaders = known.filter(r => Number(fmt(r.range.max)) >= highest);
    return { headline: leaders.length === 1 ? lamps[leaders[0].mode] + "が得意な傾向です"
      : leaders.length === known.length ? "今の実績では、得意なランプを一つに絞れません"
      : leaders.map(r => lamps[r.mode]).join("と") + "が得意寄りです",
      reason: leaders.length === 1 ? "ほかのランプより難しい譜面でも、クリアの見込みが五分五分になります。"
        : "クリアの見込みが五分五分になる難しさが重なっています。", chart };
  }

  function questionAnswer(z, state, main) {
    const key = state.concern;
    const { target, picks } = z;
    if (state.goal === 3 && z.selected.length > 1 && ["practice","auto","difficulty"].includes(key)) {
      const missing = z.selected.filter(t=>!picks.some(p=>p.item.r.tags.includes(t.name)));
      const gentle = key === "difficulty";
      const notes = missing.length ? [missing.map(t=>t.name).join("・")+"は該当する候補がありません。"] : [];
      if (key === "auto") notes.push(...z.selected.map(traitVerdict));
      return {headline: !picks.length ? "条件に合う練習曲がありません。" : gentle ? "各ランプの「やや狙い目」から練習例を示します。" :
        lamps[z.mode]+"なら、"+picks.map(p=>p.name).join("・")+"の練習におすすめの曲はこちらです。",
        reason:[gentle ? "選んだ特徴を含む候補をランプ別に表示しています。特徴ごとに最適なランプを判定したものではありません。" : "",...notes].filter(Boolean).join("<br>"),
        visual:gentle ? "missing" : "picks"};
    }
    if (key === "advance") return advance(z);
    if (key === "fill") return fill(z);
    if (key === "updates" || key === "gauges") return gaugeAnswer(z, key === "updates");
    if (key === "practice") {
      if (state.goal === 1 && (!target || target.done)) return main;
      const first = picks[0];
      if (first?.paired) return { headline: `「${first.name}」の強さが違う2譜面で比べてみませんか？`, reason: plan(z, state), visual: "picks" };
      return { headline: first?.purpose === "target" ? "別の曲を挟まず、目標曲に挑むのもよさそうです"
        : first ? lamps[z.mode] + "なら「" + textTitle(first.item.r) + "」がおすすめです" : "条件に合う練習曲がありません",
        reason: (state.goal === 1 ? targetShift(z) : "") + plan(z, state), visual: "picks" };
    }
    if (key === "distance" || key === "strategy") return courseAnswer(z, key === "distance");
    if (key === "traits" || key === "others") {
      const other = key === "others";
      const data = z.traits.filter(t => !other || !state.traits.includes(t.name));
      const weak = data.filter(t => t.sign === "weak");
      const strong = data.filter(t => t.sign === "strong");
      const compared = data.filter(t => t.weight > 1);
      return { headline: weak.length ? weak.at(-1).name + "で特に苦戦する傾向があります。"
        : !compared.length ? "得意・苦手を判断できる記録が足りません" : other ? "選んだ特徴以外に目立つ苦手はありません"
        : strong.length ? strong[0].name + "が特に得意なようです。" : "得意・苦手に目立った偏りはありません",
        reason: (!other && strong.length && weak.length ? strong[0].name + "は得意寄りです。" : "") +
          "同じくらいの難しさの譜面で、どんな特徴があるとクリアしやすいかを見ています。",
        chart: gapGraph(compared) };
    }
    if (key === "difficulty") {
      if (!z.model) return insufficient(z);
      const found = (z.traitSuggestions || []).filter(entry => entry.pick).length;
      const features = z.selected.map(t => t.name).join("・") || "選んだ譜面傾向";
      return { headline: found ? "「やや狙い目」レベルがおすすめです。" : "「やや狙い目」に合う譜面は見つかりませんでした。",
        reason: found ? `${features}を含む譜面から、今の実力より少し易しい候補を挙げます。` : `${features}を含み、「やや狙い目」に当たる譜面がありません。`,
        visual: "missing" };
    }
    if (key === "auto" && state.goal === 3 && z.requested) {
      const unclear = z.selected.filter(t => t.weight > 1 && t.sign !== "weak").map(t => t.name);
      const insufficient = z.selected.filter(t => t.weight <= 1).map(t => t.name);
      const caveats = [
        unclear.length ? `ただし、登録されたクリア実績からは、${unclear.join("・")}のはっきりとした苦手傾向は見つけられませんでした。` : "",
        insufficient.length ? `${insufficient.join("・")}の得意・苦手を判断するには、比較できるクリア実績がまだ足りません。` : "",
      ].filter(Boolean);
      const first = picks[0];
      return { headline: first ? `「${textTitle(first.item.r)}」がおすすめです` : "条件に合う練習曲が見つかりませんでした",
        reason: [plan(z, state), ...caveats].filter(Boolean).join(" "), visual: "picks" };
    }
    if (key === "example" && z.model) {
      const x = [...z.near.done].sort((a,b) => Math.abs(a.probability - .5) - Math.abs(b.probability - .5))[0];
      const {best,low,gap} = z.examples;
      const groups = new Map();
      for (const [item,label] of [[x,"今の実力に近いクリア済みの譜面"],
        [best,"クリアした中で最も難しい譜面"],[low,"未達成の中で最も易しい譜面"]]) {
        if (item) groups.set(item,[...(groups.get(item)||[]),label]);
      }
      const cards = [...groups].map(([item,labels])=>`<article class="rr-pick rr-answer-pick">
        <div class="rr-purpose">${labels.join("・")}</div>
        <div class="rr-pick-heading">${chartLink(item.r,item.r.playable[0])}</div>
        ${chartInfo(item)}${difficultyDetails(item)}</article>`).join("");
      const explanation = gap ? `<p>「${esc(gap.name)}」との相性を考えると、${gap.after > 0 ? "最も難しい達成曲と最も易しい未達成曲の差は小さくなります" : gap.after === 0 ? "この2曲は同じくらいの難しさです" : "クリア済みの曲のほうが、あなたには易しい可能性があります"}。</p>` : "";
      const gauge = z.mode === "normal" ? "ノマゲ" : lamps[z.mode];
      return { headline: x ? gauge+"力の目安は「"+textTitle(x.r)+"」です" : gauge+"力の目安になる曲は、まだ見つかりません。",
        reason: "",
        chart: positionGraph(z, [...groups.keys()].map(item => [textTitle(item.r),item]), true) + cards + explanation + '<p class="rr-caption">未達成には下位ランプも含みます。このランプに挑戦して失敗したとは限りません。</p>' };
    }
    return main;
  }

  const titleChip = r => `<span class="report-chart-chip difficulty--${r.difficulty.toLowerCase()}"><span class="chart-title-cell__name">${esc(r.title)}</span> <span class="chart-title-cell__difficulty">[${core.labels[r.difficulty]}]</span></span>`;
  const chartHref = (row, platform) => `chart-pages/${encodeURIComponent(row.id)}.html?platform=${platform}`;

  const badge = x => `<span class="rr-band" data-band="${bandKey(x)}">${bandLabel(x)}</span>`;
  const chartLink = (r, version, showLevel = true) => `<a class="rr-chart" href="${chartHref(r, version)}">${showLevel ? "☆" + r.level + " " : ""}${titleChip(r)}</a>`;

  function chartInfo(x, metrics = "", mode = "", review = false) {
    const chips = (x.r.features || "").split("、").filter(f => f && f !== "特徴なし").map(f => {
      const strength = f.endsWith("++") ? 2 : f.endsWith("+") ? 1 : 0;
      return `<span class="feature-chip feature-chip--plus-${strength}">${esc(f)}</span>`;
    }).join("");
    const goal = mode && !x.done ? ` → ${goalChip(mode)}` : review && x.done ? "（復習）" : "";
    const statusLine = x.referenceOnly ? "" : `<span class="rr-status-line">${statusChip(x.st)}${goal}</span>`;
    const meta = statusLine || metrics ? `<div class="rr-chart-meta">${statusLine}${metrics ? `<span>${metrics}</span>` : ""}</div>` : "";
    return `${meta}${chips ? `<div class="rr-features">${chips}</div>` : ""}`;
  }

  function updateGraph(rows) {
    const max = Math.max(1, ...rows.map(r => r.range ? r.remaining : 0));
    return `<div class="rr-distribution rr-updates"><div class="rr-graph-title">今の実力で更新を狙える曲の数</div>
      ${rows.map(r => {
        const total = r.remaining;
        const rest = total - r.played;
        return `<div class="rr-section-meta">${goalChip(r.mode)}<span>${r.range ? "候補: " + count(total) : "推定保留"}</span></div>
          ${!r.range ? "" : `<div class="rr-stack" aria-hidden="true" style="width:${100*total/max}%">
            ${[r.played,rest].map((n,i) => n ? `<i data-count="${i ? "unknown" : "done"}" style="width:${100*n/total}%"><span data-digits="${String(n).length}">${n}</span></i>` : "").join("")}
          </div><div class="rr-split"><span>プレイ済み ${r.played}</span><span>未登録・NO PLAY ${rest}</span></div>`}`;
      }).join("")}
    </div><p class="rr-caption">プレイ済みは下位ランプやFAILEDの記録がある譜面です。対象ランプへの挑戦歴は問いません。</p>`;
  }

  function predAxis(values) {
    const min = Math.floor(Math.min(...values)*10)/10;
    const max = Math.max(min + .1, Math.ceil(Math.max(...values)*10)/10);
    return n => 4 + 92*(n-min)/(max-min);
  }

  function rangeDetails(rows) {
    if (!rows.some(r => r.range)) return "";
    return `<details class="rr-numbers"><summary>難易度を数値で見る</summary>
      <p>Predは曲の難しさを表す数字です。大きいほど難しく、次の範囲ではクリアの見込みが約40〜60％です。</p>
      ${rows.map(({mode,range}) => `<div>${lamps[mode]}の適正Pred <b>${span(range)}</b></div>`).join("")}
    </details>`;
  }

  function rangeGraph(rows) {
    const bounds = rows.filter(r => r.range).flatMap(r => [r.range.min,r.range.max]);
    const pos = predAxis(bounds.length ? bounds : [0,1]);
    return `<div class="rr-distribution rr-ranges"><div class="rr-graph-title">ランプ別の適正範囲</div><div class="rr-caption">帯が右にあるほど、難しい曲を狙えます。</div>
      <div class="rr-axis"><span>易しい</span><span>難しい</span></div>
      ${rows.map(({mode,range}) => `<div class="rr-range">
        <div>${goalChip(mode)}${range ? "" : "<span>記録不足</span>"}</div>
        ${range ? `<div class="rr-scale" aria-hidden="true"><i style="left:${pos(range.min)}%;width:${pos(range.max)-pos(range.min)}%"></i></div>` : ""}
      </div>`).join("")}
      ${rangeDetails(rows)}
    </div>`;
  }

  function positionGraph(z, entries, raw = false) {
    const fit = z.ranges[2];
    const valid = entries.filter(([,x]) => Number.isFinite(x?.adj) && Number.isFinite(x.raw));
    if (!fit || !valid.length) return "";
    const gentle = raw && !z.examples && z.ranges[1];
    const pos = predAxis([gentle ? gentle.min : fit.min,fit.min,fit.max,...valid.flatMap(([,x]) => raw ? [x.raw,x.adj] : [x.adj])]);
    return `<div class="rr-distribution rr-positions">
      <div class="rr-section-meta">あなたにとっての難しさ</div>
      <div class="rr-axis"><span>易しい</span><span>難しい</span></div>
      ${valid.map(([label,x,isTarget]) => `<div class="rr-point"><b>${isTarget ? `<span class="rr-point-target-label">目標曲</span>：` : ""}${esc(label)}</b>
        <div class="rr-scale" aria-hidden="true">
        ${gentle ? `<i class="rr-gentle" style="left:${pos(gentle.min)}%;width:${pos(gentle.max)-pos(gentle.min)}%"></i>` : ""}
        <i style="left:${pos(fit.min)}%;width:${pos(fit.max)-pos(fit.min)}%"></i>
        ${raw ? `<u style="left:${pos(x.raw)}%"></u>` : ""}<em style="left:${pos(x.adj)}%"></em></div>
        <span>${bandLabel(x)}</span></div>`).join("")}
      <div class="rr-key">${gentle ? "薄い帯：やや狙い目　濃い帯：適正<br>" : "帯：適正　"}${raw ? "○ 一般的な難しさ　" : ""}◆ あなたの場合</div>
    </div>`;
  }

  function practiceGraph(z) {
    if (!z.model) return "";
    const entries = z.picks.filter(({item}) => item.r.id !== z.target?.r.id)
      .map(({item}) => [textTitle(item.r),item]);
    if (z.target && Number.isFinite(z.target.raw) && Number.isFinite(z.target.adj)) {
      entries.push([textTitle(z.target.r),z.target,true]);
    }
    return positionGraph(z, entries);
  }

  function gapGraph(traits) {
    if (!traits.length) return "";
    const ordered = [...traits].sort((a,b) => (b.score ?? 50) - (a.score ?? 50));
    return `<div class="rr-distribution rr-gaps">
      <div class="rr-gap-scale"><span></span><div><span>苦手</span><span>得意</span></div></div>
      ${ordered.map(t => {
        const score = t.score ?? 50;
        const left = score < 50 ? Math.min(100,(50-score)*2) : 0;
        const right = score > 50 ? Math.min(100,(score-50)*2) : 0;
        const status = t.weight === 0 ? "比較不足" : t.sign === "strong" ? "得意寄り" : t.sign === "weak" ? "苦手寄り" : "傾向は明確でない";
        return `<div class="rr-gap"><b>${esc(t.name)}</b>
          <div class="rr-gap-track" role="img" aria-label="${esc(t.name)}、${status}">
            <i class="rr-gap-fill rr-gap-fill--left" style="width:${left}%"></i>
            <i class="rr-gap-fill rr-gap-fill--right" style="width:${right}%"></i>
            <i class="rr-gap-center"></i>
          </div>
        </div>`;
      }).join("")}
    </div>`;
  }

  function zoneVisual(z) {
    if (!z.model) return "";
    const zones = [
      [1, labels[1], z.usable.filter(x => x.b === 1 && x.done).length],
      [2, labels[2], z.near.done.length],
      [3, labels[3], z.stretch.done.length],
    ];
    const max = Math.max(1, ...zones.map(([, , n]) => n));
    return `<div class="rr-zones">
      <div class="rr-zone-heading">難しさ別に見る、${lampGoal(z.mode)}の曲数</div>
      <div class="rr-zone-plot">${zones.map(([b, label, n]) => `
        <div class="rr-zone" data-band="${b}">
          <span>${label}</span>
          <div class="rr-zone-column"><b>${n}<small>譜面</small></b>
            <i aria-hidden="true" style="height:${n ? Math.max(2, 100*n/max) : 0}%"></i>
          </div>
        </div>`).join("")}
      </div>
      <details><summary>難易度を数値で見る</summary><p>得意・苦手を反映した難しさ（補正Pred）です。数字が大きいほど難しい曲です。</p>
        ${zones.map(([b,label]) => `<div><span>${label}</span>${span(z.ranges[b])}</div>`).join("")}
      </details>
    </div>`;
  }

  function levelVisual(z, totalsOnly = false) {
    if (!z.near.total) return '<p class="rr-caption">「適正」に当てはまる譜面はありません。</p>';
    const max = Math.max(...z.near.byLevel.map(l => l.total));
    return `<div class="rr-graph-title">「適正」のレベル別譜面数</div><div class="rr-levels" role="table" aria-label="レベル別の譜面数">
      <div class="rr-level-head" role="row">
        <span role="columnheader">レベル</span>
        ${totalsOnly ? '<span role="columnheader">譜面数</span>' : `<span role="columnheader">全体</span><span role="columnheader">${lampGoal(z.mode)}</span>`}
      </div>
      ${z.near.byLevel.map(l => `
        <div role="row" class="rr-level-row${l.total === max ? " is-main" : ""}">
          <span role="rowheader">☆${l.level}</span>
          <span aria-hidden="true" class="rr-level-bar" style="width:${100*l.total/max}%">${totalsOnly ? "" : `<i style="width:${100*l.done/l.total}%"></i>`}</span>
          <span role="cell">${l.total}</span>
          ${totalsOnly ? "" : `<span role="cell">${l.done}</span>`}
        </div>`).join("")}
    </div>`;
  }

  function progressVisual(z) {
    if (!z.near.total) return "";
    const zones = [[labels[2], z.near], [labels[3], z.stretch]];
    const max = Math.max(z.near.total, z.stretch.total);
    const groups = [
      [lampGoal(z.mode), "done", zone => zone.done.length],
      ["目標未満", "lower", zone => zone.lower.length],
      ["NO PLAY", "new", zone => zone.noPlay],
      ["未登録", "unknown", zone => zone.unknown],
    ];
    return `<div class="rr-distribution">
      <div class="rr-graph-title">「適正」と「やや挑戦」のクリア状況</div>${zones.map(([label, zone]) => `
        <div class="rr-section-meta">${label}<span>全体: ${count(zone.total)}</span></div>
        <div class="rr-stack" style="width:${zone.total*100/max}%" aria-hidden="true">${groups.map(([,kind,n]) => {
          const value = n(zone);
          return value ? `<i data-count="${kind}" style="width:${value*100/zone.total}%"><span data-digits="${String(value).length}">${value}</span></i>` : "";
        }).join("")}</div>`).join("")}
      <div class="rr-legend" role="table" aria-label="難易度別の譜面数">
        <div role="row"><span role="columnheader">内訳（譜面）</span>${zones.map(([label]) => `<span role="columnheader">${label}</span>`).join("")}</div>
        ${groups.map(([name,kind,n]) => `<div role="row"><span role="rowheader"><i data-count="${kind}"></i>${name}</span>${zones.map(([,zone]) => `<b role="cell">${n(zone)}</b>`).join("")}</div>`).join("")}
      </div>
    </div><p class="rr-caption">「目標未満」はFAILEDや下位ランプの登録です。${lamps[z.mode]}に挑んだ回数や失敗を表すものではありません。</p>`;
  }

  function fillVisual(z) {
    const total = z.near.total;
    if (!total) return `<div class="rr-distribution rr-fill-graph"><div class="rr-graph-title">適正帯の譜面</div><p>対象になる譜面はありません。</p></div>`;
    const registered = Math.max(0, total - z.near.unregistered - z.near.noPlay);
    const parts = [
      ["ランプ登録あり", "registered", registered],
      ["NO PLAY", "new", z.near.noPlay],
      ["未登録", "unknown", z.near.unregistered],
    ];
    return `<div class="rr-distribution rr-fill-graph">
      <div class="rr-graph-title">適正帯の譜面登録状況</div>
      <div class="rr-section-meta">全体: ${count(total)}<span>未登録・NO PLAY: ${count(z.near.unregistered + z.near.noPlay)}</span></div>
      <div class="rr-stack" aria-hidden="true">${parts.map(([, kind, value]) => value
        ? `<i data-count="${kind}" style="width:${100 * value / total}%"><span data-digits="${String(value).length}">${value}</span></i>` : ""
      ).join("")}</div>
      <div class="rr-fill-legend">${parts.map(([label, kind, value]) =>
        `<span><i data-count="${kind}"></i>${label}<b>${value}</b></span>`).join("")}</div>
    </div>`;
  }

  function traitVerdict(t) {
    if (t.weight <= 1) return t.name+"は比較できる記録が不足しています。";
    return t.name+({weak:"は実績でも苦手寄りです。",strong:"は実績では得意寄りです。"}[t.sign] || "は実績からは苦手とは言い切れません。");
  }

  function comparison(t, z, ranges) {
    const bar = (label, rate, n) => `<div class="rr-rate"><span>${label}</span>
      <span class="rr-meter"><i style="width:${rate}%"></i></span><b>${rate}%</b><small>${count(n)}</small></div>`;
    const tabs = ranges?.length > 1 ? `<div class="rr-tabs rr-tabs--inline" role="group" aria-label="比較するクリアランプ">
      ${ranges.map(([mode]) => `<button type="button" data-mode="${mode}" aria-pressed="${mode === z.mode}"><span>${lamps[mode]}</span></button>`).join("")}
    </div>` : "";
    return `<div class="rr-comparison">
      <strong>${t.name}があるとどう変わる？</strong>${tabs}<div class="rr-caption">${lampGoal(z.mode)}を達成した割合</div>
      ${bar("あり", t.withRate, t.withCount)}${bar("なし", t.withoutRate, t.withoutCount)}
    </div><p class="rr-caption">同じくらいの難しさの曲を比べました。右端は比較に使った曲数です。</p>`;
  }

  function traitsVisual(z, focus, ranges) {
    const list = focus ? z.selected : z.traits;
    if (focus && list.length > 1) return list.map(t =>
      (t.weight ? comparison(t,z,t === list.find(entry=>entry.weight) ? ranges : []) : "") + "<p>"+traitVerdict(t)+"</p>").join("");
    const t = list.find(t => t.weight);
    if (!t) return "";
    const extra = focus ? list.filter(other => other !== t) : [];
    return comparison(t, z, ranges) + gapGraph(extra);
  }

  function difficultyDetails(x, fit) {
    if (!Number.isFinite(x.raw) || !Number.isFinite(x.adj)) return "";
    return `<details class="rr-numbers"><summary>難易度を数値で見る</summary>
      <p>Predは難しさの目安で、数字が大きいほど難しい譜面です。</p>
      <div>一般的な難しさ（補正前Pred） <b>${fmt(x.raw)}</b></div>
      <div>得意・苦手を反映（補正Pred） <b>${fmt(x.adj)}</b></div>
      ${fit ? `<div>あなたの適正範囲 <b>${span(fit)}</b></div>` : ""}
    </details>`;
  }

  function targetVisual(z) {
    const x = z.target;
    if (!x) return "";
    let track = "";
    if (x.b >= 0 && z.ranges[2]) {
      const fit = z.ranges[2];
      const left = Math.min(z.ranges[1]?.min ?? fit.min, x.adj, x.raw);
      const right = Math.max(z.ranges[3]?.max ?? fit.max, x.adj, x.raw);
      const pos = n => 5 + 90 * (n - left) / (right - left || 1);
      const same = fmt(x.raw) === fmt(x.adj);
      track = `<div class="rr-distance" role="img" aria-label="あなたの場合は${bandLabel(x)}。帯はクリアの見込みが五分五分の範囲です。">
        <div class="rr-distance-target" style="--pos:${pos(x.adj)}%"><b>あなたの場合</b></div>
        <div class="rr-scale"><i style="left:${pos(fit.min)}%;width:${pos(fit.max)-pos(fit.min)}%"></i>
          ${same ? "" : `<u style="left:${pos(x.raw)}%"></u>`}<em style="left:${pos(x.adj)}%"></em></div>
        <div class="rr-fit-label" style="--pos:${pos((fit.min+fit.max)/2)}%">適正範囲</div>
        <div class="rr-axis"><span>易しい</span><span>難しい</span></div>
        ${same ? "" : '<div class="rr-key">○ 一般的な難しさ</div>'}
      </div>`;
    }
    return `${track}<div class="rr-target">
      ${chartLink(x.r, x.r.playable[0] || x.r.platforms[0])}
      ${chartInfo(x, "", z.mode)}
      ${difficultyDetails(x,z.ranges[2])}
    </div>`;
  }

  function courseDetails(z, showEasy) {
    return `<details class="rr-numbers"><summary>段位の難易度を数値で見る</summary>
      <p>Predは大きいほど難しいことを示します。Stage適正Predは、そのステージを抜けるための目安です。</p>
      ${z.courseRanges.filter(([,range])=>range).map(([mode,range])=>`<div>${lamps[mode]}の適正Pred <b>${span(range)}</b></div>`).join("")}
      ${showEasy ? "<p>通常のEASYでの難しさも、得意・苦手を反映する前と後で比べられます。</p>" : ""}
      ${z.stages.map(({c,benchmark,x})=>`<div>${esc(c.stage)} Stage適正Pred <b>${fmt(benchmark)}</b></div>
        ${showEasy && x ? `<div>EASY Pred <b>${fmt(x.raw)} → ${fmt(x.adj)}</b></div>` : ""}`).join("")}
    </details>`;
  }

  function stageVisual(z, state) {
    const known = z.stages.filter(t => t.benchmark !== null);
    const showEasy = state.concern !== "distance";
    const bounds = z.courseRanges.flatMap(([,range]) => range ? [range.min,range.max] : []);
    const values = [...bounds,...known.map(t => t.benchmark)];
    const pos = predAxis(values);
    const bands = z.courseRanges.filter(([,range]) => range);
    const graph = !known.length ? "" : `<div class="rr-distribution rr-course">
      <div class="rr-section-meta">各ステージを抜ける難しさ</div>
      <div class="rr-axis"><span>易しい</span><span>難しい</span></div><div class="rr-course-grid" style="--rows:${z.stages.length};--bands:${bands.length}">
        ${bands.map(([mode,range],index) => {
          const left = pos(range.min), right = pos(range.max);
          return `<div class="rr-course-layer" data-lamp="${mode}" style="--offset:${index};--left:${left}%;--width:${right-left}%">
            <span style="left:clamp(1.2rem,${(left+right)/2}%,100% - 1.2rem)">${lamps[mode]}</span>
          </div>`;
        }).join("")}
        ${z.stages.map(({c,benchmark},index) => `<div class="rr-course-row${c.stage === "FINAL" ? " is-final" : ""}" style="grid-row:${index+2}">
          <b>${esc(c.stage)}</b><div>${benchmark !== null
            ? `<span class="rr-stage-point${pos(benchmark) > 65 ? " is-left" : ""}" style="left:${pos(benchmark)}%"><strong>${!z.ranges[2] ? "" : benchmark > z.ranges[2].max ? "適正より上" : benchmark < z.ranges[2].min ? "適正より下" : "適正範囲内"}</strong></span>`
            : "<small>未算出</small>"}</div>
        </div>`).join("")}
      </div>
    </div>`;
    return graph + `<p class="rr-caption">帯は普段のプレイでの適正範囲、点は各ステージを抜ける目安です。</p>
      <p class="rr-caption">点の横の評価はEASYの帯と比べたものです。段位の合格率ではありません。</p>
      <div class="rr-stages">${z.stages.map(({ c, x, marked, benchmark }) => `
      <div class="rr-stage${marked ? " is-marked" : ""}">
        <span>${c.stage}${marked ? "<small>苦戦</small>" : ""}</span>
        <div>${x ? chartLink(x.r, state.exam) : `☆${esc(c.level)} ${titleChip(c)}`}
          ${x ? chartInfo(x) : ""}
          ${benchmark === null ? "<small>難しさはまだ不明です</small>" : ""}
        </div>
      </div>`).join("")}</div>
      ${courseDetails(z,showEasy)}`;
  }

  function visual(key, z, state, focus = false, ranges = []) {
    switch (key) {
      case "zones": return zoneVisual(z);
      case "strength": {
        const example = [...z.near.done].sort((a,b) => Math.abs(a.probability - .5) - Math.abs(b.probability - .5))[0];
        return levelVisual(z) + (example ? `<article class="rr-pick rr-answer-pick"><div class="rr-purpose">今の実力に近いクリア済みの曲</div><div class="rr-pick-heading">${chartLink(example.r, example.r.playable[0])}</div>${chartInfo(example)}</article>` : "");
      }
      case "progress": return progressVisual(z);
      case "fill": return fillVisual(z);
      case "traits": return traitsVisual(z, focus, ranges);
      case "levels": return levelVisual(z);
      case "target": return targetVisual(z);
      case "stages": return stageVisual(z, state);
      default: return "";
    }
  }

  function plan(z, state) {
    const { target, picks } = z;
    if (state.goal === 4) return "";
    if (state.goal === 1 && (!target || target.done)) return "「目標を変更」から、別の曲やランプについても分析できます。";
    if (!z.model && !picks.length) return "プレイ済みの譜面の記録が増えると、今の実力に合う候補を探しやすくなります。";
    if (state.goal === 3 && state.concern === "difficulty") return picks.length
      ? ""
      : "選んだ苦手な特徴を含み、「やや狙い目」に当たる譜面は見つかりませんでした。別の質問や特徴を選ぶと、候補が変わることがあります。";
    if (state.goal === 3 && !z.selected.length) {
      if (!picks.length) return z.traits.some(t => t.weight > 1)
        ? "登録された実績では、特定の苦手傾向は見つかっていません。譜面傾向を絞らず、適正帯から練習候補を探せます。"
        : "譜面傾向を判断する記録はまだ十分ではありません。プレイ結果が増えると、比較しやすくなります。";
      return z.traits.some(t => t.weight > 1)
        ? "特定の苦手傾向には絞らず、適正帯から幅広く練習候補を選びました。"
        : "譜面傾向を判断する記録はまだ十分ではないため、適正帯から一般的な候補を選びました。";
    }
    if (!picks.length) return state.goal === 3
      ? "指定した特徴を持つ譜面が今の練習範囲にありません。ランプや特徴を変えると、候補が見つかることがあります。"
      : "条件に合う練習曲がありません。選んだ環境や登録状況によって、候補は変わります。";
    if (!z.model) return state.baseChosen ? "指定したレベルからの参考候補です。実力との距離はまだ推定できません。"
      : "今の実力との距離はまだ分からないため、譜面傾向の近さをもとに選んだ参考候補です。";
    if (state.goal === 0) {
      if (picks.some(p => p.purpose === "stretch")) return picks[0].purpose === "stretch"
        ? "少し上の難易度で手応えを確かめるなら「やや挑戦」が目安です。"
        : "更新を狙うなら「適正」、少し背伸びしたいときは「やや挑戦」が目安です。";
      if (picks[0].purpose === "review") return "今の実力に近い曲は一通り達成済みです。安定してクリアできるかを確かめるなら、このあたりが候補です。";
      if (picks[0].purpose === "alternate") return "ちょうど合う曲がないため、近い難しさの曲を選びました。";
      return z.near.lower.length
        ? "プレイ済みの曲でランプ更新を狙うなら、「適正」の曲がおすすめです。"
        : "まだクリアの記録がない曲から、今の実力に近い譜面を選びました。";
    }
    if (state.goal === 1) {
      if (picks[0].purpose === "target") return `今のクリア傾向を見ると、目標曲で直接${lamps[z.mode]}を狙うのもよさそうです。`;
      if (picks.some(p => p.purpose === "bridge")) return "少しずつ難易度を上げたいときは、今の実力と目標曲の間にある譜面が練習候補です。";
      if (picks.some(p => p.purpose === "target")) return "目標曲に挑む前に手応えを確かめたいときは、同じくらいの難易度の曲が参考になります。";
      return picks.some(p => p.purpose === "related") ? "目標曲に近い譜面傾向を、別の曲で練習したいときの候補です。"
        : "目標曲に近い候補がないため、今の実力に近い曲から選んでいます。";
    }
    if (state.goal === 2) {
      if (picks.some(p => p.horizon === "future")) return "今すぐ取り組みやすい候補と、段位曲に近づくための将来候補を分けています。";
      if (picks.some(p => p.purpose === "stage")) return "課題曲に似た譜面を、普段のEASYでの得意・苦手を考慮して選びました。" +
        (picks.some(p => p.step === "Stage適正付近") ? "課題曲に近い難しさの曲は、目標の難易度で手応えを確かめる候補です。" : "");
      return "特定の課題曲に絞らず、幅広く練習したいときの候補です。";
    }
    if (state.goal === 3 && z.requested && ["auto", "practice"].includes(state.concern)) return picks.length
      ? `選んだ${z.selected.map(t => t.name).join("・")}を含む譜面から、今の実力で取り組みやすい候補を選びました。`
      : "選んだ譜面傾向を含む、今の実力で取り組みやすい候補は見つかりませんでした。";
    const first = picks[0].name;
    if (picks[0].paired) return `最初の2譜面は、一般的な難しさと「${first}」以外の傾向が近い組み合わせです。クリア済みの曲も含め、同じランプで両方をプレイすると、手応えの違いを確かめられます。`;
    if (z.selected.some(t => t.sign === "weak" && t.name === first)) return `${first}を練習したいときに、今の実力で取り組みやすそうな曲を選びました。`;
    return `${first}が気になる場面や、実際の手応えを確かめるための候補です。`;
  }

  function purposeText(pick, z) {
    const { item: x, purpose, shared, stage, name } = pick;
    const connection = shared?.length ? shared.join("・") + "が共通" : "譜面傾向が近い曲";
    const label = {
      fit: x.played ? "ランプ更新" : "今の実力を試す",
      review: "クリア済みの曲で復習", explore: "新しい候補", variety: "もう1曲", alternate: bandLabel(x),
      stretch: "少し上に挑戦", target: "目標曲", related: "目標曲と比較", bridge: "中間ステップ",
      stage: `${stage}・${pick.step === "Stage適正付近" ? "課題曲に近い難しさ" : pick.step}`, trait: pick.pair ? `${name}あり` : pick.step === "gentle" ? `${name}・やや狙い目` : pick.paired ? `${name}が強め` : `${name}あり`, compare: pick.pair ? `${name}なし` : `${name}が弱め`, level: "指定レベル",
    }[purpose];
    if (purpose === "stage" || purpose === "related") return `${label} · ${connection}`;
    if (purpose === "bridge" && shared?.length) return `${label} · ${connection}`;
    return label;
  }

  function pickCard(pick, z, platform, showMode = true) {
    const x = pick.item;
    const option = platform === "both" ? x.r.playable.map(v => editions[v]).join(" / ") : "";
    return `<article class="rr-pick">
      <div class="rr-pick__top"><div class="rr-purpose">${showMode && pick.mode ? esc(lamps[pick.mode])+" · " : ""}${purposeText(pick, z)}</div>${badge(x)}</div>
      <div class="rr-pick-heading">${chartLink(x.r, x.r.playable[0], false)}<span class="rr-pick-level">☆${x.r.level}</span></div>
      ${chartInfo(x, "", pick.mode || z.mode, true)}${difficultyDetails(x)}
      ${pick.pair ? `<div class="rr-pair-difficulty"><span>譜面の目安 <b>${fmt(x.raw)}</b></span><span>あなた向け <b>${fmt(x.adj)}</b></span></div>` : ""}
      ${option ? `<small class="rr-pick__platform">${option}</small>` : ""}
    </article>`;
  }

  function relatedLinks(z, state, platform, rankKey) {
    const versions = platform === "both" ? ["ac", "inf"] : [platform];
    const links = [];
    function link(page, text, options) {
      for (const v of versions) {
        const query = new URLSearchParams({ platform:v, ...options });
        links.push(`<a href="${page}.html?${esc(query.toString())}">${esc(text)}${versions.length > 1 ? `（${editions[v]}）` : ""}</a>`);
      }
    }
    if (state.goal === 2) links.push(`<a href="dan-practice/${state.exam}-${rankKey}.html">${state.rank}のStage別練習曲</a>`);
    if (state.goal === 1 && z.target && Number.isFinite(z.target.raw)) {
      const r = z.target.r;
      const params = new URLSearchParams({ chart: r.id, platform: r.playable[0] || versions.find(v => r.platforms.includes(v)),
        base: z.mode, target: "same", direction: z.target.b >= 3 ? "easier" : "same" });
      links.push(`<a href="similar.html?${esc(params)}">目標曲に似た譜面を探す</a>`);
    }
    const key = state.concern;
    const levelFocus = key === "level" || (state.goal === 4 && key === "auto");
    const stars = levelFocus ? z.near.mainLevels : [];
    const levelText = stars.map(n => "☆" + n).join("・");
    function table(mode) {
      link("pred", `Pred難易度表で${levelText}${lamps[mode]}の譜面を見る`,
        {reportLamp:mode, levels:(stars.length ? stars : [8,9,10,11,12]).join(",")});
    }
    function target(mode, band = "appropriate", feature = "", fresh = false) {
      const label = {appropriate:"適正","slight-challenge":"やや挑戦","slight-opportunity":"やや狙い目",
        "slight-opportunity,appropriate":"やや狙い目〜適正"}[band];
      const options = {reportGoal:mode === "normal" ? "clear" : mode, bands:band};
      if (stars.length) options.levels = stars.join(",");
      if (feature) options.feature = feature;
      if (fresh) options.fresh = "1";
      const scope = feature ? `の${feature}譜面` : levelText || "譜面";
      link("target", `マイターゲットで${lamps[mode]}を狙える${label}${scope}を探す${fresh ? "（未登録・NO PLAY）" : ""}`, options);
    }
    if (z.comparison) {
      for (const row of z.comparison.filter(r => r.range)) {
        if (key === "updates") target(row.mode);
        else table(row.mode);
      }
    } else if (state.goal === 4 || !z.model) {
      if (key === "traits") link("pred","Pred難易度表で譜面傾向を絞り込む",{});
      else table(z.mode);
    } else if (state.goal === 3) {
      if (z.traitSuggestions) {
        for (const {mode,pick} of z.traitSuggestions) if (pick) target(mode,"slight-opportunity",pick.name);
      } else {
        const traits = key === "others" ? z.traits.filter(t => t.sign === "weak" && !state.traits.includes(t.name)) : z.selected;
        for (const t of traits) target(z.mode,"slight-opportunity,appropriate",t.name);
      }
      if (!links.length) target(z.mode);
    } else if (key === "fill" && (z.near.unregistered || z.near.noPlay)) {
      target(z.mode,"appropriate","",true);
    } else if (state.goal === 0 && !levelFocus && z.stepUp && z.stretch.remaining.length) {
      target(z.mode,"slight-challenge");
    } else {
      target(z.mode);
    }
    if (!links.length) link("pred","Pred難易度表を見る",{});
    return `<nav class="rr-links" aria-label="関連ページ">${links.join("")}</nav>`;
  }

  function evidence(z, state, shown, goalSection) {
    const blocks = [goalSection];
    const omitVisuals = state.goal === 3 && (state.concern === "difficulty" ||
      (z.requested && ["auto", "practice"].includes(state.concern)));
    function section(title, body) {
      if (body) blocks.push(`<section class="rr-evidence"><h4>${title}</h4>${body}</section>`);
    }
    if (!omitVisuals && z.model && !shown.has("zones")) section("難易度別のクリア実績", zoneVisual(z));
    if (!omitVisuals && !state.simple && z.near.total && state.concern !== "fill" && !shown.has("progress")) section("今の実力と少し上の曲のクリア状況", progressVisual(z));
    if (!omitVisuals && z.near.total && !shown.has("levels") && !shown.has("strength")) section("今の実力に近い曲のレベル", levelVisual(z));
    const traits = z.traits.filter(t => t.weight);
    if (!omitVisuals && traits.length && state.concern !== "traits") {
      section("譜面の特徴による違い", `<p>右に伸びるほど得意寄り、左に伸びるほど苦手寄りです。</p>
        ${gapGraph(traits.filter(t => !shown.has("traits") || !z.selected.includes(t)))}
        <p class="rr-caption">補正前のPredを0.2刻みで分け、両方に記録がある区間だけで比較。各区間は少ない側の譜面数で重み付けしています。片方が1譜面だけの比較は参考値です。</p>`);
    }
    const played = z.played.length;
    section("集計の見方", `<p>難しさの目安（Pred）が分かり、プレイ結果がある${count(played)}を集計しました。${z.sampleCount ? "簡易診断の回答を含みます。" : ""}</p>
      <p>「適正」は、クリアの見込みが五分五分（約40〜60％）の範囲です。選曲には得意・苦手を反映した補正Predを使います。</p>
      <p>未所持・未解禁は候補から除外。NO PLAYと未登録は、候補には含めますが失敗としては数えません。</p>`);
    return `<details class="rr-details"><summary>分析の根拠を詳しく見る</summary>${blocks.join("")}</details>`;
  }

  function provisional(z, state) {
    const reason = "クリアできた曲と、まだクリアできていない曲の両方の記録が参考になります。";
    if (state.goal === 1 && z.target) {
      if (z.target.done || !z.target.r.playable.length || !Number.isFinite(z.target.raw)) return targetAnswer(z);
      return {headline:"目標曲をクリアできそうかは、まだ分かりません。",reason,visual:"target"};
    }
    if (state.goal === 2) return {headline:"段位との距離はまだ分かりません",reason:"参考として各Stageの目安を表示します。",visual:"stages"};
    if (state.goal === 3) return {headline:"苦手傾向はまだ判断できません",reason:"同じ難易度で、特徴のある曲とない曲の回答が必要です。",visual:"missing"};
    return {headline:`${lamps[z.mode]}で今の実力に合う曲はまだ分かりません。`,reason,visual:"missing"};
  }

  function render({ state, z, platform, ranges, goal, question, rankKey }) {
    const main = goalAnswer(z, state);
    const answer = state.simple && !z.model ? provisional(z,state) : questionAnswer(z, state, main);
    const shown = new Set([answer.visual]);
    const isSpecific = state.goal === 1 || state.goal === 2 || state.goal === 3;
    const multiLampTrait = state.goal === 3 && state.concern === "difficulty";
    const featurePairRecommendation = state.goal === 3 && state.concern === "traits";
    const traitRecommendation = state.goal === 3 && z.requested && ["auto", "practice"].includes(state.concern);
    const traitComparison = answer.visual === "traits" && z.selected?.some(t => t.weight);
    const traitProfileAnswer = state.goal === 4 && state.concern === "traits";
    const needsGoal = isSpecific && answer.visual !== main.visual && (!state.simple || z.model) &&
      !(state.goal === 3 && state.concern === "difficulty") && !traitRecommendation;
    const answerBody = answer.visual === "picks"
      ? practiceGraph(z) + z.picks.map(pick => pickCard(pick, z, platform)).join("")
      : answer.chart ?? visual(answer.visual, z, state, answer === main, ranges);
    const single = ranges.length === 1;
    const heading = [ "今の難易度から先に進める？", "目標曲までどのくらい？", "段位に向けて何を優先する？",
      z.requested ? "苦手意識と実績は合っている？" : "苦戦しやすいのはどんな譜面？", "今の実力はどのくらい？" ][state.goal];
    const questionHeading = traitRecommendation && state.concern === "auto"
      ? `${z.selected.map(t => t.name).join("・") || "選んだ特徴"}の練習曲は？`
      : state.concern === "auto" ? heading : question;
    const version = editions[platform] + (platform === "both" ? "（上位ランプで集計）" : "");
    const tabs = single || z.comparison || multiLampTrait || featurePairRecommendation || traitRecommendation || traitComparison || traitProfileAnswer ? "" : `<div class="rr-tabs" role="group" aria-label="ランプ別の適正Pred">
      ${ranges.map(([mode]) => `<button type="button" data-mode="${mode}" aria-pressed="${mode === z.mode}">
        <span>${lamps[mode]}</span></button>`).join("")}
    </div>`;
    let goalSection = "";
    if (needsGoal) {
      shown.add(main.visual);
      goalSection = `<section class="rr-evidence"><h4>${esc(main.headline)}</h4><p>${main.reason}</p>${visual(main.visual, z, state, true, ranges)}</section>`;
    }
    const recommendationMode = state.recommendationLamp || z.mode;
    const recommendationEntry = (z.traitSuggestions || []).find(entry => entry.mode === recommendationMode);
    const recommendationPicks = recommendationEntry?.picks || [];
    const recommendationName = z.selected?.find(t => t.weight)?.name || z.selected?.[0]?.name || "";
    const practice = featurePairRecommendation || answer.visual === "picks" || (multiLampTrait && !z.model) ? "" : plan(z, state);
    const stagePracticeGroups = state.goal === 2 ? [
      ["今すぐの練習候補", z.picks.filter(pick => pick.horizon !== "future")],
      ["将来の目標候補", z.picks.filter(pick => pick.horizon === "future")],
    ].filter(([,picks]) => picks.length).map(([label,picks]) => `<div class="rr-stage-picks-group">
      <div class="rr-section-meta">${label}</div>${picks.map(pick => pickCard(pick,z,platform)).join("")}</div>`).join("") : "";
    const practiceCards = featurePairRecommendation
      ? recommendationPicks.length
        ? recommendationPicks.map(pick => pickCard({ ...pick, mode:recommendationMode },z,platform,false)).join("")
        : `<article class="rr-pick rr-pick--empty"><p>${recommendationName ? `「${esc(recommendationName)}」の有無で比べられる譜面は` : "比較できる譜面ペアは"}、${lamps[recommendationMode]}の適正帯では見つかりませんでした。別のランプを選ぶと候補が見つかる場合があります。</p></article>`
      : multiLampTrait
        ? `<p class="rr-caption rr-multilamp-note">各ランプでの練習例です。特徴ごとに最適なランプを判定したものではなく、該当する「やや狙い目」の候補を分けて表示しています。</p>` +
          (z.traitSuggestions || []).map(({mode,pick}) => pick ? pickCard(pick,z,platform)
          : `<article class="rr-pick rr-pick--empty"><div class="rr-purpose">${lamps[mode]}</div><p>このランプで「やや狙い目」に当たる候補は見つかりませんでした。</p></article>`).join("")
      : state.goal === 2 ? stagePracticeGroups
        : z.picks.map(pick => pickCard(pick,z,platform)).join("");
    const recommendationTabs = (z.traitSuggestions || []).length ? `<div class="rr-recommendation-mode"><span>比較するランプ</span><div class="rr-tabs rr-tabs--inline" role="group" aria-label="比較するランプ">
      ${z.traitSuggestions.map(({mode,available})=>`<button type="button" data-recommendation-mode="${mode}" aria-pressed="${mode===recommendationMode}"${available ? "" : " disabled"}><span>${lamps[mode]}</span></button>`).join("")}
    </div></div>` : "";
    const pairIntro = recommendationPicks.length
      ? `<p class="rr-pair-intro">同じランプの適正帯から、譜面全体の難しさが近く、${esc(recommendationName)}の有無が異なる2譜面を選びました。あなた向けの難しさの違いを見比べられます。</p>`
      : "";
    const practiceSection = practice || (multiLampTrait && z.model) || featurePairRecommendation ? `<section class="rr-section rr-next">
      <h3>${state.goal === 1 && z.target?.done ? "次の目標" : "次の選曲のヒント"}</h3>${practice ? `<p>${practice}</p>` : ""}
      ${featurePairRecommendation ? recommendationTabs + pairIntro : ""}${practiceCards}
    </section>` : "";
    const share = ["CPI:Next マイ分析レポート｜" + editions[platform], goal,
      (z.comparison || multiLampTrait ? "" : lamps[z.mode] + "：") + answer.headline,
      z.model && !answer.headline.includes("適正Pred") ? "適正Pred " + span(z.ranges[2]) : "",
      "#CPINext"].filter(Boolean).join("\n");
    const register = (platform === "both" ? ["ac", "inf"] : [platform]).map(v =>
      `<a href="record.html?platform=${v}">${editions[v]}のクリアランプを登録する</a>`).join("");
    const diagnosis = state.simple || !z.model ? '<button class="pick" id="moreAnswers">譜面の回答を追加する</button>' : "";
    return `<div class="rr-report">
      <header class="rr-header">
        <div class="rr-context"><span>${version}${single ? " / " + goalChip(z.mode) : ""}${state.simple ? "・簡易分析" : z.sampleCount ? "・簡易診断を含む" : ""}</span>
        <button id="edit" class="rr-edit">目標を変更</button></div>
        <div class="rr-goal">${esc(goal)}</div>
        ${tabs}
        ${state.simple ? '<p class="rr-caption">回答した譜面をもとにした参考結果です。未回答の譜面は失敗に含めません。候補にはクリア済みの曲が含まれる場合があります。</p>' : ""}
      </header>
      <section class="rr-answer">
        <div class="rr-question">${esc(questionHeading)}</div>
        <h2>${esc(answer.headline)}</h2>${answer.reason ? `<p>${answer.reason}</p>` : ""}
        ${answerBody}
        <button id="changeQuestion" class="rr-edit">別の質問を選ぶ</button>
      </section>
      ${practiceSection}${diagnosis}
      ${relatedLinks(z, state, platform, rankKey)}
      ${evidence(z, state, shown, goalSection)}
      <details class="rr-details" hidden><summary>X共有文を確認</summary><pre>${esc(share)}</pre>
        <a class="action" target="_blank" rel="noopener noreferrer" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(share)}">Xで共有</a></details>
      <footer class="rr-footer">
        <button class="action" id="saveReport">この分析を保存する</button>
        <p class="rr-caption" id="saveNotice" role="status">簡易分析と詳細レポートは別々に保存されます。</p>
        <button class="rr-refresh" id="refresh">最新のランプで再分析</button>
        ${state.simple ? '<p class="rr-caption">分析を保存してからランプを登録すると、同じ目標で詳しく分析できます。</p>' : ""}
        ${state.simple || !z.model ? `<div class="rr-register">${register}</div>` : ""}
        <button class="back" id="erase">分析をはじめからやり直す</button>
      </footer>
    </div>`;
  }

  function simple(z,ranges,platform,n) {
    const traits=z.traits.filter(t=>t.weight>1);
    const names=sign=>traits.filter(t=>t.sign===sign).map(t=>t.name).join("・");
    const strengths=names("strong"), weaknesses=names("weak");
    const level=levels(z.near);
    return `<div class="rr-report rr-simple">
      <header class="rr-header">
        <div class="rr-context"><span>簡易分析　${editions[platform]}</span>
          <button class="rr-edit" id="resumeSamples">回答を続ける →</button></div>
        <div class="rr-caption">回答済み ${count(n)}</div>
        <h2>今の実力に合う曲</h2>
        <p class="rr-caption">ランプを選ぶと、クリアが五分五分になりそうな曲のレベルが分かります。</p>
        <div class="rr-simple-lamp-label"><b>分析対象ランプ</b><span>1つ選択</span></div>
        <div class="rr-tabs" role="group" aria-label="分析するランプ">
          ${ranges.map(([mode])=>`<button data-mode="${mode}" aria-pressed="${mode===z.mode}"><span>${lamps[mode]}</span></button>`).join("")}
        </div>
        ${z.model ? "" : `<p class="rr-caption">${insufficient(z).reason} 達成済みと未達成の両方の回答が参考になります。</p>`}
      </header>
      <section class="rr-section">
        <h3>${level ? `${lamps[z.mode]}なら${level}が目安です。` : "レベルの目安"}</h3>
        ${level ? levelVisual(z,true)
          : `<p>${z.model?"この環境に今の実力に近い曲はありません。":"回答が増えると、レベルの目安を推定しやすくなります。"}</p>`}
        ${rangeDetails([{mode:z.mode,range:z.ranges[2]}])}
      </section>
      <section class="rr-section">
        <h3>得意な譜面・苦手な譜面</h3>
        ${traits.length ? `<p>${strengths?"得意寄り："+strengths+"<br>":""}${weaknesses?"苦手寄り："+weaknesses:""}${!strengths&&!weaknesses?"今の記録では、はっきりした偏りは見られません。":""}</p>
          ${gapGraph(traits)}<p class="rr-caption">右に伸びるほど得意寄り、左に伸びるほど苦手寄りです。回答が少ないと結果は変わりやすくなります。</p>`
          : "<p>比較できる記録がまだ少ないため、判定は保留です。異なる特徴の曲に回答すると、傾向が見えやすくなります。</p>"}
      </section>
      <footer class="rr-footer">
        <button class="action" id="moreAnswers">回答を追加して精度を高める</button>
        <button class="rr-refresh" id="saveReport">この分析を保存する</button>
        <p class="rr-caption" id="saveNotice" role="status">回答は正式なクリアランプには登録されません。簡易分析は詳細レポートと別に保存されます。</p>
        <button class="back" id="refresh">最新のランプで再分析</button>
        <button class="back" id="erase">分析をはじめからやり直す</button>
      </footer></div>`;
  }
  return { render, simple, textTitle };
};
