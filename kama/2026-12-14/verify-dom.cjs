'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');

function loadJsdom() {
  const candidates = [
    process.env.PROTOTYPE_DOM_MODULE,
    process.env.KAMA_DOM_MODULE,
    'jsdom',
    'C:/Users/Administrator/.codex/tmp/kama-cash-dom-validation/node_modules/jsdom',
    path.join(require('os').tmpdir(), 'kama-dom-check', 'node_modules', 'jsdom'),
    path.join(require('os').tmpdir(), 'prototype-dom-check', 'node_modules', 'jsdom')
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      const mod = require(c);
      if (mod && mod.JSDOM) return mod.JSDOM;
    } catch (_) {}
  }
  throw new Error('jsdom module not found. Set PROTOTYPE_DOM_MODULE or install jsdom in temp dir.');
}

const JSDOM = loadJsdom();
const dir = __dirname;
const html = fs.readFileSync(path.join(dir, 'index.html'), 'utf8');

const dom = new JSDOM(html, {
  url: 'https://prototype-review.invalid/index.html',
  runScripts: 'outside-only'
});
const { window } = dom;
const { document } = window;

const runtimeErrors = [];
window.addEventListener('error', e => runtimeErrors.push(e.message || String(e.error)));

['data.js', 'engine.js', 'rules.js', 'app.js'].forEach(file => {
  const code = fs.readFileSync(path.join(dir, file), 'utf8');
  window.eval(code);
});
document.dispatchEvent(new window.Event('DOMContentLoaded', { bubbles: true }));

let checks = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  checks += 1;
}

// 1. 默认进入外部 Web 下载页，检查英文 C 端零中文残留
function assertNoChineseInPhoneScreen(contextLabel) {
  const screen = document.getElementById('phone-screen');
  ok(screen, `C-end scene must render inside #phone-screen (${contextLabel})`);
  const clone = screen.cloneNode(true);
  clone.querySelectorAll('.rule-marker').forEach(el => el.remove());
  const text = clone.textContent || '';
  const hit = text.match(/[\u4e00-\u9fff]/);
  ok(!hit, `C-end screen must contain zero Chinese characters (${contextLabel}), found: ${hit ? hit[0] : ''}`);
}

assertNoChineseInPhoneScreen('webLanding:valid');

// 2. 遍历好友端所有页面和状态（含 App 首页入口与活动弹窗）
const helperScenes = ['webLanding', 'androidRegister', 'androidHome', 'androidPopup', 'androidHub'];
helperScenes.forEach(sid => {
  const navBtn = document.querySelector(`[data-scene-id="${sid}"]`);
  ok(navBtn, `scene nav button exists for ${sid}`);
  navBtn.click();
  const pills = Array.from(document.querySelectorAll('#state-bar [data-preset-id]'));
  ok(pills.length >= 3, `${sid} should have at least 3 preset states`);
  pills.forEach(pill => {
    pill.click();
    assertNoChineseInPhoneScreen(`${sid}:${pill.getAttribute('data-preset-id')}`);
  });
});

// 2.5 验证 App 首页 80px 横幅显隐与跳转 + 活动弹窗关闭/开启交互
document.querySelector('[data-scene-id="androidHome"]').click();
ok(document.getElementById('btn-home-cash-banner'), 'androidHome enabled state renders 80px cash banner');
document.querySelector('#state-bar [data-preset-id="disabled"]').click();
ok(!document.getElementById('btn-home-cash-banner'), 'androidHome disabled state hides 80px cash banner');
document.querySelector('#state-bar [data-preset-id="closed_with_active"]').click();
ok(document.getElementById('btn-home-cash-banner'), 'androidHome closed_with_active keeps 80px cash banner');
document.getElementById('btn-home-cash-banner').click();
ok(document.querySelector('[data-hub-tab="my"].active'), 'clicking home 80px banner enters androidHub on My Reward tab');

document.querySelector('[data-scene-id="androidPopup"]').click();
ok(document.getElementById('btn-popup-cta') && document.getElementById('btn-popup-close'), 'androidPopup renders CTA and close buttons');
document.getElementById('btn-popup-close').click();
ok(document.getElementById('btn-home-cash-banner'), 'closing activity popup returns to androidHome');
document.querySelector('[data-scene-id="androidPopup"]').click();
document.getElementById('btn-popup-cta').click();
ok(document.getElementById('btn-invite-friend-c'), 'clicking Open Cash Reward in popup activates packet and enters My Reward');

// 3. 验证核心交互闭环：Web 下载 -> 注册 -> 落 Help Friend -> 切 My Reward(未开启) -> 主动开启红包
document.querySelector('[data-scene-id="webLanding"]').click();
document.getElementById('btn-download-apk').click();
ok(document.getElementById('android-register-form'), 'clicking Download Android App transitions to native register');

document.getElementById('android-register-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
ok(document.querySelector('[data-hub-tab="help"].active'), 'submitting register lands on Help Friend tab');
ok(!document.getElementById('btn-open-own-packet'), 'Help Friend tab no longer shows conflicting Activate card');

// 验证 Tab 顺序：My Reward 在前，Help Friend 在后
const tabBtns = Array.from(document.querySelectorAll('[data-hub-tab]'));
ok(tabBtns.length === 2 && tabBtns[0].getAttribute('data-hub-tab') === 'my' && tabBtns[1].getAttribute('data-hub-tab') === 'help', 'My Reward tab is first, Help Friend tab is second');

document.querySelector('[data-helper-task="ht_bank"]').click();
ok(document.querySelector('[data-helper-task="ht_bank"]').disabled, 'completing native task marks button done/disabled');

// 切换到 My Reward：应展示未开启红包待激活态，而非直接开启
document.querySelector('[data-hub-tab="my"]').click();
ok(document.getElementById('btn-open-own-packet'), 'switching to My Reward shows unopened state with Open Cash Reward button');
ok(!document.getElementById('btn-invite-friend-c'), 'personal countdown/progress is not started before clicking Open Cash Reward');

// 主动点击开启红包后才进入助力中态
document.getElementById('btn-open-own-packet').click();
ok(document.getElementById('btn-invite-friend-c'), 'clicking Open Cash Reward activates packet and shows Invite friends button');

// 4. 切换至运营后台并验证 3 态与自定义删除确认模态弹窗
document.querySelector('.mode-tabs [data-role="admin"]').click();
const adminPills = Array.from(document.querySelectorAll('#state-bar [data-preset-id]'));
ok(adminPills.length === 3, 'admin activityConfig should expose 3 standard preset states');
adminPills.forEach(p => p.click());

// 切回默认配置态并触发删除任务行自定义模态框
document.querySelector('#state-bar [data-preset-id="default"]').click();
const delBtn = document.querySelector('[data-row-action="del"]');
ok(delBtn, 'delete task row button exists');
delBtn.click();
const modal = document.getElementById('custom-modal-backdrop');
ok(modal && !modal.hidden, 'clicking delete task row opens custom confirmation modal');

// 5. 验证隐藏标注与恢复
const toggleAnn = document.getElementById('toggle-annotations');
toggleAnn.click();
ok(document.body.classList.contains('annotations-hidden'), 'annotations-hidden toggled on');
toggleAnn.click();
ok(!document.body.classList.contains('annotations-hidden'), 'annotations-hidden toggled off');

ok(runtimeErrors.length === 0, `zero runtime script errors, got: ${runtimeErrors.join('; ')}`);

console.log(`verify-dom.cjs passed: ${checks} assertions, 0 runtime errors.`);
