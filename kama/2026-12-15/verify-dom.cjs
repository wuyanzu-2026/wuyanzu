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

// 1. 默认进入运营后台 activityConfig，验证 3 个状态预设与 6 条规则完整渲染
const pills = Array.from(document.querySelectorAll('#state-bar [data-preset-id]'));
ok(pills.length === 3, 'activityConfig should expose 3 standard preset states');
const ruleCards = document.querySelectorAll('[data-rule-card]');
ok(ruleCards.length === 6, 'should render all 6 structured rules on default scene');

// 2. 默认态点击保存活动配置 -> 展示保存成功提示条
document.getElementById('btn-save-activity').click();
ok(document.getElementById('save-summary-banner'), 'saving valid default config renders summary banner');

// 3. 切换防重与跳选校验态 -> 出现错误横幅、警告文案，且点击保存弹出自定义错误模态框
document.querySelector('#state-bar [data-preset-id="validation"]').click();
ok(document.querySelector('.banner-error'), 'validation preset displays duplicate error banner');
ok(document.querySelector('.row-warn-text'), 'validation preset displays skip-stage relay warning');
document.getElementById('btn-save-activity').click();
const modal = document.getElementById('custom-modal-backdrop');
ok(modal && !modal.hidden, 'saving invalid config opens custom error modal');
modal.querySelector('button').click();
ok(modal.hidden, 'closing error modal hides backdrop');

// 4. 切换只读视角 -> 保存按钮与添加任务按钮禁用
document.querySelector('#state-bar [data-preset-id="readonly"]').click();
ok(document.getElementById('btn-save-activity').disabled, 'readonly mode disables save button');
ok(document.getElementById('btn-add-task-row').disabled, 'readonly mode disables add row button');

// 5. 切回默认态 -> 添加一行、删除一行触发自定义确认模态框
document.querySelector('#state-bar [data-preset-id="default"]').click();
const initialRowCount = document.querySelectorAll('.task-row-card').length;
document.getElementById('btn-add-task-row').click();
ok(document.querySelectorAll('.task-row-card').length === initialRowCount + 1, 'add row appends new task row');

const delBtns = document.querySelectorAll('[data-row-action="del"]');
delBtns[delBtns.length - 1].click();
ok(!modal.hidden, 'clicking delete opens custom confirmation modal');
const confirmBtn = modal.querySelector('.btn-danger');
ok(confirmBtn, 'delete confirmation modal renders danger confirm button');
confirmBtn.click();
ok(document.querySelectorAll('.task-row-card').length === initialRowCount, 'confirming delete removes task row');

// 6. 验证规则双向聚焦与隐藏标注开关
document.querySelector('[data-rule-card="R-004"]').click();
ok(document.querySelector('#product-mount [data-rule="R-004"].highlight-target'), 'clicking rule card highlights target element');
const toggleAnn = document.getElementById('toggle-annotations');
toggleAnn.click();
ok(document.body.classList.contains('annotations-hidden'), 'annotations-hidden toggled on');
toggleAnn.click();
ok(!document.body.classList.contains('annotations-hidden'), 'annotations-hidden toggled off');

ok(runtimeErrors.length === 0, `zero runtime script errors, got: ${runtimeErrors.join('; ')}`);

console.log(`verify-dom.cjs passed: ${checks} assertions, 0 runtime errors.`);
