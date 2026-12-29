"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const html = fs.readFileSync(path.join(root, "recognition-trainer.html"), "utf8");
const css = fs.readFileSync(path.join(root, "recognition-trainer.css"), "utf8");
const trainerJs = fs.readFileSync(path.join(root, "recognition-trainer.js"), "utf8");
const menuJs = fs.readFileSync(path.join(root, "menu.js"), "utf8");

assert.match(html, /<body data-page="recognition-trainer">/);
assert.match(html, /<title>IIDX風 譜面認識トレーナー by CPI:Next<\/title>/);
assert.match(html, /<h1>IIDX風 譜面認識トレーナー by CPI:Next<\/h1>/);
assert.match(html, /class="recognition-trainer-header"/);
assert.doesNotMatch(html, /challengeVersion|recognition-trainer-score|v1\.1/);
assert.doesNotMatch(html, /譜面・訓練設定/);
const modeControls = html.match(/<div class="row recognition-trainer-modes"[\s\S]*?<\/div>/)?.[0] || "";
assert.ok(modeControls.indexOf("id=\"challenge\"") < modeControls.indexOf("id=\"normal\""));
assert.match(modeControls, /id="challenge"[^>]*aria-pressed="true">CHALLENGE/);
assert.match(modeControls, /id="normal"[^>]*aria-pressed="false">TRAINING/);
assert.doesNotMatch(html, /id="progress"/);
assert.doesNotMatch(html, /class="app recognition-trainer-page"|recognition-trainer-intro|recognition-trainer-shell/);
assert.match(html, /src="recognition-trainer\.js\?v=/);
assert.match(html, /src="recognition-trainer\.js\?v=88"/);
assert.match(html, /href="recognition-trainer\.css\?v=/);
assert.match(html, /href="recognition-trainer\.css\?v=57"/);
assert.doesNotMatch(html, /TOTAL SCORE|id="score"|id="scoreLabel"|id="rounds"|id="best"/);
assert.match(css, /recognition-trainer-options\{margin:0 0 16px/);
assert.doesNotMatch(html, /trainingComingSoon|challengePanel/);
assert.match(html, /id="trainingAdvanced" class="recognition-trainer-advanced" hidden>\s*<summary>詳細オプション<\/summary>\s*<div class="grid" id="advancedFields"><\/div>\s*<\/details>/);
assert.match(html, /id="keys" aria-label="鍵盤配置の回答"[\s\S]*?<\/div>\s*<section id="challengeResult"/);
assert.match(html, /id="challengeResult" class="recognition-trainer-challenge-result"[\s\S]*?id="challengeNewBest"[^>]*>NEW BEST![\s\S]*?最終完全正解STAGE[\s\S]*?id="finalPerfectStage"[\s\S]*?id="finalPerfectStageDensity"[\s\S]*?id="perfectCount"[\s\S]*?id="partialCount"[\s\S]*?id="earlyCount"[\s\S]*?id="lateCount"[\s\S]*?id="challengeResultDetails"[\s\S]*?リザルト詳細[\s\S]*?id="challengeStageBreakdown"[\s\S]*?id="challengeShare"[\s\S]*?id="challengeRetry"[\s\S]*?<a class="recognition-trainer-challenge-result__home" href="https:\/\/cpi-next\.com\/">CPI:Next<\/a>/);
assert.match(html, /id="challengeResultAnswerType" class="recognition-trainer-challenge-result__answer-type">回答形式：○×判定<\/p>/);
assert.match(html, /<h2 id="trainerHelpTitle">IIDX風 譜面認識トレーナーの遊び方<\/h2>/);
assert.match(html, /いわゆる<strong class="trainer-help__horizontal">横認識<\/strong>を目指したトレーニングです。/);
assert.match(html, /STARTを押したら、<strong class="trainer-help__green-line">緑のライン<\/strong>に注目してください。/);
assert.ok(html.indexOf('class="trainer-help__mode trainer-help__mode--binary">○×判定') < html.indexOf('class="trainer-help__mode">配置回答'), "help topics follow the answer format order");
assert.match(html, /一瞬だけ流れる譜面が消えるので、消えた直前に<strong class="trainer-help__green-line">緑のライン<\/strong>上にあった配置/);
assert.match(html, /譜面が消える直前に、<strong class="trainer-help__green-line">緑のライン<\/strong>上にあったノーツをすべて選び、<kbd>回答確定<\/kbd>を選択。/);
assert.ok(html.indexOf("IIDXプレイヤーの方は") < html.indexOf("<h3>1. 目線を合わせる</h3>"), "the IIDX options tip appears before step one");
assert.match(html, /<h3>4\. TRAINING<\/h3>\s*<p>TRAININGでは、限界に近い難易度や、自分だけのオプション設定を繰り返し練習できます。<\/p>/);
assert.match(trainerJs, /specs\.push\(\['answerType','回答形式',\[\['binary','○×判定'\],\['keys','配置回答'\]\],'binary'\]\)/);
assert.match(html, /id="densityReference" class="recognition-trainer-challenge-result__density-reference" hidden>[\s\S]*?id="densityReferenceTitle"[\s\S]*?id="densityReferenceList"/);
assert.match(html, /id="densityReference"[\s\S]*?id="challengeTrainWithCondition" class="recognition-trainer-challenge-result__training-link" href="#trainerApp" hidden>この条件でTRAININGする ▶<\/a>/);
assert.match(html, /id="reset" type="button" class="recognition-trainer-reset">やり直す<\/button>/);
assert.match(html, /class="row recognition-trainer-actions" hidden aria-hidden="true"/);
assert.match(html, /<button id="overlay" type="button" aria-live="polite">START<\/button>/);
assert.match(html, /id="startHint" class="recognition-trainer-start-hint" hidden>目線位置（緑ライン）はオプションから調整できます<\/div>/);
assert.match(html, /id="roundResult" class="recognition-trainer-result" aria-live="polite" hidden/);
assert.match(html, /<div class="row recognition-trainer-footer">\s*<span id="challengeStage" class="recognition-trainer-stage-label" hidden><\/span>\s*<div id="challengeLife" class="recognition-trainer-life" role="img" aria-label="残りライフ 5 \/ 5" hidden><\/div>\s*<span id="trainingDensity" class="recognition-trainer-density" hidden><\/span>\s*<button id="reset"/);
assert.match(html, /id="challengeStage" class="recognition-trainer-stage-label" hidden/);
assert.match(html, /id="countdown" class="recognition-trainer-countdown" aria-live="assertive" hidden/);
assert.match(html, /id="actionOverlay" class="recognition-trainer-action-overlay"/);
assert.match(html, /id="displayArea" class="recognition-trainer-display-area" data-phase="idle"/);
assert.match(html, /id="displayArea"[\s\S]*?<\/div>\s*<div class="recognition-trainer-lane">\s*<canvas id="field"[\s\S]*?id="roundResult"[\s\S]*?id="countdown"[\s\S]*?id="actionOverlay"[\s\S]*?id="answerPrompt"[\s\S]*?id="overlay"/);
assert.match(html, /id="answerPrompt" class="recognition-trainer-answer-prompt" aria-live="polite" hidden>目線位置の配置は？/);
assert.doesNotMatch(html, /id="accuracy"|完全一致率/);
assert.doesNotMatch(html, /id="stageInfo"|id="info"|id="message"/);
assert.match(html, /class="recognition-trainer-options__title">オプション<button [^>]*id="trainerHelpLink"[^>]*>遊び方を確認する<\/button><\/div>\s*<div class="recognition-trainer-options">\s*<div class="grid" id="fields">[\s\S]*?id="trainingAdvanced"/);
const helpStorage = new Map();
let opens = 0;
const helpCode = trainerJs.match(/const helpKey=[\s\S]*?function showTrainerHelp[\s\S]*?\n\}/)[0];
for (let visit = 1; visit <= 2; visit++) {
  const page = vm.createContext({ mode: "challenge", busy: () => false, debugResultMode: false,
    localStorage: {getItem: k => helpStorage.get(k), setItem: (k,v) => helpStorage.set(k,v)},
    $: () => ({showModal: () => opens++}) });
  vm.runInContext(helpCode + "\nshowTrainerHelp()", page);
  assert.equal(opens, 1);
  if (visit === 2) {
    vm.runInContext("showTrainerHelp(true)", page);
    assert.equal(opens, 2);
  }
}
assert.match(menuJs, /label: "譜面認識トレーナー", href: staticPrefix \+ "recognition-trainer\.html"/);
assert.doesNotMatch(css, /(^|\n)\s*(?:body|html|\*|button|input|select|canvas|small|#app)\s*\{/m);
assert.match(css, /recognition-trainer-header #menuRoot \.menu-popover\{color:#1e293b\}/);
assert.match(css, /recognition-trainer-header h1\{[^}]*font-size:clamp\(1\.05rem,4\.7vw,1\.2rem\)[^}]*overflow-wrap:anywhere\}/);
assert.match(css, /recognition-trainer-modes button\[aria-pressed="true"\]/);
assert.doesNotMatch(css, /recognition-trainer-score|recognition-trainer-version/);
assert.match(css, /recognition-trainer-start-hint\{[^}]*color:#fff[^}]*font-weight:800/);
assert.match(css, /grid-template-columns:repeat\(3,minmax\(0,1fr\)\)/);
assert.match(css, /recognition-trainer-options \.grid\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\);gap:9px;font-size:13px\}/);
assert.match(css, /recognition-trainer-options__title\{margin:10px 0 6px;padding-left:8px;border-left:3px solid #69a3e7;color:#e8f1fb;font-size:15px;font-weight:800/);
assert.match(css, /recognition-trainer-options \[hidden\]\{display:none!important\}/);
assert.match(css, /recognition-trainer-options select,\.recognition-trainer-widget \.recognition-trainer-options input\[type=number\]\{height:33px;font-size:13px\}/);
assert.match(css, /recognition-trainer-ahead,\.recognition-trainer-widget \.recognition-trainer-lane-area\{grid-column:auto\}/);
assert.match(css, /recognition-trainer-side-toggle button\[aria-pressed="true"\]/);
assert.match(css, /recognition-trainer-footer\{height:30px;justify-content:space-between\}/);
assert.match(css, /recognition-trainer-reset\{margin-left:auto/);
assert.match(css, /recognition-trainer-widget select,\.recognition-trainer-widget input\[type=number\]\{width:100%;height:34px/);
assert.match(css, /recognition-trainer-side-toggle\{[^}]*height:33px/);
assert.match(css, /recognition-trainer-challenge-result__density-reference-list\{[^}]*text-align:center/);
assert.match(css, /recognition-trainer-challenge-result__density-reference-list a\{[^}]*color:#fff/);
assert.match(css, /recognition-trainer-challenge-result__training-link\{[^}]*text-decoration:underline/);
assert.match(css, /recognition-trainer-actions\[hidden\]\{display:none\}/);
assert.match(css, /#overlay\[hidden\]\{display:none\}/);
assert.match(css, /recognition-trainer-result\[hidden\]\{display:none\}/);
assert.match(css, /recognition-trainer-result\{[^}]*font-size:16px/);
assert.match(css, /recognition-trainer-result\.is-timing\{font-size:20px\}/);
assert.match(css, /recognition-heart-hit/);
assert.match(css, /recognition-heart-drain/);
assert.match(css, /recognition-trainer-countdown\[hidden\]\{display:none\}/);
assert.match(css, /recognition-trainer-action-overlay\{position:absolute/);
assert.match(css, /recognition-trainer-display-area\{[^}]*aspect-ratio:4\/1/);
assert.match(css, /recognition-trainer-display-area\{[^}]*border-radius:0/);
assert.match(css, /recognition-trainer-lane\{position:relative/);
assert.match(css, /recognition-trainer-widget #keys\{display:flex;margin-bottom:50px\}/);
assert.match(css, /recognition-trainer-key-check\{font-size:13px/);
assert.match(css, /recognition-trainer-heart\{[^}]*width:18px;height:19px[^}]*font-size:18px/);
assert.match(css, /recognition-trainer-life\{[^}]*gap:0\}/);
assert.match(css, /recognition-trainer-stage-label\{[^}]*font-size:14px/);
assert.match(css, /recognition-trainer-reset\{[^}]*font-size:13px;text-decoration:underline/);
assert.match(css, /recognition-trainer-challenge-result__actions\{display:grid;grid-template-columns:1fr 1fr/);
assert.match(css, /recognition-trainer-challenge-result__stats\{display:grid;grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
assert.match(css, /recognition-trainer-challenge-result__details summary\{display:flex/);
assert.match(css, /recognition-trainer-challenge-result__details\{margin-top:16px;border-top:1px solid #303946;text-align:left\}/);
assert.match(css, /recognition-trainer-challenge-result__stage\{display:grid;grid-template-columns:auto minmax\(0,1fr\) auto/);
assert.match(css, /recognition-trainer-challenge-result__stage>span:nth-child\(2\)\{color:#f3f6fa;font-weight:700\}/);
assert.match(css, /recognition-trainer-challenge-result__score strong\.recognition-trainer-challenge-result__density\{display:block;margin-top:12px;[^}]*font-size:clamp\(1rem,5vw,1\.35rem\)/);
assert.match(css, /recognition-trainer-challenge-result__new-best\[hidden\]\{display:none\}/);
assert.match(css, /recognition-trainer-challenge-result__stage-life span\.is-empty\{color:#555d6a\}/);
assert.match(css, /recognition-trainer-challenge-result__placeholder\{[^}]*text-align:center/);
assert.match(css, /recognition-trainer-coming-soon\{display:grid;min-height:124px/);
new vm.Script(trainerJs, { filename: "recognition-trainer.js" });
assert.match(trainerJs, /'配置の繰り返し',\[\[0,'ほぼなし'\],\[\.25,'少なめ'\],\[\.35,'やや少なめ'\],\[\.5,'普通'\],\[\.75,'多め'\],\[1,'かなり多め'\]\],\.35/);
assert.match(trainerJs, /'配置の傾向',\[\[0,'トリル多め'\],\[\.25,'ややトリル'\],\[\.5,'普通'\],\[\.75,'やや階段'\],\[1,'階段多め'\]\],\.5/);
assert.match(trainerJs, /\['laneArea','レーン表示領域',null,400,150,800\]/);
assert.match(trainerJs, /laneArea=clamp\(num\('laneArea'\)\|\|400,150,800\)/);
assert.match(trainerJs, /\['ahead','目線位置（緑のライン）',null,180,0,1000\]/);
assert.match(trainerJs, /\['green','緑数字（ノーツ表示時間）',null,300,150,1000\]/);
assert.match(trainerJs, /green=clamp\(num\('green'\)\|\|300,150,1000\)/);
assert.match(trainerJs, /for\(const id of \['side','green','laneArea','ahead','judge','autoDifficulty'\]\)fieldGrid\.append/);
assert.doesNotMatch(trainerJs, /autoDifficultyStatus|updateTrainingDifficultyStatus|段階 \$\{level\}/);
assert.doesNotMatch(trainerJs, /trainingAutoLevel/);
assert.match(trainerJs, /\$\('bpm'\)\.value=String\(next\.bpm\);\$\('mean'\)\.value=String\(next\.mean\);saveTrainerState\(\)/);
assert.match(trainerJs, /recognition-trainer-side-toggle/);
assert.match(trainerJs, /dataset\.sideValue=String\(v\)/);
assert.match(trainerJs, /syncSideToggle\(\)/);
assert.doesNotMatch(trainerJs, /\$\('(?:stageInfo|info|message)'\)/);
assert.match(trainerJs, /overlay\.textContent='回答確定'/);
assert.match(trainerJs, /\$\('overlay'\)\.onclick=\(\)=>\{if\(phase==='answer'\)/);
assert.match(trainerJs, /overlay\.textContent=phase==='complete'\?\(mode==='challenge'\?'RESULT ▶':'RETRY'\):mode==='challenge'\?'NEXT STAGE ▶':'次の試行'/);
assert.match(trainerJs, /if\(ch&&g\.rank===0&&g\.dist===0\)\{lastPerfectStage=currentStage;lastPerfectDensity=g\.noteDensity\}/);
assert.match(trainerJs, /function showChallengeResults\(\)/);
assert.match(trainerJs, /\$\('challengeTrainWithCondition'\)\.hidden=!lastPerfectStage/);
assert.match(trainerJs, /\$\('challengeTrainWithCondition'\)\.onclick=event=>/);
assert.match(trainerJs, /startHintDismissed=false/);
assert.match(trainerJs, /\$\('startHint'\)\.hidden=mode!==\x27challenge\x27\|\|startHintDismissed\|\|phase!==\x27idle\x27/);
assert.match(trainerJs, /function begin\(waitForStart=false\)\{startHintDismissed=true;/);
assert.match(trainerJs, /function parseDebugResultParams\(search\)/);
assert.match(trainerJs, /openDebugResultFromUrl\(\);\s*showTrainerHelp\(\);\s*\}\)\(\);/);
assert.match(trainerJs, /debugResultMode=false;mode=m/);
assert.match(trainerJs, /debugResultMode=false;if\(mode!==\x27challenge\x27\)/);
assert.match(trainerJs, /if\(debugResultMode\)\{let placeholder=document\.createElement\('div'\)/);
assert.match(trainerJs, /function currentNoteDensity\(\)\{return generated\?noteCount\/generated\*1000\/cfg\.interval:0\}/);
assert.match(trainerJs, /lastPerfectDensity=g\.noteDensity/);
assert.match(trainerJs, /g\.lifeBefore=lifeBefore;g\.lifeAfter=life/);
assert.match(trainerJs, /const maxLives=\(\)=>binary\(\)\?3:5/);
assert.match(trainerJs, /function challengeDamage\(result,isBinary\)\{return isBinary\?\(result\.dist===0\?0:1\)/);
assert.match(trainerJs, /function challengeOutcome\(g\)/);
assert.match(trainerJs, /lifeBox\.setAttribute\('aria-label','残りライフ '\+g\.lifeAfter\+' \/ '\+total\)/);
assert.match(trainerJs, /box\.setAttribute\('aria-label',`残りライフ \$\{life\} \/ \$\{total\}`\)/);
assert.match(trainerJs, /for\(let i=0;i<total;i\+\+\)/);
assert.match(trainerJs, /heart\.textContent=n<g\.lifeAfter\?'♥':'♡'/);
assert.match(trainerJs, /\$\('challengeResultDetails'\)\.open=false/);
assert.match(trainerJs, /\$\('challengeNewBest'\)\.hidden=!lastRunNewBest/);
assert.match(trainerJs, /lastRunNewBest=true;saveTrainerState\(\)/);
assert.doesNotMatch(trainerJs, /NEW BEST!.*roundResult|roundResult.*NEW BEST!/);
assert.match(trainerJs, /if\(phase==='complete'\)\{records=\[\];life=maxLives\(\);lastPerfectStage=0;lastPerfectDensity=0;lastRunNewBest=false\}/);
assert.match(trainerJs, /challengeResultAnswerType'\)\.textContent='回答形式：'\+\(binary\(\)\?'○×判定':'配置回答'\)/);
assert.match(trainerJs, /finalPerfectStage'\)\.previousElementSibling\.textContent=binary\(\)\?'最終正解STAGE':'最終完全正解STAGE'/);
assert.match(trainerJs, /density\.textContent=lastPerfectDensity\.toFixed\(1\)\+'ノーツ\/秒 相当'/);
assert.doesNotMatch(trainerJs, /16分換算 BPM/);
assert.match(trainerJs, /a\.perfect\+\+/);
assert.match(trainerJs, /a\.partial\+\+/);
assert.match(trainerJs, /a\[g\.offset>0\?'early':'late'\]\+\+/);
assert.match(trainerJs, /\$\('perfectCount'\)\.textContent=debugResultMode\?'－':counts\.perfect/);
assert.match(trainerJs, /\$\('partialCount'\)\.textContent=debugResultMode\?'－':binary\(\)\?records\.length-counts\.perfect:counts\.partial/);
assert.match(trainerJs, /\$\('earlyCount'\)\.textContent=debugResultMode\?'－':counts\.early/);
assert.match(trainerJs, /\$\('lateCount'\)\.textContent=debugResultMode\?'－':counts\.late/);
assert.match(trainerJs, /twitter\.com\/intent\/tweet\?text=/);
assert.match(trainerJs, /densityReferenceShareLine\(reference,density\)/);
assert.match(trainerJs, /title\.textContent='最高密度の近い譜面'/);
assert.match(trainerJs, /link\.href=`https:\/\/cpi-next\.com\/chart-pages\/\$\{chart\.id\}\.html`/);
assert.match(trainerJs, /challengeShareText\(label,lastPerfectDensity,reference,\{\.\.\.cfg,binary:binary\(\)\},Boolean\(lastPerfectStage\)\)/);
assert.match(trainerJs, /`緑数字：\$\{settings\.green\}`/);
assert.match(trainerJs, /`レーン表示領域：\$\{settings\.laneArea\}`/);
assert.match(trainerJs, /`目線位置：\$\{settings\.ahead\}`/);
assert.match(trainerJs, /判定文字\$\{settings\.judge==='off'\?'なし':'あり'\}/);
assert.doesNotMatch(trainerJs, /#CPINext|完全正解 \$\{counts\.perfect\}回 \/ 部分正解/);
assert.match(trainerJs, /\$\('challengeRetry'\)\.onclick=\(\)=>/);
assert.match(trainerJs, /\$\('challengeRetry'\)\.onclick=\(\)=>\{debugResultMode=false;if\(mode!==\x27challenge\x27\)mode=\x27challenge\x27;countdownDone=false;begin\(true\)\}/);
assert.match(trainerJs, /function renderLives\(previous=life\)/);
assert.match(trainerJs, /\$\('trainingDensity'\)\.hidden=ch;renderLives\(\)/);
assert.match(trainerJs, /phase='answer';if\(mode==='normal'\)updateTrainingDensity\(\);draw\(\);buttons\(\);return/);
assert.match(trainerJs, /stageLabel\.textContent='STAGE '\+\(phase==='complete'\?records\.length:stage\(\)\)/);
assert.match(trainerJs, /busy=\(\)=>phase==='running'\|\|phase==='answer-delay'\|\|phase==='answer'\|\|phase==='countdown'/);
assert.match(trainerJs, /answerDelayUntil=targets\[0\]\.time\+50-cfg\.aheadMs/);
assert.match(trainerJs, /if\(phase==='answer-delay'\)\{if\(elapsed>=answerDelayUntil\)/);
assert.match(trainerJs, /queueThrough\(targets\[0\]\.time\+Math\.max\(50,cfg\.minRepeat\)\)/);
assert.match(trainerJs, /makeCandidate\(targets\[0\]\.keys,cfg\.scratch,targets\[0\]\.time,noteEvents,cfg\.minRepeat\)/);
const candidateSource = trainerJs.match(/function makeCandidate\(keys,scratch,targetTime,events,minRepeat\)\{\n[\s\S]*?\n\}/)?.[0];
assert.ok(candidateSource, "binary candidate generator should be available for focused regression checks");
function candidateFor(randomValues, ...args) {
  let index = 0;
  const testMath = Object.create(Math);
  testMath.random = () => randomValues[index++] ?? 0.99;
  const makeCandidate = vm.runInNewContext(`(${candidateSource})`, {
    Math: testMath,
  });
  return Array.from(makeCandidate(...args));
}
assert.deepEqual(candidateFor([0, 0, 0], [1], false, 100, [
  { time: 100, keys: [1] },
  { time: 150, keys: [2] },
], 125), [3], "keyboard replacements must not violate the vertical-repeat interval");
assert.deepEqual(candidateFor([0, 0, 0], [1], true, 100, [
  { time: 100, keys: [1] },
  { time: 140, keys: [0] },
], 100), [2], "scratch replacement must respect its half-interval rule");
assert.deepEqual(candidateFor([0, 0], [1], false, 100, [
  { time: 100, keys: [1] },
  { time: 150, keys: [2, 3, 4, 5, 6, 7] },
], 125), [], "when no legal replacement exists, remove a key instead of showing an invalid pattern");
assert.deepEqual(candidateFor([0.9], [1, 3], false, 100, [
  { time: 100, keys: [1, 3] },
], 125), [1, 3], "true candidates should preserve the original pattern");
const challengeDamageSource = trainerJs.match(/function challengeDamage\(result,isBinary\)\{[^}]+\}/)?.[0];
assert.ok(challengeDamageSource, "challenge damage rules should be testable");
const challengeDamage = vm.runInNewContext(`(${challengeDamageSource})`);
assert.equal(challengeDamage({ dist: 0, rank: 0 }, true), 0, "a correct binary answer should not cost a life");
assert.equal(challengeDamage({ dist: 2, rank: 0 }, true), 1, "an incorrect binary answer should cost exactly one life");
assert.equal(challengeDamage({ dist: 2, partial: false, rank: 0 }, false), 2, "placement mode should retain its existing damage rule");
assert.match(trainerJs, /function drawBinaryPrompt\(\)[\s\S]*?draw\(\[\],0\)/);
const binaryPromptSource = trainerJs.match(/function drawBinaryPrompt\(\)\{[\s\S]*?\n\}/)?.[0] || "";
assert.match(binaryPromptSource, /ctx\.globalAlpha=isTarget\?1:\.35/);
assert.ok(binaryPromptSource.indexOf("ctx.strokeStyle='#69d6a1'") < binaryPromptSource.indexOf("for(const event of noteEvents)"), "the shifted eye line should be drawn behind prompt notes");
assert.doesNotMatch(trainerJs, /Math\.abs\(event\.time-targetTime\)>100/);
assert.match(trainerJs, /if\(y\+T\/2<0\|\|y-T\/2>L\)continue/);
assert.match(trainerJs, /const y=eyeY\+\(promptTime-event\.time\)\*L\/cfg\.visible/);
assert.match(trainerJs, /shiftY=50\*L\/cfg\.visible/);
assert.match(trainerJs, /promptTime=targetTime\+50/);
assert.match(trainerJs, /ctx\.strokeStyle='#69d6a1';ctx\.lineWidth=2;ctx\.setLineDash\(\[7,4\]\)/);
assert.doesNotMatch(trainerJs, /設問対象 \+100ms/);
assert.match(trainerJs, /countdownValue=3/);
assert.match(trainerJs, /setInterval\(\(\)=>\{/);
assert.match(trainerJs, /countdownDone=false/);
assert.match(trainerJs, /function begin\(waitForStart=false\)[\s\S]*?if\(waitForStart\)\{buttons\(\);stats\(\);draw\(\[\],1\);return\}[\s\S]*?if\(countdownDone\)\{startRun\(\);return\}/);
assert.match(trainerJs, /if\(countdownDone\)\{startRun\(\);return\}countdownDone=true/);
assert.match(trainerJs, /label\.textContent=k===0\?'S':String\(k\)/);
assert.match(trainerJs, /check\.className='recognition-trainer-key-check'/);
assert.match(trainerJs, /prompt\.hidden=phase!=='answer'/);
assert.match(trainerJs, /if\(ch\)renderLives\(lifeBefore\)/);
assert.doesNotMatch(trainerJs, /LIFE '\+life/);
assert.match(trainerJs, /g\.dist===0\?'正解！':g\.partial\?'JUST・部分正解':'不正解'/);
assert.match(trainerJs, /offset:r\.time-elapsed-cfg\.aheadMs/);
assert.match(trainerJs, /offset:r\.offset/);
assert.match(trainerJs, /let label=answerLabel\(g\)/);
assert.match(trainerJs, /\$\('displayArea'\)\.dataset\.phase=phase/);
assert.match(trainerJs, /positionActionButton\(preview\)/);
assert.match(trainerJs, /positionResult\(preview\)/);
assert.match(trainerJs, /classList\.toggle\('is-timing',g\.rank===1&&g\.dist===0\)/);
assert.match(trainerJs, /damage=challengeDamage\(g,binary\(\)\)/);
assert.match(trainerJs, /let answerText=label/);
assert.match(trainerJs, /if\(ch&&damage>0\)answerText\+='\\nライフ-'\+damage/);
assert.match(trainerJs, /\$\('roundResult'\)\.textContent=answerText\+\(ch&&phase==='complete'\?'\\nGAME OVER':''\)/);
assert.match(trainerJs, /let preview=feedbackPreviewFor\(g\);feedbackTargets=preview;draw\(preview,preview\.length\?1:0,preview\.length>0\)/);
assert.doesNotMatch(trainerJs, /NO DAMAGE|完全一致|overlayFeedback/);
assert.match(trainerJs, /const sharedSettings=new Set\(\['answerType','side','green','laneArea','ahead','judge','autoDifficulty'\]\)/);
assert.match(trainerJs, /\$\(sharedSettings\.has\(id\)\?'fields':'advancedFields'\)\.append\(l\)/);
assert.match(trainerJs, /for\(const id of \['side','green','laneArea','ahead','judge','autoDifficulty'\]\)fieldGrid\.append/);
assert.match(trainerJs, /\$\('trainingAdvanced'\)\.hidden=ch;\$\('fields'\)\.querySelector\('\[data-setting="autoDifficulty"\]'\)\.hidden=ch/);
assert.match(trainerJs, /if\(ch\)records\.push\(g\);\s*phase=ch&&life<=0\?'complete':'feedback'/);
assert.doesNotMatch(trainerJs, /TOTAL SCORE|TOTAL '\+score|g\.points|score=\(\)/);
assert.match(trainerJs, /let size=64\.5,str='HAPPY '\+combo;ctx\.font=`italic 900 \$\{size\}px Arial`/);
assert.match(trainerJs, /let x=W\/2;ctx\.strokeText\(str,x,L\*\.66\)/);
assert.doesNotMatch(trainerJs, /measureText\(str\)|size\*326\/width/);
assert.match(trainerJs, /let aheadMin=binary\(\)\?30:0,ahead=clamp\(num\('ahead'\),aheadMin,green\);\$\('ahead'\)\.min=aheadMin;\$\('ahead'\)\.max=green/);
assert.match(trainerJs, /ids\.forEach\(id=>\{const field=\$\(id\);field\.addEventListener\('change'/);
assert.doesNotMatch(trainerJs, /event=id==='ahead'\?'input':'change'/, "number settings should not be normalized during each keystroke");
assert.match(trainerJs, /aheadMs:visible\*ahead\/green/);
assert.match(trainerJs, /let y=L\*\(1-cfg\.ahead\/cfg\.green\)/);
assert.match(trainerJs, /L=laneArea;H=laneArea\+3/);
assert.match(trainerJs, /\['scratch','スクラッチ',\[\[0,'なし'\],\[1,'あり'\]\],1\]/);
assert.match(trainerJs, /\['fade','目線フェードアウト',\[\[0,'なし'\],\.\.\.\[\.5,1,2,3,5\]\.map\(x=>\[x,x\+'秒'\]\)\],1\]/);
assert.doesNotMatch(trainerJs, /\['(?:guide|minimum)'/);
assert.match(trainerJs, /scratch:ch\?true:num\('scratch'\)===1/);
assert.match(trainerJs, /if\(cfg\.scratch&&t-lastNote\[0\]>=cfg\.minRepeat\/2-1e-7\)available\.push\(0\)/);
assert.match(trainerJs, /\['minRepeat','最小縦連間隔',\[\[0,'制限なし'\],\['current8','現在BPMの8分'\],\['current16','現在BPMの16分'\]/);
assert.doesNotMatch(trainerJs, /current16x1_5/);
assert.match(trainerJs, /\['mean','期待同時押し数',null,2,1,4\]/);
assert.match(trainerJs, /\$\('mean'\)\.step='any'/);
assert.match(trainerJs, /function singlePressChance\(mean\)/);
assert.match(trainerJs, /\],\s*'current8'\]/);
assert.match(trainerJs, /minRepeat:ch\?d\.minRepeat:minRepeatFor\(\$\('minRepeat'\)\.value,bpm\)/);
assert.match(trainerJs, /motif\.map\(k=>k===0\?0:k\+direction\)/);
assert.doesNotMatch(trainerJs, /Math\.random\(\)<\.16/);
assert.match(trainerJs, /guide:2000/);
assert.match(trainerJs, /fade:ch\?1000/);
assert.match(trainerJs, /minimum:2000/);
assert.match(trainerJs, /empty:ch\?\.1/);
assert.doesNotMatch(trainerJs, /rhoLabel|shiftLabel/);
assert.match(trainerJs, /setAttribute\('aria-pressed',String\(!ch\)\)/);
assert.match(trainerJs, /setAttribute\('aria-pressed',String\(ch\)\)/);
assert.match(trainerJs, /let mode='challenge'/);
assert.doesNotMatch(trainerJs, /\$\('progress'\)/);

const debugParserStart = trainerJs.indexOf("function parseDebugResultParams(");
const debugParserEnd = trainerJs.indexOf("\nfunction openDebugResultFromUrl", debugParserStart);
assert.ok(debugParserStart >= 0 && debugParserEnd > debugParserStart, "debug result URL parser is present");
const debugParser = vm.runInNewContext(`(${trainerJs.slice(debugParserStart, debugParserEnd)})`, { URLSearchParams });
assert.deepEqual(JSON.parse(JSON.stringify(debugParser("?debugResult=1&debugStage=5&debugDensity=11.1"))), { stage: 5, density: 11.1 });
assert.equal(debugParser("?debugResult=1&debugStage=5&debugDensity=11"), null, "density must have one decimal place");
assert.equal(debugParser("?debugResult=1&debugStage=0&debugDensity=11.1"), null, "stage must be positive");
assert.equal(debugParser("?debugStage=5&debugDensity=11.1"), null, "debug flag is required");

const timingSource = trainerJs.match(/function timingLabel\(g\)\{[^}]+\}/)?.[0];
assert.ok(timingSource, "second-choice timing feedback is present");
const timingLabel = vm.runInNewContext(`(${timingSource})`);
assert.equal(timingLabel({ rank: 1, offset: -130 }), "LATE+130ms");
assert.equal(timingLabel({ rank: 1, offset: 130 }), "EARLY+130ms");
assert.equal(timingLabel({ rank: 1, offset: 0 }), "LATE+0ms");
assert.equal(timingLabel({ rank: 0, offset: -130 }), "");
const timingColorSource = trainerJs.match(/function timingColor\(g\)\{[^}]+\}/)?.[0];
assert.ok(timingColorSource, "timing direction colors are present");
const timingColor = vm.runInNewContext(`(${timingColorSource})`);
assert.equal(timingColor({ rank: 1, offset: -130 }), "#ec4899");
assert.equal(timingColor({ rank: 1, offset: 130 }), "#2563eb");
const answerLabelSource = trainerJs.match(/function answerLabel\(g\)\{[^}]+\}/)?.[0];
assert.ok(answerLabelSource, "answer labels are present");
const answerLabel = vm.runInNewContext(`(${answerLabelSource})`, { timingLabel });
assert.equal(answerLabel({ rank: 0, dist: 1, partial: true }), "JUST・部分正解");
assert.equal(answerLabel({ rank: 0, dist: 2, partial: false }), "不正解");
assert.equal(answerLabel({ rank: 1, dist: 0, offset: 0 }), "LATE+0ms");
assert.equal(answerLabel({ rank: 1, dist: 1, offset: 130 }), "不正解");
const actionStart = trainerJs.indexOf("function actionCenter(");
const actionEnd = trainerJs.indexOf("\nfunction positionActionButton", actionStart);
assert.ok(actionStart >= 0 && actionEnd > actionStart, "button collision avoidance is present");
const actionContext = vm.createContext({});
vm.runInContext(trainerJs.slice(actionStart, actionEnd), actionContext);
assert.equal(actionContext.actionCenter(403, 48, [], 400, 10.5), 200);
const shiftedButtonY = actionContext.actionCenter(403, 48, [200], 400, 10.5);
assert.notEqual(shiftedButtonY, 200);
assert.ok(Math.abs(shiftedButtonY - 200) >= (48 / (403 / 400) / 2) + 10.5 / 2 + 8);
const resultStart = trainerJs.indexOf("function resultCenter(");
const resultEnd = trainerJs.indexOf("\nfunction positionActionButton", resultStart);
assert.ok(resultStart >= 0 && resultEnd > resultStart, "result text collision avoidance is present");
const resultContext = vm.createContext({});
vm.runInContext(trainerJs.slice(resultStart, resultEnd), resultContext);
assert.equal(resultContext.resultCenter(400, 40, 200, 48, [], 10.5), 28);
const movedResultY = resultContext.resultCenter(400, 40, 200, 48, [28], 10.5);
assert.ok(movedResultY !== null && Math.abs(movedResultY - 28) >= 40 / 2 + 10.5 / 2 + 8);
assert.equal(resultContext.resultCenter(100, 70, 50, 48, [], 10.5), null, "header is used when the lane has no clear text position");
const previewSource = trainerJs.match(/function feedbackPreviewFor\(g\)\{[^}]+\}/)?.[0];
assert.ok(previewSource, "closest-note and second-choice preview selection is present");
const previewTargets = [{ y: 100 }, { y: 140 }];
const getPreview = vm.runInNewContext(`(${previewSource})`, { cfg: { feedback: true }, targets: previewTargets });
assert.deepEqual(Array.from(getPreview({ rank: 0, dist: 0 })), [previewTargets[0]]);
assert.deepEqual(Array.from(getPreview({ rank: 0, dist: 1 })), [previewTargets[0]]);
assert.deepEqual(Array.from(getPreview({ rank: 1, dist: 1 })), [previewTargets[0]]);
assert.deepEqual(Array.from(getPreview({ rank: 1, dist: 0 })), previewTargets);
const noPreview = vm.runInNewContext(`(${previewSource})`, { cfg: { feedback: false }, targets: previewTargets });
assert.deepEqual(Array.from(noPreview({ rank: 1, dist: 0 })), []);

const gradeStart = trainerJs.indexOf("function grade(){");
const gradeEnd = trainerJs.indexOf("\nfunction timingLabel", gradeStart);
assert.ok(gradeStart >= 0 && gradeEnd > gradeStart, "answer grading logic is present");
const gradeContext = vm.createContext({
  targets: [{ keys: [1, 2], offset: -40 }, { keys: [1, 2, 3], offset: 40 }],
  selected: new Set([1, 2, 3]),
  cfg: { bpm: 150, mean: 0 },
});
vm.runInContext(trainerJs.slice(gradeStart, gradeEnd), gradeContext);
assert.deepEqual(JSON.parse(JSON.stringify(gradeContext.grade())), {
  rank: 1, dist: 0, partial: false, offset: 40, bpm: 150, mean: 0,
});
gradeContext.selected = new Set([1, 2, 3, 4]);
assert.deepEqual(JSON.parse(JSON.stringify(gradeContext.grade())), {
  rank: 1, dist: 1, partial: false, offset: 40, bpm: 150, mean: 0,
});
gradeContext.selected = new Set([1, 3]);
assert.deepEqual(JSON.parse(JSON.stringify(gradeContext.grade())), {
  rank: 0, dist: 1, partial: true, offset: -40, bpm: 150, mean: 0,
});

const difficultyStart = trainerJs.indexOf("function difficulty(s){");
const difficultyEnd = trainerJs.indexOf("\nfunction read", difficultyStart);
assert.ok(difficultyStart >= 0 && difficultyEnd > difficultyStart, "stage difficulty settings are present");
const difficultyContext = vm.createContext({});
vm.runInContext(trainerJs.slice(difficultyStart, difficultyEnd), difficultyContext);
const stageOne = difficultyContext.difficulty(1);
assert.equal(stageOne.bpm, 80);
assert.equal(stageOne.mean, 1);
assert.equal(stageOne.interval, 187.5);
assert.equal(stageOne.minRepeat, 281.25);
const stageTwo = difficultyContext.difficulty(2);
assert.equal(stageTwo.bpm, 90);
assert.equal(stageTwo.mean, 1);
assert.equal(stageTwo.interval, 240000 / (90 * 16));
assert.equal(stageTwo.minRepeat, 250);
const stageThree = difficultyContext.difficulty(3);
assert.equal(stageThree.bpm, 100);
assert.equal(stageThree.mean, 1);
assert.equal(stageThree.interval, 150);
assert.equal(stageThree.minRepeat, 225);
const stageFour = difficultyContext.difficulty(4);
assert.equal(stageFour.bpm, 109);
assert.equal(stageFour.mean, 1.11);
assert.deepEqual(JSON.parse(JSON.stringify(difficultyContext.trainingSettingsForChallenge(8))), {
  bpm: 145, scratch: 1, division: 16, minRepeat: "current8", mean: 1.55,
  fade: 1, empty: 0.1, feedback: 1, rho: 0.35, shift: 0.5,
}, "challenge-specific detailed settings transfer without replacing shared options");
const minRepeatStart = trainerJs.indexOf("function minRepeatFor(value,bpm){");
const minRepeatEnd = trainerJs.indexOf("\nfunction normalizeMean", minRepeatStart);
assert.ok(minRepeatStart >= 0 && minRepeatEnd > minRepeatStart, "minimum repeat spacing settings are present");
const minRepeatContext = vm.createContext({});
vm.runInContext(trainerJs.slice(minRepeatStart, minRepeatEnd), minRepeatContext);
assert.equal(minRepeatContext.minRepeatFor("current8", 150), 200, "transferred repeat spacing uses the current BPM eighth note");
assert.equal(difficultyContext.difficulty(13).mean, 2.1);
assert.equal(difficultyContext.difficulty(25).mean, 3.42);
assert.equal(difficultyContext.difficulty(26).mean, 3.5);
const autoDifficultyStart = trainerJs.indexOf("const autoDifficultySteps=");
const autoDifficultyEnd = trainerJs.indexOf("\nfunction difficulty", autoDifficultyStart);
assert.ok(autoDifficultyStart >= 0 && autoDifficultyEnd > autoDifficultyStart, "adaptive difficulty steps are present");
const autoDifficultyContext = vm.createContext({ clamp: (value, min, max) => Math.max(min, Math.min(max, value)) });
vm.runInContext(trainerJs.slice(autoDifficultyStart, autoDifficultyEnd), autoDifficultyContext);
const desiredStart = trainerJs.indexOf("function singlePressChance(mean){");
const desiredEnd = trainerJs.indexOf("\nfunction pattern", desiredStart);
assert.ok(desiredStart >= 0 && desiredEnd > desiredStart, "shared note-count generation is present");
let desiredRandoms = [0.049];
const desiredContext = vm.createContext({ cfg: { mean: 4 }, Math: { random: () => desiredRandoms.shift(), floor: Math.floor, max: Math.max, min: Math.min } });
vm.runInContext(trainerJs.slice(desiredStart, desiredEnd), desiredContext);
for (const mean of [1.5, 1.99, 2, 2.05, 2.5, 3, 3.5, 4]) assert.ok(desiredContext.singlePressChance(mean) >= 0.05, `mean ${mean} retains at least a 5% single-press chance`);
for (const mean of [1.05, 1.1, 1.5, 1.99, 2, 2.05, 2.5, 3, 3.5, 4]) {
  const singleChance = desiredContext.singlePressChance(mean);
  const doubleChance = Math.min(0.1, 1 - singleChance);
  const remainingChance = 1 - singleChance - doubleChance;
  const remainingMean = remainingChance > 0 ? (mean - singleChance - 2 * doubleChance) / remainingChance : 0;
  assert.ok(Math.abs(singleChance + 2 * doubleChance + remainingChance * remainingMean - mean) < 1e-9, `mean ${mean} remains the expected press count`);
  if (mean >= 1.1) assert.ok(doubleChance >= 0.1 - 1e-9, `mean ${mean} retains at least a 10% two-press chance`);
}
assert.equal(desiredContext.desired(), 1, "the guaranteed single-press probability is available at the maximum mean");
desiredRandoms = [0.051];
assert.equal(desiredContext.desired(), 2, "the guaranteed two-press probability is available at the maximum mean");
desiredRandoms = [0.151, 0.1];
assert.equal(desiredContext.desired(), 5, "remaining outcomes are adjusted around the requested mean");
desiredContext.cfg.mean = 1.05;
desiredRandoms = [0.951];
assert.equal(desiredContext.desired(), 2, "two-press chance can fall below 10% when the mean is too close to one");
assert.equal(autoDifficultyContext.normalizeMean(2.345), 2.35);
assert.equal(autoDifficultyContext.normalizeMean(1.005), 1.01);
assert.equal(autoDifficultyContext.normalizeMean(4.876), 4);
assert.equal(autoDifficultyContext.normalizeMean(0.99), 1);
assert.equal(autoDifficultyContext.minRepeatFor("current8", 80), 375);
assert.equal(autoDifficultyContext.minRepeatFor("current16", 80), 187.5);
assert.equal(autoDifficultyContext.minRepeatFor("125", 80), 125, "fixed millisecond settings remain supported");
assert.equal(autoDifficultyContext.fadeAlpha(1500, 2000, 0), 1, "no eye-line fade keeps the line visible before its guide point");
assert.equal(autoDifficultyContext.fadeAlpha(2000, 2000, 0), 1, "no eye-line fade keeps the line visible at its guide point");
assert.equal(autoDifficultyContext.fadeAlpha(5000, 2000, 0), 1, "no eye-line fade keeps the line visible for the entire session");
assert.equal(autoDifficultyContext.fadeAlpha(2500, 2000, 1000), 0.5, "timed fades retain their gradual opacity");
assert.equal(Math.ceil(stageOne.minRepeat / stageOne.interval) * stageOne.interval, autoDifficultyContext.minRepeatFor("current8", stageOne.bpm), "Challenge's effective minimum gap matches the current-BPM eighth-note option");
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("bpm", 150, 2, { rank: 0, dist: 0, partial: false }))), { bpm: 160, mean: 2 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("bpm", 150, 2, { rank: 0, dist: 2, partial: false }))), { bpm: 140, mean: 2 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("presses", 150, 2, { rank: 0, dist: 0, partial: false }))), { bpm: 150, mean: 2.1 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("balanced", 150, 2, { rank: 0, dist: 0, partial: false }))), { bpm: 155, mean: 2.05 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("balanced", 150, 2, { rank: 0, dist: 1, partial: true }))), { bpm: 150, mean: 2 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("balanced", 150, 2, { rank: 1, dist: 0, partial: false }))), { bpm: 150, mean: 2 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("balanced", 150, 2, { rank: 0, dist: 2, partial: false }))), { bpm: 145, mean: 1.95 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("none", 150, 2, { rank: 0, dist: 0, partial: false }))), { bpm: 150, mean: 2 });
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("bpm", 400, 2, { rank: 0, dist: 0, partial: false }))), { bpm: 400, mean: 2 }, "BPM remains within the configured maximum");
assert.deepEqual(JSON.parse(JSON.stringify(autoDifficultyContext.advanceTrainingDifficulty("presses", 150, 4, { rank: 0, dist: 0, partial: false }))), { bpm: 150, mean: 4 }, "simultaneous-note count remains within the configured maximum");
const readFields = {
  green: { value: "3" }, laneArea: { value: "3" }, field: { height: 403 }, ahead: { value: "180", min: "0", max: "1000" }, answerType: { value: "keys" },
  bpm: { value: "150" }, mean: { value: "2" }, division: { value: "16" }, minRepeat: { value: "current8" }, side: { value: "1" },
  scratch: { value: "1" }, fade: { value: "1" }, empty: { value: "0.1" },
  judge: { value: "blink" }, autoDifficulty: { value: "none" }, feedback: { value: "1" }, rho: { value: "0.35" }, shift: { value: "0.5" },
};
const readStart = trainerJs.indexOf("function read(){");
const readEnd = trainerJs.indexOf("\nconst bestKey", readStart);
assert.ok(readStart >= 0 && readEnd > readStart, "trainer input normalization is present");
const readContext = vm.createContext({
  mode: "normal", L: 407, H: 410, stage: () => 1, difficulty: () => ({ bpm: 150, mean: 2, interval: 100, minRepeat: 125 }), binary: () => readFields.answerType.value === "binary",
  num: id => Number(readFields[id].value), $: id => readFields[id], clamp: (value, min, max) => Math.max(min, Math.min(max, value)),
  minRepeatFor: (value, bpm) => value === "current8" ? 30000 / bpm : value === "current16" ? 15000 / bpm : Number(value), normalizeMean: autoDifficultyContext.normalizeMean,
});
vm.runInContext(trainerJs.slice(readStart, readEnd), readContext);
assert.equal(readContext.read().green, 150, "green number below minimum is clamped");
assert.equal(readFields.green.value, 150, "clamped green number is reflected in the input");
assert.equal(readContext.read().laneArea, 150, "lane display area below minimum is clamped");
assert.equal(readFields.laneArea.value, 150, "clamped lane display area is reflected in the input");
assert.equal(readContext.read().bpm, 150, "the detailed-option BPM is used directly as the training baseline");
assert.equal(readContext.read().mean, 2, "the detailed-option simultaneous-note count is used directly as the training baseline");
readFields.answerType.value = "binary";
readFields.ahead.value = "0";
assert.equal(readContext.read().ahead, 30, "binary mode clamps the eye position to its 30-unit minimum");
assert.equal(readFields.ahead.min, 30, "binary mode exposes the eye-position minimum in the input");
readFields.answerType.value = "keys";
readFields.ahead.value = "0";
assert.equal(readContext.read().ahead, 0, "placement mode restores the eye-position minimum to zero");
assert.equal(readFields.ahead.min, 0, "placement mode restores the input minimum to zero");
readFields.mean.value = "2.345";
assert.equal(readContext.read().mean, 2.35, "the third decimal place is rounded during settings normalization");
assert.equal(readFields.mean.value, "2.35");
readFields.mean.value = "2";
assert.equal(readContext.read().guide, 2000, "the initial guide visibility uses the fixed Challenge value");
assert.equal(readContext.read().minimum, 2000, "minimum visible duration uses the fixed Challenge value");
assert.equal(readContext.read().minRepeat, 200, "current-BPM eighth-note spacing uses the effective BPM");
readFields.minRepeat.value = "125";
assert.equal(readContext.read().minRepeat, 125, "fixed interval options remain unchanged");
const stageThirtyOne = difficultyContext.difficulty(31);
assert.equal(stageThirtyOne.bpm, 352);
assert.equal(stageThirtyOne.interval, 240000 / (352 * 16));
assert.equal(stageThirtyOne.minRepeat, 240000 / (352 * 16) * 1.5);
assert.equal(difficultyContext.difficulty(32).bpm, 361);
assert.equal(difficultyContext.difficulty(33).bpm, 370);
assert.equal(difficultyContext.difficulty(37).bpm, 400);
assert.equal(difficultyContext.difficulty(37).minRepeat, 56.25);
assert.equal(difficultyContext.difficulty(38).bpm, 400);

const densityStart = trainerJs.indexOf("function currentNoteDensity(){");
const densityEnd = trainerJs.indexOf("\nfunction timingLabel", densityStart);
assert.ok(densityStart >= 0 && densityEnd > densityStart, "measured note-density logic is present");
const densityContext = vm.createContext({ generated: 10, noteCount: 25, cfg: { interval: 125 } });
const trainingDensityElement = { textContent: "" };
densityContext.$ = () => trainingDensityElement;
vm.runInContext(trainerJs.slice(densityStart, densityEnd), densityContext);
assert.equal(densityContext.currentNoteDensity(), 20);
 densityContext.updateTrainingDensity();
assert.equal(trainingDensityElement.textContent, "20.0ノーツ/秒");
assert.equal(vm.runInContext("densityReferenceCharts.length", densityContext), 37);
assert.equal(densityContext.densityReferenceFor(10.49), null, "density references below the 11 band are omitted");
assert.equal(densityContext.densityReferenceFor(10.5).range, "10.5-11.5");
const density11 = densityContext.densityReferenceFor(11);
assert.equal(density11.range, "10.5-11.5");
assert.deepEqual(Array.from(density11.charts, chart => chart.id), [3823]);
assert.equal(densityContext.densityReferenceFor(27).charts.length, 2, "both charts at density 27 are included");
const density44 = densityContext.densityReferenceFor(43.5);
assert.equal(density44.range, "43.5-45.0");
assert.deepEqual(Array.from(density44.charts, chart => chart.id), [5745]);
assert.deepEqual(Array.from(densityContext.densityReferenceFor(44.99).charts, chart => chart.id), [5745]);
const density46 = densityContext.densityReferenceFor(45);
assert.equal(density46.range, "45.0-46.5");
assert.deepEqual(Array.from(density46.charts, chart => chart.id), [768]);
assert.deepEqual(Array.from(densityContext.densityReferenceFor(46.49).charts, chart => chart.id), [768]);
assert.equal(densityContext.densityReferenceFor(46.5).message, "IIDXのどの1秒よりも高密度");
assert.equal(densityContext.densityReferenceFor(60).message, "IIDXのどの1秒よりも高密度");
assert.equal(densityContext.densityReferenceShareLine(density11, 11.1), "（11.1ノーツ/秒 相当、☆8 Snow Goose [H]の最高密度くらい）");
assert.equal(densityContext.densityReferenceShareLine(densityContext.densityReferenceFor(46.5), 111.1), "（111.1ノーツ/秒 相当、IIDXのどの1秒よりも高密度）");
assert.equal(densityContext.challengeShareText("STAGE 28", 37.8, densityContext.densityReferenceFor(37.8), { green: 300, laneArea: 400, ahead: 180, side: 1, judge: "blink" }, true), [
  "IIDX風 譜面認識トレーナー", "CHALLENGE（配置回答）", "最終完全正解：STAGE 28（37.8ノーツ/秒 相当、☆12 嘆きの樹 [A]の最高密度くらい）", "",
  "緑数字：300", "レーン表示領域：400", "目線位置：180", "1P / 判定文字あり", "", "▼あなたも挑戦！",
  "https://cpi-next.com/recognition-trainer.html",
].join("\n"));
assert.match(densityContext.challengeShareText("なし", 0, null, { binary: true, green: 300, laneArea: 400, ahead: 180, side: 1, judge: "blink" }, false), /CHALLENGE（○×判定）/);
assert.match(densityContext.challengeShareText("STAGE 28", 37.8, densityContext.densityReferenceFor(37.8), { green: 300, laneArea: 400, ahead: 180, side: 2, judge: "off" }, true), /2P \/ 判定文字なし/);
const xWeightedLength = text => Array.from(text.replace("https://cpi-next.com/recognition-trainer.html", "x".repeat(23)))
  .reduce((length, character) => length + (character.codePointAt(0) <= 0x10ff ? 1 : 2), 0);
const shareDensityBands = vm.runInContext("densityReferenceCharts.map(chart => chart.density)", densityContext);
const maxShareWeight = [...new Set([...shareDensityBands, 46.5, 999.9])]
  .map(density => xWeightedLength(densityContext.challengeShareText(
    "STAGE 999", density, densityContext.densityReferenceFor(density),
    { green: 1000, laneArea: 800, ahead: 1000, side: 2, judge: "steady" }, true,
  )))
  .reduce((max, length) => Math.max(max, length), 0);
assert.ok(maxShareWeight <= 280, `share text remains within the X limit (${maxShareWeight}/280)`);

const patternStart = trainerJs.indexOf("function pattern(t){");
const patternEnd = trainerJs.indexOf("\nfunction draw", patternStart);
assert.ok(patternStart >= 0 && patternEnd > patternStart, "pattern generation logic is present");
function makePatternContext(scratch, desiredCount, scratchLast = -Infinity, minRepeat = 125, key7Last = -Infinity, randomValues = [0]) {
  const history = [];
  const context = vm.createContext({
    cfg: { empty: 0, scratch, minRepeat, rho: 0, shift: 0 },
    Math: { random: () => randomValues.length > 1 ? randomValues.shift() : randomValues[0] ?? 0, max: Math.max },
    history,
    lastNote: [-Infinity, -Infinity, -Infinity, -Infinity, -Infinity, -Infinity, -Infinity, -Infinity],
    MIN: 125,
    desired: () => desiredCount,
    shuffle: values => values.reverse(),
    remember: values => { history.push(values.slice()); return values; },
    generated: 0,
    emptyCount: 0,
    opportunities: 0,
    direction: 1,
    reuseCount: 0,
    noteCount: 0,
    nonempty: 0,
  });
  context.lastNote[0] = scratchLast;
  context.lastNote[7] = key7Last;
  vm.runInContext(trainerJs.slice(patternStart, patternEnd), context);
  return context;
}
const scratchOnlyContext = makePatternContext(true, 1);
assert.deepEqual(Array.from(scratchOnlyContext.pattern(500)), [0], "scratch can be the only note in a pattern");
const scratchIncludedPattern = Array.from(makePatternContext(true, 2).pattern(500));
assert.equal(scratchIncludedPattern.length, 2, "scratch is included in the requested simultaneous-note count");
assert.ok(scratchIncludedPattern.includes(0));
const scratchReducedPattern = Array.from(makePatternContext(true, 1, -Infinity, 0, -Infinity, [0, .99]).pattern(500));
assert.equal(scratchReducedPattern.length, 1);
assert.ok(!scratchReducedPattern.includes(0), "one third of baseline scratch selections are replaced");
const scratchOffPattern = Array.from(makePatternContext(false, 2).pattern(500));
assert.equal(scratchOffPattern.length, 2);
assert.ok(!scratchOffPattern.includes(0));
const scratchCooldownPattern = Array.from(makePatternContext(true, 1, 400).pattern(500));
assert.ok(scratchCooldownPattern.includes(0), "scratch can repeat after half the configured minimum interval");
assert.ok(Array.from(makePatternContext(true, 1, 70, 160).pattern(150)).includes(0), "scratch can repeat at 80ms when the configured interval is 160ms");
assert.ok(!Array.from(makePatternContext(true, 1, 71, 160).pattern(150)).includes(0), "scratch remains blocked below half the configured interval");
assert.deepEqual(Array.from(makePatternContext(false, 1, -Infinity, 125, 400).pattern(500)), [6], "the configured 125ms interval blocks a note at 100ms");
assert.deepEqual(Array.from(makePatternContext(false, 1, -Infinity, 50, 400).pattern(500)), [7], "a shorter configured interval makes that note available");

const stored = new Map();
stored.set("cpi-next-recognition-trainer:v1", JSON.stringify({
  mode: "normal",
  settings: { side: "2", bpm: "210", green: "450", ahead: "300", scratch: "0", fade: "2", minimum: "3", minRepeat: "125", mean: "4.75" },
  bests: { savedChallenge: 4, longChallenge: 12, invalid: 1.5, unsafe: 9007199254740992 },
}));
const fields = {
  side: { tagName: "SELECT", value: "1", options: [{ value: "1" }, { value: "2" }] },
  bpm: { tagName: "INPUT", value: "150", min: "60", max: "400" },
  green: { tagName: "INPUT", value: "300", min: "150", max: "1000" },
  ahead: { tagName: "INPUT", value: "180", min: "0", max: "1000" },
  scratch: { tagName: "SELECT", value: "0", options: [{ value: "0" }, { value: "1" }] },
  fade: { tagName: "SELECT", value: "2", options: [{ value: "0" }, { value: "0.5" }, { value: "1" }, { value: "2" }] },
  minRepeat: { tagName: "SELECT", value: "current8", options: [{ value: "current8" }, { value: "current16" }, { value: "125" }] },
  mean: { tagName: "INPUT", value: "2", min: "1", max: "4", step: "any" },
};
const ids = ["side", "bpm", "green", "ahead", "scratch", "fade", "minRepeat", "mean"];
const context = vm.createContext({
  ids,
  bests: {},
  mode: "normal",
  life: 5,
  maxLives: () => 5,
  normalizeMean: autoDifficultyContext.normalizeMean,
  $: id => fields[id],
  window: { localStorage: {
    getItem: key => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  } },
});
const storageStart = trainerJs.indexOf("const recognitionTrainerStorageKey");
const storageEnd = trainerJs.indexOf("function stats(){", storageStart);
assert.ok(storageStart >= 0 && storageEnd > storageStart, "Trainer storage functions are present");
vm.runInContext(trainerJs.slice(storageStart, storageEnd), context);
assert.equal(fields.side.value, "2");
assert.equal(fields.bpm.value, "210");
assert.equal(fields.green.value, "450");
assert.equal(fields.ahead.value, "180", "legacy ms target is converted to green-number units");
assert.equal(fields.scratch.value, "1", "previous default scratch-off setting is migrated to on");
assert.equal(fields.fade.value, "1", "previous default fade duration is migrated to one second");
assert.equal(fields.minRepeat.value, "current8", "legacy default 125ms is migrated to current-BPM eighth-note spacing");
assert.equal(fields.mean.value, "4", "saved simultaneous-note values are clamped to the new maximum");
assert.deepEqual(JSON.parse(JSON.stringify(context.bests)), { savedChallenge: 4, longChallenge: 12 });
assert.equal(context.mode, "challenge");

fields.bpm.value = "230";
vm.runInContext("saveTrainerState()", context);
const roundTrip = JSON.parse(stored.get("cpi-next-recognition-trainer:v1"));
assert.equal(roundTrip.settings.bpm, "230");
assert.equal(roundTrip.settings.side, "2");
assert.equal(roundTrip.settings.ahead, "180");
assert.equal(roundTrip.settings.minRepeat, "current8");
assert.equal(roundTrip.settings.mean, "4");
assert.equal(roundTrip.settingsVersion, 7);
assert.equal(roundTrip.bests.savedChallenge, 4);
assert.equal(roundTrip.bests.longChallenge, 12);
assert.equal(roundTrip.mode, "challenge");

stored.set("cpi-next-recognition-trainer:v1", JSON.stringify({ mode: "normal", settingsVersion: 6 }));
vm.runInContext("restoreTrainerState()", context);
assert.equal(context.mode, "normal", "a mode choice made after the challenge-default update remains remembered");

console.log("PASS: standalone trainer shell, scoped styles, and browser-persisted settings/bests.");
