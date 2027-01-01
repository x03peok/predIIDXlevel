"use strict";
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const assert = require("node:assert/strict");
const { test } = require("node:test");

function createContext(files) {
  const context = vm.createContext({
    assert,
    window: { addEventListener() {} },
    document: {
      addEventListener() {},
      createElement() { return { innerHTML: "", get value() { return this.innerHTML; } }; },
    },
  });
  for (const file of files) vm.runInContext(fs.readFileSync(path.join(__dirname, "..", file), "utf8"), context);
  return context;
}

test("official CSV lookup follows current data without rebuilding the static alias file", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    const fixture = (chartId, title, officialTitle, officialVersion, difficulty = 'ANOTHER') => ({
      chartId, title, officialTitle, officialVersion, difficulty, level: '10',
    });
    const legacy = { plain: { ['OLDALIAS\\0ANOTHER']: ['1'], ['REMOVED\\0ANOTHER']: ['999'] } };
    const rows = [
      fixture('1', 'Display', 'Official Title', 'ZINRAI'),
      fixture('2', 'New Chart', 'New Official', 'ZINRAI'),
      fixture('3', 'Same', 'Same', '10th style'),
      fixture('4', 'Same', 'Same', 'ZINRAI'),
      fixture('5', 'Same', 'Same', 'ZINRAI', 'HYPER'),
    ];
    recordImportIndex = recordBuildImportIndex(rows, legacy);
    assert.deepEqual(recordGetImportChartIds('Official Title', 'ZINRAI', 'ANOTHER'), ['1']);
    assert.deepEqual(recordGetImportChartIds('Old Alias', '', 'ANOTHER'), ['1']);
    assert.deepEqual(recordGetImportChartIds('Ｎｅｗ　Ｏｆｆｉｃｉａｌ', 'ZINRAI', 'ANOTHER'), ['2']);
    assert.deepEqual(recordGetImportChartIds('Same', '10th style', 'ANOTHER'), ['3']);
    assert.deepEqual(recordGetImportChartIds('Same', 'ZINRAI', 'ANOTHER'), ['4']);
    assert.deepEqual(recordGetImportChartIds('Same', 'unknown', 'ANOTHER'), []);
    assert.deepEqual(recordGetImportChartIds('Same', 'unknown', 'HYPER'), []);
    assert.deepEqual(recordGetImportChartIds('Removed', '', 'ANOTHER'), []);
    rows.push(fixture('6', 'Later Chart', 'Later Official', 'NEXT'));
    recordImportIndex = recordBuildImportIndex(rows, legacy);
    assert.deepEqual(recordGetImportChartIds('Later Official', 'NEXT', 'ANOTHER'), ['6']);
    recordImportIndex = recordBuildImportIndex(rows, null);
    assert.deepEqual(recordGetImportChartIds('Official Title', 'ZINRAI', 'ANOTHER'), ['1']);
  `, createContext(["record.js"]));
});

test("every official title resolves and recent charts import across all difficulties", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    recordState.rows = recordLoadRows();
    recordImportIndex = recordBuildImportIndex(recordState.rows);
    for (const row of recordState.rows) {
      assert.deepEqual(recordGetImportChartIds(row.officialTitle, row.officialVersion, row.difficulty), [row.chartId]);
    }
    const newRows = recordState.rows.filter(row => Number(row.chartId) >= 6143);
    const quote = value => '"' + String(value).replaceAll('"', '""') + '"';
    const difficulties = ['NORMAL', 'HYPER', 'ANOTHER', 'LEGGENDARIA'];
    const csv = [['バージョン', 'タイトル', ...difficulties.flatMap(d => [d + ' クリアタイプ', d + ' 難易度'])].join(','),
      ...newRows.map(row => [row.officialVersion, row.officialTitle,
        ...difficulties.flatMap(d => row.difficulty === d ? ['CLEAR', row.level] : ['', '']),
      ].map(quote).join(','))].join('\\n');
    const result = recordParseOfficialCsv(csv);
    assert.equal(result.updates.size, newRows.length);
    assert.equal(result.unmatched, 0);
    assert.equal(result.ambiguous, 0);
  `, createContext(["data.js", "record-import-index.js", "record.js"]));
});

