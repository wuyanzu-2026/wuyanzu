/* 隔离 DOM 验证；jsdom 仅用于验证，不是交付物的运行依赖。 */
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
const wait=()=>new Promise(resolve=>setTimeout(resolve,390));
async function run(){
 has('Cash Super Rewards');ok(d.querySelector('.home-banner'),'首页活动使用悬浮按钮');ok(d.querySelector('.home-banner .banner-coin'),'首页入口使用卢比奖励币视觉');ok(d.querySelector('.existing-task').disabled);ok(d.querySelector('.popup-scene [role="dialog"]'),'首次进入首页自动展示弹窗');ok(d.querySelector('.popup-scene .gift-modal'),'弹窗主体保留实体卡片样式');ok(fs.readFileSync(path.join(__dirname,'styles.css'),'utf8').includes('.home-banner{height:80px'),'首页入口横幅高度为80px');
 ok(d.querySelector('[data-scene="home"]').textContent.includes('首页入口'));ok(d.querySelector('[data-scene="popup"]').textContent.includes('活动弹窗'));click('[data-scene="home"]');ok(!d.querySelector('[role="dialog"]'),'首页入口与弹窗分离');click('[data-scene="popup"]');ok(d.querySelector('.popup-scene [role="dialog"]'),'独立弹窗场景可直接预览');ok(d.querySelector('[data-rule="R-002"]'),'弹窗规则定位存在');click('[data-action="close-modal"]');ok(d.querySelector('[data-scene="home"].active'),'关闭弹窗回首页入口');ok(!d.querySelector('[role="dialog"]'));

 ok(new Set([...d.querySelectorAll('[id]')].map(x=>x.id)).size===d.querySelectorAll('[id]').length,'无重复 DOM id');
 click('[data-role="sender"]');click('[data-scene="packet"]');click('[data-action="open"]');ok(d.querySelector('.reward-coin'),'奖励页使用卢比币视觉');ok(!d.querySelector('.envelope-art'),'用户端没有红包袋图形');has('₹38.88');has('Only');
 click('[data-action="share"]');click('[data-action="whatsapp"]');has('WhatsApp 预览');ok(d.querySelector('[role="dialog"]'));click('[data-action="close-share"]');
 click('[data-action="open-helper"]');has('Join Kama');has('Sign-up help');click('[data-action="h5-start"]');has('Create your Kama account');
 d.querySelector('#h5-phone').value='abc';d.querySelector('#h5-phone').dispatchEvent(new w.Event('input',{bubbles:true}));d.querySelector('#h5-otp').value='wrong';d.querySelector('#h5-otp').dispatchEvent(new w.Event('input',{bubbles:true}));d.querySelector('#h5-password').value='x';d.querySelector('#h5-password').dispatchEvent(new w.Event('input',{bubbles:true}));click('[data-action="h5-submit-register"]');await wait();has('Signed up');has('You qualify for your own reward');has('Join the Telegram channel');
 for(const r of w.CASH_RULES){click('[data-rule-target="'+r.id+'"]');ok(d.querySelector('[data-rule="'+r.id+'"]'),'规则目标应存在：'+r.id);ok(d.querySelector('#rule-'+r.id+'.selected'));}
 click('[data-role="helper"]');click('[data-scene="h5Tasks"]');
 click('[data-action="reopen"]');ok(!d.querySelector('.popup-scene [role="dialog"]'),'H5任务过程中不弹窗');click('[data-role="helper"]');click('[data-scene="h5Tasks"]');
 change('#tg-outcome','not_joined');click('[data-action="tg-check-demo"]');has('Channel membership not detected');change('#tg-outcome','joined');click('[data-action="tg-check-demo"]');has('Verified and credited');
 click('[data-role="helper"]');click('[data-scene="h5Tasks"]');ok(d.querySelector('[data-action="tg-verify"]').disabled,'TG只能助力一次');
 for(let i=0;i<2;i++){click('[data-action="submit-task"][data-task="P12:task_success"]');await wait();has('Waiting for a valid success update');click('[data-action="callback-success"]');}
 ok(d.querySelector('[data-action="submit-task"]').disabled,'达到上限后禁用');has('3');click('[data-action="callback-repeat"]');
 click('[data-action="install-app"]');has('Not started');click('[data-action="app-login"]');has('You have a cash reward to open');click('[data-action="close-personal-popup"]');click('[data-action="hour"]');click('[data-role="helper"]');click('[data-scene="h5Install"]');has('Not started');click('[data-action="app-login"]');has('You have a cash reward to open');click('[data-action="open-own"]');has('cash reward');has('Only');has('24:00:00');click('[data-action="hour"]');has('23:00:00');
 click('[data-action="share"]');click('[data-action="new-friend"]');click('[data-action="h5-start"]');d.querySelector('#h5-phone').value='9876543211';d.querySelector('#h5-phone').dispatchEvent(new w.Event('input',{bubbles:true}));click('[data-action="h5-send-otp"]');d.querySelector('#h5-otp').value='123456';d.querySelector('#h5-otp').dispatchEvent(new w.Event('input',{bubbles:true}));d.querySelector('#h5-password').value='demo123';d.querySelector('#h5-password').dispatchEvent(new w.Event('input',{bubbles:true}));click('[data-action="h5-submit-register"]');await wait();has('Helped your friend');
 click('[data-role="sender"]');
 change('#preset','ready');has('Goal reached. Claim now');
 click('[data-action="claim"]');await wait();has('领取处理中');ok(!d.querySelector('[data-action="claim"]'),'处理中不允许重复领取');
 click('[data-action="wallet-fail"]');has('Wallet payment under review');click('[data-action="wallet-success"]');has('Credited');click('[data-action="wallet"]');has('Cash Super Rewards credit');ok(d.querySelector('[data-action="none"]').disabled);
 click('[data-role="admin"]');
 click('[data-role="admin"]');has('活动列表');has('参与与助力记录');has('发奖记录');has('活动效果统计');
 click('[data-action="activity-add"]');ok(d.querySelectorAll('.task-catalog-row').length===8,'新增页展示已核对任务目录');
 change('#task-product','12');ok([...d.querySelectorAll('.task-catalog-row')].filter(x=>!x.hidden).length===3,'产品筛选');
 const query=d.querySelector('#task-query');query.value='usdt';query.dispatchEvent(new w.Event('input',{bubbles:true}));ok([...d.querySelectorAll('.task-catalog-row')].filter(x=>!x.hidden).length===1,'任务事件搜索');
 const task=d.querySelector('[name="tasks"][value="P12:usdt_task_success"]');task.checked=true;task.dispatchEvent(new w.Event('change',{bubbles:true}));has('已选择 3 项');query.value='not-found';query.dispatchEvent(new w.Event('input',{bubbles:true}));ok(!d.querySelector('#task-catalog-empty').hidden,'搜索无结果反馈');query.value='';query.dispatchEvent(new w.Event('input',{bubbles:true}));change('#task-product','all');ok(task.checked,'筛选不清除选择');
 const form=d.querySelector('#config-form');form.querySelector('[name="initial"]').value='99';form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));has('初始金额应不小于 0');ok(d.querySelector('[name="initial"]').value==='99','校验失败保留输入');form.querySelector('[name="initial"]').value='1';form.querySelector('[name="popupMinutes"]').value='15';form.dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));has('活动配置已保存');
 const saved=JSON.parse(w.sessionStorage.getItem('kama-cash-review-v3'));ok(saved.operatorActivities[saved.state.operatorId].length===2,'新增活动进入当前运营商列表');const addedId=saved.currentActivityId;ok(d.querySelector('.activity-list-table'),'保存返回活动列表');ok(d.querySelectorAll('.activity-switch').length===2,'每条活动都有独立开关');ok(!d.querySelector('.activity-actions [data-action="activity-toggle"]'),'操作列没有重复启停按钮');
 d.querySelector('.activity-switch[aria-checked="true"]').click();ok(d.querySelectorAll('.activity-switch[aria-checked="true"]').length===0,'关闭活动后无活动开启');click('[data-role="sender"]');click('[data-scene="home"]');ok(!d.querySelector('.home-banner'),'无开启活动时隐藏横幅');click('[data-action="reopen"]');ok(!d.querySelector('.popup-scene [role="dialog"]'),'无开启活动时不弹窗');
 click('[data-role="admin"]');d.querySelector('.activity-switch[aria-checked="false"]').click();ok(d.querySelectorAll('.activity-switch[aria-checked="true"]').length===1,'可通过开关启用活动');d.querySelector('.activity-switch[aria-checked="false"]').click();ok(d.querySelectorAll('.activity-switch[aria-checked="true"]').length===1,'禁止同时开启同一运营商的第二活动');
 const edit=d.querySelector('[data-action="activity-edit"][data-id="'+addedId+'"]');ok(edit,'列表提供编辑操作');edit.click();has('编辑活动配置');d.querySelector('[name="target"]').value='99';d.querySelector('#config-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));has('活动配置已保存');ok(d.querySelector('.activity-list-table').textContent.includes('₹99.00'),'编辑配置更新对应活动');
 click('[data-role="sender"]');click('[data-scene="home"]');ok(d.querySelector('.home-banner'),'重新开启后恢复用户横幅');click('[data-role="admin"]');change('#admin-access','readonly');ok(d.querySelector('[data-action="activity-add"]').disabled,'只读角色不能新增');ok(d.querySelector('.activity-switch').disabled,'只读角色不能启停');ok(d.querySelector('[data-action="activity-edit"]').disabled,'只读角色不能编辑');
 for(const scene of ['records','rewards','stats']){click('[data-scene="'+scene+'"]');has(scene==='records'?'注册助力':scene==='rewards'?'已到账':'实际到账金额');}
 click('[data-action="new-cycle"]');has('第 2 期');click('[data-action="packet"]');click('[data-action="open"]');
 click('[data-role="helper"]');has('new friends');
 click('[data-role="sender"]');click('[data-action="reopen"]');ok(d.querySelector('[role="dialog"]'),'首次触发自动弹窗');click('[data-action="close-modal"]');click('[data-action="reopen"]');ok(!d.querySelector('[role="dialog"]'),'间隔内不弹出');click('[data-action="hour"]');click('[data-action="reopen"]');ok(d.querySelector('[role="dialog"]'),'间隔后再次打开触发');click('[data-action="close-modal"]');
 change('#preset','expired');has('This reward has expired');click('[data-action="reopen"]');ok(!d.querySelector('[role="dialog"]'),'失效后停止弹窗');
 click('[data-role="helper"]');has('This invitation reward has ended');click('[data-action="new-friend"]');ok(d.querySelector('[data-action="h5-start"]'),'失效链接仍有注册入口');click('[data-action="h5-start"]');has('Create your Kama account');
 const prd=new JSDOM(fs.readFileSync(path.join(__dirname,'prd.html'),'utf8'),{runScripts:'outside-only',virtualConsole:vc});
 prd.window.eval(fs.readFileSync(path.join(__dirname,'rules.js'),'utf8'));
 const inline=[...prd.window.document.querySelectorAll('script:not([src])')].at(-1).textContent;prd.window.eval(inline);
 ok(prd.window.document.querySelectorAll('.doc-rule').length===36,'PRD 有完整规则');
 for(const r of w.CASH_RULES){const el=prd.window.document.getElementById(r.id);ok(el&&el.textContent.includes(r.body),'PRD规则一致 '+r.id);}
 for(const html of ['index.html','prd.html']){const h=new JSDOM(fs.readFileSync(path.join(__dirname,html),'utf8'));for(const el of h.window.document.querySelectorAll('script[src],link[href]')){const rel=el.getAttribute('src')||el.getAttribute('href');ok(!/^https?:/.test(rel),'没有远程运行依赖');ok(fs.existsSync(path.join(__dirname,rel)),'本地引用存在 '+rel);}h.window.close();}
 assert.deepEqual(errors,[],'页面脚本无阻塞错误');
 console.log(JSON.stringify({result:'PASS',assertions:checks,domErrors:errors,verification:'隔离 DOM 执行与模拟点击；不代表浏览器视觉验收',flows:['36 条规则双向目标','首次首页弹窗与独立场景','邀请H5活动说明','H5手机号/OTP/密码注册及错误','注册后资格不计时','TG未入群/验群成功','TG与推广任务共用次数上限','同任务多次成功与重复回传','App安装登录弹本人红包','关闭弹窗不计时及打开才计时','下一位新好友归属于被邀请人','钱包超时与原单到账','后台配置校验及只读','新周期与弹窗频控','结束链接注册','PRD规则一致','本地资源完整']},null,2));
 prd.window.close();w.close();
}
run().catch(error=>{console.error(error.stack);w.close();process.exitCode=1;});






