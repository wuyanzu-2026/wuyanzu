const assert=require('node:assert/strict');
const E=require('./engine.js');
let count=0;
function ok(v,m){assert.ok(v,m);count++;}
function eq(a,b,m){assert.equal(a,b,m);count++;}

// 1. 默认 4 档校验通过
eq(E.validateTiers(E.DEFAULT_TIERS),'','默认 4 档校验通过');
const sum=E.summarizeTiers(E.DEFAULT_TIERS);
eq(sum.count,4,'默认共 4 档');
eq(sum.minAmount,10,'最低金额 ₹0.1');
eq(sum.maxAmount,550,'最高金额 ₹5.5');

// 2. 1~45 人阶梯递减、1 位小数随机、>40 固定 0.1
for(let i=1;i<=45;i++){
  const res=E.computeServerHelp({
    tiers:E.DEFAULT_TIERS,
    prevCount:i-1,
    remainingGap:5000,
    cycle:1,
    rng:i%2===0?()=>0:()=>0.999999
  });
  eq(res.nth,i,'本期次序 '+i);
  eq(res.rawAmount%10,0,'1 位小数步长');
  if(i<=5){ok(res.rawAmount>=450&&res.rawAmount<=550,'0-5 人 4.5-5.5 随机');}
  else if(i<=10){ok(res.rawAmount>=250&&res.rawAmount<=340,'6-10 人 2.5-3.4 随机');}
  else if(i<=40){ok(res.rawAmount>=50&&res.rawAmount<=140,'11-40 人 0.5-1.4 随机');}
  else{eq(res.rawAmount,10,'>40 人固定 0.1');eq(res.mode,'fixed','固定模式');}
}

// 3. 剩余差额封顶与新一期重置
const capped=E.computeServerHelp({tiers:E.DEFAULT_TIERS,prevCount:0,remainingGap:120,cycle:1,rng:()=>0.5});
eq(capped.rawAmount,500,'原始算出 ₹5.0');
eq(capped.grantedAmount,120,'受剩余差额封顶实际发放 ₹1.20');
eq(capped.cappedByGap,true,'标记已触发差额封顶');
eq(capped.remainingGapAfter,0,'发放后剩余差额为 0');

const newCycle=E.computeServerHelp({tiers:E.DEFAULT_TIERS,prevCount:0,remainingGap:2000,cycle:2,rng:()=>0});
eq(newCycle.cycle,2,'新一期');
eq(newCycle.nth,1,'新一期重置从第 1 人起算');
eq(newCycle.grantedAmount,450,'新一期第 1 人命中 0-5 档下限 ₹4.5');

// 4. 阶梯校验边界拦截
ok(E.validateTiers([]),'空阶梯拦截');
const badStart=E.clone(E.DEFAULT_TIERS);badStart[0].minCount=1;ok(E.validateTiers(badStart),'首档须从 0 起');
const gap=E.clone(E.DEFAULT_TIERS);gap[1].minCount=7;ok(E.validateTiers(gap),'区间断层拦截');
const overlap=E.clone(E.DEFAULT_TIERS);overlap[1].minCount=5;ok(E.validateTiers(overlap),'区间重叠拦截');
const closedLast=E.clone(E.DEFAULT_TIERS);closedLast[3].maxCount=100;ok(E.validateTiers(closedLast),'末档须无上限');
const badDp=E.clone(E.DEFAULT_TIERS);badDp[0].minAmount=455;ok(E.validateTiers(badDp),'超过 1 位小数拦截');
const badOrder=E.clone(E.DEFAULT_TIERS);badOrder[1].minAmount=400;badOrder[1].maxAmount=250;ok(E.validateTiers(badOrder),'最小大于最大拦截');
const zeroAmt=E.clone(E.DEFAULT_TIERS);zeroAmt[3].minAmount=0;zeroAmt[3].maxAmount=0;ok(E.validateTiers(zeroAmt),'0 元拦截');

console.log(JSON.stringify({result:'PASS',assertions:count},null,2));
