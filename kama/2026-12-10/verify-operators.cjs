const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const {JSDOM}=require(process.env.KAMA_DOM_MODULE||'C:/Users/Administrator/.codex/tmp/kama-cash-dom-validation/node_modules/jsdom');
const E=require(path.join(__dirname,'engine.js'));let checks=0;
const STORAGE_KEY='kama-cash-review-v4-1';
function ok(value,message){assert.ok(value,message);checks++;}
function boot(cache){const dom=new JSDOM(fs.readFileSync(path.join(__dirname,'index.html'),'utf8'),{url:'https://kama-prototype.invalid',runScripts:'outside-only',pretendToBeVisual:true});dom.window.HTMLElement.prototype.scrollIntoView=function(){};dom.window.confirm=()=>true;if(cache)dom.window.sessionStorage.setItem(STORAGE_KEY,cache);for(const p of ['task-catalog.js','engine.js','rules.js','app.js'])dom.window.eval(fs.readFileSync(path.join(__dirname,p),'utf8'));return dom;}
const a=E.create('OP-A'),b=E.create('OP-B');b.config.target=6000;b.config.registration=500;b.config.taskCap=5;
E.open(a);E.open(b);const fa=E.friend(a),fb=E.friend(b);E.register(a);E.register(b);
ok(a.packet.progress===4188&&b.packet.progress===4388,'运营商奖励各自按配置计入');
ok(b.users[fb.userId].operatorId==='OP-B'&&b.giftEntitlements[fb.userId].operatorId==='OP-B','注册账号和个人奖励资格继承运营商');
ok(a.packet.operatorId==='OP-A'&&b.packet.operatorId==='OP-B','红包归属运营商正确');
fa.operatorId='OP-B';const before=a.packet.progress;ok(!E.canHelp(a).ok&&!E.submit(a,'P12:task_success').ok&&a.packet.progress===before,'引擎拒绝跨运营商助力');
const foreign=E.friend(a);foreign.operatorId='OP-B';ok(!E.register(a).ok&&!foreign.registered,'引擎拒绝跨运营商注册');
const aFresh=E.create('OP-A'),bFresh=E.create('OP-B');bFresh.config.activityEnabled=false;
ok(!E.popup(bFresh)&&E.popup(aFresh),'无进行中红包时活动启停在运营商间独立');
const dom=boot(),w=dom.window,d=w.document;
const click=q=>{const e=d.querySelector(q);assert.ok(e,q);e.click();};
const change=(q,value)=>{const e=d.querySelector(q);assert.ok(e,q);e.value=value;e.dispatchEvent(new w.Event('change',{bubbles:true}));};
const snapshot=()=>JSON.parse(w.sessionStorage.getItem(STORAGE_KEY));
click('[data-role="admin"]');ok(d.querySelectorAll('.activity-list-table tbody tr').length===1,'旧单活动迁移为当前运营商默认活动');
change('#admin-operator','OP-B');click('[data-action="activity-edit"]');
d.querySelector('[name="target"]').value='65';d.querySelector('[name="registration"]').value='5';d.querySelector('#config-form').dispatchEvent(new w.Event('submit',{bubbles:true,cancelable:true}));
let data=snapshot();ok(data.operatorActivities['OP-B'][0].state.config.target===6500&&data.operatorActivities['OP-B'][0].state.config.registration===500,'后台编辑保存运营商 B 活动配置');
change('#admin-operator','OP-A');ok(d.querySelector('.activity-list-table').textContent.includes('₹50.00'),'运营商 A 配置保持独立');
click('[data-role="sender"]');click('[data-scene="packet"]');click('[data-scene="share"]');
ok(new URL(d.querySelector('#invite-link').textContent).searchParams.get('operator')==='OP-A','分享链接带运营商归属');
click('[data-role="helper"]');click('[data-scene="h5Landing"]');click('[data-action="h5-start"]');click('[data-action="h5-submit-register"]');
setTimeout(()=>{try{
 const saved=snapshot(),aState=saved.operatorActivities['OP-A'][0].state,bState=saved.operatorActivities['OP-B'][0].state;
 ok(aState.friends[0].operatorId==='OP-A'&&aState.users[aState.friends[0].userId].operatorId==='OP-A','H5 注册继承邀请人的运营商');
 ok(aState.packet.progress===4188&&!bState.packet,'新用户助力仅记入邀请活动');
 const restored=boot(w.sessionStorage.getItem(STORAGE_KEY)),rd=restored.window.document;
 rd.querySelector('[data-role="admin"]').click();rd.querySelector('#admin-operator').value='OP-B';rd.querySelector('#admin-operator').dispatchEvent(new restored.window.Event('change',{bubbles:true}));
 ok(rd.querySelector('.activity-list-table').textContent.includes('₹65.00'),'刷新后恢复运营商 B 配置');
 ok(JSON.parse(restored.window.sessionStorage.getItem(STORAGE_KEY)).operatorActivities['OP-A'][0].state.friends[0].registered,'刷新后恢复运营商 A 参与数据');
 restored.window.close();w.close();console.log(JSON.stringify({result:'PASS',assertions:checks,checks:['运营商配置隔离','账号自动匹配','邀请链接和注册归属继承','跨运营商助力拦截','刷新恢复']}));
 }catch(error){console.error(error);w.close();process.exitCode=1;}},400);
