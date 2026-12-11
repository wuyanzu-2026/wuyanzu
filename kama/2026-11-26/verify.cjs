const assert=require('node:assert/strict');
const E=require('./engine.js');
let count=0;
function ok(value,msg){assert.ok(value,msg);count++;}
function eq(a,b,msg){assert.equal(a,b,msg);count++;}
function setup(){const s=E.create();E.open(s);E.friend(s);return s;}
function task(s,id='P12:task_success'){const r=E.submit(s,id);ok(r.ok,'可提交任务');return E.callback(s,r.order.id);}
function ready(){const s=setup();E.register(s);for(let i=0;i<3;i++)task(s);E.friend(s);E.register(s);return s;}
{
 const s=setup();eq(s.packet.progress,3888);eq(s.packet.claimEnd-s.packet.openedAt,96*E.hour);ok(!E.open(s).ok,'本期不重开');
 eq(E.register(s).amount,300);eq(s.packet.progress,4188);ok(!E.register(s).ok);eq(s.packet.progress,4188);
 const o=E.submit(s,'P12:task_success');ok(o.ok);eq(s.packet.progress,4188,'提交不增加进度');eq(E.callback(s,o.order.id).amount,200);eq(E.active(s).taskCount,1);ok(!E.callback(s,o.order.id).ok);eq(E.active(s).taskCount,1);
 task(s);task(s);eq(E.active(s).taskCount,3);ok(!E.submit(s,'P12:task_success').ok);eq(s.packet.progress,4788);
 E.friend(s);eq(E.register(s).amount,212,'最后注册助力补差');eq(s.packet.progress,5000);eq(E.status(s),'ready');ok(s.now<s.packet.helpEnd,'提前达标');ok(E.claim(s).ok);eq(E.status(s),'pending');ok(!E.claim(s).ok);E.settle(s,false);eq(E.status(s),'review');const pay=s.packet.payout.id;ok(!E.claim(s).ok);ok(E.settle(s).ok);eq(s.packet.payout.id,pay);eq(E.status(s),'paid');eq(s.packet.payout.amount,5000);ok(!E.settle(s).ok);ok(!E.popup(s));
}
for(const kind of ['old','previous','other']){const s=setup();E.friend(s,kind);ok(!E.eligible(s).ok,kind+'不能助力');ok(!E.submit(s,'P12:task_success').ok);eq(s.packet.progress,3888);}
{
 const s=setup();E.register(s);const o=E.submit(s,'P12:task_success').order;E.advance(s,24);ok(!E.callback(s,o.id).ok);eq(s.packet.progress,4188);eq(E.active(s).taskCount,0);eq(E.status(s),'expired');ok(!E.popup(s));ok(!E.open(s).ok);
}
{
 const s=ready();const cutoff=s.packet.claimEnd;E.advance(s,25);eq(E.status(s),'ready');eq(s.packet.claimEnd,cutoff);s.now=cutoff;eq(E.status(s),'claimExpired');ok(!E.claim(s).ok);ok(!E.popup(s));
}
{
 const s=ready();E.claim(s);s.now=s.packet.claimEnd+E.hour;eq(E.status(s),'pending','已申请单跨截止继续核对');ok(E.settle(s).ok);eq(E.status(s),'paid');
}
{
 const s=E.create();s.config.end=s.now+E.hour;E.open(s);E.advance(s,2);ok(!E.admitted(s));E.friend(s);ok(E.register(s).amount>0,'整体档期结束后个人期限内仍可助力');ok(task(s).ok);eq(E.status(s),'progress');
}
{
 const s=setup();E.register(s);const old=E.active(s).id;E.nextCycle(s);ok(E.open(s).ok);s.activeFriend=old;ok(!E.eligible(s).ok);ok(!E.submit(s,'P12:task_success').ok);E.friend(s);ok(E.register(s).amount>0);ok(task(s).ok);eq(s.archives.length,1);
}
{
 const s=E.create();ok(E.popup(s));ok(!E.popup(s));E.advance(s,1);ok(E.popup(s));E.open(s);s.now=s.packet.helpEnd;ok(!E.popup(s));
}
{
 const s=setup();E.register(s);const oldTarget=s.packet.config.target;s.config.target=9000;eq(s.packet.config.target,oldTarget,'已开红包规则快照');
 ok(!E.submit(s,'TASK-NOT-CONFIGURED').ok);const o=E.submit(s,'P12:task_success').order;ok(!E.callback(s,o.id,false).ok);eq(E.active(s).taskCount,0);eq(s.packet.progress,4188);ok(task(s).ok,'失败后可再次完成同任务');
}
{
 const s=ready();E.friend(s);const r=E.register(s);ok(r.ok,'达标后的分享链接仍可注册');eq(r.amount,0);eq(s.packet.progress,5000);
}
{
 const c=E.clone(E.defaults);eq(E.validate(c),'');
 for(const [key,value] of [['initial',c.target],['target',-1],['registration',0],['taskCap',1.5],['popupMinutes',0],['end',c.start]]){const bad=E.clone(c);bad[key]=value;ok(E.validate(bad),key+'校验');}
 const noTasks=E.clone(c);noTasks.taskItems=[];ok(E.validate(noTasks),'无任务行校验阻断');
 const emptyRow=E.clone(c);emptyRow.taskItems=[{type:'novice',taskId:''}];ok(E.validate(emptyRow),'空任务行校验阻断');
 const dupNovice=E.clone(c);dupNovice.taskItems=[{type:'novice',taskId:'NOVICE:2'},{type:'novice',taskId:'NOVICE:2'}];ok(E.validate(dupNovice).includes('不可重复'),'同一新手任务不可重复添加');
 const dupProduct=E.clone(c);dupProduct.taskItems=[{type:'product',taskId:'P12:task_success'},{type:'product',taskId:'P12:task_success'}];ok(E.validate(dupProduct).includes('不可重复'),'同一产品同一事件不可重复添加');
 const hiddenNovice=E.clone(c);hiddenNovice.taskItems=[{type:'novice',taskId:'NOVICE:1'}];ok(E.validate(hiddenNovice,{enabledNoviceIds:new Set(['NOVICE:2','NOVICE:3','NOVICE:78']),enabledProductIds:new Set(['P12:task_success'])}).includes('未开启'),'未开启新手任务不可保存');
 const disabledProd=E.clone(c);disabledProd.taskItems=[{type:'product',taskId:'P30:legacy_disabled'}];ok(E.validate(disabledProd,{enabledNoviceIds:new Set(['NOVICE:2']),enabledProductIds:new Set(['P12:task_success'])}).includes('未开启'),'未开启三方事件不可保存');
}
{
 const s=E.create();s.config.initial=4500;s.config.registration=100;s.config.taskAmount=300;E.open(s);E.friend(s);E.register(s);task(s);eq(task(s).amount,100,'最后任务助力只补差');eq(s.packet.progress,5000);eq(E.active(s).taskCount,2);
}
{
 const s=setup();E.register(s);const oldPacket=s.packet.id,order=E.submit(s,'P12:task_success').order;E.nextCycle(s);E.open(s);ok(E.callback(s,order.id).ok,'原周期个人期限内回传仍归入原红包');eq(s.packet.progress,3888,'不得转入新周期');eq(s.archives.find(p=>p.id===oldPacket).progress,4388);ok(!E.eligible(s).ok,'原好友仍不能贡献新周期');eq(s.events[0].cycle,1,'记录保持原周期归属');
}
{
 const s=ready();E.claim(s);const old=s.packet.id;E.nextCycle(s);E.open(s);ok(E.settle(s,true,old).ok,'已申请原单在新周期开启后仍可到账');eq(E.status(s,s.archives[0]),'paid');eq(s.packet.payout,null);eq(s.events[0].cycle,1);
}
{
 const s=setup();const fr=E.friend(s);eq(E.register(s).amount,300);eq(fr.taskCount,0);eq(E.telegramVerify(s,'not_joined').ok,false);eq(fr.taskCount,0);eq(fr.tgState,'not_joined');eq(E.telegramVerify(s,'service_error').ok,false);eq(fr.taskCount,0);eq(fr.tgState,'service_error');ok(E.telegramVerify(s,'joined').ok,'机器人验群通过');eq(fr.taskCount,1);eq(fr.tgHelped,true);ok(!E.telegramVerify(s,'joined').ok,'重复验群不重复助力');eq(fr.taskCount,1);for(let i=0;i<2;i++){const o=E.submit(s,'P12:task_success').order;ok(E.callback(s,o.id).ok);}eq(fr.taskCount,3);ok(!E.submit(s,'P12:task_success').ok,'TG与推广任务共享上限');eq(s.packet.progress,4788);
}
{
 const s=setup();const aPacket=s.packet;const b=E.friend(s);ok(E.register(s).ok);const bId=b.userId;eq(s.users[bId].referrer,'A');ok(E.openOwn(s,b).ok,'被邀请人可开自己的红包');eq(s.account,bId);eq(s.packet.owner,bId);eq(aPacket.progress,4188);const c=E.friend(s);eq(c.sponsorId,bId,'C归属B');eq(E.register(s).amount,300);eq(s.packet.progress,4188,'C注册只增加B的红包');eq(aPacket.progress,4188,'不改变B对A的上级关系');ok(E.telegramVerify(s,'joined').ok,'C可为B完成TG助力');eq(s.packet.progress,4388);eq(aPacket.progress,4188);
}
{
 const s=E.create();ok(E.firstHome(s),'首次进入首页展示弹窗');ok(!E.firstHome(s),'本期首页不重复首次展示');ok(!E.popup(s),'间隔未到不再次展示');E.advance(s,1);ok(E.popup(s),'配置间隔后下次首页检查可展示');E.open(s);s.now=s.packet.helpEnd;ok(!E.popup(s),'失效后不展示');const other=E.create();E.open(other,'A');ok(E.firstHome(other),'A首次展示');other.now+=E.hour;ok(!E.popup(other,{safeToInterrupt:false}),'流程中延后弹窗');ok(E.popup(other),'回首页安全点再检查');other.account='B';ok(E.firstHome(other),'不同账号独立首次展示');
}
{
 const s=setup(),a=s.packet,b=E.active(s);const registerTime=s.now;ok(E.register(s).ok);eq(E.packetFor(s,b.userId),null,'H5注册不建立已开红包');eq(s.giftEntitlements[b.userId].opened,false);eq(a.progress,4188);const granted=s.giftEntitlements[b.userId].grantedAt;E.advance(s,5);ok(E.loginAs(s,b.userId).ok,'安装后登录');eq(E.packetFor(s,b.userId),null,'登录展示弹窗不建立已开红包');eq(s.giftEntitlements[b.userId].opened,false);E.advance(s,2);const openAt=s.now;ok(E.openOwn(s,b).ok);eq(s.packet.openedAt,openAt);eq(s.packet.helpEnd,openAt+24*E.hour);eq(s.packet.claimEnd,openAt+96*E.hour);eq(granted,registerTime);const id=s.packet.id;E.advance(s,1);ok(E.loginAs(s,b.userId).ok);ok(E.openOwn(s,b).ok);eq(s.packet.id,id,'重复登录打开同一红包');eq(s.packet.openedAt,openAt,'重复打开不重置计时');eq(s.users[b.userId].referrer,'A');eq(a.progress,4188,'登录及开包不重复计入A助力');
}
{
 const s=ready(),before=s.packet.progress,b=E.friend(s);ok(E.register(s).ok,'结束链接仍可注册');eq(s.packet.progress,before);ok(s.giftEntitlements[b.userId]);eq(E.packetFor(s,b.userId),null);ok(!E.register(s).ok,'重复注册不重复资格');
}
{
 const s=ready();ok(E.popup(s),'达标后首次强提醒弹出');ok(!E.popup(s),'达标后 24 小时内不重复弹出');E.advance(s,23);ok(!E.popup(s),'未满 24 小时仍不弹出');E.advance(s,1);ok(E.popup(s),'满 24 小时再次强提醒弹出');E.claim(s);ok(!E.popup(s),'申请领取后停止弹窗');
}
console.log(JSON.stringify({result:'PASS',assertions:count,coverage:['红包及既有规则','H5注册立即助力与资格分离','App登录/关闭不计时','App打开才计时及重复打开','TG机器人验群失败与成功','TG/推广任务共享次数上限','被邀请人自开红包与新邀请归属','首次弹窗与后续分钟频控','达标每24小时强提醒1次','新旧周期','领取时限及原单核对','金额与配置校验']},null,2));

