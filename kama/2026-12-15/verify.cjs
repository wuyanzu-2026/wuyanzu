'use strict';

const assert = require('assert');
const path = require('path');

global.window = global;
require(path.join(__dirname, 'data.js'));
require(path.join(__dirname, 'engine.js'));
require(path.join(__dirname, 'rules.js'));

const DATA = global.KAMA_STAGE_DERIVE_DATA;
const ENGINE = global.KAMA_STAGE_DERIVE_ENGINE;
const RULES = global.PROTOTYPE_RULES;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log('Running verify.cjs (stage task derivation business state machine assertions)...');

test('Merged product event options include normal events and enabled deposit stages', () => {
  const s = DATA.createInitialState();
  const merged = ENGINE.getMergedProductEventOptions(s, 8);
  assert.strictEqual(merged.normalEvents.length, 1);
  assert.strictEqual(merged.stageEvents.length, 3);
  assert.strictEqual(merged.stageEvents[0].value, 'deposit_stage:64');
  assert.ok(merged.stageEvents[0].label.includes('按推广员累计'));

  const mergedUmoney = ENGINE.getMergedProductEventOptions(s, 12);
  assert.strictEqual(mergedUmoney.stageEvents.length, 1);
  assert.strictEqual(mergedUmoney.stageEvents[0].baseEventType, 'payout_success');
  assert.ok(mergedUmoney.stageEvents[0].label.includes('按被推广用户累计'));
});

test('Duplicate stage validation blocks save and skip-stage emits warning', () => {
  const s = DATA.createInitialState();
  s.activity.taskRows.push({ uid: 'dup', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:64' });
  const vErr = ENGINE.validateActivityTasks(s);
  assert.strictEqual(vErr.ok, false);
  assert.ok(vErr.errors.some(e => e.message.includes('重复')));

  const s2 = DATA.createInitialState();
  s2.activity.taskRows = [
    { uid: 'r1', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:65' }
  ];
  const vWarn = ENGINE.validateActivityTasks(s2);
  assert.strictEqual(vWarn.ok, true);
  assert.strictEqual(vWarn.warnings.length, 1);
  assert.ok(vWarn.warnings[0].message.includes('阶段1'));
});

test('At least 1 valid task row is required before saving', () => {
  const s = DATA.createInitialState();
  s.activity.taskRows = [];
  const vRes = ENGINE.validateActivityTasks(s);
  assert.strictEqual(vRes.ok, false);
});

test('Disabling or deleting a stage referenced by an active activity is strongly blocked', () => {
  const s = DATA.createInitialState();
  const dis = ENGINE.toggleProductStageEnabled(s, 8, 64, false);
  assert.strictEqual(dis.ok, false);
  assert.strictEqual(dis.blocked, true);
  assert.ok(dis.refs.length >= 1);

  const del = ENGINE.checkDeleteProductStage(s, 8, 64);
  assert.strictEqual(del.ok, false);
  assert.strictEqual(del.blocked, true);

  // 未被开启中活动引用的阶段（仅被已关闭活动引用）允许关闭
  const disClosedRef = ENGINE.toggleProductStageEnabled(s, 8, 66, false);
  assert.strictEqual(disClosedRef.ok, true);
});

test('Disabled stage provides fallback option for display while blocking re-save', () => {
  const s = DATA.createInitialState();
  const dis = ENGINE.toggleProductStageEnabled(s, 8, 66, false);
  assert.strictEqual(dis.ok, true);

  const merged = ENGINE.getMergedProductEventOptions(s, 8, 'deposit_stage:66');
  assert.strictEqual(merged.stageEvents.some(st => st.ruleId === 66), false);
  assert.ok(merged.disabledFallback);
  assert.strictEqual(merged.disabledFallback.value, 'deposit_stage:66');
  assert.strictEqual(merged.disabledFallback.disabled, true);
  assert.ok(merged.disabledFallback.label.includes('已关闭'));

  s.activity.taskRows.push({ uid: 'closed_ref', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:66' });
  const vRes = ENGINE.validateActivityTasks(s);
  assert.strictEqual(vRes.ok, false);
});

test('In-place stage edit preserves existing red packet snapshot while new packets use latest rule', () => {
  const s = DATA.createInitialState();
  const snapBefore = ENGINE.buildRedPacketSnapshot(s);
  const stageBefore = snapBefore.find(x => x.stageRuleId === 64);
  assert.strictEqual(stageBefore.targetAmount, 100);
  assert.strictEqual(stageBefore.depositStageScope, 'promoter');

  const prod = ENGINE.getProductById(s, 8);
  const rule64 = prod.stageRules.find(r => r.ruleId === 64);
  rule64.targetAmount = 200;
  prod.depositStageScope = 'product_user';

  assert.strictEqual(stageBefore.targetAmount, 100);
  assert.strictEqual(stageBefore.depositStageScope, 'promoter');

  const snapAfter = ENGINE.buildRedPacketSnapshot(s);
  const stageAfter = snapAfter.find(x => x.stageRuleId === 64);
  assert.strictEqual(stageAfter.targetAmount, 200);
  assert.strictEqual(stageAfter.depositStageScope, 'product_user');
});

test('Stage assist simulation enforces fresh accumulation in window and per-friend single trigger', () => {
  const simPromoter = ENGINE.evaluateStageAssistSimulation({
    scope: 'promoter',
    targetAmount: 100,
    taskRewardRs: 15,
    taskLimit: 5,
    existingAssistsCount: 0,
    historyAmountBeforeWindow: 80,
    events: [
      { subUser: 'U1', amount: 50, inAssistWindow: true },
      { subUser: 'U2', amount: 60, inAssistWindow: true }
    ]
  });
  assert.strictEqual(simPromoter.trace[0].status, 'accumulating');
  assert.strictEqual(simPromoter.trace[1].status, 'granted');
  assert.strictEqual(simPromoter.totalGrantedRs, 15);
  assert.strictEqual(simPromoter.productLedgerTotal, 190);
  assert.strictEqual(simPromoter.assistLedgerPromoter, 110);

  const simProductUser = ENGINE.evaluateStageAssistSimulation({
    scope: 'product_user',
    targetAmount: 10000,
    taskRewardRs: 15,
    taskLimit: 5,
    existingAssistsCount: 0,
    historyAmountBeforeWindow: 0,
    events: [
      { subUser: 'SubA', amount: 10000, inAssistWindow: true },
      { subUser: 'SubB', amount: 10000, inAssistWindow: true }
    ]
  });
  assert.strictEqual(simProductUser.trace[0].status, 'granted');
  assert.strictEqual(simProductUser.trace[1].status, 'dedup_blocked');
  assert.strictEqual(simProductUser.totalGrantedRs, 15);
});

test('Rules dataset integrity (6 structured rules)', () => {
  assert.strictEqual(RULES.length, 6);
  RULES.forEach(r => {
    assert.ok(r.id && r.title && r.trigger && Array.isArray(r.logic) && r.exception && r.gwt);
    assert.ok(r.gwt.given && r.gwt.when && r.gwt.then);
  });
});

console.log(`verify.cjs passed: ${passed} assertions.`);