test("separate AC imports distinguish BISTROVER Zenith from RESIDENT ZEИITH CSV aliases", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    assert.notEqual(recordNormalizeImportText('Take Me Higher'), recordNormalizeImportText('take me higher'));
    const rows = recordLoadRows('ac').filter(row => ['4747', '4748', '4750', '4751'].includes(row.chartId));
    assert.equal(rows.find(row => row.chartId === '4750').officialTitleAc, 'ZENITH');
    assert.equal(rows.find(row => row.chartId === '4751').officialTitleAc, 'ZENITH');
    recordState.rowsByChartId = new Map(rows.map(row => [row.chartId, row]));
    recordImportIndex = recordBuildImportIndex(rows, null);
    const hyperCsv = [
      'バージョン,タイトル,HYPER クリアタイプ,HYPER 難易度',
      'BISTROVER,Zenith,HARD,9',
      'RESIDENT,ZENITH,EASY,9',
    ].join('\\n');
    const hyperResult = recordParseOfficialCsv(hyperCsv, 'ac');
    assert.deepEqual([...hyperResult.updates], [['4748', 'hard'], ['4751', 'easy']]);
    assert.equal(hyperResult.unmatched, 0);

    const anotherCsv = [
      'バージョン,タイトル,ANOTHER クリアタイプ,ANOTHER 難易度',
      'BISTROVER,Zenith,CLEAR,11',
      'RESIDENT,ZENITH,EASY,11',
    ].join('\\n');
    const anotherResult = recordParseOfficialCsv(anotherCsv, 'ac');
    assert.deepEqual([...anotherResult.updates], [['4747', 'clear'], ['4750', 'easy']]);
    assert.equal(anotherResult.unmatched, 0);
  `, createContext(["data.js", "record.js"]));
});

test("AC CSV versions do not merge Take Me Higher charts and keep Shooting Star editions distinct", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    const rows = recordLoadRows('ac').filter(row => ['4116', '3735', '3738'].includes(row.chartId));
    recordState.rowsByChartId = new Map(rows.map(row => [row.chartId, row]));
    recordImportIndex = recordBuildImportIndex(rows, null);

    const takeMeHigherCsv = [
      'バージョン,タイトル,ANOTHER クリアタイプ,ANOTHER 難易度',
      'HEROIC VERSE,take me higher,HARD,10',
      'RESORT ANTHEM,Take Me Higher,CLEAR,10',
    ].join('\\n');
    const takeMeHigherResult = recordParseOfficialCsv(takeMeHigherCsv, 'ac');
    assert.deepEqual([...takeMeHigherResult.updates], [['4116', 'hard']]);
    assert.equal(takeMeHigherResult.unmatched, 1);

    const shootingStarCsv = [
      'バージョン,タイトル,ANOTHER クリアタイプ,ANOTHER 難易度',
      '10th style,SHOOTING STAR,CLEAR,9',
      'Sparkle Shower,Shooting Star,HARD,10',
    ].join('\\n');
    const shootingStarResult = recordParseOfficialCsv(shootingStarCsv, 'ac');
    assert.deepEqual([...shootingStarResult.updates], [['3735', 'clear'], ['3738', 'hard']]);
    assert.equal(shootingStarResult.unmatched, 0);
  `, createContext(["data.js", "record-import-index.js", "record.js"]));
});

test("INF bulk changes protect played, unset, overlapping and absent charts", () => {
  vm.runInContext(`
    const packs = [
      {state:"owned", chartIds:["1","2","3"]},
      {state:"unowned", chartIds:["1","4","5","6","7","8"]},
      {state:"", chartIds:["5"]},
    ];
    const catalog = new Set(["1","2","3","4","5","7","8","9","10","11"]);
    const records = new Map([["2",{status:"hard"}],["3",{status:"unowned"}],
      ["4",{status:"easy"}],["5",{status:"clear"}],["6",{status:"hard"}]]);
    records.set("8", {status:"unowned"});
    records.set("10", {status:"unowned"});
    records.set("11", {status:"clear"});
    for (const order of [packs, [...packs].reverse()]) {
      const changes = action => recordPackChanges(order, action, catalog, records).updates;
      assert.equal(changes("unowned").size, 2);
      assert.equal(changes("unowned").get("4"), "unowned");
      assert.equal(changes("unowned").get("7"), "unowned");
      assert.equal(changes("owned").size, 4);
      assert.equal(changes("owned").get("9"), "no-play");
      assert.equal(changes("owned").get("10"), "no-play");
      assert.equal(recordPackChanges(order, "owned", catalog, records).unpackedCount, 2);
      assert.equal(changes("owned").get("1"), "no-play");
      assert.equal(changes("owned").get("3"), "no-play");
    }
  `, createContext(["record.js"]));
});

