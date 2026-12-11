/* 隔离 DOM 验证（v4.1）；jsdom 仅用于验证，不是交付物的运行依赖。 */
const fs=require('node:fs');
const path=require('node:path');
const assert=require('node:assert/strict');
const packagePath=process.env.KAMA_DOM_MODULE||'C:/Users/Administrator/.codex/tmp/kama-cash-dom-validation/node_modules/jsdom';
const {JSDOM,VirtualConsole}=require(packagePath);
const errors=[];let checks=0;
const vc=new VirtualConsole();vc.on('jsdomError',e=>errors.push(e.message));vc.on('error',e=>errors.push(String(e)));
const doc=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const dom=new JSDOM(doc,{runScripts:'outside-only',url:'https://kama-prototype.invalid/',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;
w.HTMLElement.prototype.scrollIntoView=function(){};
w.confirm=()=>true;
w.addEventListener('error',e=>errors.push(e.error?.stack||e.message));
for(const p of ['task-catalog.js','engine.js','rules.js','app.js'])w.eval(fs.readFileSync(path.join(__dirname,p),'utf8'));

function ok(v,msg){assert.ok(v,msg);checks++;}
function click(q){const el=d.querySelector(q);assert.ok(el,'缺少元素：'+q);assert.ok(!el.disabled,'按钮被禁用：'+q);el.click();checks++;}
function has(text){ok(d.body.textContent.includes(text),'应展示：'+text);}
function change(q,value){const el=d.querySelector(q);assert.ok(el,q);el.value=value;el.dispatchEvent(new w.Event('change',{bubbles:true}));checks++;}
function assertPhoneEnglishOnly(context){
  const screen=d.querySelector('#phone-screen');
  if(!screen)return;
  const clone=screen.cloneNode(true);
  clone.querySelectorAll('.rule-marker').forEach(el=>el.remove());
  const text=clone.textContent||'';
  ok(!/[\u4e00-\u9fff]/.test(text),'C端界面不得含中文（'+context+'）：'+text.match(/[\u4e00-\u9fff]+/g));
}
const wait=()=>new Promise(resolve=>setTimeout(resolve,390));

async function run(){
  // 1. 底部演示控制台默认折叠且已瘦身
  ok(!d.querySelector('.demo-panel').open,'底部全局上下文默认折叠');
  ok(d.querySelectorAll('#demo-controls .demo-row').length===1,'底部全局上下文精简为 1 行');

  // 2. 发起人端：无独立钱包页、首页关闭无占位符、弹窗无假状态、全英文无研发口径
  click('[data-role="sender"]');
  ok(!d.querySelector('[data-scene="wallet"]'),'已移除独立的个人钱包页');

  click('[data-scene="home"]');
  ok(d.querySelectorAll('[data-page-state]').length===3,'首页包含开启、关闭无旧红包、关闭但有旧红包 3 个状态');
  ok(d.querySelector('.home-banner'),'开启态展示 80px 横幅');
  assertPhoneEnglishOnly('sender/home/enabled');
  click('[data-page-state="disabled"]');
  ok(!d.querySelector('.home-banner'),'关闭且无进行中红包时隐藏横幅');
  ok(!d.querySelector('#phone-screen .notice'),'关闭态不展示任何英文占位提示框');
  assertPhoneEnglishOnly('sender/home/disabled');
  click('[data-page-state="closed_with_active"]');
  ok(d.querySelector('.home-banner'),'活动关闭但有未终态旧红包时继续保留 80px 横幅');
  assertPhoneEnglishOnly('sender/home/closed_with_active');
  click('[data-page-state="enabled"]');

  click('[data-scene="popup"]');
  ok(!d.querySelector('[data-scene="personalPopup"]'),'已合并冲突的登录后本人红包弹窗，统一复用活动弹窗');
  ok(d.querySelectorAll('[data-page-state]').length===3,'活动弹窗仅保留 3 个真实弹窗态');
  for(const st of ['first','progress','ready']){
    click('[data-page-state="'+st+'"]');
    ok(d.querySelector('[role="dialog"]'),'弹窗态存在弹窗：'+st);
    assertPhoneEnglishOnly('sender/popup/'+st);
  }

  click('[data-scene="packet"]');
  ok(d.querySelectorAll('[data-page-state]').length===6,'红包页合并 claiming 后展示 6 个真实页面状态');
  ok(!d.querySelector('[data-page-state="unopened"]'),'不存在未开包状态');
  ok(!d.querySelector('[data-page-state="review"]'),'不单独拆分钱包待核对状态');
  click('[data-page-state="progress"]');
  has('Only');
  for(const st of ['progress','ready','pending','paid','expired','claimExpired']){
    click('[data-page-state="'+st+'"]');
    ok(d.querySelector('[data-page-state="'+st+'"].active'),'红包页状态激活：'+st);
    assertPhoneEnglishOnly('sender/packet/'+st);
  }
  click('[data-page-state="pending"]');
  has('Refresh status');
  ok(!d.querySelector('#phone-screen').textContent.includes('remaining amount'),'红包页不含研发补差额口径');
  ok(!d.querySelector('#phone-screen').textContent.includes('another claim'),'红包页不含研发防重口径');

  click('[data-scene="share"]');
  ok(d.querySelectorAll('[data-page-state]').length===2,'分享浮层保留 2 个状态（无独立 WhatsApp 预览）');
  const channels=[...d.querySelectorAll('.social-item')].map(el=>el.dataset.channel);
  assert.deepEqual(channels,['Telegram','WhatsApp','Facebook','Instagram','X','YouTube'],'社交媒体分享浮层 6 渠道且 Telegram 排首位');
  ok(d.querySelector('.share-preview-box'),'融合展示分享文案与链接复制');
  ok(d.querySelector('.share-close-btn'),'底部提供 Close 关闭按钮');
  for(const st of ['active','ended']){
    click('[data-page-state="'+st+'"]');
    assertPhoneEnglishOnly('sender/share/'+st);
  }
  ok(!d.querySelector('#phone-screen').textContent.includes('Demo only'),'分享浮层不含演示口径');

  // 3. 邀请 H5 / 好友端：无未注册直达拦截、统一任务卡片、全英文无研发口径
  click('[data-role="helper"]');
  click('[data-scene="h5Landing"]');
  for(const st of ['normal','registered','ended','ineligible']){
    click('[data-page-state="'+st+'"]');
    assertPhoneEnglishOnly('helper/h5Landing/'+st);
  }

  click('[data-scene="h5Register"]');
  for(const st of ['initial','otp_sent','duplicate','network_error']){
    click('[data-page-state="'+st+'"]');
    assertPhoneEnglishOnly('helper/h5Register/'+st);
  }
  click('[data-page-state="initial"]');
  click('[data-action="h5-submit-register"]');await wait();
  has('Signed up');

  ok(d.querySelectorAll('[data-page-state]').length===6,'H5 任务页移除未注册拦截，保留 6 个真实状态');
  ok(d.querySelectorAll('.unified-task-card').length===3,'新手任务与三方产品任务统一包装为同一种任务卡片');
  ok(!d.querySelector('#phone-screen').textContent.includes('Kama Welcome Task'),'C端不区分新手任务内部类型标签');
  ok(!d.querySelector('#phone-screen').textContent.includes('Selected product tasks'),'C端不区分三方产品任务内部类型标签');
  for(const st of ['just_registered','tg_not_joined','tg_service_error','product_pending','in_progress','cap_reached']){
    click('[data-page-state="'+st+'"]');
    assertPhoneEnglishOnly('helper/h5Tasks/'+st);
  }

  click('[data-scene="h5Install"]');
  ok(d.querySelectorAll('[data-page-state]').length===2,'H5 安装引导页保留 2 个真实状态');
  for(const st of ['eligible','opened']){
    click('[data-page-state="'+st+'"]');
    assertPhoneEnglishOnly('helper/h5Install/'+st);
  }

  // 4. 运营后台：动态增行 + 三方产品先选产品再选事件二级联动
  click('[data-role="admin"]');
  click('[data-scene="activities"]');
  click('[data-action="activity-add"]');
  ok(!d.querySelector('[name="tgTaskEnabled"]'),'已移除孤立的 TG 单独开关');

  // 第 1 行选开启的新手任务，确认隐藏新手任务不可选
  const noviceOpts=[...d.querySelectorAll('[data-task-row-select="0"] option')].map(o=>o.value);
  ok(noviceOpts.includes('NOVICE:2'),'包含已开启的 join_tg_channel');
  ok(!noviceOpts.includes('NOVICE:1'),'隐藏新手任务不可选');
  change('[data-task-row-select="0"]','NOVICE:2');

  // 新增第 2 行切换为三方产品任务，验证先选产品再联动选事件
  click('[data-action="task-row-add"]');
  change('[data-task-row-type="1"]','product');
  ok(d.querySelector('[data-task-row-product="1"]'),'三方产品任务展示产品筛选下拉');
  ok(d.querySelector('[data-task-row-select="1"]').disabled,'未选产品前事件下拉禁用');
  change('[data-task-row-product="1"]','12');
  ok(!d.querySelector('[data-task-row-select="1"]').disabled,'选定产品后联动启用事件下拉');
  const prod12Opts=[...d.querySelectorAll('[data-task-row-select="1"] option')].map(o=>o.value);
  ok(prod12Opts.includes('P12:task_success'),'展示 UMoney 开启的事件');
  ok(!prod12Opts.includes('P30:task_success'),'只展示所选产品下的事件');
  change('[data-task-row-select="1"]','P12:task_success');

  // 新增第 3 行同样选三方产品 UMoney，验证 P12:task_success 被禁用防重
  click('[data-action="task-row-add"]');
  change('[data-task-row-type="2"]','product');
  change('[data-task-row-product="2"]','12');
  const dupOpt=d.querySelector('[data-task-row-select="2"] option[value="P12:task_success"]');
  ok(dupOpt&&dupOpt.disabled,'同一产品同一事件不可重复添加');

  // 删除空行并保存成功
  click('[data-action="task-row-remove"][data-index="2"]');
  d.querySelector('#config-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
  has('活动配置已保存');

  // 5. 36 条规则双向定位 + 无重复 id + PRD 一致 + 零外部依赖
  for(const r of w.CASH_RULES){
    click('[data-rule-target="'+r.id+'"]');
    ok(d.querySelector('[data-rule="'+r.id+'"]'),'规则目标应存在：'+r.id);
    ok(d.querySelector('#rule-'+r.id+'.selected'));
  }
  ok(new Set([...d.querySelectorAll('[id]')].map(x=>x.id)).size===d.querySelectorAll('[id]').length,'无重复 DOM id');

  const prd=new JSDOM(fs.readFileSync(path.join(__dirname,'prd.html'),'utf8'),{runScripts:'outside-only',virtualConsole:vc});
  prd.window.eval(fs.readFileSync(path.join(__dirname,'rules.js'),'utf8'));
  const inline=[...prd.window.document.querySelectorAll('script:not([src])')].at(-1).textContent;
  prd.window.eval(inline);
  ok(prd.window.document.querySelectorAll('.doc-rule').length===36,'PRD 有完整 36 条规则');
  for(const r of w.CASH_RULES){
    const el=prd.window.document.getElementById(r.id);
    ok(el&&el.textContent.includes(r.body),'PRD规则一致 '+r.id);
  }
  assert.deepEqual(errors,[],'页面脚本无阻塞错误');
  console.log(JSON.stringify({result:'PASS',assertions:checks,domErrors:errors,verification:'隔离 DOM 执行与模拟点击；不代表浏览器视觉验收'},null,2));
  prd.window.close();w.close();
}

run().catch(error=>{console.error(error.stack);w.close();process.exitCode=1;});
