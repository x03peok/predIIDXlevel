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
  const shareLink = (goal, question, answer, placement) => {
    const text = [
      "CPI:Next マイ分析レポート結果",
      "",
      "＜" + goal + "＞",
      "Q: " + question,
      "A: " + answer,
      "",
      "▼あなたも分析する",
      "https://cpi-next.com/report.html",
    ].join("\n");
    return `<a class="rr-share-button rr-share-button--${placement}" href="https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}" target="_blank" rel="noopener noreferrer" aria-label="分析結果をXで共有">X共有</a>`;
  };

  function insufficient(z) {
    const cleared = z.played.filter(x => x.done).length;
    const reason = !z.played.length ? "難しさを比較できる譜面に、プレイ記録がありません。"
      : !cleared ? `記録のある${count(z.played.length)}に、${lampGoal(z.mode)}の譜面がありません。`
      : cleared === z.played.length ? `記録のある${count(cleared)}はすべて${lampGoal(z.mode)}です。`
      : `記録のある${count(z.played.length)}では、難易度と達成状況の関係を十分に推定できません。`;
    return { headline: `${lamps[z.mode]}で今の実力に合う譜面はまだ分かりません。`, reason, visual: "missing" };
  }

  function advance(z) {
    const { near, stretch } = z;
    if (!z.model) return insufficient(z);
    if (stretch.done.length) {
      return {
        headline: stretch.done.length === 1 ? "少し難しい譜面にも、クリア実績があります。"
          : "少し難しい譜面にも複数のクリア実績があります。",
        reason: `今の実力より少し難しい範囲でも、${count(stretch.done.length)}で${lampGoal(z.mode)}を達成しています。適正帯を軸にしながら、少し上の譜面を試す選択肢もあります。`,
        visual: "zones",
      };
    }
    if (!near.total) return {
      headline: "今の記録では、難易度を上げる目安が分かりません",
      reason: "選んだ環境で、今の実力に近い譜面は見つかりませんでした。", visual: "zones",
    };
    if (!near.remaining.length) return {
      headline: stretch.total ? "一つ上の難易度を試すのに良いタイミングです" : "一つ上の難易度には候補がありません",
      reason: `${count(near.total)}すべてで${lampGoal(z.mode)}を達成しています。${stretch.total ? "少し難しい譜面にも候補があります。" : "一つ上の範囲には該当譜面がありません。"}`,
      visual: "zones",
    };
    return {
      headline: stretch.lower.length ? "少し難しい譜面は、まだクリアの記録がありません。" : "一つ上がどのくらい狙えるかは、まだ分かりません",
      reason: stretch.lower.length
        ? `少し難しい譜面で${lampGoal(z.mode)}の記録はまだありません。今の実力に合う譜面なら${count(near.remaining.length)}の候補があります。`
        : `少し難しい譜面には${stretch.total ? "プレイ結果の登録がなく、今の記録だけでは判断できません。" : "該当譜面がありません。"}`,
      visual: "zones",
    };
  }

  function fill(z) {
    const { near } = z;
    if (!z.model) return insufficient(z);
    if (!near.total) return {
      headline: "今の実力に近い譜面は見つかりませんでした。",
      reason: "この環境に、適正帯として比較できる譜面がありません。",
      visual: "fill",
    };
    const unplayed = near.unregistered + near.noPlay;
    const targetLamp = z.mode === "normal" ? "ノマゲ" : lamps[z.mode];
    if (!unplayed && !near.lower.length) return {
      headline: "適正帯の譜面は、すべて対象ランプ以上を達成しています。",
      reason: "少し上を目指す選択肢もあります。",
      visual: "fill",
    };
    if (!unplayed) return {
      headline: "適正帯に、まだ埋めていない譜面はありません。",
      reason: `プレイ済で${targetLamp}未満の譜面が${count(near.lower.length)}あります。`,
      visual: "fill",
    };
    return {
      headline: `適正帯に、まだ埋めていない譜面が${count(unplayed)}あります。`,
      reason: near.lower.length ? `プレイ済で${targetLamp}未満の譜面も${count(near.lower.length)}あります。` : "",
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
    const fact = `同じくらいの難しさでも、${t.name}がある譜面のほうが${lampGoal(z.mode)}の割合が${t.gap > 0 ? "高め" : "低め"}です。`;
    if (t.weight === 1) return {
      headline: `${t.name}の得意・苦手はまだ判断できません`,
      reason: "比較できる記録が片方に1譜面しかないため、今の差だけでは判断できません。", visual: "traits",
    };
    if (t.sign === "weak") return {
      headline: personal && z.requested ? `登録されたクリア実績でも、${t.name}のある譜面は苦戦気味です` : `${t.name}のある譜面で苦戦する傾向があります`,
      reason: fact, visual: "traits",
    };
    if (t.sign === "strong") return {
      headline: personal ? `${t.name}は、登録されたクリア実績では比較的クリアしやすい傾向があります` : `${t.name}のある譜面が狙い目です`,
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
      "苦手な譜面傾向があり、今の実力では手ごわい譜面になりそうです。"
    ][x.b];
    return [
      "得意な譜面傾向があり、クリアの見込みが高めです。",
      "得意な譜面傾向が、クリアの後押しになりそうです。",
      "一般的には難しめの譜面ですが、得意な譜面傾向を考えると適正範囲内です。",
      "得意な譜面傾向があるため、今の実力より少し上を目指す際にも候補になりそうです。"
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
      headline: "目標譜面は未所持・未解禁です",
      reason: "今の環境でプレイできる譜面から、練習候補を探しています。", visual: "target",
    };
    if (!Number.isFinite(x.raw)) return {
      headline: "目標までの距離はまだ分かりません",
      reason: `この譜面はまだ${lamps[z.mode]}の難しさを推定できません。`, visual: "target",
    };
    if (!z.model || x.b < 0 || !z.ranges[2]) return insufficient(z);
    const reason = targetShift(z);
    return {
      headline: ["クリアを狙いやすい譜面です。", "クリアの見込みはやや高めです。", "クリアの見込みは五分五分です。",
        "今の実力の適正範囲を少し上回っています。", "今の実力に対しては「挑戦」レベルです。"][x.b],
      reason, visual: "target",
    };
  }

  function stageAnswer(z) {
    const focus = z.priorities[0];
    const marked = z.stages.filter(t => t.marked);
    if (!focus) return {
      headline: z.model ? "特定の課題曲だけに絞らなくてもよさそうです。" : "重点的に対策する課題曲はまだ分かりません",
      reason: "段位での苦戦は、通常のクリアランプだけでは判断できません。", visual:"stages",
    };
    const label = (marked.length ? marked : [focus]).map(t => t.c.stage).join("・");
    const facts = [];
    if (focus.marked) facts.push("苦戦すると回答した課題曲を優先しています。");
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
    const summary = below
      ? "各課題曲のStage適正Predを普段のEASY適正範囲と比べています。全ての譜面がEASY適正範囲を下回っています。"
      : `各課題曲のStage適正Predを普段のEASY適正範囲と比べています。適正範囲の上限を上回るのは${known.length}譜面中${z.high.length}譜面です。`;
    if (distance) return {
      headline: hardest.high ? (hardest.benchmark <= z.ranges[3]?.max ? `${hardest.c.stage}は今の実力より少し上です。` : `${hardest.c.stage}は今の実力より難しめです。`)
        : below ? "普段のEASY適正範囲と比べると、段位合格の可能性は十分あります。" : "最も難しい課題曲のStage適正Predも、普段のEASY適正範囲内です。",
      reason: summary, visual:"stages",
    };
    const t = z.high[0];
    if (z.broad) return { headline:"今は幅広い譜面で実力を伸ばすのがおすすめです。", reason: summary + "今の実力に近い譜面を中心に、課題曲に似た譜面も取り入れられます。", visual:"stages" };
    if (t) return { headline:`普段の練習に${t.c.stage}の対策を加えるのがおすすめです。`, reason:`${t.c.stage}だけが、EASYの適正範囲を上回っています。`,visual:"stages" };
    if (z.priorities.length) {
      const focus = stageAnswer(z);
      return { ...focus, headline: "普段の練習に、気になる課題曲に似た譜面を取り入れるのがおすすめです",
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
      reason: main ? "過去のクリアランプ実績から、達成割合が五分五分になる難しさを示しています。次の1回のプレイでクリアする確率ではありません。" : "選択した環境では、難しさが近い譜面を参考にしてください。",
      visual: "strength",
    };
    if (state.concern === "level" && !main) return {
      headline: "今の実力を☆の数で示すのは難しそうです",
      reason: "今の環境にはこの範囲の譜面がないため、公式レベルには置き換えられません。", visual:"zones",
    };
    if (state.concern === "level" && main) return {
      headline: `今の実力に合う譜面が最も多いのは${main}です。`,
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
        headline: !easy.remaining && !hard.remaining ? "適正帯の譜面は、EASY・HARDとも達成済みです。"
          : easy.remaining === hard.remaining ? "EASYとHARDの未達成譜面数は同じです。"
            : more === easy ? "EASYのほうが未達成譜面は多いです。"
              : "HARDのほうが未達成譜面は多いです。",
        reason: "", chart };
    }
    const highest = Math.max(...known.map(r => Number(fmt(r.range.min))));
    const leaders = known.filter(r => Number(fmt(r.range.max)) >= highest);
    return { headline: leaders.length === 1 ? lamps[leaders[0].mode] + "が比較的クリアしやすい傾向です"
      : leaders.length === known.length ? "今の実績では、得意なランプを一つに絞れません"
      : leaders.map(r => lamps[r.mode]).join("と") + "が比較的クリアしやすい傾向です",
      reason: leaders.length === 1 ? "ほかのランプより難しい譜面でも、過去のクリア実績から見て達成割合が五分五分になる目安です。次の1回の成功確率ではありません。"
        : "", chart };
  }

  function questionAnswer(z, state, main) {
    const key = state.concern;
    const { target, picks } = z;
    if (state.goal === 3 && key === "practice") return {
      headline: picks.length ? "おすすめの譜面を選びました。" : "条件に合う練習譜面がありません。",
      reason: plan(z, state), visual:"picks",
    };
    if (state.goal === 3 && z.selected.length > 1 && ["practice","auto","difficulty"].includes(key)) {
      const missing = z.selected.filter(t=>!picks.some(p=>p.item.r.tags.includes(t.name)));
      const gentle = key === "difficulty";
      const notes = gentle ? [] : missing.length ? [missing.map(t=>t.name).join("・")+"は該当する候補がありません。"] : [];
      if (key === "auto") notes.push(...z.selected.map(traitVerdict));
      return {headline: !picks.length ? "条件に合う練習譜面がありません。" : gentle ? "「やや狙い目」の難易度がオススメです。" :
        lamps[z.mode]+"なら、"+picks.map(p=>p.name).join("・")+"の練習におすすめの譜面はこちらです。",
        reason:notes.join("<br>"),
        visual:gentle ? "missing" : "picks"};
    }
    if (key === "advance") return advance(z);
    if (key === "fill") return fill(z);
    if (key === "updates" || key === "gauges") return gaugeAnswer(z, key === "updates");
    if (key === "practice") {
      if (state.goal === 1 && (!target || target.done)) return main;
      const first = picks[0];
      if (first?.paired) return { headline: `「${first.name}」の強さが違う2譜面で比べてみませんか？`, reason: plan(z, state), visual: "picks" };
      return { headline: first?.purpose === "target" ? "別の譜面を挟まず、目標譜面に挑むのもよさそうです"
        : first ? lamps[z.mode] + "なら「" + textTitle(first.item.r) + "」がおすすめです" : "条件に合う練習譜面がありません",
        reason: (state.goal === 1 ? targetShift(z) : "") + plan(z, state), visual: "picks" };
    }
    if (key === "distance" || key === "strategy") return courseAnswer(z, key === "distance");
    if (key === "traits" || key === "others") {
      const other = key === "others";
      const data = z.traits.filter(t => !other || !state.traits.includes(t.name));
      const weak = data.filter(t => t.sign === "weak");
      const strong = data.filter(t => t.sign === "strong");
      const compared = data.filter(t => t.weight > 1);
      const strongest = strong[0];
      const weakest = weak.at(-1);
      const weakLabel = weakest ? `「${weakest.name}」${weak.length > 1 ? "など" : ""}` : "";
      const headline = strongest && weakest ? `「${strongest.name}」が得意で、${weakLabel}が苦手な傾向です。`
        : weakest ? `${weakLabel}が苦手な傾向です。`
        : strongest ? `「${strongest.name}」が得意な傾向です。`
        : !compared.length ? "得意・苦手を判断できる記録が足りません" : other ? "選んだ特徴以外に目立つ苦手はありません"
        : "得意・苦手に目立った偏りはありません";
      return { headline,
        reason: compared.length
          ? "登録されたクリア実績から、同じくらいの難しさの譜面の中で、どんな特徴があるとクリアしやすいかを調べました。"
          : "同じくらいの難しさの譜面で比べるには、まだ記録が足りません。",
        chart: gapGraph(compared) };
    }
    if (key === "difficulty") {
      if (!z.model) return insufficient(z);
      const found = (z.traitSuggestions || []).filter(entry => entry.pick).length;
      return { headline: found ? "「やや狙い目」レベルがおすすめです。" : "「やや狙い目」に合う譜面は見つかりませんでした。",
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
      return { headline: first ? `「${textTitle(first.item.r)}」がおすすめです` : "条件に合う練習譜面が見つかりませんでした",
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
      const explanation = gap ? `<p>「${esc(gap.name)}」との相性を考えると、${gap.after > 0 ? "最も難しい達成譜面と最も易しい未達成譜面の差は小さくなります" : gap.after === 0 ? "この2譜面は同じくらいの難しさです" : "クリア済み譜面のほうが、あなたには易しい可能性があります"}。</p>` : "";
      const gauge = z.mode === "normal" ? "ノマゲ" : lamps[z.mode];
      return { headline: x ? gauge+"力の目安は「"+textTitle(x.r)+"」です" : gauge+"力の目安になる譜面は、まだ見つかりません。",
        reason: "",
        chart: positionGraph(z, [...groups.keys()].map(item => [textTitle(item.r),item]), true) + cards + explanation };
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
    return `<div class="rr-distribution rr-updates"><div class="rr-graph-title">適正帯で対象ランプを未達成の譜面数</div>
      ${rows.map(r => {
        const total = r.remaining;
        const rest = total - r.played;
        const lowerLabel = r.mode === "easy" ? "FAILED・ASSIST"
          : r.mode === "hard" ? "FAILED～CLEAR" : "FAILED・ASSIST・下位ランプ";
        return `<div class="rr-section-meta">${goalChip(r.mode)}<span>${r.range ? "未達成: " + count(total) : "推定保留"}</span></div>
          ${!r.range ? "" : `<div class="rr-stack" aria-hidden="true" style="width:${100*total/max}%">
            ${[r.played,rest].map((n,i) => n ? `<i data-count="${i ? "unknown" : "done"}" style="width:${100*n/total}%"><span data-digits="${String(n).length}">${n}</span></i>` : "").join("")}
          </div><div class="rr-split"><span>${lowerLabel} ${r.played}</span><span>NO PLAY・未登録 ${rest}</span></div>`}`;
      }).join("")}
    </div>`;
  }

  function predAxis(values) {
    const min = Math.floor(Math.min(...values)*10)/10;
    const max = Math.max(min + .1, Math.ceil(Math.max(...values)*10)/10);
    return n => 4 + 92*(n-min)/(max-min);
  }

  function rangeDetails(rows) {
    if (!rows.some(r => r.range)) return "";
    return `<details class="rr-numbers"><summary>難易度を数値で見る</summary>
      <p>Predは譜面の難しさを表す数字です。大きいほど難しく、次の範囲ではクリアの見込みが約40〜60％です。</p>
      ${rows.map(({mode,range}) => `<div>${lamps[mode]}の適正Pred <b>${span(range)}</b></div>`).join("")}
    </details>`;
  }

  function rangeGraph(rows) {
    const bounds = rows.filter(r => r.range).flatMap(r => [r.range.min,r.range.max]);
    const pos = predAxis(bounds.length ? bounds : [0,1]);
    return `<div class="rr-distribution rr-ranges"><div class="rr-graph-title">ランプ別の適正範囲</div><div class="rr-caption">帯が右にあるほど、難しい譜面を狙えます。</div>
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
      ${valid.map(([label,x,isTarget]) => `<div class="rr-point"><b>${isTarget ? `<span class="rr-point-target-label">目標譜面</span>：` : ""}${esc(label)}</b>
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
      <div class="rr-zone-heading">${lampGoal(z.mode)}の譜面数</div>
      <div class="rr-zone-plot">${zones.map(([b, label, n]) => `
        <div class="rr-zone" data-band="${b}">
          <span>${label}</span>
          <div class="rr-zone-column"><b>${n}<small>譜面</small></b>
            <i aria-hidden="true" style="height:${n ? Math.max(2, 100*n/max) : 0}%"></i>
          </div>
        </div>`).join("")}
      </div>
      <details><summary>難易度を数値で見る</summary><p>得意・苦手を反映した難しさ（補正Pred）です。数字が大きいほど難しい譜面です。</p>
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
    const parts = [
      [`${lampGoal(z.mode)}達成`, "done", z.near.done.length],
      ["FAILED・ASSIST・下位ランプ", "lower", z.near.lower.length],
      ["NO PLAY", "new", z.near.noPlay],
      ["未登録", "unknown", z.near.unregistered],
    ];
    return `<div class="rr-distribution rr-fill-graph">
      <div class="rr-graph-title">適正帯の達成状況と登録状況</div>
      <div class="rr-stack" aria-hidden="true">${parts.map(([, kind, value]) => value
        ? `<i data-count="${kind}" style="width:${100 * value / total}%"><span data-digits="${String(value).length}">${value}</span></i>` : ""
      ).join("")}</div>
      <div class="rr-fill-legend">${parts.map(([label, kind, value]) =>
        `<span><i data-count="${kind}"></i>${label}<b>${value}</b></span>`).join("")}</div>
    </div>`;
  }

  function traitVerdict(t) {
    if (t.weight <= 1) return t.name+"は比較できる記録が不足しています。";
    return t.name+({weak:"は登録されたクリア実績でも苦戦する傾向があります。",strong:"は登録されたクリア実績では比較的クリアしやすい傾向があります。"}[t.sign] || "は実績からは苦手とは言い切れません。");
  }

  function comparison(t, z, ranges) {
    const bar = (label, rate, n) => `<div class="rr-rate"><span>${label}</span>
      <span class="rr-meter"><i style="width:${rate}%"></i></span><b>${rate}%</b><small>${count(n)}</small></div>`;
    const tabs = ranges?.length > 1 ? `<div class="rr-tabs rr-tabs--inline rr-trait-lamp-tabs" role="group" aria-label="比較するクリアランプ">
      ${ranges.map(([mode,range]) => `<button type="button" data-mode="${mode}" aria-pressed="${mode === z.mode}"${range ? "" : " disabled title=\"このランプではまだ推定できません\""}><span>${lamps[mode]}</span></button>`).join("")}
    </div>` : "";
    return `<div class="rr-comparison">
      <strong>クリア実績の比較</strong>${tabs}<div class="rr-caption">${lampGoal(z.mode)}の達成割合</div>
      ${bar("あり", t.withRate, t.withCount)}${bar("なし", t.withoutRate, t.withoutCount)}
    </div>`;
  }

  function focusedTraitAnswer(t, z, ranges) {
    const headline = t.weight <= 1 ? `「${t.name}」を苦手かどうか判断する記録が足りません。`
      : t.sign === "weak" ? `「${t.name}」のある譜面で苦戦する傾向があります。`
      : t.sign === "strong" ? `「${t.name}」のある譜面は比較的クリアしやすい傾向があります。`
      : `「${t.name}」が苦手とは言い切れません。`;
    const reason = t.weight > 1 ? "" : "この特徴の有無を比べる記録がまだ足りません。";
    return { headline, reason, visual: "traits", chart: t.weight ? comparison(t, z, ranges) : `<p class="rr-caption">${esc(reason)}</p>` };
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
    return `${track}${difficultyDetails(x,z.ranges[2])}`;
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
        return levelVisual(z) + (example ? `<article class="rr-pick rr-answer-pick"><div class="rr-purpose">今の実力に近いクリア済みの譜面</div><div class="rr-pick-heading">${chartLink(example.r, example.r.playable[0])}</div>${chartInfo(example)}</article>` : "");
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
    if (state.goal === 1 && (!target || target.done)) return "「目標を変更」から、別の譜面やランプについても分析できます。";
    if (!z.model && !picks.length) return "プレイ済みの譜面の記録が増えると、今の実力に合う候補を探しやすくなります。";
    if (state.goal === 3 && state.concern === "difficulty") return picks.length
      ? ""
      : "選んだ苦手な特徴を含み、「やや狙い目」に当たる譜面は見つかりませんでした。別の質問や特徴を選ぶと、候補が変わることがあります。";
    if (state.goal === 3 && state.concern === "others") return z.focusedTrait
      ? `「${z.focusedTrait.name}」を含む譜面から、今の実力で取り組みやすい候補を選びました。`
      : "";
    if (state.goal === 3 && !z.selected.length) {
      if (!picks.length) return z.traits.some(t => t.weight > 1)
        ? "登録された実績では、特定の苦手傾向は見つかっていません。譜面傾向を絞らず、適正帯から練習候補を探せます。"
        : "譜面傾向を判断する記録はまだ十分ではありません。プレイ結果が増えると、比較しやすくなります。";
      return z.traits.some(t => t.weight > 1)
        ? "特定の苦手傾向には絞らず、適正帯から幅広く練習候補を選びました。"
        : "譜面傾向を判断する記録はまだ十分ではないため、適正帯から一般的な候補を選びました。";
    }
    if (state.goal === 0 && state.concern === "fill") return "未登録・NO PLAYの譜面から、適正帯でまだ触れていない候補を選びました。";
    if (!picks.length) return state.goal === 3
      ? "指定した特徴を持つ譜面が今の練習範囲にありません。ランプや特徴を変えると、候補が見つかることがあります。"
      : "条件に合う練習譜面がありません。選んだ環境や登録状況によって、候補は変わります。";
    if (!z.model) return state.baseChosen ? "指定したレベルからの参考候補です。実力との距離はまだ推定できません。"
      : "今の実力との距離はまだ分からないため、譜面傾向の近さをもとに選んだ参考候補です。";
    if (state.goal === 0) {
      if (picks.some(p => p.purpose === "stretch")) return z.stretch.done.length === 1
        ? "少し上の帯でも達成記録があります。まず適正帯を軸にしつつ、1譜面だけ試す方法もあります。"
        : picks[0].purpose === "stretch"
          ? "少し上の難易度で手応えを確かめるなら「やや挑戦」が目安です。"
          : "更新を狙うなら「適正」、少し上を目指すときは「やや挑戦」が目安です。";
      if (picks[0].purpose === "review") return "今の実力に近い譜面は一通り達成済みです。安定してクリアできるかを確かめるなら、このあたりが候補です。";
      if (picks[0].purpose === "alternate") return "ちょうど合う譜面がないため、近い難しさの譜面を選びました。";
      return z.near.lower.length
        ? "プレイ済みの譜面でランプ更新を狙うなら、「適正」の譜面がおすすめです。"
        : "まだクリアの記録がない譜面から、今の実力に近いものを選びました。";
    }
    if (state.goal === 1) {
      if (picks[0].purpose === "target") return `今のクリア傾向を見ると、目標譜面で直接${lamps[z.mode]}を狙うのもよさそうです。`;
      if (picks.some(p => p.purpose === "bridge")) return "少しずつ難易度を上げたいときは、今の実力と目標譜面の間にある譜面が練習候補です。";
      if (picks.some(p => p.purpose === "target")) return "目標譜面に挑む前に手応えを確かめたいときは、同じくらいの難易度の譜面が参考になります。";
      return picks.some(p => p.purpose === "related") ? "目標譜面に近い特徴を、別の譜面で練習したいときの候補です。"
        : "目標譜面に近い候補がないため、今の実力に近い譜面から選んでいます。";
    }
    if (state.goal === 2) {
      if (picks.some(p => p.horizon === "future")) return "今すぐ取り組みやすい候補と、段位の課題曲に近づくための将来候補を分けています。";
      if (picks.some(p => p.purpose === "stage")) return "課題曲に似た譜面を、普段のEASYでの得意・苦手を考慮して選びました。" +
        (picks.some(p => p.step === "Stage適正付近") ? "課題曲に近い難しさの譜面は、目標の難易度で手応えを確かめる候補です。" : "");
      return "特定の課題曲に絞らず、幅広く練習したいときの候補です。";
    }
    if (state.goal === 3 && state.concern === "weak" && z.focusedTrait) return picks.length
      ? `「${z.focusedTrait.name}」を含む譜面から、今の実力で取り組みやすい候補を選びました。`
      : `「${z.focusedTrait.name}」を含み、今の実力で取り組みやすい候補は見つかりませんでした。`;
    if (state.goal === 3 && z.requested && ["auto", "practice"].includes(state.concern)) return picks.length
      ? `選んだ${z.selected.map(t => t.name).join("・")}を含む譜面から、今の実力で取り組みやすい候補を選びました。`
      : "選んだ譜面傾向を含む、今の実力で取り組みやすい候補は見つかりませんでした。";
    const first = picks[0].name;
    if (picks[0].paired) return `最初の2譜面は、一般的な難しさと「${first}」以外の傾向が近い組み合わせです。クリア済みの譜面も含め、同じランプで両方をプレイすると、手応えの違いを確かめられます。`;
    if (z.selected.some(t => t.sign === "weak" && t.name === first)) return `${first}を練習したいときに、今の実力で取り組みやすそうな譜面を選びました。`;
    return `${first}が気になる場面や、実際の手応えを確かめるための候補です。`;
  }

  function purposeText(pick, z) {
    const { item: x, purpose, shared, stage, name } = pick;
    const connection = shared?.length ? shared.join("・") + "が共通" : "譜面傾向が近い譜面";
    const label = {
      fit: x.played ? "ランプ更新" : "今の実力を試す",
      review: "クリア済み譜面で復習", explore: "新しい候補", variety: "もう1譜面", alternate: bandLabel(x),
      stretch: "少し上に挑戦", target: "目標譜面", related: "目標譜面と比較", bridge: "中間ステップ",
      stage: `${stage}・${pick.step === "Stage適正付近" ? "課題曲に近い難しさ" : pick.step}`, trait: pick.pair ? `${name}あり` : pick.step === "gentle" ? `${name}・やや狙い目` : pick.paired ? `${name}が強め` : `${name}あり`, compare: pick.pair ? `${name}なし` : `${name}が弱め`, level: "指定レベル",
    }[purpose];
    if (purpose === "stage" || purpose === "related") return `${label} · ${connection}`;
    if (purpose === "bridge" && shared?.length) return `${label} · ${connection}`;
    return label;
  }

  function pickCard(pick, z, platform, showMode = true, extraClass = "") {
    const x = pick.item;
    const option = platform === "both" ? x.r.playable.map(v => editions[v]).join(" / ") : "";
    return `<article class="rr-pick${extraClass ? ` ${extraClass}` : ""}">
      <div class="rr-pick__top"><div class="rr-purpose">${showMode && pick.mode ? esc(lamps[pick.mode])+" · " : ""}${purposeText(pick, z)}</div>${badge(x)}</div>
      <div class="rr-pick-heading">${chartLink(x.r, x.r.playable[0], false)}<span class="rr-pick-level">☆${x.r.level}</span></div>
      ${chartInfo(x, "", pick.mode || z.mode, true)}${difficultyDetails(x)}
      ${pick.pair ? `<div class="rr-pair-difficulty"><span>譜面の目安 <b>${fmt(x.raw)}</b></span><span>あなたの場合（補正後Pred） <b>${fmt(x.adj)}</b></span></div>` : ""}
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
    if (state.goal === 2) links.push(`<a href="dan-practice/${state.exam}-${rankKey}.html">${state.rank}のStage別練習譜面</a>`);
    if (state.goal === 1 && z.target && Number.isFinite(z.target.raw)) {
      const r = z.target.r;
      const params = new URLSearchParams({ chart: r.id, platform: r.playable[0] || versions.find(v => r.platforms.includes(v)),
        base: z.mode, target: "same", direction: z.target.b >= 3 ? "easier" : "same" });
      links.push(`<a href="similar.html?${esc(params)}">目標譜面に似た譜面を探す</a>`);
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
        const traits = key === "others" ? (z.focusedTrait ? [z.focusedTrait] : [])
          : key === "weak" && z.focusedTrait ? [z.focusedTrait] : z.selected;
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
    if (!omitVisuals && !state.simple && z.near.total && state.concern !== "fill" && !shown.has("progress")) section("今の実力と少し上の譜面のクリア状況", progressVisual(z));
    if (!omitVisuals && z.near.total && !shown.has("levels") && !shown.has("strength")) section("今の実力に近い譜面のレベル", levelVisual(z));
    const traits = z.traits.filter(t => t.weight);
    if (!omitVisuals && traits.length && state.concern !== "traits") {
      section("譜面の特徴による違い", `<p>右に伸びるほど得意寄り、左に伸びるほど苦手寄りです。</p>
        ${gapGraph(traits.filter(t => !shown.has("traits") || !z.selected.includes(t)))}
        <p class="rr-caption">補正前のPredを0.2刻みで分け、両方に記録がある区間だけで比較。各区間は少ない側の譜面数で重み付けしています。片方が1譜面だけの比較は参考値です。</p>`);
    }
    const played = z.played.length;
    section("集計の見方", `<p>難しさの目安（Pred）が分かり、プレイ結果がある${count(played)}を集計しました。${z.sampleCount ? "簡易分析の回答を含みます。" : ""}</p>
      <p>「適正」は、過去のクリアランプ実績から見た達成割合が五分五分（約40〜60％）になる難しさの目安です。次の1回のプレイでクリアする確率ではありません。選曲には得意・苦手を反映したPredを使います。</p>
      <p>未所持・未解禁は候補から除外。NO PLAYと未登録は、候補には含めますが失敗としては数えません。</p>`);
    return `<details class="rr-details"><summary>分析の根拠を詳しく見る</summary>${blocks.join("")}</details>`;
  }

  function provisional(z, state) {
    const reason = "クリアできた譜面と、まだ目標ランプに届いていない譜面の両方の記録が参考になります。";
    if (state.goal === 1 && z.target) {
      if (z.target.done || !z.target.r.playable.length || !Number.isFinite(z.target.raw)) return targetAnswer(z);
    return {headline:"目標譜面をクリアできそうかは、まだ分かりません。",reason,visual:"target"};
    }
    if (state.goal === 2) return {headline:"段位との距離はまだ分かりません",reason:"参考として各Stageの目安を表示します。",visual:"stages"};
    if (state.goal === 3) return {headline:"苦手傾向はまだ判断できません",reason:"同じ難易度で、特徴のある譜面とない譜面の回答が必要です。",visual:"missing"};
    return {headline:`${lamps[z.mode]}で今の実力に合う譜面はまだ分かりません。`,reason,visual:"missing"};
  }

  function render({ state, z, platform, ranges, goal, question, rankKey }) {
    const main = goalAnswer(z, state);
    let answer = state.simple && !z.model ? provisional(z,state) : questionAnswer(z, state, main);
    const featureConcern = state.goal === 3 && state.concern === "weak" && !state.traits.includes("?") && z.selected?.length;
    const selectedTraits = featureConcern
      ? state.traits.map(name => z.selected.find(t => t.name === name)).filter(Boolean)
      : [];
    const focusedTrait = featureConcern
      ? selectedTraits.find(t => t.name === state.traitFocus) || selectedTraits[0]
      : null;
    if (focusedTrait) answer = focusedTraitAnswer(focusedTrait, z, ranges);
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
      ? practiceGraph(z) + z.picks.map(pick => pickCard(pick, z, platform, true, "rr-answer-pick-card")).join("")
      : answer.chart ?? visual(answer.visual, z, state, answer === main, ranges);
    const single = ranges.length === 1;
    const heading = [ "今の難易度から先に進める？", "目標譜面までどのくらい？", "段位に向けて何を優先する？",
      z.requested ? "苦手意識はクリア実績にも表れている？" : "苦戦しやすいのはどんな譜面？", "今の実力はどのくらい？" ][state.goal];
    const questionHeading = traitRecommendation && state.concern === "auto"
      ? `${z.selected.map(t => t.name).join("・") || "選んだ特徴"}の練習譜面は？`
      : state.concern === "auto" ? heading : question;
    const featureTabs = focusedTrait ? `<div class="rr-trait-switch" role="group" aria-label="確認する譜面傾向" style="--trait-count:${selectedTraits.length}">
      ${selectedTraits.map(t => `<button type="button" data-trait-focus="${esc(t.name)}" aria-pressed="${t.name === focusedTrait.name}">${esc(t.name)}</button>`).join("")}
    </div>` : "";
    const practiceLampTabs = state.goal === 3 && state.concern === "practice" && z.practiceSuggestions?.length
      ? `<div class="rr-tabs rr-tabs--inline rr-practice-lamp-tabs" role="group" aria-label="対象ランプ">
        ${z.practiceSuggestions.map(({mode,available}) => `<button type="button" data-mode="${mode}" aria-pressed="${mode === z.mode}"${available ? "" : " disabled title=\"このランプではまだ推定できません\""}><span>${lamps[mode]}</span></button>`).join("")}
      </div>` : "";
    const version = editions[platform] + (platform === "both" ? "（上位ランプで集計）" : "");
    const tabs = single || z.comparison || multiLampTrait || featurePairRecommendation || traitRecommendation || traitComparison || traitProfileAnswer ? "" : `<div class="rr-tabs" role="group" aria-label="ランプ別の適正Pred">
      ${ranges.map(([mode,range]) => `<button type="button" data-mode="${mode}" aria-pressed="${mode === z.mode}"${range ? "" : " disabled title=\"このランプではまだ推定できません\""}>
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
    const multiLampFeatures = multiLampTrait
      ? state.traits.map(name => z.selected.find(t => t.name === name)).filter(Boolean)
      : [];
    const multiLampFocus = multiLampFeatures.find(t => t.name === state.traitFocus) || multiLampFeatures[0];
    const multiLampSuggestions = z.traitSuggestionsByFeature?.find(entry => entry.name === multiLampFocus?.name)?.entries || [];
    const multiLampFeatureTabs = multiLampFocus ? `<div class="rr-trait-switch" role="group" aria-label="練習例を表示する譜面傾向" style="--trait-count:${multiLampFeatures.length}">
      ${multiLampFeatures.map(t => `<button type="button" data-trait-focus="${esc(t.name)}" aria-pressed="${t.name === multiLampFocus.name}">${esc(t.name)}</button>`).join("")}
    </div>` : "";
    const practice = featurePairRecommendation || answer.visual === "picks" || (multiLampTrait && !z.model) ||
      (state.goal === 0 && state.concern === "fill" && !z.picks.length) ? "" : plan(z, state);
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
        ? `<p class="rr-caption rr-multilamp-note">選択中の特徴を含む候補を、ランプごとに1譜面ずつ表示しています。</p>` +
          multiLampSuggestions.map(({mode,pick}) => pick ? pickCard(pick,z,platform)
          : `<article class="rr-pick rr-pick--empty"><div class="rr-purpose">${lamps[mode]}</div><p>このランプで「やや狙い目」に当たる候補は見つかりませんでした。</p></article>`).join("")
      : state.goal === 2 ? stagePracticeGroups
        : z.picks.map(pick => pickCard(pick,z,platform)).join("");
    const recommendationTabs = (z.traitSuggestions || []).length ? `<div class="rr-recommendation-mode"><span>比較するランプ</span><div class="rr-tabs rr-tabs--inline" role="group" aria-label="比較するランプ">
      ${z.traitSuggestions.map(({mode,available})=>`<button type="button" data-recommendation-mode="${mode}" aria-pressed="${mode===recommendationMode}"${available ? "" : " disabled"}><span>${lamps[mode]}</span></button>`).join("")}
    </div></div>` : "";
    const pairIntro = recommendationPicks.length
      ? `<p class="rr-pair-intro">同じランプの適正帯から、譜面全体の難しさが近く、${esc(recommendationName)}の有無が異なる2譜面を選びました。あなたの場合の難しさの違いを見比べられます。</p>`
      : "";
    const practiceSection = practice || (multiLampTrait && z.model) || featurePairRecommendation ? `<section class="rr-section rr-next">
      <h3>${state.goal === 1 && z.target?.done ? "次の目標" : "次の選曲のヒント"}</h3>${practice ? `<p>${practice}</p>` : ""}
      ${multiLampFeatureTabs}
      ${featurePairRecommendation ? recommendationTabs + pairIntro : ""}${practiceCards}
    </section>` : "";
    const register = (platform === "both" ? ["ac", "inf"] : [platform]).map(v =>
      `<a href="record.html?platform=${v}">${editions[v]}のクリアランプを登録する</a>`).join("");
    const diagnosis = state.simple || !z.model ? '<button class="pick" id="moreAnswers">さらに回答して分析する</button>' : "";
    return `<div class="rr-report">
      <header class="rr-header">
        <div class="rr-context"><span>${version}${single ? " / " + goalChip(z.mode) : ""}${state.simple ? "・簡易分析" : z.sampleCount ? "・簡易分析を含む" : ""}</span>
        <div class="rr-context-actions"><button id="edit" class="rr-edit">目標を変更</button>${shareLink(goal, questionHeading, answer.headline, "top")}</div></div>
        <div class="rr-goal">${esc(goal)}</div>
        ${tabs}
        ${state.simple ? '<p class="rr-caption">回答した譜面をもとにした参考結果です。未回答の譜面は失敗に含めません。候補にはクリア済みの譜面が含まれる場合があります。</p>' : ""}
      </header>
      <section class="rr-answer">
        <div class="rr-question">${esc(questionHeading)}</div>
        ${practiceLampTabs}
        ${featureTabs}
        <h2>${esc(answer.headline)}</h2>${answer.reason ? `<p>${answer.reason}</p>` : ""}
        ${answerBody}
        <button id="changeQuestion" class="rr-edit">別の質問を選ぶ</button>
      </section>
      ${practiceSection}${diagnosis}
      ${relatedLinks(z, state, platform, rankKey)}
      ${evidence(z, state, shown, goalSection)}
      <footer class="rr-footer">
        <button class="action" id="saveReport">この分析を保存する</button>
        <p class="rr-caption" id="saveNotice" role="status"></p>
        <button class="rr-refresh" id="refresh">${state.simple ? "登録状況を読み込んで詳細分析" : "最新のランプで再分析"}</button>
        ${state.simple ? '<p class="rr-caption">分析を保存してからランプを登録すると、同じ目標で詳しく分析できます。</p>' : ""}
        ${state.simple || !z.model ? `<div class="rr-register">${register}</div>` : ""}
        ${shareLink(goal, questionHeading, answer.headline, "bottom")}
        <button class="back" id="erase">分析をはじめからやり直す</button>
      </footer>
    </div>`;
  }

  function simple(z,ranges,platform,n) {
    const traits=z.traits.filter(t=>t.weight>1);
    const names=sign=>traits.filter(t=>t.sign===sign).map(t=>t.name).join("・");
    const strengths=names("strong"), weaknesses=names("weak");
    const level=levels(z.near);
    const simpleAnswer=level?`${lamps[z.mode]}なら${level}が目安です。`
      :z.model?"今の実力に近い譜面を確認できます。":"回答を増やすと、実力の目安を推定しやすくなります。";
    const registrationLinks=(platform==="both"?["ac","inf"]:[platform]).map(v=>
      `<a href="record.html?platform=${v}">${editions[v]}のクリアランプを登録する</a>`).join("");
    return `<div class="rr-report rr-simple">
      <header class="rr-header">
        <div class="rr-context"><span>簡易分析　${editions[platform]}</span>
          <div class="rr-context-actions"><button class="rr-edit" id="resumeSamples">さらに回答して分析する →</button>${shareLink("自分の実力を知りたい","自分の実力を知りたい",simpleAnswer,"top")}</div></div>
        <div class="rr-caption">回答済み ${count(n)}</div>
        <h2>今の実力に合う譜面</h2>
        <p class="rr-caption">回答した譜面のクリア実績から、達成割合が五分五分になる難しさを推定します。次の1回のプレイでクリアする確率ではありません。</p>
        <div class="rr-simple-lamp-label"><b>分析対象ランプ</b><span>1つ選択</span></div>
        <div class="rr-tabs" role="group" aria-label="分析するランプ">
      ${ranges.map(([mode,range])=>`<button data-mode="${mode}" aria-pressed="${mode===z.mode}"${range ? "" : " disabled title=\"このランプではまだ推定できません\""}><span>${lamps[mode]}</span></button>`).join("")}
        </div>
        ${z.model ? "" : `<p class="rr-caption">${insufficient(z).reason} 達成済みと未達成の両方の回答が参考になります。</p>`}
      </header>
      <section class="rr-section">
        <h3>${level ? `${lamps[z.mode]}なら${level}が目安です。` : "レベルの目安"}</h3>
        ${level ? levelVisual(z,true)
          : `<p>${z.model?"この環境に今の実力に近い譜面はありません。":"回答が増えると、レベルの目安を推定しやすくなります。"}</p>`}
        ${rangeDetails([{mode:z.mode,range:z.ranges[2]}])}
      </section>
      <section class="rr-section">
        <h3>得意な譜面・苦手な譜面</h3>
        ${traits.length ? `<p>${strengths?"得意寄り："+strengths+"<br>":""}${weaknesses?"苦手寄り："+weaknesses:""}${!strengths&&!weaknesses?"今の記録では、はっきりした偏りは見られません。":""}</p>
          ${gapGraph(traits)}<p class="rr-caption">右に伸びるほど得意寄り、左に伸びるほど苦手寄りです。回答が少ないと結果は変わりやすくなります。</p>`
          : "<p>比較できる記録がまだ少ないため、判定は保留です。異なる特徴の譜面に回答すると、傾向が見えやすくなります。</p>"}
      </section>
      <footer class="rr-footer">
        <button class="action" id="moreAnswers">さらに回答して分析する</button>
        <div class="rr-register">${registrationLinks}</div>
        <p class="rr-caption">クリアランプを登録すると、登録状況を使った詳しい分析に切り替えられます。</p>
        <button class="rr-refresh" id="saveReport">この分析を保存する</button>
        <p class="rr-caption" id="saveNotice" role="status">回答は正式なクリアランプには登録されません。</p>
        <button class="action" id="refresh">登録状況を読み込んで詳細分析</button>
        ${shareLink("自分の実力を知りたい","自分の実力を知りたい",simpleAnswer,"bottom")}
        <button class="back" id="erase">分析をはじめからやり直す</button>
      </footer></div>`;
  }
  return { render, simple, textTitle };
};
