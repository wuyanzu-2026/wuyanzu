/* 2026-12-09 只读核对测试后台：
 * 1) 平台运营 → 分销活动 → 新手任务（/backend.php/platform/novice_task）
 * 2) 推广产品 → 奖励说明（三方产品事件）
 * 仅保留脱敏离线样例，不包含账号、密码、密钥或真实接口，不实时连接后台。
 */
(function(root){
  'use strict';

  const NOVICE_TASKS=[
    {id:2,operatorId:'GLOBAL',operator:'全局默认',taskKey:'join_tg_channel',title:'Join Our Telegram Channel',threshold:'0.00000',rewardAmount:'₹30.00',link:'https://t.me/kamaai_kendra1',autoComplete:true,activateInvite:false,status:'normal',remark:'Telegram成员回调验证后自动发放',isTgChannel:true},
    {id:3,operatorId:'GLOBAL',operator:'全局默认',taskKey:'bind_bank',title:'Bind Bank Account',threshold:'0.00000',rewardAmount:'₹20.00',link:'',autoComplete:true,activateInvite:false,status:'normal',remark:'绑定收款银行卡后自动发放',isTgChannel:false},
    {id:78,operatorId:'GLOBAL',operator:'全局默认',taskKey:'invite_paying_users',title:'Invite 5 Paying BC567 Players',threshold:'5 人',rewardAmount:'₹50.00',link:'',autoComplete:true,activateInvite:true,status:'normal',remark:'关联 BC567 充值成功（累积 5 人）',isTgChannel:false},
    {id:1,operatorId:'GLOBAL',operator:'全局默认',taskKey:'bind_mobile_register',title:'Bind Mobile & Register',threshold:'0.00000',rewardAmount:'₹10.00',link:'',autoComplete:true,activateInvite:false,status:'hidden',remark:'已隐藏新手任务（配置活动时不可选）',isTgChannel:false},
    {id:102,operatorId:'OP-B',operator:'运营商 B（演示）',taskKey:'join_tg_channel',title:'Join Operator B Telegram Channel',threshold:'0.00000',rewardAmount:'₹30.00',link:'https://t.me/kamaai_opb_demo',autoComplete:true,activateInvite:false,status:'normal',remark:'运营商 B 独立 TG 频道，成员回调验证',isTgChannel:true},
    {id:103,operatorId:'OP-B',operator:'运营商 B（演示）',taskKey:'bind_bank',title:'Bind Bank Account (OP-B)',threshold:'0.00000',rewardAmount:'₹25.00',link:'',autoComplete:true,activateInvite:false,status:'normal',remark:'运营商 B 独立绑卡新手任务',isTgChannel:false},
    {id:104,operatorId:'OP-B',operator:'运营商 B（演示）',taskKey:'first_login_hidden',title:'First Login Bonus (Hidden)',threshold:'0.00000',rewardAmount:'₹5.00',link:'',autoComplete:true,activateInvite:false,status:'hidden',remark:'已隐藏新手任务（配置活动时不可选）',isTgChannel:false}
  ].map(x=>({...x,key:'NOVICE:'+x.id}));

  const PRODUCT_TASKS=[
    {productId:12,product:'UMoney',code:'royal',operator:'全局默认',event:'task_success',name:'做任务成功',enTitle:'Complete a task on UMoney',calculation:'百分比',value:'0.2%',scope:'继承事件',status:'enabled',description:'完成 UMoney 推广任务后回传'},
    {productId:12,product:'UMoney',code:'royal',operator:'全局默认',event:'usdt_task_success',name:'usdt代付任务',enTitle:'Complete a USDT task on UMoney',calculation:'百分比',value:'0.2%',scope:'继承事件',status:'enabled',description:'完成 USDT 代付任务后回传'},
    {productId:12,product:'UMoney',code:'royal',operator:'全局默认',event:'first_task_success',name:'新手任务奖励',enTitle:'Complete your first UMoney task',calculation:'等于',value:'₹10',scope:'继承事件',status:'enabled',description:'第一次完成任务上报'},
    {productId:30,product:'RupeeMint12',code:'rupeemint',operator:'全局默认',event:'register',name:'注册',enTitle:'Sign up on RupeeMint12',calculation:'等于',value:'₹1',scope:'继承事件',status:'enabled',description:'完成注册事件奖励1块'},
    {productId:30,product:'RupeeMint12',code:'rupeemint',operator:'全局默认',event:'active',name:'活跃',enTitle:'Stay active on RupeeMint12',calculation:'等于',value:'₹2',scope:'继承事件',status:'enabled',description:'保持活跃事件奖励2块'},
    {productId:30,product:'RupeeMint12',code:'rupeemint',operator:'全局默认',event:'withdraw_success',name:'提现成功',enTitle:'Complete a withdrawal on RupeeMint12',calculation:'百分比',value:'10%',scope:'继承事件',status:'enabled',description:'完成提现事件奖励 10%'},
    {productId:30,product:'RupeeMint12',code:'rupeemint',operator:'全局默认',event:'task_success',name:'做任务成功',enTitle:'Complete a task on RupeeMint12',calculation:'等于',value:'₹12',scope:'继承事件',status:'enabled',description:'完成一个任务奖励12块'},
    {productId:30,product:'RupeeMint12',code:'rupeemint',operator:'全局默认',event:'first_task_success',name:'新手任务奖励',enTitle:'Complete your first RupeeMint12 task',calculation:'等于',value:'₹18',scope:'继承事件',status:'enabled',description:'完成新手任务奖励18块'},
    {productId:30,product:'RupeeMint12',code:'rupeemint',operator:'全局默认',event:'legacy_disabled',name:'旧版签到（已停用）',enTitle:'Daily Check-in (Disabled)',calculation:'等于',value:'₹1',scope:'继承事件',status:'disabled',description:'已停用事件示例，配置活动时不可选'}
  ].map(x=>({...x,key:'P'+x.productId+':'+x.event}));

  function enabledNoviceTasks(operatorId){
    const own=NOVICE_TASKS.filter(x=>x.operatorId===operatorId);
    const pool=own.length?own:NOVICE_TASKS.filter(x=>x.operatorId==='GLOBAL');
    return pool.filter(x=>x.status==='normal');
  }

  function noviceSourceLabel(operatorId){
    const own=NOVICE_TASKS.some(x=>x.operatorId===operatorId);
    return own?'当前运营商独立配置':'已自动回退「全局默认」';
  }

  function enabledProductTasks(){
    return PRODUCT_TASKS.filter(x=>x.status==='enabled');
  }

  function findNoviceTask(key){
    return NOVICE_TASKS.find(x=>x.key===key)||null;
  }

  function findProductTask(key){
    return PRODUCT_TASKS.find(x=>x.key===key)||null;
  }

  const helper={enabledNoviceTasks,noviceSourceLabel,enabledProductTasks,findNoviceTask,findProductTask};
  root.KAMA_NOVICE_TASKS=NOVICE_TASKS;
  root.KAMA_TASK_CATALOG=PRODUCT_TASKS;
  root.KAMA_TASK_HELPER=helper;
  if(typeof module!=='undefined'&&module.exports){
    module.exports={KAMA_NOVICE_TASKS:NOVICE_TASKS,KAMA_TASK_CATALOG:PRODUCT_TASKS,KAMA_TASK_HELPER:helper};
  }
})(typeof window!=='undefined'?window:globalThis);
