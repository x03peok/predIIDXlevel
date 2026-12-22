"use strict";

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const storage = new Map();
const queuedFrames = [];
const bodyClasses = new Set();
const documentState = {
  activeElement: null,
  body: { classList: { add: name => bodyClasses.add(name), remove: name => bodyClasses.delete(name) } },
  createElement: () => ({}),
  addEventListener() {},
};
const windowState = {
  addEventListener() {}, dispatchEvent() {},
  localStorage: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  requestAnimationFrame(callback) { queuedFrames.push(callback); },
  scrollTo(x, y) { this.scrollX = x; this.scrollY = y; },
  scrollX: 0, scrollY: 500, queuedFrames,
};
const targetCss = fs.readFileSync(path.join(__dirname, "..", "target.css"), "utf8");
const targetHtml = fs.readFileSync(path.join(__dirname, "..", "target.html"), "utf8");
assert.match(targetCss, /\.target-recommendation-card__metrics\s*\{[^}]*display:\s*grid;[^}]*grid-template-columns:\s*minmax\(0,\s*max-content\)\s+minmax\(0,\s*1fr\)/s);
assert.match(targetCss, /\.target-recommendation-card__feature \.feature-chips\s*\{[^}]*flex-wrap:\s*wrap/s);
assert.match(targetCss, /\.target-recommendation-reason\s*\{[^}]*white-space:\s*nowrap/s);
assert.match(targetCss, /\.target-auto-presets__chips\s*\{[^}]*flex-wrap:\s*wrap/s);
assert.match(targetCss, /\.target-auto-preset\s*\{[^}]*border-radius:\s*999px/s);
assert.match(targetCss, /\.target-auto-presets__heading\s*\{[^}]*color:\s*var\(--ink\)/s);
assert.match(targetCss, /\.target-auto-preset-info-button\s*\{[^}]*border:\s*0;[^}]*background:\s*transparent/s);
assert.match(targetCss, /\.target-preset-help-panel\s*\{[^}]*max-height:/s);
assert.doesNotMatch(targetCss, /@container\s*\(max-width:\s*280px\)[\s\S]*?target-recommendation-card__stage/);
const presetIds = [...targetHtml.matchAll(/data-recommendation-preset="([^"]+)"/g)].map((match) => match[1]);
assert.deepEqual(presetIds, ["warmup", "new-easy", "appropriate", "weakness"]);
assert.doesNotMatch(targetHtml, /target-auto-preset-info"/);
assert.match(targetHtml, /id="targetRecommendationPresetInfoButton"[^>]*aria-haspopup="dialog"/);
assert.ok(targetHtml.indexOf('id="targetRecommendationPresets"') < targetHtml.indexOf('id="targetAutoSettingsButton"'));
assert.doesNotMatch(targetHtml, /レベル・現在Status・Feature強度・表示件数は維持します/);
assert.match(targetHtml, /プリセットは両方に反映されます/);
assert.match(targetHtml, /id="targetPresetInfoOverlay"[^>]*hidden/);
assert.match(targetHtml, /role="dialog" aria-modal="true" aria-labelledby="targetPresetInfoTitle"/);
assert.match(targetHtml, /現在選択中の目標ランプを維持します/);
assert.match(targetHtml, /設定はAC／INFINITASごとに別々に保存されます/);
assert.match(targetHtml, /「やや狙い目」以上/);
assert.match(targetHtml, /「適正」以上/);
assert.doesNotMatch(targetHtml, /成功率\d+%/);
const context = vm.createContext({
  assert, Event, window: windowState, bodyClasses,
  document: documentState,
});
for (const file of ["target-analysis.js", "target.js", "daily-target.js"]) {
  vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context, { filename: file });
}
vm.runInContext(`
  const presetBase = targetGetDefaultRecommendationSettings();
  presetBase.count = 6;
  presetBase.levels = [9, 11];
  presetBase.statuses = ['failed'];
  presetBase.targetGoals = ['clear', 'hard'];
  presetBase.featureFilters['連皿'] = { min: 2, max: 3 };
  const newEasyPreset = targetApplyRecommendationPresetToSettings(presetBase, 'new-easy');
  assert.equal(newEasyPreset.count, 6, 'Preset keeps the selected display count');
  assert.equal(JSON.stringify(newEasyPreset.levels), '[9,11]', 'Preset keeps selected levels');
  assert.equal(JSON.stringify(newEasyPreset.statuses), '["failed"]', 'Preset keeps current-status filters');
  assert.equal(JSON.stringify(newEasyPreset.featureFilters['連皿']), '{"min":2,"max":3}', 'Preset keeps Feature strength filters');
  assert.equal(JSON.stringify(newEasyPreset.targetGoals), '["easy"]', 'New EASY preset targets EASY only');
  assert.equal(targetGetActiveRecommendationPresetId(newEasyPreset), 'new-easy');
  const warmupPreset = targetApplyRecommendationPresetToSettings(presetBase, 'warmup');
  assert.equal(JSON.stringify(warmupPreset.targetGoals), '["hard"]', 'Warm-up preset targets HARD only');
  assert.equal(JSON.stringify(warmupPreset.difficultyReasons), '["opportunity","slight-opportunity"]');
  assert.equal(JSON.stringify(warmupPreset.featureReasons), JSON.stringify(targetRecommendationFeatureReasonValues));
  const appropriatePreset = targetApplyRecommendationPresetToSettings(presetBase, 'appropriate');
  assert.equal(JSON.stringify(appropriatePreset.targetGoals), '["clear","hard"]', 'Appropriate preset keeps target lamps');
  assert.equal(JSON.stringify(appropriatePreset.difficultyReasons), '["appropriate"]');
  const weaknessPreset = targetApplyRecommendationPresetToSettings(presetBase, 'weakness');
  assert.equal(JSON.stringify(weaknessPreset.targetGoals), '["clear","hard"]', 'Weakness preset keeps target lamps');
  assert.equal(JSON.stringify(weaknessPreset.featureReasons), '["slight-unfavorable","unfavorable"]');
  assert.equal(targetApplyRecommendationPresetToSettings(presetBase, 'unknown'), null);

  const infoAttributes = {};
  const infoTrigger = {
    setAttribute: (name, value) => { infoAttributes[name] = value; },
    focus: () => { document.activeElement = infoTrigger; },
  };
  const infoClose = { focus: () => { document.activeElement = infoClose; } };
  targetElements.presetInfoButton = infoTrigger;
  targetElements.presetInfoCloseButton = infoClose;
  targetElements.presetInfoOverlay = { hidden: true };
  document.activeElement = infoTrigger;
  targetOpenRecommendationPresetInfo();
  assert.equal(targetElements.presetInfoOverlay.hidden, false);
  assert.equal(infoAttributes['aria-expanded'], 'true');
  assert.equal(bodyClasses.has('target-settings-modal-open'), true);
  assert.equal(document.activeElement, infoClose);
  targetCloseRecommendationPresetInfo();
  assert.equal(targetElements.presetInfoOverlay.hidden, true);
  assert.equal(infoAttributes['aria-expanded'], 'false');
  assert.equal(bodyClasses.has('target-settings-modal-open'), false);
  assert.equal(document.activeElement, infoTrigger);

  const row = { chart_id: '1', title: 'Synthetic', original_level: 11, difficulty: 'ANOTHER',
    features: '', __search: 'synthetic', easy_pred_skill: 10, calibrated_pred_skill: 10.5, hard_pred_skill: 12 };
  const dailyRow = { chartId: '1', title: 'Synthetic', level: 11, difficulty: 'A', search: 'synthetic',
    easyPred: 10, pred: 10.5, hardPred: 12 };
  const longTitle = 'LongTitleWithoutSpaces'.repeat(8) + ' <Final>';
  const features = ['同時押し++', 'チャージノート+', '単鍵ラッシュ', '連皿', '皿複合', 'ラスト難'];
  const recommendation = {
    goal: 'clear', adjustedPred: 11.4, appropriateDifference: -0.3, correctionDifference: 0.9,
    probabilityReason: 'slight-opportunity', featureReason: 'slight-unfavorable',
  };
  const cardRow = { ...row, title: longTitle, features: features.join('、') };
  targetState.recommendationPredDifferencesVisible = true;
  const card = targetRenderRecommendationCard(cardRow, recommendation);
  const cardSections = ['headline', 'metrics', 'stage', 'status-flow']
    .map(name => card.indexOf('class="target-recommendation-card__' + name + '"'));
  assert.ok(cardSections.every((index, i) => index >= 0 && (!i || index > cardSections[i - 1])));
  assert.ok(card.includes(targetEscapeHtml(longTitle)), 'The full linked title is retained');
  assert.ok(features.every(feature => card.includes('>' + feature + '</span>')));
  for (const emptyFeatures of ['', '特徴なし']) {
    const cardWithoutFeatures = targetRenderRecommendationCard({ ...row, features: emptyFeatures }, recommendation);
    assert.doesNotMatch(cardWithoutFeatures, /target-recommendation-card__feature|feature-chip/);
  }
  assert.ok(card.includes('target-recommendation-card__pred-differences'));
  assert.match(card, /status-block--goal"><span class="target-recommendation-card__status-arrow"/);
  assert.match(card, /<select class="target-status-select"[^>]*data-chart-id="1"/);

  let recommendationCardTop = 120;
  const recommendationCard = {
    dataset: { chartId: '1' },
    getBoundingClientRect: () => ({ top: recommendationCardTop }),
  };
  targetElements.autoCards = { querySelectorAll: () => [recommendationCard] };
  const scrollAnchor = targetCaptureRecommendationCardScrollAnchor({
    closest: selector => selector === '.target-recommendation-card' ? recommendationCard : null,
  });
  assert.equal(scrollAnchor.chartId, '1');
  assert.equal(scrollAnchor.top, 120);
  targetRestoreRecommendationCardScrollAnchor(scrollAnchor);
  assert.equal(window.queuedFrames.length, 1);
  window.queuedFrames.shift()();
  recommendationCardTop = 80;
  window.queuedFrames.shift()();
  assert.equal(window.scrollY, 460, 'Keep the changed recommendation card at the same viewport position after rerender');

  targetState.recommendationPredDifferencesVisible = false;
  assert.ok(!targetRenderRecommendationCard(cardRow, recommendation).includes('pred-differences'));
  targetState.rows = [row];
  targetState.rowsByChartId = new Map([['1', row]]);
  targetState.records = new Map([['1', { status: 'clear' }]]);
  targetState.statusFilter = new Set(['clear']);
  targetState.levelFilter = new Set([11]);
  targetState.difficultyFilter = new Set(['ANOTHER']);
  dailyState.rows = [dailyRow];
  dailyState.rowsById = new Map([['1', dailyRow]]);
  dailyState.records = new Map(targetState.records);
  dailyState.statusFilter = new Set(['clear']);
  dailyState.levelFilter = new Set([11]);
  dailyState.difficultyFilter = new Set(['A']);

  targetState.predMinFilter = dailyState.predMinFilter = 12;
  targetState.predMaxFilter = dailyState.predMaxFilter = 13;
  assert.equal(targetMatchesFilters(row), true);
  assert.equal(dailyGetFilteredRows().length, 1);
  targetState.predMinFilter = dailyState.predMinFilter = 10;
  targetState.predMaxFilter = dailyState.predMaxFilter = 11;
  assert.equal(targetMatchesFilters(row), false, 'Filter must not use NORMAL Pred for a HARD goal');
  assert.equal(dailyGetFilteredRows().length, 0);
  targetState.predMinFilter = dailyState.predMinFilter = 0;
  targetState.predMaxFilter = dailyState.predMaxFilter = 999;
  targetState.adjustedPredMinFilter = dailyState.adjustedPredMinFilter = 12;
  targetState.adjustedPredMaxFilter = dailyState.adjustedPredMaxFilter = 13;
  assert.equal(targetMatchesFilters(row), true);
  assert.equal(dailyGetFilteredRows().length, 1);

  targetUpdateAdvancedSummary = dailyUpdateAdvancedSummary = () => {};
  for (const name of ['predMinInput', 'predMaxInput', 'adjustedPredMinInput', 'adjustedPredMaxInput']) targetElements[name] = {};
  dailyElements.adjustedPredMinInput = {}; dailyElements.adjustedPredMaxInput = {};
  targetSetPredBounds(); targetSetAdjustedPredBounds(); dailySetAdjustedPredBounds();
  assert.equal(targetState.predDataMax, 12);
  assert.equal(targetState.adjustedPredDataMax, 12);
  assert.equal(dailyState.adjustedPredDataMax, 12);
  assert.equal(targetState.predDataMin, 10);

  dailyState.ready = true;
  dailyState.records.set('1', { status: 'failed' });
  dailyState.manualMemoIds = new Set(['1']);
  dailyState.manualGoalById.set('1', 'hard');
  dailyRenderCandidateTable = () => {};
  dailyShowError = () => {};
  dailyAutoFillFromManualMemos();
  assert.equal(dailyState.selected.get('1'), 'hard', 'Keep the manually chosen goal');
  const removalButton = { dataset: { dailySelectedChartId: '1' } };
  dailyHandleSelectedSongRemove({ target: { closest: selector => selector === '[data-daily-selected-chart-id]' ? removalButton : null } });
  assert.equal(dailyState.selected.has('1'), false, 'The selected-song remove button removes the chart');

  let rendered = 0;
  targetRenderRecommendationSettings = () => { rendered += 1; };
  targetElements.autoSettingsOverlay = { hidden: true };
  const saved = { ...targetGetDefaultRecommendationSettings(), count: 3, targetGoals: ['hard'] };
  window.localStorage.setItem(targetRecommendationSettingsKey, JSON.stringify(saved));
  assert.equal(targetSyncRecommendationSettings(), true);
  assert.equal(targetState.recommendationSettings.count, 3);
  assert.equal(targetState.recommendationSettings.targetGoals.join(','), 'hard');
  assert.equal(targetRecommendationDraft.count, 3);
  assert.equal(targetSyncRecommendationSettings(), false);
  assert.equal(rendered, 1);
  targetElements.autoSettingsOverlay.hidden = false;
  targetRecommendationDraft.count = 7;
  window.localStorage.setItem(targetRecommendationSettingsKey, JSON.stringify({ ...saved, count: 4 }));
  assert.equal(targetSyncRecommendationSettings(), true);
  assert.equal(targetState.recommendationSettings.count, 4);
  assert.equal(targetRecommendationDraft.count, 7, 'Do not discard an unsaved settings draft');

  const featureFilters = targetGetDefaultRecommendationFeatureFilters();
  assert.equal(targetReadRecommendationPredDifferencesVisible(), false, 'Pred detail is off when there is no saved preference');
  window.localStorage.setItem(targetRecommendationPredDifferencesVisibleKey, '1');
  assert.equal(targetReadRecommendationPredDifferencesVisible(), true, 'Keep an explicitly saved on preference');
  window.localStorage.setItem(targetRecommendationPredDifferencesVisibleKey, '0');
  featureFilters['物量'] = { min: 2, max: 2 };
  assert.equal(targetRecommendationFeatureMatches({ ...row, features: '物量+' }, featureFilters), true);
  assert.equal(targetRecommendationFeatureMatches({ ...row, features: '物量' }, featureFilters), false);
  assert.equal(targetRecommendationFeatureMatches({ ...row, features: '' }, featureFilters), false);
  const featurelessOnly = targetGetDefaultRecommendationFeatureFilters();
  featurelessOnly[targetFeatureNone] = { include: true, exclude: false };
  assert.equal(targetRecommendationFeatureMatches({ ...row, features: '' }, featurelessOnly), true);
  assert.equal(targetRecommendationFeatureMatches({ ...row, features: '物量' }, featurelessOnly), false);
  const migratedFeatureFilters = targetNormalizeRecommendationFeatureFilters({
    '物量': { include: true, exclude: false },
    '連皿': { include: false, exclude: true },
    '同時押し': { include: false, exclude: false },
  });
  assert.equal(migratedFeatureFilters['物量'].min, 1);
  assert.equal(migratedFeatureFilters['物量'].max, 3);
  assert.equal(migratedFeatureFilters['連皿'].min, 0);
  assert.equal(migratedFeatureFilters['連皿'].max, 0);
  assert.equal(migratedFeatureFilters['同時押し'].min, 0);
  assert.equal(migratedFeatureFilters['同時押し'].max, 3);

  let queuedSettingsSave = null;
  let nextTimerId = 0;
  window.setTimeout = callback => { queuedSettingsSave = callback; return ++nextTimerId; };
  window.clearTimeout = () => {};
  targetRender = () => {};
  targetUpdateRecommendationInputs = () => {};
  targetSetRecommendationSettingsMessage = () => {};
  targetElements.recommendationCount = { value: '4' };
  targetRecommendationPredDifferencesVisibleDraft = true;
  targetResetRecommendationSettings();
  assert.equal(targetState.recommendationPredDifferencesVisible, false, 'Reset keeps Pred detail off');
  targetState.autoRecommendationsInitialized = true;
  targetRecommendationDraft = targetCloneRecommendationSettings(targetState.recommendationSettings);
  assert.equal(targetState.recommendationPredDifferencesVisible, false, 'Pred detail defaults off');
  targetRecommendationPredDifferencesVisibleDraft = false;
  targetToggleRecommendationPredDifferences();
  queuedSettingsSave();
  assert.equal(targetState.recommendationPredDifferencesVisible, true);
  assert.equal(targetState.autoRecommendationsInitialized, true, 'Display-only changes keep the current recommendation set');
  assert.equal(window.localStorage.getItem(targetRecommendationPredDifferencesVisibleKey), '1');
  targetToggleRecommendationPredDifferences();
  queuedSettingsSave();
  assert.equal(targetState.recommendationPredDifferencesVisible, false);
  assert.equal(window.localStorage.getItem(targetRecommendationPredDifferencesVisibleKey), '0');
  targetElements.recommendationCount.value = '3';
  targetCommitRecommendationCount();
  queuedSettingsSave();
  assert.equal(targetState.recommendationSettings.count, 3, 'Recommendation settings autosave after input changes');
  assert.equal(targetState.autoRecommendationsInitialized, false, 'Candidate-affecting settings invalidate the saved set');

  const model = { intercept: 0, slope: -1, center: 11, scale: 1 };
  assert.equal(window.cpiPrediction.probability(model, null), null);
  assert.equal(window.cpiPrediction.probability({ ...model, scale: 0 }, 11), null);
  const probabilityRange = window.cpiPrediction.probabilityRange(model, { min: 8, max: 14 });
  assert.ok(Math.abs(probabilityRange.min - 10.594534891891835) < 1e-12);
  assert.ok(Math.abs(probabilityRange.max - 11.405465108108165) < 1e-12);
  const clampedProbabilityRange = window.cpiPrediction.probabilityRange(model, { min: 11, max: 14 });
  assert.equal(clampedProbabilityRange.min, 11);
  assert.ok(Math.abs(clampedProbabilityRange.max - 11.405465108108165) < 1e-12,
    'Clamp the calculated range to the available Pred bounds');
  assert.equal(window.cpiPrediction.probabilityRange({ ...model, slope: 0 }, { min: 8, max: 14 }), null);
  assert.equal(window.cpiPrediction.adjustPred(null, [], []), null);
  row.hard_pred_skill = null; dailyRow.hardPred = null;
  targetState.model = dailyState.model = model;
  assert.equal(targetGetExpectedClearProbability(row, 'hard'), null);
  assert.equal(dailyGetExpectedClearProbability(dailyRow, 'hard'), null);
`, context);
console.log("PASS: goal-specific filters, recommendation Feature ranges/migration, scroll anchoring, autosave, settings synchronization, manual memo goals, and missing-Pred guards.");
