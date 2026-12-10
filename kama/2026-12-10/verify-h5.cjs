const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {JSDOM}=require(process.env.KAMA_DOM_MODULE||'C:/Users/Administrator/.codex/tmp/kama-cash-dom-validation/node_modules/jsdom');
const html=fs.readFileSync(path.join(__dirname,'index.html'),'utf8');
const STORAGE_KEY='kama-cash-review-v4-1';
function boot(cache){const d=new JSDOM(html,{url:'https://kama-prototype.invalid',runScripts:'outside-only',pretendToBeVisual:true});d.window.HTMLElement.prototype.scrollIntoView=function(){};if(cache)d.window.sessionStorage.setItem(STORAGE_KEY,cache);for(const f of ['task-catalog.js','engine.js','rules.js','app.js'])d.window.eval(fs.readFileSync(path.join(__dirname,f),'utf8'));return d;}
const d=boot(),w=d.window,doc=w.document;let n=0;
const click=q=>{assert.ok(doc.querySelector(q),'缺少元素：'+q);doc.querySelector(q).click();n++;};
const fill=(q,v)=>{const el=doc.querySelector(q);assert.ok(el,'缺少输入框：'+q);el.value=v;el.dispatchEvent(new w.Event('input',{bubbles:true}));};
async function run(){
  click('[data-scene="home"]');click('[data-scene="packet"]');click('[data-scene="share"]');
  click('[data-role="helper"]');click('[data-scene="h5Landing"]');
  assert.ok(doc.querySelector('.h5-browser'));n++;
  click('[data-action="h5-start"]');
  fill('#h5-phone','9876543210');click('[data-action="h5-send-otp"]');fill('#h5-otp','123456');fill('#h5-password','demo123');click('[data-action="h5-submit-register"]');
  await new Promise(r=>setTimeout(r,390));
  const cache=w.sessionStorage.getItem(STORAGE_KEY);
  assert.ok(cache&&!cache.includes('demo123'),'密码不持久化');n++;
  const r=boot(cache),rd=r.window.document;
  assert.ok(rd.querySelector('.h5-result'),'刷新保留H5任务结果');n++;
  assert.ok(rd.querySelector('.h5-entitlement'),'刷新保留个人红包资格区');n++;
  assert.ok(!rd.querySelector('.h5-entitlement').textContent.includes('₹38.88'),'H5不展示个人红包初始进度');n++;
  const c=JSON.parse(cache);
  assert.equal(c.state.giftEntitlements[c.state.friends[0].userId].opened,false);n++;
  r.window.close();w.close();
  console.log(JSON.stringify({result:'PASS',assertions:n,checks:['H5英文浏览器场景标识','H5直接注册','刷新状态恢复','不持久化密码','注册后资格不计时','H5不展示本人进度']}));
}
run().catch(e=>{console.error(e);w.close();process.exitCode=1;});
