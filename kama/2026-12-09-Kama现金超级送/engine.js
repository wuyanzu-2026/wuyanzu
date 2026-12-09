(function(root){
  'use strict';
  const hour=3600000,minute=60000,at=v=>Date.parse(v);
  const defaultTaskItems=[
    {type:'novice',taskId:'NOVICE:2',taskKey:'join_tg_channel',label:'Join Our Telegram Channel'},
    {type:'product',taskId:'P12:task_success',productId:12,event:'task_success',label:'UMoney · 做任务成功'},
    {type:'product',taskId:'P30:task_success',productId:30,event:'task_success',label:'RupeeMint12 · 做任务成功'}
  ];
  const defaults={
    name:'现金超级送 · 第一期',
    start:at('2026-12-09T00:00:00+05:30'),
    end:at('2026-12-16T23:59:00+05:30'),
    launch:at('2026-12-09T00:00:00+05:30'),
    initial:3888,target:5000,registration:300,taskAmount:200,taskCap:3,
    helpHours:24,claimHours:72,popupMinutes:60,
    activityEnabled:true,
    taskItems:defaultTaskItems,
    tgTaskEnabled:true,
    tgTaskName:'Join Our Telegram Channel',
    tasks:['P12:task_success','P30:task_success']
  };
  const clone=x=>JSON.parse(JSON.stringify(x));
  const packetKey=(user,cycle)=>String(user)+'|'+String(cycle);

  function normalizeConfigTasks(c){
    if(Array.isArray(c.taskItems)){
      const items=c.taskItems;
      c.tasks=items.filter(x=>x.type==='product'&&x.taskId).map(x=>x.taskId);
      const tg=items.find(x=>x.type==='novice'&&(x.taskKey==='join_tg_channel'||x.taskId==='NOVICE:2'||x.taskId==='NOVICE:102'));
      c.tgTaskEnabled=!!tg;
      c.tgTaskName=tg?.label||'Join Our Telegram Channel';
      return items;
    }
    const items=[];
    if(c.tgTaskEnabled)items.push({type:'novice',taskId:'NOVICE:2',taskKey:'join_tg_channel',label:c.tgTaskName||'Join Our Telegram Channel'});
    for(const key of (c.tasks||[]))items.push({type:'product',taskId:key});
    c.taskItems=items;
    return items;
  }

  function create(operatorId='OP-A'){
    const cfg=clone(defaults);
    if(operatorId==='OP-B'){
      cfg.taskItems=[
        {type:'novice',taskId:'NOVICE:102',taskKey:'join_tg_channel',label:'Join Operator B Telegram Channel'},
        {type:'product',taskId:'P12:task_success',productId:12,event:'task_success',label:'UMoney · 做任务成功'}
      ];
    }
    normalizeConfigTasks(cfg);
    return {
      operatorId,
      now:at('2026-12-09T10:00:00+05:30'),
      config:cfg,
      cycle:1,
      packet:null,
      packetStore:{},
      archives:[],
      users:{A:{id:'A',operatorId,name:'发起人 A',registeredAt:cfg.launch,referrer:null}},
      giftEntitlements:{},
      friends:[],
      orders:[],
      events:[],
      lastPopup:null,
      lastPopupByUser:{},
      popupShown:false,
      popupShownUsers:{},
      seq:0,
      activeFriend:null,
      account:'A'
    };
  }

  function lookup(s,id,cycle){return [...Object.values(s.packetStore),...s.archives].find(p=>p&&p.id===id&&p.cycle===cycle);}
  function packetFor(s,user=s.account,cycle=s.cycle){return s.packetStore[packetKey(user,cycle)]||null;}
  function sync(s,user=s.account){s.account=user;s.packet=packetFor(s,user,s.cycle);return s.packet;}
  function allPackets(s){return [...Object.values(s.packetStore),...s.archives];}
  function status(s,p=packetFor(s)){if(!p)return 'unopened';if(p.payout?.status==='paid')return 'paid';if(p.payout)return p.payout.status==='error'?'review':'pending';if(p.progress>=p.config.target)return s.now>=p.claimEnd?'claimExpired':'ready';return s.now>=p.helpEnd?'expired':'progress';}
  function result(ok,message,extra={}){return {ok,message,...extra};}
  function log(s,type,message,extra={}){s.events.unshift({id:'EV-'+(++s.seq),at:s.now,type,message,operatorId:s.operatorId,cycle:extra.cycle??s.cycle,...extra});}
  function admitted(s){return s.now>=s.config.start&&s.now<s.config.end;}
  function open(s,user=s.account){const existing=packetFor(s,user,s.cycle);if(existing){sync(s,user);return result(false,'本期已经开过红包，不能重新开包。',{packet:existing});}if(!admitted(s))return result(false,'本期暂未开放新红包。');normalizeConfigTasks(s.config);const cfg=clone(s.config),p={id:'PK-'+s.cycle+'-'+user+'-'+(++s.seq),owner:user,operatorId:s.operatorId,cycle:s.cycle,openedAt:s.now,helpEnd:s.now+cfg.helpHours*hour,claimEnd:s.now+(cfg.helpHours+cfg.claimHours)*hour,config:cfg,progress:cfg.initial,helps:[],payout:null};s.packetStore[packetKey(user,s.cycle)]=p;sync(s,user);log(s,'open','开红包，初始进度已登记',{owner:user,cycle:s.cycle});return result(true,'红包已开启，邀请新好友继续攒现金。',{packet:p});}
  function friend(s,kind='new'){const id='F'+String(++s.seq).padStart(3,'0'),owner=s.account,registered=kind!=='new',f={id,operatorId:s.operatorId,userId:null,name:'好友 '+id,registered,registeredAt:kind==='old'?s.config.launch-hour:kind==='previous'?s.config.launch+minute:s.now,sponsorId:kind==='other'?'OTHER':owner,cycle:kind==='previous'?s.cycle-1:s.cycle,kind,registrationUsed:false,taskCount:0,taskCounts:{},tgState:'not_joined',tgHelped:false,noviceDone:{}};if(registered){f.userId='U-'+id;s.users[f.userId]={id:f.userId,operatorId:f.operatorId,name:f.name,registeredAt:f.registeredAt,referrer:f.sponsorId};}s.friends.push(f);s.activeFriend=id;return f;}
  function taskCount(f,cycle){return f?.taskCounts?.[cycle]??(f?.cycle===cycle?f?.taskCount??0:0);}
  const active=s=>s.friends.find(f=>f.id===s.activeFriend);
  function sponsorPacket(s,f=active(s)){return f?packetFor(s,f.sponsorId,f.cycle):null;}
  function eligible(s,f=active(s),cycle=s.cycle,packet=null){if(f&&(f.operatorId!==s.operatorId||(packet&&packet.operatorId!==s.operatorId)))return result(false,'运营商归属不匹配，不能跨运营商助力。');if(!f||!f.registered)return result(false,'注册 Kama 后自动计入注册助力。');if(f.registeredAt<s.config.launch)return result(false,'该账号在功能上线前注册，不能贡献助力。');if(f.cycle!==cycle||(packet&&packet.cycle!==cycle))return result(false,'新一期需要邀请新的好友，之前周期的好友不能继续助力。');if(!packet)return result(false,'发起人尚未开启红包。');if(f.sponsorId!==packet.owner)return result(false,'该账号由其他人邀请注册，不能为当前发起人助力。');return result(true,'符合本期新好友资格');}
  function canHelp(s,f=active(s),p=sponsorPacket(s,f)){if(!p)return result(false,'发起人尚未开启红包。');const e=eligible(s,f,p.cycle,p);if(!e.ok)return e;const st=status(s,p);if(st!=='progress')return result(false,st==='expired'?'该红包已失效。':st==='claimExpired'?'该红包领取已过期。':st==='paid'?'该红包已领取。':'该红包已达标，无需助力。');return result(true,'可以助力');}
  function credit(s,f,kind,configured,ref,p=sponsorPacket(s,f)){if(!p)return result(false,'发起人尚未开启红包。');const amount=Math.min(configured,p.config.target-p.progress);if(amount<=0)return result(false,'红包已达标，无需助力。');p.progress+=amount;p.helps.unshift({id:'HP-'+(++s.seq),friend:f.id,friendUser:f.userId,name:f.name,kind,amount,configured,at:s.now,ref});if(p.progress===p.config.target)p.reachedAt=s.now;log(s,kind,kind==='registration'?'注册助力已自动计入':'任务助力已计入',{owner:p.owner,friend:f.id,amount,ref,cycle:p.cycle});return result(true,kind==='registration'?'注册成功，已自动帮好友增加 '+money(amount)+'。':'验证成功，已为好友增加 '+money(amount)+'。',{amount,packet:p});}
  function money(v){return '₹'+(Number(v||0)/100).toFixed(2);}
  function register(s){const f=active(s)||friend(s);if(f.operatorId!==s.operatorId)return result(false,'邀请归属不匹配，不能跨运营商注册或助力。');if(f.registered)return result(false,'该账号已注册，无需重复注册。');f.registered=true;f.registeredAt=s.now;f.userId='U-'+f.id;s.users[f.userId]={id:f.userId,operatorId:f.operatorId,name:f.name,registeredAt:s.now,referrer:f.sponsorId};s.giftEntitlements[f.userId]={userId:f.userId,operatorId:f.operatorId,cycle:s.cycle,grantedAt:s.now,opened:false,packetId:null};log(s,'register','好友通过 H5 注册成功；本人红包资格已记录',{friend:f.id,userId:f.userId,referrer:f.sponsorId,cycle:f.cycle});const p=sponsorPacket(s,f),e=eligible(s,f,f.cycle,p);if(!e.ok||status(s,p)!=='progress')return result(true,'注册成功。'+(e.ok?'该红包不再接收助力。':e.message),{amount:0,userId:f.userId,giftEligible:true});if(f.registrationUsed)return result(false,'注册助力已记录，不会重复计入。');f.registrationUsed=true;const creditResult=credit(s,f,'registration',p.config.registration,'REG-'+f.id,p);return {...creditResult,userId:f.userId,giftEligible:true};}
  function submit(s,task){const f=active(s),p=sponsorPacket(s,f),e=canHelp(s,f,p);if(!e.ok)return e;if(taskCount(f,p.cycle)>=p.config.taskCap)return result(false,'本期任务助力次数已用完。');normalizeConfigTasks(p.config);if(!p.config.tasks.includes(task))return result(false,'该任务不在本期指定任务范围内。');if(s.orders.some(o=>o.friend===f.id&&o.cycle===p.cycle&&o.status==='pending'))return result(false,'已有任务等待确认，请先查看确认结果。');const order={id:'TASKORDER-'+(++s.seq),operatorId:s.operatorId,task,friend:f.id,cycle:p.cycle,packet:p.id,submittedAt:s.now,status:'pending'};s.orders.push(order);log(s,'submit','推广任务已提交，等待合作产品确认',{friend:f.id,ref:order.id,cycle:p.cycle});return result(true,'已提交，等待有效成功回传；此时不会增加助力。',{order});}
  function callback(s,id,success=true){const o=s.orders.find(x=>x.id===id);if(!o)return result(false,'未找到任务提交记录。');if(o.status!=='pending')return result(false,'该完成记录已处理，重复回传不重复计次。');o.callbackAt=s.now;if(!success){o.status='rejected';log(s,'task-failed','推广任务未通过，不计助力',{ref:id,cycle:o.cycle});return result(false,'任务未通过，本笔不计入助力。');}o.status='confirmed';const f=s.friends.find(x=>x.id===o.friend),p=lookup(s,o.packet,o.cycle);if(!p){o.reason='未找到原周期红包';return result(false,o.reason);}const e=canHelp(s,f,p);if(!e.ok){o.reason=e.message;log(s,'not-counted',e.message,{ref:id,cycle:o.cycle});return result(false,e.message+' 此回传不计助力。');}if(taskCount(f,p.cycle)>=p.config.taskCap){o.reason='次数已满';return result(false,'本期任务助力次数已用完。');}f.taskCounts[p.cycle]=taskCount(f,p.cycle)+1;if(f.cycle===p.cycle)f.taskCount=f.taskCounts[p.cycle];o.counted=true;const r=credit(s,f,'task',p.config.taskAmount,id,p);o.amount=r.amount;return r;}
  function telegramVerify(s,outcome='joined'){const f=active(s),p=sponsorPacket(s,f);if(!f?.registered)return result(false,'请先通过邀请链接注册 Kama。');if(!p)return result(false,'发起人尚未开启红包。');normalizeConfigTasks(p.config);if(f.tgHelped)return result(false,'TG 入群任务已完成，不会重复助力。');if(!p.config.tgTaskEnabled)return result(false,'本期未配置加入 TG 频道新手任务。');if(outcome==='service_error'){f.tgState='service_error';log(s,'tg-check-error','Telegram 机器人暂时无法验证入群状态',{friend:f.id,cycle:p.cycle});return result(false,'验证服务暂不可用，请稍后重试；本次未增加助力。',{state:f.tgState});}if(outcome==='not_joined'){f.tgState='not_joined';return result(false,'尚未检测到入群，请加入指定频道后重试。',{state:f.tgState});}f.tgState='verified';const e=canHelp(s,f,p);if(!e.ok){f.tgState='verified_not_counted';return result(false,'已确认加入频道，但'+e.message+'，本次不计入红包助力。',{state:f.tgState});}if(taskCount(f,p.cycle)>=p.config.taskCap){f.tgState='verified_not_counted';return result(false,'已确认加入频道，但本期任务助力次数已用完。',{state:f.tgState});}f.tgHelped=true;f.noviceDone=f.noviceDone||{};f.noviceDone['join_tg_channel']=true;f.taskCounts[p.cycle]=taskCount(f,p.cycle)+1;if(f.cycle===p.cycle)f.taskCount=f.taskCounts[p.cycle];const r=credit(s,f,'task',p.config.taskAmount,'TG-'+f.id,p);f.tgState='completed';log(s,'tg-verified','Telegram 机器人确认入群，任务助力已记账',{friend:f.id,owner:p.owner,ref:'TG-'+f.id,cycle:p.cycle});return result(true,r.message,{...r,state:f.tgState});}
  function noviceComplete(s,taskId){const f=active(s),p=sponsorPacket(s,f);if(!f?.registered)return result(false,'请先通过邀请链接注册 Kama。');if(!p)return result(false,'发起人尚未开启红包。');normalizeConfigTasks(p.config);const item=(p.config.taskItems||[]).find(x=>x.type==='novice'&&x.taskId===taskId);if(!item)return result(false,'该新手任务不在本期指定任务范围内。');if(item.taskKey==='join_tg_channel')return telegramVerify(s,'joined');f.noviceDone=f.noviceDone||{};if(f.noviceDone[taskId])return result(false,'该新手任务已完成，不会重复助力。');const e=canHelp(s,f,p);if(!e.ok)return e;if(taskCount(f,p.cycle)>=p.config.taskCap)return result(false,'本期任务助力次数已用完。');f.noviceDone[taskId]=true;f.taskCounts[p.cycle]=taskCount(f,p.cycle)+1;if(f.cycle===p.cycle)f.taskCount=f.taskCounts[p.cycle];const r=credit(s,f,'task',p.config.taskAmount,'NOV-'+taskId+'-'+f.id,p);log(s,'novice-verified','新手任务完成，任务助力已记账',{friend:f.id,owner:p.owner,ref:taskId,cycle:p.cycle});return r;}
  function loginAs(s,userId){if(s.users[userId]?.operatorId!==s.operatorId)return result(false,'账号不属于当前运营商。');if(!s.users[userId])return result(false,'未找到已注册账号。');sync(s,userId);return result(true,'已登录 '+(s.users[userId].name||userId),{userId,entitlement:s.giftEntitlements[userId]||null,packet:s.packet});}
  function openOwn(s,f=active(s)){if(!f?.registered||!f.userId)return result(false,'请先通过 H5 注册并取得红包资格。');const entitlement=s.giftEntitlements[f.userId];if(!entitlement||entitlement.cycle!==s.cycle)return result(false,'本期没有本人红包资格。');const existing=packetFor(s,f.userId,s.cycle);if(existing){sync(s,f.userId);return result(true,'本期已有自己的红包，继续查看。',{packet:existing});}const r=open(s,f.userId);if(r.ok){entitlement.opened=true;entitlement.openedAt=s.now;entitlement.packetId=r.packet.id;log(s,'own-packet-open','用户在 App 打开本人红包，助力倒计时开始',{userId:f.userId,packet:r.packet.id,cycle:s.cycle});}return r;}
  function claim(s){const p=packetFor(s);if(status(s,p)!=='ready')return result(false,p?.payout?'已有领取单，请查询原单结果，不重复发奖。':'当前红包不可领取。');p.payout={id:'PAY-'+(++s.seq),operatorId:s.operatorId,amount:p.config.target,requestedAt:s.now,status:'pending'};log(s,'claim','已申请领取，等待钱包确认',{ref:p.payout.id,owner:p.owner,cycle:p.cycle});return result(true,'领取申请已提交，等待个人钱包确认。');}
  function settle(s,success=true,packetId=packetFor(s)?.id){const packet=allPackets(s).find(x=>x&&x.id===packetId);const p=packet?.payout;if(!p)return result(false,'暂无领取单，请先申请领取。');if(p.status==='paid')return result(false,'该领取单已到账，不重复发奖。');p.status=success?'paid':'error';if(success){p.paidAt=s.now;p.walletId='WL-'+p.id;}log(s,success?'paid':'wallet-review',success?'个人钱包已确认到账':'钱包超时，保留原单待核对',{ref:p.id,owner:packet.owner,cycle:packet.cycle});return result(success,success?'已到账个人钱包。':'钱包暂未确认，正在核对原领取单。');}
  function popup(s,{safeToInterrupt=true}={}){const user=s.account,p=packetFor(s,user),st=status(s,p);if(s.config.activityEnabled===false&&!['progress','ready','pending','review'].includes(st))return false;if(!safeToInterrupt||['paid','expired','claimExpired','pending','review'].includes(st))return false;if(!p&&!admitted(s))return false;if(st==='ready'){const lastReady=s.lastReadyPopupByUser?.[user]??null;if(lastReady!==null&&s.now-lastReady<24*hour)return false;s.lastReadyPopupByUser=s.lastReadyPopupByUser||{};s.lastReadyPopupByUser[user]=s.now;s.lastPopup=s.now;s.popupShown=true;return true;}const interval=(p?.config.popupMinutes??s.config.popupMinutes)*minute,last=s.lastPopupByUser[user]??null;if(last!==null&&s.now-last<interval)return false;s.lastPopup=s.now;s.lastPopupByUser[user]=s.now;s.popupShown=true;s.popupShownUsers[user]=true;return true;}
  function firstHome(s,{safeToInterrupt=true}={}){if(s.popupShownUsers[s.account])return false;return popup(s,{safeToInterrupt});}
  function advance(s,h){s.now+=h*hour;return status(s);}
  function nextCycle(s){for(const p of Object.values(s.packetStore))s.archives.push(clone(p));s.packetStore={};s.cycle++;s.packet=null;s.lastPopup=null;s.lastPopupByUser={};s.popupShown=false;s.popupShownUsers={};s.account='A';s.config.name='现金超级送 · 第'+s.cycle+'期';s.config.start=s.now;s.config.end=s.now+7*24*hour;log(s,'cycle','开启新一期活动，需邀请新好友');return result(true,'已切换新一期。之前好友不能为新红包助力。');}

  function validate(c,catalogOpts=null){
    if(!c.name?.trim())return '请输入活动名称。';
    if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start>=c.end)return '活动开始时间必须早于结束时间。';
    if(!Number.isSafeInteger(c.initial)||c.initial<0||!Number.isSafeInteger(c.target)||c.target<=c.initial)return '初始金额应不小于 0，且低于目标金额；金额最多两位小数。';
    if(![c.registration,c.taskAmount].every(x=>Number.isSafeInteger(x)&&x>0))return '两类助力金额必须大于 0，且最多两位小数。';
    if(![c.taskCap,c.helpHours,c.claimHours,c.popupMinutes].every(x=>Number.isSafeInteger(x)&&x>0))return '次数、小时数和弹窗间隔必须是正整数。';
    const items=Array.isArray(c.taskItems)?c.taskItems:normalizeConfigTasks(clone(c));
    if(!items.length)return '请至少添加 1 条指定推广任务。';
    const seenNovice=new Set(),seenProduct=new Set();
    for(const item of items){
      if(!item||!['novice','product'].includes(item.type))return '请选择有效的任务类型（新手任务或三方产品任务）。';
      if(!item.taskId)return '存在未选择具体任务的空行，请完善或删除后再保存。';
      if(item.type==='novice'){
        if(seenNovice.has(item.taskId))return '同一新手任务不可重复添加。';
        seenNovice.add(item.taskId);
        if(catalogOpts?.enabledNoviceIds&&!catalogOpts.enabledNoviceIds.has(item.taskId))return '所选新手任务未开启或不属于当前运营商范围。';
      }else{
        if(seenProduct.has(item.taskId))return '同一三方产品的同一事件不可重复添加。';
        seenProduct.add(item.taskId);
        if(catalogOpts?.enabledProductIds&&!catalogOpts.enabledProductIds.has(item.taskId))return '所选三方产品事件未开启。';
      }
    }
    return '';
  }

  const api={create,defaults,clone,normalizeConfigTasks,status,open,openOwn,loginAs,packetFor,allPackets,sync,friend,active,sponsorPacket,eligible,canHelp,register,submit,callback,telegramVerify,noviceComplete,claim,settle,popup,firstHome,advance,nextCycle,validate,admitted,hour,minute};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CashEngine=api;
})(typeof window!=='undefined'?window:globalThis);
