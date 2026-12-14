'use strict';

const assert = require('assert');
const path = require('path');

global.window = global;
require(path.join(__dirname, 'data.js'));
require(path.join(__dirname, 'engine.js'));
require(path.join(__dirname, 'rules.js'));

const DATA = global.KAMA_COMBINED_DATA;
const ENGINE = global.KAMA_COMBINED_ENGINE;
const RULES = global.PROTOTYPE_RULES;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log(`  [PASS] ${name}`);
}

console.log('Running verify.cjs (business state machine & rules assertions)...');

// 1. 好友端：动态打包下载 + 自动归因注册 + 幂等防重 + 差额封顶
test('Web download prepares dynamic APK with invite attribution', () => {
  const s = DATA.createInitialState();
  const dl = ENGINE.triggerApkDownload(s);
  assert.strictEqual(dl.ok, true);
  assert.strictEqual(dl.attributed, true);
  assert.strictEqual(s.helper.apkDownloaded, true);
});

test('Invalid invite link degrades to standard APK without attribution', () => {
  const s = DATA.createInitialState();
  s.helper.linkStatus = 'invalid';
  const dl = ENGINE.triggerApkDownload(s);
  assert.strictEqual(dl.ok, true);
  assert.strictEqual(dl.attributed, false);
  const reg = ENGINE.submitAndroidRegister(s);
  assert.strictEqual(reg.ok, true);
  assert.strictEqual(reg.grantedRs, 0);
  assert.strictEqual(s.helper.referrerLocked, null);
});

test('Android auto-attributed sign-up grants register assist once and qualifies own packet without starting timer', () => {
  const s = DATA.createInitialState();
  const before = s.helper.inviterProgressRs;
  const reg1 = ENGINE.submitAndroidRegister(s);
  assert.strictEqual(reg1.ok, true);
  assert.strictEqual(reg1.grantedRs, 3.0);
  assert.strictEqual(s.helper.inviterProgressRs, Math.round((before + 3.0) * 100) / 100);
  assert.strictEqual(s.helper.ownPacketQualified, true);
  assert.strictEqual(s.helper.ownPacketOpened, false);

  // 幂等重复提交不重复记账
  const reg2 = ENGINE.submitAndroidRegister(s);
  assert.strictEqual(reg2.duplicate, true);
  assert.strictEqual(s.helper.inviterProgressRs, Math.round((before + 3.0) * 100) / 100);
});

test('Already registered phone does not grant register assist', () => {
  const s = DATA.createInitialState();
  s.helper.registerState = 'already_registered';
  const before = s.helper.inviterProgressRs;
  const res = ENGINE.submitAndroidRegister(s);
  assert.strictEqual(res.ok, false);
  assert.strictEqual(res.code, 'already_registered');
  assert.strictEqual(s.helper.inviterProgressRs, before);
});

test('Helper tasks enforce per-friend limit, deduplication, and remaining gap cap', () => {
  const s = DATA.createInitialState();
  s.helper.inviterProgressRs = 114.5;
  ENGINE.submitAndroidRegister(s); // +3.0 -> 117.5
  assert.strictEqual(s.helper.inviterProgressRs, 117.5);

  const t1 = ENGINE.triggerHelperTask(s, 'ht_bank', 'completed'); // +2.0 -> 119.5
  assert.strictEqual(t1.ok, true);
  assert.strictEqual(t1.grantedRs, 2.0);

  const t1Dup = ENGINE.triggerHelperTask(s, 'ht_bank', 'completed');
  assert.strictEqual(t1Dup.duplicate, true);
  assert.strictEqual(t1Dup.grantedRs, 0);

  const t2 = ENGINE.triggerHelperTask(s, 'ht_tg', 'completed'); // gap 0.5 -> capped at 0.5 -> 120
  assert.strictEqual(t2.ok, true);
  assert.strictEqual(t2.grantedRs, 0.5);
  assert.strictEqual(s.helper.inviterProgressRs, 120);

  const t3 = ENGINE.triggerHelperTask(s, 'ht_bc567_s1', 'completed'); // 3/3 used, gap 0
  assert.strictEqual(t3.ok, true);
  assert.strictEqual(t3.grantedRs, 0);

  const t4 = ENGINE.triggerHelperTask(s, 'ht_umoney_s1', 'completed'); // blocked by limit 3
  assert.strictEqual(t4.ok, false);
  assert.strictEqual(t4.code, 'limit_reached');
});