test("AC and INFINITAS import NO PLAY without changing absent charts", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    const rows = [
      ['1', 'Played', 'ZINRAI', 'ANOTHER'],
      ['2', 'Not Played', 'ZINRAI', 'ANOTHER'],
      ['3', 'Missing', 'ZINRAI', 'ANOTHER'],
      ['4', 'Unknown Status', 'ZINRAI', 'ANOTHER'],
      ['5', 'Collision', '10th style', 'ANOTHER'],
      ['6', 'Collision', 'ZINRAI', 'ANOTHER'],
      ['7', 'Played', 'ZINRAI', 'HYPER'],
      ['8', 'No Lamp', 'ZINRAI', 'ANOTHER'],
    ].map(([chartId, title, officialVersion, difficulty]) => ({ chartId, title, officialVersion, difficulty }));
    recordImportIndex = recordBuildImportIndex(rows);
    for (const platform of ['ac', 'inf']) {
      const lastColumns = platform === 'ac' ? 'ANOTHER 難易度' : 'ANOTHER 最終スコア更新時刻,ANOTHER 最終プレー日時,';
      const csv = [
        'バージョン,タイトル,ANOTHER クリアタイプ,' + lastColumns,
        'ZINRAI,Played,CLEAR,10',
        'ZINRAI,Not Played,NO PLAY,10',
        'ZINRAI,Unknown Status,UNKNOWN,10',
        'unknown,Collision,CLEAR,10',
        ...(platform === 'ac' ? ['ZINRAI,No Lamp,---,10'] : []),
      ].map((line, index) => platform === 'inf' && index > 0 ? line + ',' : line).join('\\n');
      const result = recordParseOfficialCsv(csv, platform);
      assert.deepEqual([...result.updates], [['1', 'clear'], ['2', 'no-play']]);
      assert.deepEqual([...result.presentIds].sort(), platform === 'ac' ? ['1','2','4','8'] : ['1','2','4']);
      const oldIds = new Set(['1', '3', '999']);
      assert.deepEqual(recordGetMissingPreviousCsvRows(rows, oldIds, result.presentIds).map(row => row.chartId), ['3']);
      assert.throws(() => recordParseOfficialCsv(csv, platform === 'ac' ? 'inf' : 'ac'));
      if (platform === 'inf') {
        assert.doesNotThrow(() => recordParseOfficialCsv(csv + ',', platform));
        assert.throws(() => recordParseOfficialCsv(csv.slice(0, -1), platform), /列数が見出しと一致しません/);
      }
    }
  `, createContext(["record.js"]));
});

test("official CSV rejects broken records and accepts quoted fields and blank lines", () => {
  vm.runInContext(`
    const header = 'バージョン,タイトル,ANOTHER クリアタイプ,ANOTHER 難易度';
    const row = 'ZINRAI,"Title, ""quoted""",CLEAR,10';
    const parse = tail => recordParseOfficialCsv(header + '\\r\\n' + row + '\\r\\n' + tail, 'ac');
    assert.doesNotThrow(() => parse('ZINRAI,"Title\\ncontinued",CLEAR,10\\r\\n\\r\\n'));
    assert.throws(() => parse('ZINRAI,"Truncated'), /引用符が閉じていません/);
    assert.throws(() => parse('ZINRAI,Truncated,CLEAR'), /列数が見出しと一致しません/);
    assert.throws(() => parse('ZINRAI,Extra,CLEAR,10,11'), /列数が見出しと一致しません/);
    assert.throws(() => parse('ZINRAI,"Quoted"suffix,CLEAR,10'), /引用符の後に余分な文字/);
    assert.doesNotThrow(() => parse('ZINRAI,Title "Forza",CLEAR,10'));
    assert.equal(recordParseCsv('BEMANI Sound Team "Artist",CLEAR', { strict: true })[0][0], 'BEMANI Sound Team "Artist"');
  `, createContext(["record.js"]));
});

test("quoted CSV titles match only a unique chart of the same version, difficulty and level", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    const chart = (chartId, title, officialVersion = 'ZINRAI', difficulty = 'ANOTHER') =>
      ({ chartId, title, officialTitle: title, officialVersion, difficulty, level: 10 });
    recordImportIndex = recordBuildImportIndex([
      chart('1', 'Title Forza'), chart('2', 'Title Forza', 'OTHER', 'HYPER'),
      chart('3', 'Ambiguous Song'), chart('4', 'Ambiguous "Song"'),
    ], null);
    const header = 'バージョン,タイトル,ANOTHER クリアタイプ,ANOTHER 難易度';
    const result = recordParseOfficialCsv([
      header, 'ZINRAI,Title "Forza",CLEAR,10',
      'UNKNOWN,Title "Forza",CLEAR,10', 'ZINRAI,Title "Forza",CLEAR,11',
      'ZINRAI,Ambiguous S"ong",CLEAR,10',
    ].join('\\n'), 'ac');
    assert.deepEqual([...result.updates], [['1', 'clear']]);
    assert.equal(result.unmatched, 2);
    assert.equal(result.ambiguous, 1);
    assert.deepEqual(recordGetImportChartIds('Ambiguous "Song"', 'ZINRAI', 'ANOTHER'), ['4']);
    assert.deepEqual(recordGetImportChartIds('Title "Forza"', 'ZINRAI', 'HYPER'), []);
  `, createContext(["record.js"]));
});

