const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {JSDOM,VirtualConsole}=require(process.env.PROTOTYPE_DOM_MODULE||process.env.KAMA_DOM_MODULE||'C:/Users/Administrator/.codex/tmp/kama-cash-dom-validation/node_modules/jsdom');

let checks=0;
function ok(v,m){assert.ok(v,m);checks++;}

const vc=new VirtualConsole();
const errors=[];
vc.on('jsdomError',e=>errors.push(e.message));

const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const dom=new JSDOM(html,{url:'https://kama-prototype.invalid/',runScripts:'outside-only',pretendToBeVisual:true,virtualConsole:vc});
const w=dom.window,d=w.document;
w.HTMLElement.prototype.scrollIntoView=function(){};
for(const f of ['task-catalog.js','engine.js','rules.js','app.js']){
  w.eval(fs.readFileSync(path.join(__dirname,f),'utf8'));
}

const click=q=>{const el=d.querySelector(q);assert.ok(el,'找不到元素 '+q);el.click();};

// 1. 默认进入活动列表页，展示阶梯摘要
ok(d.querySelectorAll('[data-scene-tab]').length===2,'仅包含活动列表与活动配置 2 个主导航页');
ok(d.body.textContent.includes('注册阶梯 4 档（₹0.1–₹5.5）'),'活动列表展示默认 4 档阶梯摘要');
ok(!d.body.textContent.includes('服务端算额与接口返回模拟'),'已移除服务端模拟界面');

// 2. 点击编辑配置进入活动配置页，校验完整表单字段与 4 档默认值
click('[data-action="edit-activity"]');
for(const name of ['name','start','end','initial','target','taskAmount','taskCap','popupMinutes','helpHours','claimHours']){
  ok(d.querySelector('[name="'+name+'"]'),'完整表单包含字段 '+name);
}
ok(d.querySelectorAll('.task-row-item').length===3,'完整表单包含指定推广任务动态增行');
ok(d.querySelectorAll('.reg-tier-row').length===4,'活动配置默认 4 档');
ok(d.querySelector('[data-tier-index="0"][data-tier-field="maxCount"]').value==='5','第 1 档默认 0-5 人');
ok(d.querySelector('[data-tier-index="0"][data-tier-field="minAmount"]').value==='4.5','第 1 档默认 4.5');
ok(d.querySelector('[data-tier-index="3"][data-tier-field="minAmount"]').value==='0.1','第 4 档默认固定 0.1');

const max0=d.querySelector('[data-tier-index="0"][data-tier-field="maxCount"]');
max0.value='3';max0.dispatchEvent(new w.Event('input',{bubbles:true}));
ok(d.querySelector('[data-tier-index="1"][data-tier-field="minCount"]').value==='4','修改第 1 档截止人数自动衔接第 2 档起始');

// 3. 测试动态增删档位
click('[data-action="tier-add"]');
ok(d.querySelectorAll('.reg-tier-row').length===5,'支持新增阶梯档位');
click('[data-action="tier-remove"][data-index="3"]');
ok(d.querySelectorAll('.reg-tier-row').length===4,'支持删除中间阶梯档位');

// 4. 修改金额并保存，验证返回活动列表并更新摘要
const maxAmt0=d.querySelector('[data-tier-index="0"][data-tier-field="maxAmount"]');
maxAmt0.value='6.0';maxAmt0.dispatchEvent(new w.Event('input',{bubbles:true}));
d.querySelector('#tier-config-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
ok(d.body.textContent.includes('注册阶梯 4 档（₹0.1–₹6.0）'),'保存后活动列表实时更新阶梯摘要');

// 5. 6 条规则双向定位 + PRD 100% 同源校验
ok(w.TIER_RULES.length===6,'聚焦 6 条本次需求规则');
for(const r of w.TIER_RULES){
  click('[data-rule-target="'+r.id+'"]');
  ok(d.querySelector('[data-rule="'+r.id+'"]'),'规则定位目标存在 '+r.id);
  ok(d.querySelector('#rule-'+r.id+'.selected'),'规则卡片选中 '+r.id);
}

const prd=new JSDOM(fs.readFileSync(path.join(__dirname,'prd.html'),'utf8'),{runScripts:'outside-only',virtualConsole:vc});
prd.window.eval(fs.readFileSync(path.join(__dirname,'rules.js'),'utf8'));
const inline=[...prd.window.document.querySelectorAll('script:not([src])')].at(-1).textContent;
prd.window.eval(inline);
ok(prd.window.document.querySelectorAll('.doc-rule').length===6,'PRD 同源渲染 6 条规则');
for(const r of w.TIER_RULES){
  const el=prd.window.document.getElementById(r.id);
  ok(el&&el.textContent.includes(r.body),'PRD 规则一致 '+r.id);
}

assert.deepEqual(errors,[],'零脚本错误');
console.log(JSON.stringify({result:'PASS',assertions:checks,domErrors:errors},null,2));
prd.window.close();w.close();
