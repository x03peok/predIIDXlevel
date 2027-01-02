"use strict";
(() => {
const box = document.querySelector("#coach"), view = document.querySelector("#consult");
const core = window.cpiSimilarSearch, pred = window.cpiPrediction;
const names = window.__FEATURE_DATA__.features;
const editions={ac:"AC",inf:"INFINITAS",both:"AC・INFINITAS"};
const versions=p=>p==="both"?["ac","inf"]:[p];
const lamps = {easy:"EASY", normal:"ノマゲ", hard:"HARD"};
const goals = ["もっと難しい譜面をクリアしたい","特定の譜面をクリアしたい","段位に合格したい","苦手な譜面傾向を克服したい","自分の実力を知りたい"];
const featureDescriptions = {
  "同時押し":"3個以上の横に広い同時押し主体の配置が特徴です。",
  "単鍵ラッシュ":"1個～2個押し主体の細かい配置が特徴です。",
  "物量":"譜面全体を平均した1秒あたりのノーツ数の多さが特徴です。",
  "連打":"同じ鍵盤に連続して降ってくるノーツの難しさが特徴です。",
  "連皿":"短い時間に連続するスクラッチの難しさが特徴です。",
  "皿複合":"スクラッチと同時に来る鍵盤の難しい配置が特徴です。",
  "チャージノート":"CN/HCN/BSS/HBSS/MSSと、同時に来る難しい配置が特徴です。",
  "BPM変化":"激しいBPM変化と、変化周辺の難しい配置が特徴です。",
  "ラスト難":"ラスト数十秒の難易度がそれ以前の平均と比べて高いことが特徴です。",
};
function concerns(){
  const choices = [
    {level:"今の自分に合う難易度は？",advance:"もっと難しい譜面に挑戦していい？",fill:"今の難易度をもっと埋めたほうがいい？",updates:"EASY挑戦とHARD埋めのどっちをやるべき？"},
    {target:"今の実力でクリアできそう？",practice:"先にどんな譜面を練習すればいい？"},
    {distance:"今の実力と課題曲の難易度はどのくらい離れている？",strategy:"地力上げと課題曲対策、どちらを優先すべき？",practice:"どんな練習譜面がおすすめ？"},
    state.traits.includes("?")
      ? {weak:"自分はどんな譜面が苦手？",traits:"得意な譜面と苦手な譜面の違いは？",practice:"何から練習すればいい？"}
      : {weak:"この譜面傾向は実際に苦手？",difficulty:"苦手な譜面を練習するなら、どのくらいの難易度がいい？",others:"他にも苦手なタイプはある？",practice:"どんな練習譜面がおすすめ？"},
    {level:"今の自分は☆いくつくらいの実力？",gauges:"EASY・ノマゲ・HARDのどれが得意？",traits:"どんな譜面が得意・苦手？",example:"自分の実力をわかりやすく示す譜面は？"},
  ];
  if (state.simple) {
    delete choices[0].fill;
    delete choices[0].updates;
  }
  return {...choices[state.goal],auto:"おまかせで分析"};
}
const ranks = ["四段","五段","六段","七段","八段","九段","十段","中伝","皆伝"];
const analysisCore = window.cpiReportAnalysis;
const {statuses:status} = analysisCore;
const levels = [8,9,10,11,12];
const decoder = document.createElement("textarea");
const catalog = core.parseCharts(window.__CSV_BUNDLE__, text => {
  decoder.innerHTML = text.replace(/<[^>]*>/g,"");
  return decoder.value;
});
const esc = s => String(s).replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;");
const title = r => "☆"+r.level+" "+esc(r.title)+" ["+core.labels[r.difficulty]+"]";
const reportView = window.cpiCreateReportView({ lamps, editions, core, esc });
let platform, state, rows, records, profiles;
let simpleEntry = new URLSearchParams(location.search).get("mode") === "simple";
const reportGoalKeys = ["advance", "target_chart", "dan_rank", "feature", "ability"];
let reportAnalysisStarted = false;
function trackReportEvent(name, params = {}) {
  window.cpiAnalytics?.track?.(name, params);
}
function trackReportStart(entry) {
  if (reportAnalysisStarted) return;
  reportAnalysisStarted = true;
  const registered = ["ac", "inf"].filter(version => profiles?.[version]?.hasData);
  trackReportEvent("report_analysis_start", {
    analysis_entry: entry,
    registration_state: registered.length === 2 ? "both" : registered.length ? registered[0] + "_only" : profiles && !simpleEntry ? "none" : "unknown",
  });
}
function trackReportResult(z) {
  if (!reportAnalysisStarted) return;
  reportAnalysisStarted = false;
  const params = {
    analysis_mode: state.simple ? "simple" : "detailed",
    environment: platform || "unknown",
    goal_type: state.simple ? "self_assessment" : reportGoalKeys[state.goal] || "unknown",
    question_type: state.simple ? "simple_result" : state.concern || "unknown",
    lamp: state.lamp || "unknown",
    result_type: z.model ? "estimated" : "insufficient_data",
  };
  if (state.goal === 3 && state.concern === "traits") {
    params.recommendation_lamp = state.recommendationLamp || state.lamp;
  }
  trackReportEvent("report_result_view", params);
}
function enableSimpleMode(){
  if (!simpleEntry) profiles = prepareProfiles({ ac: new Map(), inf: new Map() });
  simpleEntry = true;
  const url = new URL(location.href);
  url.searchParams.set("mode", "simple");
  history.replaceState(history.state, "", url);
}
function savedReport(simple = state?.simple ?? simpleEntry){
  try { return window.cpiReportStorage.read(simple); }
  catch { return null; }
}
function restoreReport(){
  try {
    const saved = JSON.parse(savedReport(simpleEntry));
    if (!saved || !["ac","inf","both"].includes(saved.platform)) return false;
    const s = saved.state;
    if (Boolean(s?.simple) !== simpleEntry || s?.step !== "report" || (!s.simple && (!Number.isInteger(s.goal) || !goals[s.goal])) ||
        !["ac","inf"].includes(s.exam) || (s.goal === 2 && !ranks.includes(s.rank)) ||
        !core.modes.includes(s.lamp) || !Array.isArray(s.targets) ||
        !s.targets.length || !s.targets.every(t => t === "?" || core.modes.includes(t)) ||
        !Array.isArray(s.traits) || !Array.isArray(s.stages) ||
        (!s.simple && !readyModes(profiles[saved.platform]).length)) return false;
    state = s;
    if (state.goal === 3) state.targets = ["?"];
    if (state.concern === "affinity") state.concern = "target";
    if (state.concern === "stage") state.concern = "auto";
    if (!s.simple && !Object.hasOwn(concerns(), s.concern)) return false;
    openPlatform(saved.platform, true);
    return true;
  } catch { return false; }
}
function display(html, back){
  view.dataset.step = state.step;
  view.innerHTML = html + (back?'<button class="back">ひとつ戻る</button>':'');
  if(back) view.querySelector(".back").onclick=()=>go(back);
  view.focus({preventScroll:true});
  if (view.getBoundingClientRect().top < 0) window.scrollTo({ top: 0, behavior: "instant" });
}
function go(step){
  state.step=step;
  render();
}
function select(id,label,values,current){
  return '<label>'+label+'<select id="'+id+'">'+values.map(([k,v])=>'<option value="'+k+'" '+(String(current)===String(k)?'selected':'')+'>'+v+'</option>').join("")+'</select></label>';
}
function singleChoice(key,label,options){
  return '<div class="single-choice single-choice--'+key+'" data-field="'+key+'" role="group" aria-label="'+label+'">'+
    '<div class="single-choice__label">'+label+'</div><div class="single-choice__buttons">'+
    options.map(([value,text])=>'<button type="button" data-single-choice="'+key+'" data-value="'+value+'" aria-pressed="'+(String(state[key])===String(value))+'">'+text+'</button>').join("")+ '</div></div>';
}
const levelSelect=(id,label,n)=>select(id,label,levels.map(l=>[l,"☆"+l]),n);
function multi(key,label,options){
  if (key === "traits") {
    const selected = value => state[key].includes(value);
    const items = options.filter(([value]) => value !== "?");
    return '<h3>'+label+' <small>3つまで選択可</small></h3><div class="multi multi--traits" data-field="'+key+'" role="group" aria-label="'+label+'"><div class="trait-options">'+
      items.map(([value,text],index)=>{
        const id="trait-help-"+index;
        return '<div class="trait-option"><button type="button" class="trait-option__label" aria-expanded="false" aria-controls="'+id+'" aria-label="'+esc(text)+'の説明">'+esc(text)+'</button>'+
          '<button type="button" class="trait-option__select" data-group="'+key+'" data-value="'+value+'" aria-label="'+esc(text)+(selected(value)?' 選択中':' を選ぶ')+'" aria-pressed="'+selected(value)+'">選ぶ</button>'+
          '<p class="trait-option__description" id="'+id+'" hidden>'+esc(featureDescriptions[value]||'同程度のPredの譜面と比べて目立つ特徴です。')+'</p></div>';
      }).join("")+ '</div><div class="multi__unknown"><button type="button" data-group="'+key+'" data-value="?" aria-pressed="'+selected('?')+'">苦手なタイプが分からない</button></div></div>';
  }
  return '<div class="multi-heading"><h3>'+label+'</h3><small>複数選択可</small></div><div class="multi" data-field="'+key+'" role="group" aria-label="'+label+'">'+
    options.map(([v,text])=>'<button data-group="'+key+'" data-value="'+v+'" aria-pressed="'+state[key].includes(v)+'">'+text+'</button>').join("")+'</div>';
}
function question(n,text,total=4,showProgress=true){
  return '<div class="tag">STEP 0'+n+(showProgress?'　/　0'+total:'')+'</div>'+
    (showProgress?'<progress max="'+total+'" value="'+n+'"></progress>':'')+'<h2>'+text+'</h2>';
}
function choose(html,options,fn,back,choiceClass=""){
  const buttons=options.map(v=>'<button class="pick">'+v+'</button>').join("");
  display(html+(choiceClass?'<div class="'+choiceClass+'">'+buttons+'</div>':buttons),back);
  view.querySelectorAll(".pick").forEach((b,i)=>b.onclick=()=>fn(i));
}
const get=id=>view.querySelector("#"+id).value;

const rankKeys=["4","5","6","7","8","9","10","chuden","kaiden"];
function course(){
  return window.__DANILABO_ROWS__.filter(x=>x.class===state.rank&&x.version===(state.exam==="inf"?"INFINITAS":"ZINRAI"));
}
function goalLabel() {
  const s = state;
  if (s.goal === 1) {
    const r = rows.find(row => row.id === s.chart);
    return r ? `☆${r.level} ${reportView.textTitle(r)} の${lamps[s.lamp]}を目指す` : goals[1];
  }
  if (s.goal === 2) return `${editions[s.exam]} ${s.rank}合格を目指す`;
  if (s.goal === 3) return s.traits.includes("?") ? "苦手な譜面の傾向を知りたい" : s.traits.join("・")+"を克服したい";
  return goals[s.goal];
}
const skipsDetail = goal => goal === 0 || goal === 4;
function render(){
  const s=state;
  if(s.step==="report") return report();
  if(s.step==="sample") return sample();
  if(s.step==="baseline") return baseline();
  if (s.step === "insufficient") {
    const alternatives = ["ac", "inf", "both"].filter(v => v !== platform &&
      (v !== "both" || profiles.ac.hasData && profiles.inf.hasData) && readyModes(profiles[v]).length);
    const registration = platform === "both" ? "record.html" : "record.html?platform=" + platform;
    display(`<div class="tag">${editions[platform]}</div><h2>詳しい分析には、もう少しプレイ記録が必要です</h2>
      <p>クリアできた譜面と、まだクリアできていない譜面の両方を登録すると、実力を推定しやすくなります。</p>
      ${alternatives.map(v => `<button class="action" data-analysis-platform="${v}">${editions[v]}のデータで詳細分析する</button>`).join("")}
      <a class="pick" href="${registration}">クリアランプを追加登録する</a>
      <button class="pick" id="quick">簡易分析を始める</button>`, "ready");
    view.querySelector("#quick").onclick=()=>{
      trackReportStart("insufficient_data_quick");
      enableSimpleMode();
      openPlatform(platform,false,true);
    };
    view.querySelectorAll("[data-analysis-platform]").forEach(button => {
      button.onclick = () => openPlatform(button.dataset.analysisPlatform);
    });
    return;
  }
  if(s.step==="checking"||s.step==="ready"){
    box.removeAttribute("data-platform");
    const intro=`<div class="report-intro">
      <svg viewBox="0 0 240 86" aria-hidden="true">
        <path d="M0 76H240M0 52H240M0 28H240" stroke="#cfdeef" stroke-dasharray="3 4"/>
        <path d="M32 76V65M54 76V56M76 76V44M98 76V50M120 76V36M142 76V26M164 76V34M186 76V45M208 76V61" stroke="#bdd8ff" stroke-width="14"/>
        <path d="M18 64L76 35L112 46L181 14" fill="none" stroke="#205ccc" stroke-width="3" stroke-linejoin="round"/>
        <g fill="white" stroke="#205ccc" stroke-width="3"><circle cx="76" cy="35" r="4"/><circle cx="112" cy="46" r="4"/></g>
        <circle cx="181" cy="14" r="13" fill="#c6f3e9"/><circle cx="181" cy="14" r="7" fill="#07866e" stroke="white" stroke-width="2"/>
      </svg>
      <h2>今の実力と、これからの練習方針</h2>
      <p>今の実力や得意・苦手を分析し、目標に合った練習方針とおすすめの譜面を提案します。クリアランプを登録していなくても、簡単な質問に答えて分析できます。</p>
    </div>`;
    if(s.step==="checking"){
      display(intro+'<p>AC・INFINITASの登録状況を確認しています…</p>');
      return;
    }
    if (!profiles) {
      display(intro+'<p>登録状況を確認できませんでした。もう一度お試しください。</p><button class="action" id="startQuestions">もう一度確認する</button>');
      view.querySelector("#startQuestions").onclick = preflight;
      return;
    }
    const hasAc = profiles.ac.hasData, hasInf = profiles.inf.hasData;
    if (!hasAc && !hasInf) {
      display(intro+'<button class="action" id="startQuestions">クリアランプ登録せずに分析開始</button><a class="pick" href="record.html">クリアランプを登録する</a>');
      view.querySelector("#startQuestions").onclick=()=>{
        trackReportStart(simpleEntry ? "simple_entry" : "start_screen");
        go("environment");
      };
      return;
    }
    const both = hasAc && hasInf;
    const label = both ? "分析を開始する" : (hasAc ? "AC" : "INFINITAS") + "のクリアランプで分析開始";
    display(intro+`<button class="action" id="startQuestions">${label}</button>`);
    view.querySelector("#startQuestions").onclick = () => {
      trackReportStart("start_screen");
      if (both) go("environment");
      else {
        const selectedPlatform = hasAc ? "ac" : "inf";
        trackReportEvent("report_environment_select", { environment: selectedPlatform });
        openPlatform(selectedPlatform);
      }
    };
    return;
  }
  if (s.step === "goal") {
    const previous = s.simple ? "sample" : profiles.ac.hasData && profiles.inf.hasData ? "environment" : "ready";
    choose(question(1,"現在の目標は？",3,false)+
      '<p>最も当てはまるものを選んでください。分析は何度でもやり直せます。</p>',
      goals, i => {
        if (s.goal !== i) {
          s.targets = ["?"]; s.chart = null; s.stages = []; s.traits = []; s.lamp = "normal"; s.recommendationLamp = "normal";
        }
        if (i === 3) s.targets = ["?"];
        s.goal = i;
        if (skipsDetail(i)) {
          s.lamp = selectMode();
          go("concern");
        } else go("detail");
      }, previous, "goal-choices");
    return;
  }
  if(s.step==="environment"){
    box.removeAttribute("data-platform");
    display('<div class="tag">分析環境</div><h2>主にプレイするのは？</h2>'+
      '<p>分析対象にする環境を選びます。「両方とも」ではACとINFINITASを統合し、同じ譜面は上位のランプで分析します。</p>'+
      '<div class="environment-choices"><button class="pick environment-choices__ac">AC（ゲーセン）</button><button class="pick environment-choices__inf">INFINITAS</button><button class="pick environment-choices__both">両方とも</button></div>',"ready");
    view.querySelectorAll(".environment-choices .pick").forEach((button,i)=>{
      button.onclick=()=>{
        const simple = !profiles.ac.hasData && !profiles.inf.hasData;
        trackReportEvent("report_environment_select", { environment: ["ac","inf","both"][i] });
        if (simple) enableSimpleMode();
        openPlatform(["ac","inf","both"][i],false,simple);
      };
    });
    return;
  }

  if(s.step==="detail"){
    const g=s.goal;
    const radio=(id,label,values)=>select(id,label,values,s[id]);
    const stages=()=>state.rank
      ? multi("stages","特に苦戦する課題曲はありますか？",[
        ...course().map(x=>[x.stage,'<span class="stage-choice__rank">'+x.stage+'</span><span class="stage-choice__song">'+esc(x.title)+' <small class="report-chart-chip difficulty--'+x.difficulty.toLowerCase()+'">['+core.labels[x.difficulty]+']</small></span>']),
        ["none","<span class=\"stage-choice__special\">特にない</span>"],["?","<span class=\"stage-choice__special\">まだ受けたことがない／分からない</span>"]])
      : '<div class="multi-heading"><h3>特に苦戦する課題曲はありますか？</h3></div><p class="stage-choice-empty">目標段位を選ぶと、課題曲が表示されます。</p>';
    const fields=g===2?singleChoice("exam","受験環境",Object.entries(editions).slice(0,2))+singleChoice("rank","目標段位",ranks.map(x=>[x,x]))+'<div id="stages">'+stages()+'</div>':
      g===1?'<div class="report-chart-search"><div class="report-chart-search__heading"><label for="query">目標譜面</label><span id="chartSelectedBadge" class="report-chart-selected-badge" hidden>選択中</span></div><div class="report-chart-search__wrap"><input id="query" type="search" placeholder="曲名を入力" autocomplete="off" role="combobox" aria-autocomplete="list" aria-expanded="false" aria-controls="hits"><ul id="hits" class="report-chart-suggestions" role="listbox" hidden></ul></div><div id="selectedChart" class="report-chart-card report-chart-card--selected" hidden></div></div>'+`<div class="report-goal-lamp"><div class="report-goal-lamp__label">目標ランプ</div><div class="rr-tabs" role="group" aria-label="目標ランプ">${Object.entries(lamps).map(([value,text])=>`<button type="button" data-target-lamp="${value}" aria-pressed="${(s.targetLamp||s.lamp)===value}"><span>${text}</span></button>`).join("")}</div></div>`:
      multi("traits","苦手だと感じる特徴は？",[...names.map(n=>[n,n]),["?","苦手なタイプが分からない"]]);
    display(question(2,"具体的な目標は？",3)+fields+'<button class="action">次へ</button>',"goal");
    const next=view.querySelector(".action");
    function sync(){
      view.querySelectorAll(".trait-option__select").forEach(button=>{
        button.disabled=s.traits.length>=3 && !s.traits.includes(button.dataset.value);
      });
      next.disabled=(g===3 && s.traits.length>3)||(g===1&&!rows.some(r=>r.id===s.chart))||[...view.querySelectorAll(".multi")].some(el=>!el.querySelector('[aria-pressed=true]'))||
        [...view.querySelectorAll(".single-choice")].some(el=>!el.querySelector('[aria-pressed=true]'));
    }
    function bind(){
      view.querySelectorAll(".multi button").forEach(b=>b.onclick=()=>{
        if(b.classList.contains("trait-option__label")){
          const group=b.closest(".multi"),description=group.querySelector("#"+b.getAttribute("aria-controls"));
          const opening=description.hidden;
          group.querySelectorAll(".trait-option__label").forEach(label=>{
            label.setAttribute("aria-expanded","false");
            group.querySelector("#"+label.getAttribute("aria-controls")).hidden=true;
          });
          description.hidden=!opening;
          b.setAttribute("aria-expanded",String(opening));
          return;
        }
        const group=b.closest(".multi"),key=b.dataset.group;
        const exclusive=v=>["?","none"].includes(v);
        for(const other of group.querySelectorAll("button")) if(other!==b&&(exclusive(other.dataset.value)||exclusive(b.dataset.value))) other.setAttribute("aria-pressed","false");
        b.setAttribute("aria-pressed",b.getAttribute("aria-pressed")!=="true");
        s[key]=[...group.querySelectorAll('button[aria-pressed=true]')].map(x=>x.dataset.value);
        group.querySelectorAll(".trait-option__select").forEach(button=>{
          const pressed=button.getAttribute("aria-pressed")==="true";
          const name=button.closest(".trait-option").querySelector(".trait-option__label").textContent;
          button.setAttribute("aria-label",name+(pressed?" 選択中":" を選ぶ"));
        });
        sync();
      });
      sync();
    }
    if(g===2) view.querySelectorAll("[data-single-choice]").forEach(button=>button.onclick=()=>{
      const key=button.dataset.singleChoice;
      s[key]=button.dataset.value;
      view.querySelectorAll('[data-single-choice="'+key+'"]').forEach(option=>option.setAttribute("aria-pressed",String(option===button)));
      s.stages=[];
      view.querySelector("#stages").innerHTML=stages();
      bind();
    });
    if(g===1){
      const hits=view.querySelector("#hits"),q=view.querySelector("#query"),selectedCard=view.querySelector("#selectedChart"),selectedBadge=view.querySelector("#chartSelectedBadge");
      const modeLabels={easy:"イージー",normal:"ノマゲ",hard:"ハード"};
      let suggestions=[],active=-1;
      const hideSuggestions=()=>{hits.hidden=true;q.setAttribute("aria-expanded","false");q.removeAttribute("aria-activedescendant");active=-1};
      const makeChartChip=r=>{
        const chip=document.createElement("span");chip.className="report-chart-chip difficulty--"+r.difficulty.toLowerCase();
        const name=document.createElement("span");name.className="chart-title-cell__name";name.textContent=r.title;
        const difficulty=document.createElement("span");difficulty.className="chart-title-cell__difficulty";difficulty.textContent=" ["+core.labels[r.difficulty]+"]";
        chip.append(name,difficulty);return chip;
      };
      const renderSelected=r=>{
        selectedCard.replaceChildren();selectedCard.hidden=!r;selectedBadge.hidden=!r;
        if(!r)return;
        const header=document.createElement("div");header.className="report-chart-card__header";
        const detailPlatform=r.playable[0] || (platform==="both"?r.platforms[0]:platform);
        const chartLink=document.createElement("a");chartLink.className="report-chart-card__link";chartLink.href="chart-pages/"+encodeURIComponent(r.id)+".html?platform="+detailPlatform;chartLink.append(makeChartChip(r));
        const level=document.createElement("span");level.className="report-chart-level";level.textContent="☆"+r.level;
        header.append(chartLink,level);
        const metrics=document.createElement("div");metrics.className="report-chart-card__metrics";
        const mode=s.targetLamp||s.lamp,predValue=r.pred[mode];
        const predText=document.createElement("span");predText.className="report-chart-card__pred";predText.append(modeLabels[mode]+"Pred ");
        const predNumber=document.createElement("strong");predNumber.textContent=Number.isFinite(predValue)?predValue.toFixed(2):"未算出";
        if(Number.isFinite(predValue)&&window.CpiDifficultyPagesCore)predNumber.style.color=window.CpiDifficultyPagesCore.getPredColor(predValue);
        predText.append(predNumber);
        const bpm=document.createElement("span");bpm.className="report-chart-card__bpm";
        const min=r.bpmMin??r.bpmMax,max=r.bpmMax??r.bpmMin;
        bpm.textContent="BPM "+(min==null&&max==null?"―":min===max?String(min):String(min)+"–"+String(max));
        metrics.append(predText,bpm);
        const featureList=document.createElement("div");featureList.className="report-chart-features";
        for(const feature of String(r.features||"").split("、").filter(value=>value&&value!=="特徴なし")){
          const chip=document.createElement("span"),plus=feature.match(/\+{1,2}$/)?.[0].length??0;
          chip.className="feature-chip feature-chip--plus-"+plus;chip.textContent=feature;featureList.append(chip);
        }
        if(!featureList.children.length)featureList.textContent="目立つ特徴なし";
        selectedCard.append(header,metrics,featureList);
      };
      view.querySelectorAll("[data-target-lamp]").forEach(button=>button.onclick=()=>{
        s.targetLamp=button.dataset.targetLamp;
        view.querySelectorAll("[data-target-lamp]").forEach(option=>option.setAttribute("aria-pressed",String(option===button)));
        if(s.chart)renderSelected(rows.find(r=>r.id===s.chart));
      });
      const selectChart=r=>{s.chart=r.id;q.value="";hideSuggestions();renderSelected(r);sync()};
      const setActive=index=>{
        active=index;[...hits.children].forEach((item,pos)=>item.setAttribute("aria-selected",String(pos===active)));
        if(active>=0){q.setAttribute("aria-activedescendant",hits.children[active].id);hits.children[active].scrollIntoView({block:"nearest"})}
        else q.removeAttribute("aria-activedescendant");
      };
      const showSuggestions=()=>{
        suggestions=[...new Map(versions(platform).flatMap(v=>core.findSuggestions(rows,q.value,v)).map(r=>[r.id,r])).values()];
        hits.replaceChildren();
        suggestions.forEach((r,index)=>{
          const item=document.createElement("li");item.id="reportChartOption"+index;item.setAttribute("role","option");item.setAttribute("aria-selected","false");
          const level=document.createElement("span");level.className="report-chart-level";level.textContent="☆"+r.level;
          item.append(makeChartChip(r),level);item.onpointerdown=event=>event.preventDefault();item.onclick=()=>selectChart(r);hits.append(item);
        });
        hits.hidden=!suggestions.length;q.setAttribute("aria-expanded",String(!hits.hidden));setActive(-1);
      };
      const old=rows.find(r=>r.id===s.chart);
      if(old)renderSelected(old);
      q.oninput=()=>{
        s.chart=null;renderSelected(null);sync();showSuggestions();
      };
      q.onfocus=()=>{if(!s.chart&&q.value)showSuggestions()};
      q.onblur=hideSuggestions;
      q.onkeydown=event=>{
        if(event.isComposing)return;
        if(event.key==="Escape"){hideSuggestions();return}
        if(hits.hidden||!suggestions.length)return;
        if(event.key==="ArrowDown"||event.key==="ArrowUp"){
          event.preventDefault();const delta=event.key==="ArrowDown"?1:-1;
          setActive(active<0?(delta>0?0:suggestions.length-1):(active+delta+suggestions.length)%suggestions.length);
        }else if(event.key==="Enter"&&active>=0){event.preventDefault();selectChart(suggestions[active])}
      };
    }
    bind();
    next.onclick=()=>{
      if(g===1)s.targets=[s.targetLamp||s.lamp];
      if(g===2)s.targets=["easy"];
      if(g===3)s.targets=["?"];
      s.lamp=selectMode();go("concern");
    };
    return;
  }
  const stepNumber=skipsDetail(s.goal)?2:3;
  const prompts=concerns(), order=Object.keys(prompts);
  choose(question(stepNumber,"特に知りたいことは？",stepNumber),Object.values(prompts),i=>{
    s.concern=order[i];go("report");
  },skipsDetail(s.goal)?"goal":"detail","question-choices");
}
async function readStatusMaps(){
  if (simpleEntry) return {ac:new Map(), inf:new Map()};
  const pairs=await Promise.all(["ac","inf"].map(async v=>{
    const db=await window.cpiStorage.open(v);
    const list=await new Promise((resolve,reject)=>{
      const req=db.transaction("chart-statuses").objectStore("chart-statuses").getAll();
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    return [v,new Map(list.map(r=>[String(r.chartId),r]))];
  }));
  return Object.fromEntries(pairs);
}
function prepareProfiles(maps) {
  const excluded = new Set(), available = new Set();
  for (const pack of window.__INFINITAS_PACKS__.packs) {
    let ownership;
    try { ownership = localStorage.getItem("cpi-next-inf-pack:" + pack.id); } catch { /* Optional pack settings. */ }
    for (const id of pack.chartIds) (ownership === "unowned" ? excluded : available).add(id);
  }
  for (const id of available) excluded.delete(id);
  const profiles = {};
  for (const version of ["ac", "inf", "both"]) {
    profiles[version] = analysisCore.profile(catalog, maps, version, excluded);
  }
  return profiles;
}

function readyModes(profile) {
  const a = profile.analyze(profile.records);
  return core.modes.filter(mode => a.modelsByMode[mode]);
}

let sampleSession;
async function preflight() {
  reportAnalysisStarted = false;
  sampleSession=null;
  box.removeAttribute("data-platform");
  state = { step: "checking" };
  render();
  try {
    profiles = prepareProfiles(await readStatusMaps());
  } catch (error) {
    console.error(error);
    profiles = null;
  }
  if (profiles && restoreReport()) return;
  state = {step:"ready"};
  render();
}

function activeProfile(){
  const profile=profiles[platform];
  if(!state.simple) return profile;
  const data=new Map(profile.records);
  for(const r of profile.rows) {
    const value=state.answers[r.id];
    if(status.includes(value) && !data.has(r.id)) data.set(r.id,{status:value});
  }
  return {...profile,records:data};
}
function selectMode() {
  const available = readyModes(activeProfile());
  const choices = modes();
  if(state.simple && choices.includes(state.baseLamp) && (!available.length || available.includes(state.baseLamp))) return state.baseLamp;
  if (state.targets.includes("?") && available.includes("normal") && state.goal !== 3) return "normal";
  return choices.find(m => available.includes(m)) || choices[0];
}

function openPlatform(p, refresh = false, simple = false) {
  platform = box.dataset.platform = p;
  if (!refresh) {
    state = { step: "goal", exam: p === "inf" ? "inf" : "ac", rank: "", stages: [],
      traits: [], targets: ["?"], base: "10", lamp: "normal", recommendationLamp: "normal", answers: {}, simple };
    if(simple) state.step="baseline";
  }
  ({ rows, records } = profiles[p]);
  const available = readyModes(profiles[p]);
  if (state.simple) return render();
  if (!available.length && !state.simple) state.step = "insufficient";
  else if (refresh && state.targets.includes("?") && !available.includes(state.lamp)) state.lamp = selectMode();
  render();
}

function modes() {
  return state.targets.includes("?") ? core.modes : core.modes.filter(m => state.targets.includes(m));
}
function baseline(){
  const s=state;
  const choices={base:s.base,baseLamp:s.baseLamp||"normal",progress:s.progress||"half"};
  const group=(key,label,options)=>`<div class="base-group" data-key="${key}" role="group" aria-label="${label}">
    <div class="base-label">${label}</div><div class="base-options">${options.map(([id,text])=>
      `<button type="button" data-id="${id}" aria-pressed="${choices[key]===id}">${text}</button>`).join("")}</div></div>`;
  display(`<div class="base-form">
    <div class="base-top"><span>簡易分析</span><b>${editions[platform]}</b></div>
    <h2>普段のクリア状況は？</h2>
    <p>だいたいの感覚で大丈夫です。回答に合わせて、次にお聞きする譜面を選びます。</p>
    ${group("base","よくプレイするレベル",levels.map(l=>[String(l),"☆"+l]))}
    ${group("baseLamp","よく狙うクリアランプ",Object.entries(lamps))}
    ${group("progress","そのランプでどのくらいクリアできる？",[["start","挑戦し始めた"],["half","半分くらい"],["most","大半をクリア"]])}
    <button class="action" id="beginSamples">譜面の質問へ進む <span aria-hidden="true">→</span></button>
    <small>知らない譜面はスキップできます</small></div>`,
    s.returnReport?"report":profiles[platform].hasData?"insufficient":"environment");
  view.querySelectorAll(".base-group").forEach(group=>{
    const buttons=group.querySelectorAll("button");
    buttons.forEach(button=>button.onclick=()=>{
      choices[group.dataset.key]=button.dataset.id;
      buttons.forEach(option=>option.setAttribute("aria-pressed",String(option===button)));
    });
  });
  view.querySelector("#beginSamples").onclick=()=>{
    trackReportStart("simple_questionnaire");
    Object.assign(s,choices);
    s.baseChosen=true;
    go("sample");
  };
}

function sample(){
  const s=state, mode=s.baseLamp, seen=new Set(), history=[];
  const pool=rows.filter(r=>r.playable.length && !records.has(r.id) && Number.isFinite(r.pred[mode]))
    .sort((a,b)=>a.pred[mode]-b.pred[mode]);
  const level=pool.filter(r=>r.level===Number(s.base));
  const seed=level.length?level:pool;
  const index={start:.2,half:.5,most:.8}[s.progress]??.5;
  const center=seed[Math.floor(seed.length*index)]?.pred[mode];
  const threshold=status.indexOf(mode==="normal"?"clear":mode);
  display(`<div class="base-form sample-form">
    <div class="base-top"><span>簡易分析</span><b>${editions[platform]}</b></div>
    <h2>この譜面で、これまでに達成した最高ランプは？</h2>
    <p>覚えている譜面だけで大丈夫です。回答は分析にのみ使い、クリアランプには登録しません。</p>
    <div id="sampleCard"></div>
    <button class="action" id="finishSamples"></button>
    </div>`);
  const area=view.querySelector("#sampleCard"), finish=view.querySelector("#finishSamples");
  function draw(previous){
    const answered=pool.filter(r=>status.includes(s.answers[r.id]));
    const done=answered.filter(r=>status.indexOf(s.answers[r.id])>=threshold);
    const missed=answered.filter(r=>!done.includes(r));
    const mean=list=>list.reduce((sum,r)=>sum+r.pred[mode],0)/list.length;
    const aim=done.length && missed.length ? (mean(done)+mean(missed))/2 :
      done.length ? Math.max(...done.map(r=>r.pred[mode])) :
      missed.length ? Math.min(...missed.map(r=>r.pred[mode])) : center;
    const left=pool.filter(r=>!seen.has(r.id)&&!s.answers[r.id]);
    const directional=left.filter(r=>!answered.length ? r.level===+s.base :
      !missed.length ? r.pred[mode]>aim : !done.length ? r.pred[mode]<aim : true);
    const candidates=directional.length?directional:left;
    const nearby=candidates.sort((a,b)=>Math.abs(a.pred[mode]-aim)-Math.abs(b.pred[mode]-aim)).slice(0,24);
    const used=new Set(answered.flatMap(r=>r.tags));
    const r=previous || (answered.length%3===2 && nearby.find(x=>x.tags.some(t=>!used.has(t)))) || nearby[Math.floor(Math.random()*nearby.length)];
    const n=Object.values(s.answers).filter(v=>status.includes(v)).length;
    const modesReady=readyModes(activeProfile());
    finish.textContent=s.simple?"ここまでの回答で分析する →":"回答を反映して再分析";
    finish.disabled=s.simple && !n;
    area.innerHTML=`<div class="sample-count"><span>回答済み <b>${n}</b> 譜面</span><span>${n<10?"まずは10譜面が目安":"引き続き回答できます"}</span></div>
      ${n<10 ? `<progress aria-label="10譜面までの進捗" max="10" value="${n}"></progress>` :
        '<div class="sample-tip">10譜面は最初の目安です。いろいろな譜面に回答するほど、適正Predや得意・苦手を推定しやすくなります。</div>'}
      ${r?`<div class="sample-chart" role="status"><div>☆${r.level} <span class="report-chart-chip difficulty--${r.difficulty.toLowerCase()}">${esc(r.difficulty)}</span></div>
        <strong>${esc(r.title)}</strong></div>
      <div class="sample-options">${[...status,"skip"].map((v,i)=>`<button type="button" data-answer="${v}">${["FAILED","ASSIST","EASY","ノマゲ（CLEAR）","HARD以上","未プレイ・不明"][i]}</button>`).join("")}</div>`:"<p>回答できる譜面は以上です。</p>"}
      <div class="sample-nav"><button class="back" id="undoSample" ${history.length?"":"disabled"}>前の譜面に戻る</button>
      <button class="back" id="changeBase">難易度を変更</button></div>
      <div class="sample-note">${modesReady.length?"推定可能："+modesReady.map(m=>lamps[m]).join("・"):"クリアした譜面と、まだ達成していない譜面の両方が参考になります。"}</div>`;
    area.querySelectorAll("[data-answer]").forEach(btn=>btn.onclick=()=>{
      const v=btn.dataset.answer;
      history.push(r);seen.add(r.id);
      if(v!=="skip")s.answers[r.id]=v;
      draw();
    });
    area.querySelector("#changeBase").onclick=()=>go("baseline");
    const undo=area.querySelector("#undoSample");
    if(undo)undo.onclick=()=>{
      const last=history.pop();seen.delete(last.id);delete s.answers[last.id];draw(last);
    };
  }
  finish.onclick=()=>{
    if(s.simple) {
      s.lamp=selectMode();
      if(!sampleSession) sampleSession=Date.now();
      if(window.history.state?.reportResult!==sampleSession){
        window.history.replaceState({reportQuestions:sampleSession},"");
        window.history.pushState({reportResult:sampleSession},"");
      }
    }
    delete s.returnReport;
    go("report");
  };
  draw();
}
function resumeSamples(){
  state.returnReport=true;
  state.baseLamp=state.lamp;
  go(state.baseChosen ? "sample" : "baseline");
}
window.addEventListener("popstate",event=>{
  if(!sampleSession || !state.simple) return;
  if(event.state?.reportQuestions===sampleSession && state.step==="report") resumeSamples();
  else if(event.state?.reportResult===sampleSession && state.step==="sample") go("report");
});
function report() {
  const profile = activeProfile();
  const initial = profile.analyze(profile.records);
  const ranges = (state.simple ? core.modes : modes()).map(mode => [mode, pred.probabilityRange(initial.modelsByMode[mode], initial.boundsByMode[mode])]);
  if(state.simple){
    const z=analysisCore.readMode(profile,state.lamp,{});
    display(reportView.simple(z,ranges,platform,Object.values(state.answers).filter(v=>status.includes(v)).length));
    bindReport();
    trackReportResult(z);
    return;
  }
  if (state.goal === 3 && state.concern === "traits") {
    const available = readyModes(profile);
    if (!available.includes(state.recommendationLamp)) {
      state.recommendationLamp = available.includes(state.lamp) ? state.lamp : available[0] || "normal";
    }
    state.lamp = available.includes("normal") ? "normal" : available[0] || state.lamp;
  }
  const z = analysisCore.build(profile, state, state.goal === 2 ? course() : [], catalog);
  const current = ranges.find(entry => entry[0] === state.lamp);
  if (current) current[1] = z.ranges[2];
  display(reportView.render({
    state, z, platform, ranges, goal: goalLabel(), question: concerns()[state.concern],
    rankKey: rankKeys[ranks.indexOf(state.rank)],
  }));
  bindReport();
  trackReportResult(z);
}
function bindReport(){
  view.querySelectorAll(".rr-share-button").forEach(link => link.addEventListener("click", () => {
    trackReportEvent("report_x_share_click", {
      analysis_mode: state.simple ? "simple" : "detailed",
      goal_type: state.simple ? "self_assessment" : reportGoalKeys[state.goal] || "unknown",
      question_type: state.simple ? "self_assessment" : state.concern || "unknown",
      environment: platform || "unknown",
    });
  }));
  view.querySelectorAll(".rr-chart").forEach(link => link.addEventListener("click", () => {
    trackReportEvent("report_result_selection_click", {
      selection_type: "chart_detail",
      link_area: link.closest(".rr-next") ? "practice_hint" : "answer",
    });
  }));
  view.querySelectorAll(".rr-links a").forEach(link => link.addEventListener("click", () => {
    let selectionType = "other_tool";
    try {
      const path = new URL(link.href, location.href).pathname;
      if (/\/target\.html$/.test(path)) selectionType = "my_target";
      else if (/\/pred\.html$/.test(path)) selectionType = "difficulty_table";
      else if (/\/similar\.html$/.test(path)) selectionType = "similar_search";
      else if (/\/dan-practice\//.test(path)) selectionType = "dan_practice";
    } catch { /* Keep the low-cardinality fallback destination. */ }
    trackReportEvent("report_result_selection_click", { selection_type: selectionType, link_area: "related_tool" });
  }));
  view.querySelectorAll(".rr-register a").forEach(link => link.addEventListener("click", () => {
    let selectedPlatform = "unknown";
    try { selectedPlatform = new URL(link.href, location.href).searchParams.get("platform") || "ac"; }
    catch { /* Keep the low-cardinality fallback platform. */ }
    trackReportEvent("report_registration_click", { destination: "clear_lamp_registration", environment: selectedPlatform });
  }));
  view.querySelectorAll("[data-trait-focus]").forEach(button => button.onclick = () => {
    if (state.traitFocus === button.dataset.traitFocus) return;
    state.traitFocus = button.dataset.traitFocus;
    go("report");
    [...view.querySelectorAll("[data-trait-focus]")].find(tab => tab.dataset.traitFocus === state.traitFocus)?.focus({ preventScroll: true });
  });
  view.querySelectorAll("[data-recommendation-mode]").forEach(button => button.onclick = () => {
    if ((state.recommendationLamp || "normal") === button.dataset.recommendationMode) return;
    state.recommendationLamp = button.dataset.recommendationMode;
    go("report");
    view.querySelector('[data-recommendation-mode="' + state.recommendationLamp + '"]')?.focus({ preventScroll: true });
  });
  view.querySelectorAll("[data-mode]").forEach(button => button.onclick = () => {
    if (state.lamp === button.dataset.mode) return;
    state.lamp = button.dataset.mode;
    go("report");
    view.querySelector('[data-mode="' + state.lamp + '"]').focus({ preventScroll: true });
  });
  if(!state.simple) view.querySelector("#changeQuestion").onclick = () => go("concern");
  view.querySelector("#refresh").onclick = async event => {
    const button = event.currentTarget;
    button.disabled = true;
    const wasSimple = Boolean(state.simple);
    trackReportEvent(wasSimple ? "report_detail_analysis_click" : "report_lamp_reanalysis_click", {
      environment: platform,
    });
    button.textContent = wasSimple ? "登録状況を読み込んでいます…" : "ランプを確認しています…";
    try {
      if (wasSimple) simpleEntry = false;
      const latest = prepareProfiles(await readStatusMaps());
      if (!button.isConnected) return;
      profiles = latest;
      if (wasSimple) {
        const url = new URL(location.href);
        url.searchParams.delete("mode");
        history.replaceState(history.state, "", url);
        openPlatform(platform);
        return;
      }
      openPlatform(platform, true);
    } catch (error) {
      console.error(error);
      button.disabled = false;
      simpleEntry = wasSimple;
      button.textContent = wasSimple ? "登録状況を読み込めませんでした。再試行する" : "読み込めませんでした。再試行する";
    }
  };
  view.querySelectorAll("#moreAnswers,#resumeSamples").forEach(button=>{
    button.onclick=()=>{
      trackReportEvent("report_more_answers_click", { analysis_mode: state.simple ? "simple" : "detailed" });
      if(sampleSession && window.history.state?.reportResult===sampleSession) window.history.back();
      else resumeSamples();
    };
  });
  if(!state.simple) view.querySelector("#edit").onclick = () => go("goal");
  const saveButton = view.querySelector("#saveReport");
  const notice = view.querySelector("#saveNotice");
  const snapshot = JSON.stringify({platform,state});
  const markSaved = () => {
    saveButton.disabled = true;
    saveButton.textContent = "保存済み";
    notice.textContent = simple ? "次回は保存した回答で分析します。" : "次回はこの条件で、最新のランプを使って分析します。";
  };
  const simple = Boolean(state.simple);
  const previous = savedReport(simple);
  if (previous === snapshot) markSaved();
  else if (previous) notice.textContent = "保存すると前回の分析を上書きします。";
  saveButton.onclick = () => {
    try {
      window.cpiReportStorage.write(simple, snapshot);
      markSaved();
    } catch { notice.textContent = "このブラウザに保存できませんでした。"; }
  };
  view.querySelector("#erase").onclick = () => {
    if (savedReport(simple)) {
      if (!confirm("保存した分析を削除して、はじめからやり直しますか？クリアランプは残ります。")) return;
      try { window.cpiReportStorage.remove(simple); }
      catch { notice.textContent = "保存した分析を削除できませんでした。"; return; }
    }
    reportAnalysisStarted = false;
    preflight();
  };
}
window.addEventListener("pageshow", event => { if (event.persisted) preflight(); });
preflight();
})();