test('Opening own packet starts timer once and friend C assists only B without overwriting referrer A', () => {
  const s = DATA.createInitialState();
  ENGINE.submitAndroidRegister(s);
  const inviterBefore = s.helper.inviterProgressRs;

  const open1 = ENGINE.openOwnRedPacket(s);
  assert.strictEqual(open1.ok, true);
  assert.strictEqual(open1.reopened, false);
  assert.strictEqual(s.helper.ownPacketProgressRs, 38.88);

  const open2 = ENGINE.openOwnRedPacket(s);
  assert.strictEqual(open2.reopened, true);

  const cRes = ENGINE.simulateFriendCAssist(s, 'Priya S.', 5.0);
  assert.strictEqual(cRes.ok, true);
  assert.strictEqual(s.helper.ownPacketProgressRs, 43.88);
  assert.strictEqual(s.helper.inviterProgressRs, inviterBefore);
  assert.strictEqual(s.helper.referrerLocked, 'Rahul K.');
});

// 2. 管理后台：累计阶段合并、防重、跳选提示、引用强拦截、全新累计与每好友去重
test('Merged product event options include normal events and enabled deposit stages', () => {
  const s = DATA.createInitialState();
  const merged = ENGINE.getMergedProductEventOptions(s, 8);
  assert.strictEqual(merged.normalEvents.length, 1);
  assert.strictEqual(merged.stageEvents.length, 3);
  assert.strictEqual(merged.stageEvents[0].value, 'deposit_stage:64');
});

test('Duplicate stage validation blocks save and skip-stage emits warning', () => {
  const s = DATA.createInitialState();
  s.activity.taskRows.push({ uid: 'dup', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:64' });
  const vErr = ENGINE.validateActivityTasks(s);
  assert.strictEqual(vErr.ok, false);

  const s2 = DATA.createInitialState();
  s2.activity.taskRows = [
    { uid: 'r1', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:65' }
  ];
  const vWarn = ENGINE.validateActivityTasks(s2);
  assert.strictEqual(vWarn.ok, true);
  assert.strictEqual(vWarn.warnings.length, 1);
});

test('Disabling or deleting a stage referenced by an active activity is strongly blocked', () => {
  const s = DATA.createInitialState();
  const dis = ENGINE.toggleProductStageEnabled(s, 8, 64, false);
  assert.strictEqual(dis.ok, false);
  assert.strictEqual(dis.blocked, true);

  const del = ENGINE.checkDeleteProductStage(s, 8, 64);
  assert.strictEqual(del.ok, false);
  assert.strictEqual(del.blocked, true);

  // 未被开启中活动引用的阶段（仅被已关闭活动引用）允许关闭
  const disClosedRef = ENGINE.toggleProductStageEnabled(s, 8, 66, false);
  assert.strictEqual(disClosedRef.ok, true);
});

test('Disabled stage provides fallback option for display while blocking re-save', () => {
  const s = DATA.createInitialState();
  // 先关闭未被开启中活动引用的阶段 66
  const dis = ENGINE.toggleProductStageEnabled(s, 8, 66, false);
  assert.strictEqual(dis.ok, true);

  const merged = ENGINE.getMergedProductEventOptions(s, 8, 'deposit_stage:66');
  assert.strictEqual(merged.stageEvents.some(st => st.ruleId === 66), false);
  assert.ok(merged.disabledFallback);
  assert.strictEqual(merged.disabledFallback.value, 'deposit_stage:66');
  assert.strictEqual(merged.disabledFallback.disabled, true);
  assert.ok(merged.disabledFallback.label.includes('已关闭'));

  // 若历史活动重新保存时仍保留已关闭阶段，应阻断保存
  s.activity.taskRows.push({ uid: 'closed_ref', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:66' });
  const vRes = ENGINE.validateActivityTasks(s);
  assert.strictEqual(vRes.ok, false);
});

test('In-place ruleId edit preserves existing red packet snapshot while new packets use latest rule', () => {
  const s = DATA.createInitialState();
  const snapBefore = ENGINE.buildRedPacketSnapshot(s);
  const stageBefore = snapBefore.find(x => x.stageRuleId === 64);
  assert.strictEqual(stageBefore.targetAmount, 100);
  assert.strictEqual(stageBefore.depositStageScope, 'promoter');

  // 运营直接编辑同一 ruleId=64 的门槛与口径（不走新增+软停）
  const prod = ENGINE.getProductById(s, 8);
  const rule64 = prod.stageRules.find(r => r.ruleId === 64);
  rule64.targetAmount = 200;
  prod.depositStageScope = 'product_user';

  // 已开红包快照不受影响
  assert.strictEqual(stageBefore.targetAmount, 100);
  assert.strictEqual(stageBefore.depositStageScope, 'promoter');

  // 新开红包自动读取修改后的最新规则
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

test('Rules dataset integrity (16 structured rules)', () => {
  assert.strictEqual(RULES.length, 16);
  RULES.forEach(r => {
    assert.ok(r.id && r.title && r.trigger && Array.isArray(r.logic) && r.exception && r.gwt);
    assert.ok(r.gwt.given && r.gwt.when && r.gwt.then);
  });
});

console.log(`verify.cjs passed: ${passed} assertions.`);