test("diagnosis treats missing and invalid Pred as null, never zero", () => {
  vm.runInContext(`
    for (const value of ['', '  ', null, undefined, NaN, Infinity, 'invalid', 'null']) {
      assert.equal(diagnosisPredNumber({ calibrated_pred_skill: value }), null);
    }
    assert.equal(diagnosisPredNumber({ calibrated_pred_skill: '10.5' }), 10.5);
    assert.equal(diagnosisPredNumber({ calibrated_pred_skill: 0 }), 0);
    diagnosisState.rows = diagnosisLoadRows();
    const missing = diagnosisState.rows.filter(row => diagnosisPredNumber(row) === null);
    const candidates = diagnosisGetCandidateRows();
    assert(missing.length > 0);
    assert.equal(candidates.length, diagnosisState.rows.length - missing.length);
    assert(candidates.every(row => diagnosisPredNumber(row) !== null));
    for (const option of diagnosisAptitudeOptions) {
      assert(diagnosisGetAptitudeRows(option).every(row => diagnosisPredNumber(row) !== null));
    }
    assert(diagnosisGetLevelBounds().min > 0);
  `, createContext(["data.js", "diagnosis.js"]));
});

test("identical official titles resolve to the chart ID for the CSV edition only", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    window.__CSV_BUNDLE__ = [
      'chart_id,title,official_title,official_version,difficulty,original_level,platforms',
      '101,Display AC,Same Official,ZINRAI,ANOTHER,10,ac',
      '102,Display INF,Same Official,ZINRAI,ANOTHER,10,inf',
      '103,Display Shared,Shared,ZINRAI,ANOTHER,10,ac|inf',
    ].join('\\n');
    for (const [platform, expected] of [['ac','101'], ['inf','102']]) {
      const headers = platform === 'ac'
        ? 'ANOTHER 難易度' : 'ANOTHER 最終スコア更新時刻,ANOTHER 最終プレー日時';
      const extra = platform === 'ac' ? '' : ',';
      recordImportIndex = recordBuildImportIndex(recordLoadRows(platform));
      const result = recordParseOfficialCsv([
        'バージョン,タイトル,ANOTHER クリアタイプ,' + headers,
        'ZINRAI,Same Official,HARD CLEAR,10' + extra,
        'ZINRAI,Shared,CLEAR,10' + extra,
      ].join('\\n'), platform);
      assert.deepEqual([...result.updates], [[expected, 'hard'], ['103', 'clear']]);
    }
  `, createContext(["record.js"]));
});

test("a shared chart uses only the selected edition's CSV alias", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    window.__CSV_BUNDLE__ = [
      'chart_id,title,official_title,official_version,difficulty,original_level,platforms,official_title_ac,official_title_inf',
      '109,Display,Common,ZINRAI,ANOTHER,10,ac|inf,AC Name,INF Name',
    ].join('\\n');
    for (const [platform, own, other] of [['ac','AC Name','INF Name'], ['inf','INF Name','AC Name']]) {
      recordImportIndex = recordBuildImportIndex(recordLoadRows(platform), null);
      assert.deepEqual(recordGetImportChartIds(own, 'ZINRAI', 'ANOTHER'), ['109']);
      assert.deepEqual(recordGetImportChartIds('Common', 'ZINRAI', 'ANOTHER'), ['109']);
      assert.deepEqual(recordGetImportChartIds(other, 'ZINRAI', 'ANOTHER'), []);
    }
  `, createContext(["record.js"]));
});

test("INFINITAS accepts both official titles and silently skips absent charts", () => {
  vm.runInContext(`
    recordEntityDecoder = document.createElement('textarea');
    recordImportIndex = recordBuildImportIndex([
      { chartId: '1', title: 'LOVE SHINE', officialTitle: 'LOVE SHINE',
        officialTitleInf: 'LOVE♡SHINE', officialVersion: '9th style', difficulty: 'ANOTHER', level: 10 },
    ], null);
    const headers = 'バージョン,タイトル,ANOTHER クリアタイプ,ANOTHER 最終スコア更新時刻,ANOTHER 最終プレー日時';
    for (const title of ['LOVE SHINE', 'LOVE♡SHINE']) {
      const result = recordParseOfficialCsv([
        headers, '9th style,' + title + ',CLEAR,,', '9th style,Absent Chart,HARD CLEAR,,',
      ].join('\\n'), 'inf');
      assert.deepEqual([...result.updates], [['1', 'clear']]);
      assert.equal(result.unmatched, 0);
    }
    const ac = recordParseOfficialCsv('バージョン,タイトル,ANOTHER クリアタイプ,ANOTHER 難易度\\n9th style,Absent Chart,CLEAR,10', 'ac');
    assert.equal(ac.unmatched, 1);
  `, createContext(["record.js"]));
});
