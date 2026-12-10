(function(){
  'use strict';
  const E=window.CashEngine,R=window.CASH_RULES,TH=window.KAMA_TASK_HELPER;
  let s=E.create(),role='sender',scene='home',modal=false,sharePreview=false,selectedRule='R-001',busy=false,toastTimer;
  let configError='',recordFilter='',recordType='all',adminAccess='operator',recordDetail='';
  let h5Form={phone:'',otp:'',password:'',otpSent:false},h5Error='';
  let draftTaskRows=[],activeStateId={},emptyPreview={activities:false,records:false,rewards:false,stats:false};
  let ruleScope='current',ruleFilter='all',showAnnotations=true;

  const $=(q)=>document.querySelector(q);
  const esc=(v)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const money=(v)=>'₹'+(Number(v||0)/100).toFixed(2);
  const amountHtml=(v)=>'<small>₹</small>'+(Number(v||0)/100).toFixed(2);
  const date=(v,full=true)=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,...(full?{year:'numeric'}:{})}).format(new Date(v));
  const duration=(until)=>{const n=Math.max(0,Math.ceil((until-s.now)/1000)),h=Math.floor(n/3600),m=Math.floor(n%3600/60);return String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')+':'+String(n%60).padStart(2,'0');};
  const tag=(text='新增')=>'<span class="tag'+(text==='现有保留'?' existing':'')+'">'+text+'</span>';
  const currentSceneRuleIndexMap=()=>{
    const map={};
    R.filter(r=>r.role===role&&r.scene===scene).forEach((r,i)=>{map[r.id]=i+1;});
    return map;
  };
  const mark=(id)=>{
    const r=R.find(x=>x.id===id);
    const num=currentSceneRuleIndexMap()[id]||id.replace(/^R-0*/,'');
    const tip=r?(id+' · '+r.title):id;
    return '<button class="rule-marker" data-rule-link="'+id+'" title="'+esc(tip)+'" aria-label="查看规则 '+esc(tip)+'">'+num+'</button>';
  };
  const node=(id)=>' data-rule="'+id+'"';
  const btn=(label,action,cls='primary',disabled=false,extra='')=>'<button type="button" class="'+cls+'" data-action="'+action+'"'+(disabled?' disabled':'')+' '+extra+'>'+label+'</button>';
  const currentCfg=()=>s.packet?.config??s.config;
  const stName={unopened:'Ready to start',progress:'In progress',ready:'Goal reached',pending:'Processing',review:'Under review',paid:'Credited',expired:'Expired',claimExpired:'Claim expired'};
  const stNameZh={unopened:'待开红包',progress:'助力中',ready:'达标待领取',pending:'领取处理中',review:'钱包待核对',paid:'已到账',expired:'助力已失效',claimExpired:'领取已过期'};

  const titles={
    sender:{
      home:'首页入口',
      popup:'活动弹窗',
      packet:'红包详情与领取',
      share:'邀请分享'
    },
    helper:{
      h5Landing:'H5 活动介绍',
      h5Register:'H5 注册',
      h5Tasks:'H5 待做任务',
      h5Install:'安装 App 查看本人红包'
    },
    admin:{
      activities:'活动列表',
      config:'活动配置（新增/编辑）',
      records:'参与与助力记录',
      rewards:'发奖记录',
      stats:'活动效果统计'
    }
  };

  const PAGE_STATES={
    home:[
      {id:'enabled',label:'活动已开启（80px横幅）'},
      {id:'disabled',label:'活动已关闭（无进行中红包，隐藏入口）'},
      {id:'closed_with_active',label:'活动已关闭（有未终态旧红包，保留入口）'}
    ],
    popup:[
      {id:'first',label:'首次触发（未开包 / 登录后未计时）'},
      {id:'progress',label:'间隔触发（助力中）'},
      {id:'ready',label:'达标待领取（每24小时强提醒1次）'}
    ],
    packet:[
      {id:'progress',label:'助力中'},
      {id:'ready',label:'提前达标待领取'},
      {id:'pending',label:'领取处理中（claiming）'},
      {id:'paid',label:'钱包已到账'},
      {id:'expired',label:'助力截止失效'},
      {id:'claimExpired',label:'达标但领取过期'}
    ],
    share:[
      {id:'active',label:'助力中分享浮层'},
      {id:'ended',label:'红包已结束分享浮层'}
    ],
    h5Landing:[
      {id:'normal',label:'正常邀请（新好友）'},
      {id:'registered',label:'已注册好友回访'},
      {id:'ended',label:'发起人红包已结束'},
      {id:'ineligible',label:'老账号/跨周期提示'}
    ],
    h5Register:[
      {id:'initial',label:'初始表单'},
      {id:'otp_sent',label:'已发送验证码'},
      {id:'duplicate',label:'手机号已注册提示'},
      {id:'network_error',label:'注册服务异常'}
    ],
    h5Tasks:[
      {id:'just_registered',label:'刚注册完成（待做任务）'},
      {id:'tg_not_joined',label:'TG 验群：未入群'},
      {id:'tg_service_error',label:'TG 验群：服务失败'},
      {id:'product_pending',label:'任务待确认中'},
      {id:'in_progress',label:'已完成部分任务'},
      {id:'cap_reached',label:'助力次数已用完'}
    ],
    h5Install:[
      {id:'eligible',label:'待安装登录（未计时）'},
      {id:'opened',label:'已在 App 打开个人红包'}
    ],
    activities:[
      {id:'normal',label:'正常列表（运营可编辑）'},
      {id:'readonly',label:'只读权限（数据分析）'},
      {id:'empty',label:'当前运营商空列表'}
    ],
    config:[
      {id:'edit',label:'编辑活动（含新手+三方任务）'},
      {id:'new',label:'新增活动（空白表单）'},
      {id:'validation_error',label:'校验报错态（空任务/金额非法）'}
    ],
    records:[
      {id:'with_data',label:'有参与与助力记录'},
      {id:'empty',label:'空记录态'}
    ],
    rewards:[
      {id:'with_data',label:'有领取单（含已到账）'},
      {id:'empty',label:'空领取单态'}
    ],
    stats:[
      {id:'with_data',label:'有效果统计数据'},
      {id:'empty',label:'零数据态'}
    ]
  };

  let cachedState=null;
  try{
    cachedState=JSON.parse(sessionStorage.getItem('kama-cash-review-v4-1')||'null');
    if(cachedState?.schema===5&&cachedState.state?.giftEntitlements){
      s=cachedState.state;role=cachedState.role;scene=cachedState.scene;modal=cachedState.modal;
      if(!titles[role]?.[scene]){role='sender';scene='home';}
    }
  }catch{}

  const operators=[{id:'OP-A',name:'运营商 A（演示）'},{id:'OP-B',name:'运营商 B（演示）'}];
  let operatorActivities=cachedState?.operatorActivities||{},currentActivityIds=cachedState?.currentActivityIds||{},editingActivityId=null,creatingActivity=false;

  function upgradeOperatorState(state,id){
    state.operatorId=id;
    E.normalizeConfigTasks(state.config);
    for(const user of Object.values(state.users||{}))user.operatorId??=id;
    for(const fr of state.friends||[])fr.operatorId??=id;
    for(const packet of E.allPackets(state)){packet.operatorId??=id;if(packet.config)E.normalizeConfigTasks(packet.config);}
    return state;
  }

  upgradeOperatorState(s,s.operatorId||'OP-A');
  for(const op of operators){
    let list=operatorActivities[op.id];
    if(!Array.isArray(list)||!list.length){
      const legacy=s.operatorId===op.id?s:E.create(op.id);
      list=[{id:op.id+'-ACT-001',name:legacy.config.name||'现金超级送 · 第一期',state:upgradeOperatorState(legacy,op.id)}];
      operatorActivities[op.id]=list;
    }else{
      list.forEach(a=>{a.state=upgradeOperatorState(a.state,op.id);a.name=a.name||a.state.config.name;});
    }
    if(!currentActivityIds[op.id]||!list.some(a=>a.id===currentActivityIds[op.id]))currentActivityIds[op.id]=list[0]?.id||null;
  }
  let currentActivityId=currentActivityIds[s.operatorId]||operatorActivities[s.operatorId]?.[0]?.id||null;
  if(currentActivityId){
    const item=operatorActivities[s.operatorId].find(a=>a.id===currentActivityId);
    if(item)s=item.state;
  }else{
    s=E.create(s.operatorId);
  }

  const operatorOptions=()=>operators.map(op=>'<option value="'+op.id+'" '+(op.id===s.operatorId?'selected':'')+'>'+op.name+'</option>').join('');
  const activityList=()=>operatorActivities[s.operatorId]||[];
  const selectedActivity=()=>activityList().find(a=>a.id===currentActivityId)||null;
  const f=()=>E.active(s);

  function syncDraftRowsFromConfig(){
    E.normalizeConfigTasks(s.config);
    draftTaskRows=(s.config.taskItems||[]).map(item=>{
      const copy=E.clone(item);
      if(copy.type==='product'&&!copy.productId&&copy.taskId){
        const pt=TH.findProductTask(copy.taskId);
        if(pt){copy.productId=pt.productId;copy.event=pt.event;}
      }
      return copy;
    });
  }
  syncDraftRowsFromConfig();

  function toast(message,error=false){
    const t=$('#toast');
    t.textContent=message;
    t.className='toast show'+(error?' error':'');
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>t.classList.remove('show'),3800);
  }
  function act(result){toast(result.message,!result.ok);render();return result;}
  function ensureFriend(){if(!f())E.friend(s);}
  const persistActivity=()=>{const item=selectedActivity();if(item){item.state=s;item.name=s.config.name;}currentActivityIds[s.operatorId]=currentActivityId;};

  function selectActivity(id,target='activities'){
    persistActivity();
    const item=activityList().find(a=>a.id===id);
    if(item){currentActivityId=id;s=item.state;}
    else{currentActivityId=null;s=E.create(s.operatorId);s.config.activityEnabled=false;}
    editingActivityId=target==='config'?id:null;
    creatingActivity=false;
    if(target==='config'){syncDraftRowsFromConfig();configError='';activeStateId.config='edit';}
    scene=target;modal=false;render();
  }

  function switchOperator(id){
    if(id===s.operatorId)return;
    persistActivity();
    const items=operatorActivities[id]||[];
    const activeItem=items.find(a=>a.state.config.activityEnabled);
    currentActivityId=role==='admin'?(currentActivityIds[id]||items[0]?.id||null):(activeItem?.id||currentActivityIds[id]||items[0]?.id||null);
    if(currentActivityId)s=items.find(a=>a.id===currentActivityId)?.state||E.create(id);
    else{s=E.create(id);s.config.activityEnabled=false;}
    modal=false;sharePreview=false;busy=false;configError='';recordFilter='';recordType='all';recordDetail='';
    h5Error='';h5Form={phone:'',otp:'',password:'',otpSent:false};
    scene=role==='admin'?'activities':'home';
    editingActivityId=null;creatingActivity=false;
    syncDraftRowsFromConfig();
    render();
  }

  function nextActivityId(){return s.operatorId+'-ACT-'+String(Date.now()).slice(-6)+'-'+Math.floor(Math.random()*1000);}
  function activityHasRecords(item){const st=item.state;return st.events.length>0||st.orders.length>0||E.allPackets(st).length>0||st.friends.some(fr=>fr.registered||fr.registrationUsed||fr.taskCount>0||fr.tgHelped);}

  function createActivity(){
    persistActivity();
    const state=E.create(s.operatorId);
    state.now=s.now;
    state.config.name='现金超级送 · 新活动';
    state.config.activityEnabled=false;
    state.config.taskItems=[];
    E.normalizeConfigTasks(state.config);
    const item={id:nextActivityId(),name:state.config.name,state};
    operatorActivities[s.operatorId].push(item);
    currentActivityId=item.id;currentActivityIds[s.operatorId]=item.id;
    s=state;editingActivityId=item.id;creatingActivity=true;configError='';
    draftTaskRows=[{type:'novice',taskId:''}];
    scene='config';activeStateId.config='new';
    render();
  }

  function openConfirmModal({title='请确认',message='',confirmText='确定',cancelText='取消',danger=false,onConfirm}){
    document.getElementById('kama-confirm-overlay')?.remove();
    const overlay=document.createElement('div');
    overlay.id='kama-confirm-overlay';
    overlay.className='kama-modal-overlay';
    overlay.innerHTML='<div class="kama-modal-card" role="dialog" aria-modal="true" aria-labelledby="kama-confirm-title"><h3 id="kama-confirm-title">'+esc(title)+'</h3><p>'+esc(message)+'</p><div class="kama-modal-actions"><button type="button" class="kama-modal-cancel" data-confirm-cancel>'+esc(cancelText)+'</button><button type="button" class="kama-modal-ok'+(danger?' danger':'')+'" data-confirm-ok>'+esc(confirmText)+'</button></div></div>';
    const close=()=>{overlay.remove();document.removeEventListener('keydown',onKey);};
    const onKey=(e)=>{if(e.key==='Escape')close();};
    overlay.addEventListener('click',e=>{
      if(e.target===overlay||e.target.closest('[data-confirm-cancel]')){close();return;}
      if(e.target.closest('[data-confirm-ok]')){close();if(onConfirm)onConfirm();}
    });
    document.addEventListener('keydown',onKey);
    document.body.appendChild(overlay);
  }

  function deleteActivity(id){
    const item=activityList().find(a=>a.id===id);
    if(!item)return;
    if(activityHasRecords(item)){toast('已有参与、助力或发奖记录，不能删除该活动。',true);return;}
    openConfirmModal({
      title:'删除活动',
      message:'确定删除活动“'+item.name+'”？此操作不可撤销。',
      confirmText:'确认删除',
      cancelText:'取消',
      danger:true,
      onConfirm:()=>{
        operatorActivities[s.operatorId]=activityList().filter(a=>a.id!==id);
        if(id===currentActivityId){
          currentActivityId=activityList()[0]?.id||null;
          currentActivityIds[s.operatorId]=currentActivityId;
          if(currentActivityId)s=selectedActivity()?.state;
          else{s=E.create(s.operatorId);s.config.activityEnabled=false;}
        }
        scene='activities';editingActivityId=null;persistActivity();render();toast('活动已删除。');
      }
    });
  }

  function resetCurrentActivityState(){
    const savedCfg=E.clone(s.config);
    s=E.create(s.operatorId);
    s.config=savedCfg;
    s.config.activityEnabled=true;
    E.normalizeConfigTasks(s.config);
    const activeItem=selectedActivity();
    if(activeItem)activeItem.state=s;
    else{
      const item={id:nextActivityId(),name:s.config.name,state:s};
      operatorActivities[s.operatorId].push(item);
      currentActivityId=item.id;currentActivityIds[s.operatorId]=item.id;
    }
  }

  function buildPacketState(targetState){
    resetCurrentActivityState();
    if(targetState==='unopened')return;
    E.open(s);
    if(targetState==='expired'){E.advance(s,s.config.helpHours);return;}
    const fr=E.friend(s);
    E.register(s);
    const productKey=s.config.tasks[0];
    if(targetState==='progress'){
      if(s.config.tgTaskEnabled)E.telegramVerify(s,'joined');
      else if(productKey){const o=E.submit(s,productKey).order;if(o)E.callback(s,o.id,true);}
      return;
    }
    if(s.config.tgTaskEnabled)E.telegramVerify(s,'joined');
    if(productKey){
      while(E.status(s)==='progress'&&fr.taskCount<s.config.taskCap){
        const r=E.submit(s,productKey);
        if(!r.ok)break;
        E.callback(s,r.order.id,true);
      }
    }
    let guard=0;
    while(E.status(s)==='progress'&&guard<10){
      E.friend(s);E.register(s);guard++;
    }
    s.activeFriend=fr.id;
    if(['pending','paid','review'].includes(targetState))E.claim(s);
    if(targetState==='paid')E.settle(s,true);
    if(targetState==='review')E.settle(s,false);
    if(targetState==='claimExpired')E.advance(s,s.config.helpHours+s.config.claimHours);
  }

  function ensureRegisteredFriendForTasks(){
    const fr=f();
    if(fr&&fr.registered&&E.sponsorPacket(s,fr))return fr;
    buildPacketState('unopened');
    E.open(s);
    const nf=E.friend(s,'new');
    E.register(s);
    return nf;
  }

  function applyPageState(stateId){
    activeStateId[scene]=stateId;
    sharePreview=false;modal=false;busy=false;h5Error='';recordDetail='';
    if(scene==='home'){
      if(stateId==='enabled'){
        resetCurrentActivityState();
        s.config.activityEnabled=true;
      }else if(stateId==='disabled'){
        resetCurrentActivityState();
        s.config.activityEnabled=false;
      }else if(stateId==='closed_with_active'){
        buildPacketState('progress');
        s.config.activityEnabled=false;
      }
      persistActivity();render();return;
    }
    if(scene==='popup'){
      buildPacketState(stateId==='first'?'unopened':stateId);
      s.config.activityEnabled=true;modal=true;
      render();return;
    }
    if(scene==='packet'){
      buildPacketState(stateId);
      render();return;
    }
    if(scene==='share'){
      buildPacketState(stateId==='ended'?'ready':'progress');
      render();return;
    }
    if(scene==='h5Landing'){
      buildPacketState(stateId==='ended'?'ready':'progress');
      if(stateId==='normal')E.friend(s,'new');
      else if(stateId==='registered'){const fr=E.friend(s,'new');E.register(s);s.activeFriend=fr.id;}
      else if(stateId==='ended')E.friend(s,'new');
      else if(stateId==='ineligible')E.friend(s,'old');
      render();return;
    }
    if(scene==='h5Register'){
      buildPacketState('progress');
      E.friend(s,'new');
      h5Form={phone:stateId==='initial'?'':'9876543210',otp:stateId==='initial'?'':'123456',password:stateId==='initial'?'':'Kama@2026',otpSent:stateId==='otp_sent'};
      h5Error=stateId==='duplicate'?'This mobile number is already registered. Please sign in to your account.':stateId==='network_error'?'Unable to complete sign-up right now. Please try again.':'';
      render();return;
    }
    if(scene==='h5Tasks'){
      buildPacketState('unopened');
      E.open(s);
      const fr=E.friend(s,'new');
      E.register(s);
      const prodKey=s.config.tasks[0];
      if(stateId==='tg_not_joined'){E.telegramVerify(s,'not_joined');}
      else if(stateId==='tg_service_error'){E.telegramVerify(s,'service_error');}
      else if(stateId==='product_pending'){if(prodKey)E.submit(s,prodKey);}
      else if(stateId==='in_progress'){
        if(s.config.tgTaskEnabled)E.telegramVerify(s,'joined');
        else if(prodKey){const o=E.submit(s,prodKey).order;if(o)E.callback(s,o.id,true);}
      }else if(stateId==='cap_reached'){
        if(s.config.tgTaskEnabled)E.telegramVerify(s,'joined');
        if(prodKey){
          while(fr.taskCount<s.config.taskCap){
            const r=E.submit(s,prodKey);if(!r.ok)break;E.callback(s,r.order.id,true);
          }
        }
      }
      render();return;
    }
    if(scene==='h5Install'){
      buildPacketState('unopened');E.open(s);
      const b=E.friend(s,'new');
      E.register(s);
      if(stateId==='opened'){E.openOwn(s,b);E.sync(s,'A');}
      render();return;
    }
    if(scene==='activities'){
      emptyPreview.activities=(stateId==='empty');
      adminAccess=(stateId==='readonly'?'readonly':'operator');
      render();return;
    }
    if(scene==='config'){
      adminAccess='operator';
      if(stateId==='new'){
        creatingActivity=true;
        draftTaskRows=[{type:'novice',taskId:''}];
        configError='';
      }else if(stateId==='validation_error'){
        creatingActivity=false;
        draftTaskRows=[];
        configError='请至少添加 1 条指定推广任务。';
      }else{
        creatingActivity=false;
        syncDraftRowsFromConfig();
        configError='';
      }
      render();return;
    }
    if(['records','rewards','stats'].includes(scene)){
      emptyPreview[scene]=(stateId==='empty');
      if(stateId==='with_data'&&!E.allPackets(s).some(p=>p.payout)){
        buildPacketState('paid');
      }
      render();return;
    }
  }

  function detectActiveState(){
    if(activeStateId[scene]&&PAGE_STATES[scene]?.some(x=>x.id===activeStateId[scene]))return activeStateId[scene];
    if(scene==='home')return s.config.activityEnabled===false?'disabled':'enabled';
    if(scene==='packet')return E.status(s);
    if(scene==='activities')return emptyPreview.activities?'empty':adminAccess==='readonly'?'readonly':'normal';
    if(scene==='config')return configError?'validation_error':creatingActivity?'new':'edit';
    return PAGE_STATES[scene]?.[0]?.id||'';
  }

  function renderStateBar(){
    const list=PAGE_STATES[scene]||[];
    const bar=$('#state-bar');
    if(!bar)return;
    if(!list.length){bar.hidden=true;bar.innerHTML='';return;}
    bar.hidden=false;
    const current=detectActiveState();
    bar.innerHTML='<span class="state-bar-label">页面状态 <span class="state-bar-count">'+list.length+'</span></span><div class="state-chips" role="group" aria-label="切换页面状态">'+list.map(st=>'<button type="button" class="state-chip'+(current===st.id?' active':'')+'" data-page-state="'+st.id+'" aria-pressed="'+String(current===st.id)+'">'+esc(st.label)+'</button>').join('')+'</div>';
  }

  function productHeader(title,id,back=true){return '<div class="product-header"><div class="header-left">'+(back?btn('‹','back','back',false,'aria-label="Back"'):'')+'<h2>'+esc(title)+'</h2></div>'+(id?mark(id):'')+'</div>';}
  function phone(content){return '<div class="phone"><div class="phone-status"><span>'+new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Kolkata',hour:'2-digit',minute:'2-digit'}).format(s.now)+'</span><span>▮▮▮ &nbsp; ◔ &nbsp; ▰</span></div><div class="phone-screen" id="phone-screen">'+content+'</div><div class="phone-bottom"></div></div>';}
  function nativeTabs(){return '<div class="native-tabs">'+['⌂|HOME','▣|WALLET','♧|EARN','♙|MINE'].map((v,i)=>'<button type="button" '+(i===0?'data-action="home" class="current"':'disabled')+'><b>'+v.split('|')[0]+'</b>'+v.split('|')[1]+'</button>').join('')+'</div>';}

  /* === 01 发起人端（纯 C 端英文用户文案） === */
  function hasActiveUnfinishedPacket(){
    const st=E.status(s);
    return ['progress','ready','pending','review'].includes(st);
  }

  function renderHome(backgroundOnly=false){
    const showBanner=(s.config.activityEnabled!==false)||hasActiveUnfinishedPacket();
    return '<div class="home-screen"><div class="native-top"><span class="native-logo">Kamaai<small>KENDRA</small></span><span class="native-actions">♧ &nbsp; ◇</span></div><div class="native-home-content"'+(showBanner?'':' data-rule="R-001"')+'><div class="existing-banner"><strong>Promote apps.<br>Grow your earnings.</strong><p>Promote apps and earn</p></div>'+(showBanner?'<button type="button" class="home-banner" data-action="packet" data-rule="R-001" aria-label="Open Cash Super Rewards"><span class="banner-coin">₹</span><span class="banner-copy"><b>Cash Super Rewards</b><small>Invite friends · Earn cash rewards</small></span><span class="banner-cta">Explore&nbsp;›</span></button>':'')+'<div class="existing-actions"><button disabled>♜ &nbsp; Ranking List</button><button disabled>♧ &nbsp; Bounty Program</button></div><p class="native-section-title">Trending Tasks</p><button class="existing-task" disabled><b>U &nbsp; UMoney</b><span>Promoted tasks · View earnings</span></button><button class="existing-task" disabled><b>♧ &nbsp; All app work</b><span>Browse promoted apps</span></button></div>'+nativeTabs()+(modal&&!backgroundOnly?renderModal():'')+'</div>';
  }

  function renderPopup(){
    return '<div class="popup-scene"><div class="popup-home-background" aria-hidden="true" inert>'+renderHome(true)+'</div>'+renderModal()+'</div>';
  }

  function renderModal(){
    const st=E.status(s),cfg=currentCfg();
    return '<div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="gift-modal-title"><div class="gift-modal" data-rule="R-002"><button class="close-modal" data-action="close-modal" aria-label="Close activity popup">×</button><div class="reward-coin" aria-hidden="true"></div><p class="product-label">CASH SUPER REWARDS</p><h2 id="gift-modal-title">'+(st==='unopened'?'You have a '+money(cfg.target)+' cash reward!':st==='ready'?'Goal reached! Claim now':stName[st])+'</h2><p>'+(st==='unopened'?'Activate now to get '+money(cfg.initial)+' starting progress and start your countdown.':st==='progress'?'Only '+money(s.packet.config.target-s.packet.progress)+' left to claim '+money(s.packet.config.target)+'. Invite more friends!':'Tap below to view your reward and claim to your Wallet.')+'</p>'+btn(st==='unopened'?'Activate my reward':'View my reward','modal-open','primary gold')+(st==='unopened'?'<div data-rule="R-031" style="margin-top:10px">'+mark('R-031')+' '+mark('R-002')+'</div>':'<p class="tiny" style="margin-bottom:0" data-rule="R-031">Claimed rewards go directly to your Wallet.'+mark('R-031')+'</p>'+mark('R-002'))+'</div></div>';
  }

  function helpHistory(){
    const p=s.packet;
    return '<section class="card"'+node('R-005')+'><div class="row"><h3 style="margin:0">Help history</h3>'+mark('R-005')+'</div>'+(!p?.helps.length?'<div class="empty"><span class="empty-symbol">♧</span>No help yet<br><span class="tiny">Invite friends to start earning</span></div>':p.helps.map(h=>'<div class="list-item"><span class="avatar">'+esc(h.friend.slice(-2))+'</span><div class="detail"><b>Friend '+esc(h.friend)+' <span class="pill">'+(h.kind==='registration'?'Sign-up':'Task')+'</span></b><p>'+date(h.at,false)+'</p></div><span class="amount">+'+money(h.amount)+'</span></div>').join(''))+'</section>';
  }

  function claimExplanation(){
    return '<section class="card" data-rule="R-013"><div class="row"><h3 style="margin:0">How to claim</h3>'+mark('R-013')+'</div><p class="small muted">Once you reach '+money(currentCfg().target)+', tap Claim to receive the cash in your Wallet within '+currentCfg().claimHours+' hours. Withdrawals follow standard Wallet rules.</p></section>';
  }

  function rulesSummary(){
    return '<details class="card rule-copy" data-rule="R-004"><summary>Promotion rules '+mark('R-004')+'</summary><ol><li>Activate your cash reward and reach '+money(currentCfg().target)+' within '+currentCfg().helpHours+' hours to unlock your payout.</li><li>Invite new friends to sign up via your link and earn +'+money(currentCfg().registration)+' when they join.</li><li>Earn an extra +'+money(currentCfg().taskAmount)+' each time your friend completes a featured task (up to '+currentCfg().taskCap+' times per friend).</li><li>Reach the goal to claim immediately. Rewards are credited to your Wallet, where standard withdrawal terms apply.</li></ol></details>';
  }

  function ensurePacketOpened(){
    if(s.packet)return s.packet;
    const fr=s.friends.find(x=>x.userId===s.account);
    if(fr)E.openOwn(s,fr);
    else E.open(s,s.account);
    return s.packet;
  }

  function renderPacket(){
    const p=ensurePacketOpened()||s.packet,st=E.status(s,p),cfg=currentCfg();
    let html=productHeader('Cash Super Rewards','R-003')+'<div class="screen-content">';
    const hero='<section class="gift-hero"'+node('R-003')+'><div class="row"><span class="product-label">MY CASH REWARD</span><span class="pill" style="background:#ffffff14;color:#dec9f0">'+stName[st]+'</span></div><div class="reward-coin reward-coin-small" aria-hidden="true"></div><p class="hero-caption">Current progress '+mark('R-003')+'</p><div class="money">'+amountHtml(p.progress)+'</div><div class="progress-track" role="progressbar" aria-valuemin="0" aria-valuemax="'+cfg.target/100+'" aria-valuenow="'+p.progress/100+'" aria-label="Reward progress"><span style="width:'+p.progress/cfg.target*100+'%"></span></div><div class="hero-progress-label"><span>Start '+money(cfg.initial)+'</span><span>Goal '+money(cfg.target)+'</span></div></section>';
    html+=hero;
    if(st==='progress'){
      html+='<section class="card"'+node('R-004')+'><p class="gap">Only <strong>'+money(cfg.target-p.progress)+'</strong> more to claim</p><p class="small muted">Invite new friends to sign up and complete tasks.</p><div class="deadline">Time left <strong>'+duration(p.helpEnd)+'</strong><br>Ends '+date(p.helpEnd)+' IST '+mark('R-004')+'</div>'+btn('Invite friends to help','share')+'<div class="how-grid"><div><b>Sign-up help</b><p>Per new friend</p><strong>+'+money(cfg.registration)+'</strong></div><div><b>Task help</b><p>Up to '+cfg.taskCap+' times each</p><strong>+'+money(cfg.taskAmount)+'</strong></div></div></section>';
    }else if(st==='ready'){
      html+='<section class="card center"'+node('R-012')+'><div class="status-icon success">✓</div><h2>Goal reached! Claim now</h2><p class="small muted">'+money(cfg.target)+' will be added to your Wallet.</p><div class="deadline"'+node('R-004')+'>Claim within <strong>'+duration(p.claimEnd)+'</strong><br>Claim by '+date(p.claimEnd)+' IST '+mark('R-004')+'</div>'+btn(busy?'Submitting…':'Claim '+money(cfg.target)+' to Wallet','claim','primary gold',busy)+mark('R-012')+'</section>';
    }else if(['pending','review'].includes(st)){
      html+='<section class="card center"'+node('R-012')+'><div class="status-icon">◷</div><h2>Claim processing</h2><p class="small muted">Your reward is on its way to your Wallet. Tap Refresh status if it takes longer than usual.</p><div class="receipt-grid"><span>Claim ID</span><strong>'+esc(p.payout.id)+'</strong><span>Amount</span><strong>'+money(p.payout.amount)+'</strong><span>Requested</span><strong>'+date(p.payout.requestedAt,false)+'</strong></div>'+btn('Refresh status','query','secondary',busy)+mark('R-012')+'</section>';
    }else if(st==='paid'){
      html+='<section class="card center"'+node('R-012')+'><div class="status-icon success">✓</div><h2>Reward credited</h2><p class="small muted">+'+money(cfg.target)+' has been added to your Wallet.</p><div class="receipt-grid"><span>Claim ID</span><strong>'+esc(p.payout.id)+'</strong><span>Wallet ref</span><strong>'+esc(p.payout.walletId)+'</strong><span>Credited</span><strong>'+date(p.payout.paidAt,false)+'</strong></div><div class="divider"></div>'+btn('Open Wallet','open-existing-wallet')+'<p class="tiny muted">You can check your balance and withdraw in Wallet.</p>'+mark('R-012')+'</section>';
    }else{
      html+='<section class="card center"'+node('R-004')+'><div class="status-icon warn">⌛</div><h2>'+(st==='expired'?'This reward has expired':'Claim period ended')+'</h2><p class="small muted">'+(st==='expired'?'The goal was not reached before the timer ended.':'This reward was not claimed before the deadline.')+'</p>'+btn('Ended','none','secondary',true)+mark('R-004')+'</section>';
    }
    return html+helpHistory()+claimExplanation()+rulesSummary()+'</div>';
  }

  function shareUrl(){return 'https://invite.kama.example/cash/h5?operator='+encodeURIComponent(s.operatorId)+'&inviter='+encodeURIComponent(s.account)+'&cycle='+s.cycle+'&packet='+(s.packet?.id??'active');}

  function socialChannelsHtml(){
    const channels=[
      {id:'Telegram',label:'Telegram',bg:'linear-gradient(135deg,#29b6f6,#1d93d2)',svg:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M21.4 4.6 3.5 11.5c-1.2.5-1.2 1.2-.2 1.5l4.6 1.4 1.8 5.5c.2.6.1.8.8.8.5 0 .8-.2 1.1-.6l2.6-2.5 5.4 4c1 .5 1.7.3 1.9-.9l3.1-14.6c.3-1.4-.5-2-1.6-1.5zM9.2 14.3l9.2-5.8c.4-.3.8-.1.5.2l-7.6 6.9-.3 3.2-1.8-4.5z"/></svg>'},
      {id:'WhatsApp',label:'Whats',bg:'linear-gradient(135deg,#43e97b,#1ebe5d)',svg:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5.1-1.3A10 10 0 1 0 12 2zm5.8 14.1c-.2.7-1.4 1.3-2 1.4-.5.1-1.2.1-2-.2-.5-.2-1.1-.4-1.9-.7-3.3-1.4-5.4-4.7-5.6-4.9-.2-.2-1.3-1.8-1.3-3.4s.8-2.4 1.1-2.7c.3-.3.6-.4.8-.4h.6c.2 0 .5-.1.7.5.3.6.9 2.2 1 2.4.1.2.1.4 0 .6-.1.2-.2.4-.4.6-.2.2-.3.4-.5.5-.2.2-.3.4-.1.7.2.3.9 1.5 2 2.5 1.4 1.2 2.5 1.6 2.9 1.8.3.1.5.1.7-.1.2-.2.9-1 1.1-1.4.2-.3.4-.3.7-.2.3.1 1.9.9 2.2 1.1.3.2.6.2.7.4.1.2.1.9-.1 1.5z"/></svg>'},
      {id:'Facebook',label:'Facebook',bg:'linear-gradient(135deg,#1890ff,#0b5ed7)',svg:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M14 13.5h2.5l1-4H14v-2c0-1.03 0-2 2-2h1.5V2.14c-.326-.043-1.557-.14-2.857-.14C11.928 2 10 3.657 10 6.7v2.8H7v4h3V22h4v-8.5z"/></svg>'},
      {id:'Instagram',label:'Instagram',bg:'linear-gradient(135deg,#f9ce34,#ee2a7b 52%,#6228d7)',svg:'<svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="2"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.3" cy="6.7" r="1.1" fill="#fff" stroke="none"/></svg>'},
      {id:'X',label:'X',bg:'#0b0b0c',svg:'<svg viewBox="0 0 24 24" fill="#fff"><path d="M18.2 3h3l-6.6 7.5L22.3 21h-6.1l-4.8-6.2L6 21H3l7-8L2.6 3h6.2l4.3 5.7L18.2 3zm-1.1 16.2h1.7L7.9 4.7H6.1l11 14.5z"/></svg>'},
      {id:'YouTube',label:'Youtube',bg:'#c92424',svg:'<svg viewBox="0 0 24 24" fill="#fff"><text x="12" y="10.2" text-anchor="middle" font-size="6.8" font-weight="800" font-family="Arial,sans-serif">You</text><rect x="3" y="11.5" width="18" height="9" rx="3" fill="#fff"/><text x="12" y="18.2" text-anchor="middle" font-size="6.5" font-weight="800" fill="#c92424" font-family="Arial,sans-serif">Tube</text></svg>'}
    ];
    return '<div class="social-grid" role="list">'+channels.map(ch=>'<button type="button" class="social-item" data-action="share-channel" data-channel="'+ch.id+'" aria-label="Share via '+ch.id+'"><span class="social-icon" style="background:'+ch.bg+'">'+ch.svg+'</span><span class="social-label">'+ch.label+'</span></button>').join('')+'</div>';
  }

  function renderShare(){
    const p=ensurePacketOpened()||s.packet;
    const isProgress=p&&E.status(s,p)==='progress';
    const msg=isProgress?'I am only '+money(p.config.target-p.progress)+' away from claiming '+money(p.config.target)+'! Sign up with my link to help me and unlock your own cash reward.':'Sign up with my link and earn cash rewards together!';
    return '<div class="share-sheet-scene"><div class="popup-home-background" aria-hidden="true" inert>'+renderPacket()+'</div><div class="share-sheet-backdrop" role="dialog" aria-modal="true" aria-labelledby="share-sheet-title"><div class="share-sheet"'+node('R-006')+'><div class="share-sheet-handle" aria-hidden="true"></div><div class="share-sheet-head"><h3 id="share-sheet-title">Invite &amp; Share</h3>'+mark('R-006')+'</div><div class="share-preview-box"><p class="share-preview-msg">'+esc(msg)+'</p><div class="share-link-row"><span class="share-link-text" id="invite-link">'+esc(shareUrl())+'</span><button type="button" class="share-copy-btn" data-action="copy-link">Copy Link</button></div></div>'+socialChannelsHtml()+btn('Preview friend’s invite page →','open-helper','small-link')+'<button type="button" class="share-close-btn" data-action="close-share">Close</button></div></div></div>';
  }

  function friendStatus(p=s.packet){
    const st=E.status(s,p);
    if(st==='unopened')return '';
    if(['ready','pending','review'].includes(st))return 'Your friend has already reached the goal';
    if(st==='paid')return 'This reward has already been claimed';
    if(['expired','claimExpired'].includes(st))return 'This invitation reward has ended';
    return '';
  }

  /* === 02 邀请 H5 / 好友端（纯 C 端英文用户文案 + 统一任务卡片） === */
  function renderH5Landing(){
    ensureFriend();
    const fr=f(),p=E.sponsorPacket(s,fr),cfg=p?.config||s.config,ended=friendStatus(p),registered=fr.registered;
    const ineligible=fr.kind==='old'||fr.kind==='previous'||fr.kind==='other';
    return '<div class="h5-shell"><div class="h5-brand"><span class="brand-icon">k</span><span>Kamaai Kendra<span class="brand-sub">CASH SUPER REWARDS</span></span><span class="pill">Invite</span></div><section class="h5-hero"'+node('R-024')+'><span class="product-label">INVITED BY YOUR FRIEND</span><div class="reward-coin" aria-hidden="true"></div><p class="h5-kicker">Join Kamaai Kendra & help your friend</p><h1>Join Kamaai Kendra,<br>unlock cash rewards</h1><p>Sign up to help your friend earn '+money(cfg.registration)+' right away, and unlock your own cash reward too.</p>'+mark('R-007')+mark('R-011')+'<div class="h5-reward">Sign-up help <strong>+'+money(cfg.registration)+'</strong><span>Complete tasks for +'+money(cfg.taskAmount)+' each · up to '+cfg.taskCap+' times</span></div>'+mark('R-024')+'</section><section class="h5-cta"'+node('R-026')+'>'+(ineligible?'<div class="notice warn">Only new Kamaai Kendra accounts invited in this round can help this reward.</div>':'')+'<p>'+(ended?'This friend’s reward has ended, but you can still join Kamaai Kendra and unlock your own reward.':registered?'You have signed up! Continue completing tasks to help your friend earn more.':'Sign up now to help your friend earn '+money(cfg.registration)+' and unlock your own reward.')+'</p>'+btn(registered?'Continue to tasks':'Sign up & help now','h5-start','primary gold')+'<small>After signing up, download the Kamaai Kendra app to activate your own cash reward.</small>'+mark('R-026')+'</section><section class="h5-steps"'+node('R-025')+'><div class="h5-step"><span>01</span><div><strong>Sign up in seconds</strong><small>Create your Kamaai Kendra account right here to help your friend immediately.</small></div></div><div class="h5-step"><span>02</span><div><strong>Complete quick tasks</strong><small>Finish featured tasks to add +'+money(cfg.taskAmount)+' each time to your friend’s progress.</small></div></div><div class="h5-step"><span>03</span><div><strong>Claim your own reward</strong><small>Open the Kamaai Kendra app to activate your own '+money(cfg.target)+' cash reward.</small></div></div><p class="h5-terms"'+node('R-008')+'>Rewards are credited to your Kamaai Kendra Wallet once claimed. Standard Kamaai Kendra Wallet withdrawal terms apply.'+mark('R-008')+'</p>'+mark('R-025')+'</section><footer class="h5-footer">Kamaai Kendra · Cash Super Rewards<span>Simple, fast rewards in your Kamaai Kendra Wallet.</span></footer></div>';
  }

  function renderH5Register(){
    ensureFriend();
    return productHeader('Create account','R-027',false)+'<div class="h5-register screen-content"><span class="pill">Quick Sign Up</span><h1>Create your Kamaai Kendra account</h1><p class="small muted">Sign up to help your friend earn '+money(currentCfg().registration)+' and unlock your own cash reward.</p>'+(h5Error?'<div class="config-error" role="alert">'+esc(h5Error)+'</div>':'')+'<label>Mobile number<div class="phone-field"><span>+91</span><input id="h5-phone" placeholder="Enter your 10-digit mobile number" value="'+esc(h5Form.phone)+'"></div></label><div class="h5-otp-row"><label>SMS verification code<input id="h5-otp" placeholder="Enter 6-digit OTP" value="'+esc(h5Form.otp)+'"></label>'+btn(h5Form.otpSent?'Resend OTP':'Send OTP','h5-send-otp','secondary')+'</div>'+(h5Form.otpSent?'<p class="notice">Verification code sent via SMS.'+mark('R-027')+'</p>':'')+'<label>Set password<input id="h5-password" type="password" placeholder="Create a password" value="'+esc(h5Form.password)+'"></label>'+btn(busy?'Creating account…':'Sign up & help now','h5-submit-register','primary gold',busy)+btn('Back','h5-back','small-link')+'</div>';
  }

  function renderUnifiedOrders(orders){
    if(!orders.length)return '';
    return '<div class="section-heading">Recent activity <span class="tiny muted">'+orders.length+'</span></div><section class="card">'+orders.slice().reverse().map(o=>{
      const pt=TH.findProductTask(o.task);
      const label=pt?.enTitle||pt?.product||o.task;
      return '<div class="list-item"><div class="detail"><b>'+esc(label)+'</b><p>'+date(o.submittedAt,false)+' · '+(o.counted?'Helped +'+money(o.amount):o.status==='pending'?'Checking completion…':o.status==='rejected'?'Not completed':'Not counted')+'</p></div><span class="pill '+(o.counted?'success':o.status==='pending'?'warn':'error')+'">'+(o.counted?'Done':o.status==='pending'?'Pending':'Failed')+'</span></div>';
    }).join('')+'</section>';
  }

  function renderH5Tasks(){
    const fr=ensureRegisteredFriendForTasks();
    const p=E.sponsorPacket(s,fr),cfg=p?.config||s.config;
    E.normalizeConfigTasks(cfg);
    const e=E.canHelp(s,fr,p),count=fr.taskCounts?.[s.cycle]??fr.taskCount??0,cap=count>=cfg.taskCap;
    const orders=s.orders.filter(o=>o.friend===fr.id&&o.cycle===s.cycle),latest=orders.at(-1);
    const regHelp=p?.helps.find(h=>h.friend===fr.id&&h.kind==='registration')?.amount||cfg.registration;

    const allTaskCards=(cfg.taskItems||[]).map((item,idx)=>{
      const iconText=String(idx+1);
      if(item.type==='novice'){
        const nt=TH.findNoviceTask(item.taskId);
        const title=nt?.title||item.label||'Complete task';
        if(item.taskKey==='join_tg_channel'||nt?.isTgChannel){
          const statusMsg={
            not_joined:'Complete this task to help your friend earn +'+money(cfg.taskAmount)+'.',
            awaiting_return:'Channel opened. Tap Verify once you have joined.',
            service_error:'Verification temporarily unavailable. Please try again.',
            completed:'Completed! You helped your friend earn +'+money(cfg.taskAmount)+'.'
          }[fr.tgState]||'Complete this task to help your friend earn +'+money(cfg.taskAmount)+'.';
          const singleBtn=fr.tgHelped?btn('Completed','none','secondary',true):cap?btn('Limit reached','none','secondary',true):fr.tgState==='awaiting_return'?btn('Verify','tg-verify','primary',!e.ok):fr.tgState==='service_error'?btn('Retry','tg-verify','primary',!e.ok):btn('Go','tg-open','primary',!e.ok);
          return '<article class="unified-task-card"'+node('R-021')+'><div class="unified-task-top"><span class="task-app-icon">'+iconText+'</span><div class="unified-task-info"><h4>'+esc(title)+'</h4><p>'+esc(statusMsg)+'</p></div><span class="unified-task-reward">+'+money(cfg.taskAmount)+'</span></div><div class="unified-task-actions">'+singleBtn+'</div>'+mark('R-021')+'</article>';
        }
        const done=!!fr.noviceDone?.[item.taskId];
        const hasExternalLink=!!nt?.link;
        return '<article class="unified-task-card"><div class="unified-task-top"><span class="task-app-icon">'+iconText+'</span><div class="unified-task-info"><h4>'+esc(title)+'</h4><p>'+(done?'Completed! Help added to your friend’s reward.':hasExternalLink?'Complete this task to help your friend earn +'+money(cfg.taskAmount)+'.':'Complete this task in the Kamaai Kendra app to help your friend earn +'+money(cfg.taskAmount)+'.')+'</p></div><span class="unified-task-reward">+'+money(cfg.taskAmount)+'</span></div><div class="unified-task-actions">'+btn(done?'Completed':cap?'Limit reached':hasExternalLink?'Go':'Open App',hasExternalLink?'novice-complete':'install-app','primary',!e.ok||cap||done,'data-task="'+esc(item.taskId)+'"')+'</div></article>';
      }
      const pt=TH.findProductTask(item.taskId);
      const title=pt?.enTitle||(pt?('Complete a task on '+pt.product):'Complete featured task');
      const isPending=latest?.status==='pending'&&latest?.task===item.taskId;
      return '<article class="unified-task-card"><div class="unified-task-top"><span class="task-app-icon">'+iconText+'</span><div class="unified-task-info"><h4>'+esc(title)+'</h4><p>'+(isPending?'Waiting for confirmation…':'Complete this task to help your friend earn +'+money(cfg.taskAmount)+'.')+'</p></div><span class="unified-task-reward">+'+money(cfg.taskAmount)+'</span></div><div class="unified-task-actions">'+btn(isPending?'Pending…':cap?'Limit reached':'Go','submit-task','primary',!e.ok||cap||latest?.status==='pending','data-task="'+esc(item.taskId)+'"')+'</div></article>';
    }).join('');

    const statusBanner=cap?'You have completed all '+cfg.taskCap+' task helps for your friend!':fr.tgState==='service_error'?'Verification is temporarily unavailable. Please try again in a moment.':fr.tgState==='not_joined'&&activeStateId.h5Tasks==='tg_not_joined'?'Membership not detected yet. Join the channel and tap Verify.':latest?.status==='pending'?'Your task is being checked. Progress will update once confirmed.':'Complete any task below to help your friend earn +'+money(cfg.taskAmount)+' each time.';

    return '<div class="h5-shell"><div class="h5-brand"><span class="brand-icon">k</span><span>Kamaai Kendra<span class="brand-sub">CASH SUPER REWARDS</span></span><span class="pill">'+count+' / '+cfg.taskCap+'</span></div><section class="h5-result"'+node('R-028')+'><span class="pill success">Signed up · Helped +'+money(regHelp)+'</span><h1>Keep helping your friend</h1><p>Task helps completed: <strong>'+count+' / '+cfg.taskCap+'</strong> · +'+money(cfg.taskAmount)+' per task</p>'+mark('R-028')+'</section><section class="card"'+node('R-009')+'><div class="row"><h3>Tasks to help your friend</h3>'+mark('R-009')+'</div><div class="notice'+(cap||fr.tgState==='service_error'||(activeStateId.h5Tasks==='tg_not_joined')?' warn':'')+'" style="margin-top:8px">'+esc(statusBanner)+'</div><div class="unified-task-list">'+allTaskCards+'</div>'+renderUnifiedOrders(orders)+'</section><section class="h5-entitlement"'+node('R-029')+'><span class="pill success">Your reward is unlocked</span><h2>Install Kamaai Kendra App to claim yours</h2><p>You have unlocked your own '+money(cfg.target)+' cash reward! Download and sign in to the Kamaai Kendra app to activate it.</p>'+btn('Install / Open Kamaai Kendra','install-app','primary gold')+mark('R-029')+'</section><p class="h5-disclaimer">Your own reward timer starts only when you activate it in the Kamaai Kendra app.</p></div>';
  }

  function renderH5Install(){
    const fr=ensureRegisteredFriendForTasks();
    const ent=fr.userId?s.giftEntitlements[fr.userId]:null;
    return productHeader('Get Kamaai Kendra','R-030',false)+'<div class="screen-content"><section class="card center" data-rule="R-030"><div class="status-icon">K</div><span class="pill success">Your cash reward is ready</span><h2 style="margin-top:14px">Open Kamaai Kendra to activate</h2><p class="small muted">Sign in with your new account in the Kamaai Kendra app to activate your '+money(currentCfg().target)+' cash reward.</p><div class="receipt-grid"><span>Account</span><strong>'+esc(fr.phone||'+91 9876543210')+'</strong><span>Reward status</span><strong>'+(ent?.opened?'Active in app':'Ready to activate')+'</strong><span>Timer</span><strong>'+(ent?.opened?'Running':'Not started')+'</strong></div><div class="h5-download-card"><div class="task-app-icon">K</div><div><b>Kamaai Kendra</b><small>Official Android App</small></div></div>'+btn(ent?.opened?'Open Kamaai Kendra':'Download & Sign in','app-login','primary gold')+btn('Back to tasks','h5-back','small-link')+mark('R-030')+'</section></div>';
  }

  function renderPersonalPopup(){
    const fr=ensureRegisteredFriendForTasks();
    const packet=fr?.userId?E.packetFor(s,fr.userId,s.cycle):null;
    return '<div class="popup-scene"><div class="popup-home-background" aria-hidden="true" inert>'+renderHome(true)+'</div><div class="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="personal-gift-title"><div class="gift-modal" data-rule="R-031"><button class="close-modal" data-action="close-personal-popup" aria-label="Close popup">×</button><div class="reward-coin" aria-hidden="true"></div><p class="product-label">CASH SUPER REWARDS</p><h2 id="personal-gift-title">'+(packet?'Your reward is active':'You have a '+money(currentCfg().target)+' cash reward!')+'</h2><p>'+(packet?'Your countdown is running. Invite friends to reach '+money(currentCfg().target)+'.':'Activate now to get '+money(currentCfg().initial)+' starting progress and start your countdown.')+'</p>'+(packet?btn('View my reward','my-packet','primary gold'):btn('Activate my reward','open-own','primary gold'))+mark('R-031')+'</div></div></div>';
  }

  /* === 03 运营后台（中文） === */
  function adminWrap(content){
    return '<div class="admin-shell"><div class="admin-top"><strong>Kamaai Kendra <span style="font-weight:400;font-size:12px">/ 运营工作台</span></strong><span>现金超级送 / '+esc(titles.admin[scene])+'</span></div><div class="admin-content"><section class="operator-context" data-rule="R-035"><label>当前运营商 <select id="admin-operator" aria-label="当前运营商">'+operatorOptions()+'</select></label><p>配置、活动周期、参与记录、发奖及统计仅属于当前运营商。</p>'+mark('R-035')+'</section>'+content+'</div></div>';
  }

  function field(label,name,value,type='text',wide=false){
    return '<label class="'+(wide?'wide':'')+'">'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+(type==='number'?'min="0" step="'+(['initial','target','registration','taskAmount'].includes(name)?'0.01':'1')+'"':'')+' required></label>';
  }
  function localDate(v){const d=new Date(v+5.5*E.hour);return d.toISOString().slice(0,16);}

  function renderTaskRowEditor(){
    const enabledNovice=TH.enabledNoviceTasks(s.operatorId);
    const enabledProduct=TH.enabledProductTasks();
    const products=[...new Map(enabledProduct.map(p=>[p.productId,{productId:p.productId,product:p.product,code:p.code}])).values()];
    const chosenNovice=new Set(draftTaskRows.filter(r=>r.type==='novice'&&r.taskId).map(r=>r.taskId));
    const chosenProduct=new Set(draftTaskRows.filter(r=>r.type==='product'&&r.taskId).map(r=>r.taskId));
    const readonly=adminAccess==='readonly';

    const rowsHtml=draftTaskRows.length?draftTaskRows.map((row,idx)=>{
      const isNovice=row.type==='novice';
      let selectFieldsHtml='';
      if(isNovice){
        const optionsHtml='<option value="">请选择已开启的新手任务</option>'+enabledNovice.map(nt=>{
          const dup=chosenNovice.has(nt.key)&&row.taskId!==nt.key;
          return '<option value="'+esc(nt.key)+'" '+(row.taskId===nt.key?'selected':'')+' '+(dup?'disabled':'')+'>ID '+nt.id+' · '+esc(nt.taskKey)+' · '+esc(nt.title)+(dup?'（已添加）':'')+'</option>';
        }).join('');
        selectFieldsHtml='<select class="task-row-select" data-task-row-select="'+idx+'" aria-label="选择新手任务" '+(readonly?'disabled':'')+'>'+optionsHtml+'</select>';
      }else{
        const selectedProdId=row.productId?String(row.productId):'';
        const prodSelectHtml='<select class="task-row-product" data-task-row-product="'+idx+'" aria-label="选择三方产品" '+(readonly?'disabled':'')+'><option value="">请选择三方产品</option>'+products.map(p=>'<option value="'+p.productId+'" '+(selectedProdId===String(p.productId)?'selected':'')+'>'+esc(p.product)+' (ID '+p.productId+')</option>').join('')+'</select>';
        const prodEvents=selectedProdId?enabledProduct.filter(pt=>String(pt.productId)===selectedProdId):[];
        const eventOptionsHtml='<option value="">'+(selectedProdId?'请选择已开启的产品事件':'请先选择三方产品')+'</option>'+prodEvents.map(pt=>{
          const dup=chosenProduct.has(pt.key)&&row.taskId!==pt.key;
          return '<option value="'+esc(pt.key)+'" '+(row.taskId===pt.key?'selected':'')+' '+(dup?'disabled':'')+'>'+esc(pt.name)+' ['+esc(pt.event)+']'+(dup?'（已添加）':'')+'</option>';
        }).join('');
        const eventSelectHtml='<select class="task-row-select" data-task-row-select="'+idx+'" aria-label="选择产品事件" '+(readonly||!selectedProdId?'disabled':'')+'>'+eventOptionsHtml+'</select>';
        selectFieldsHtml=prodSelectHtml+eventSelectHtml;
      }

      let metaHtml='';
      if(isNovice&&row.taskId){
        const nt=TH.findNoviceTask(row.taskId);
        if(nt)metaHtml='<div class="task-row-meta"><span>来源：平台运营 → 分销活动 → 新手任务（'+esc(nt.operator)+'）</span><span>状态：<strong>正常</strong></span><span>原奖励 '+esc(nt.rewardAmount)+'</span>'+(nt.link?'<span>链接 <code>'+esc(nt.link)+'</code></span>':'')+'<span>'+esc(nt.remark)+'</span></div>';
      }else if(!isNovice&&row.taskId){
        const pt=TH.findProductTask(row.taskId);
        if(pt)metaHtml='<div class="task-row-meta"><span>来源：推广产品 → 奖励说明</span><span>产品 <strong>'+esc(pt.product)+'</strong></span><span>状态：<strong>已开启</strong></span><span>事件 <code>'+esc(pt.event)+'</code></span><span>原任务奖励 '+esc(pt.value)+'</span></div>';
      }

      return '<div class="task-row-item" data-task-row-index="'+idx+'"><div class="task-row-controls'+(isNovice?'':' has-product')+'"><span class="task-row-index">#'+(idx+1)+'</span><select class="task-row-type" data-task-row-type="'+idx+'" aria-label="任务类型" '+(readonly?'disabled':'')+'><option value="novice" '+(isNovice?'selected':'')+'>新手任务</option><option value="product" '+(!isNovice?'selected':'')+'>三方产品任务</option></select>'+selectFieldsHtml+'<button type="button" class="task-row-remove" data-action="task-row-remove" data-index="'+idx+'" '+(readonly?'disabled':'')+'>删除</button></div>'+metaHtml+'</div>';
    }).join(''):'<div class="task-rows-empty">暂未添加指定推广任务，请点击下方「＋ 添加任务」至少添加 1 条。</div>';

    return '<section class="wide task-rows-section" aria-label="指定推广任务配置" data-rule="R-021"><div class="task-rows-head"><div><h3>指定推广任务（动态增行） '+mark('R-021')+'</h3></div><span class="pill">已配置 '+draftTaskRows.filter(r=>r.taskId).length+' 项</span></div><p class="task-rows-sub">每添加一个任务新增一行：先选类型（<strong>新手任务</strong> / <strong>三方产品任务</strong>）。选<strong>新手任务</strong>时仅列「平台运营 → 分销活动 → 新手任务」中<strong>状态=正常</strong>的记录（当前运营商：'+esc(TH.noviceSourceLabel(s.operatorId))+'），同一新手任务不可重复添加；选<strong>三方产品任务</strong>时先选产品再选该产品下已开启的事件，同一产品同一事件不可重复添加。</p><div class="task-rows-list" id="task-rows-list">'+rowsHtml+'</div><div class="task-rows-footer"><button type="button" class="task-add-btn" data-action="task-row-add" '+(readonly?'disabled':'')+'>＋ 添加任务</button><span class="tiny muted">所有任务共用活动外层的“每次任务助力金额”和“每位好友任务助力上限”；C 端好友页统一包装展示。</span></div></section>';
  }

  function renderActivities(){
    const items=emptyPreview.activities?[]:activityList(),readonly=adminAccess==='readonly';
    return adminWrap('<div class="admin-title"><div><h2>现金超级送 · 活动列表</h2><p>'+esc(operators.find(o=>o.id===s.operatorId)?.name||s.operatorId)+' · '+items.length+' 个活动</p></div><button type="button" class="primary" data-action="activity-add" '+(readonly?'disabled':'')+'>＋ 新增活动</button></div><div class="notice">每个运营商同一时间只能开启一个活动；开启其他活动前，需手动关闭当前活动。</div><section class="admin-card" data-rule="R-020"><div class="row"><h3>活动周期规则</h3>'+mark('R-020')+'</div><p>活动结束停止新开红包；已开启的奖励按个人助力和领取时限结算。新活动使用自身周期和配置。</p></section><section class="admin-card" data-rule="R-036"><div class="row"><h3>活动管理</h3>'+mark('R-036')+'</div><div class="table-scroll"><table class="data-table activity-list-table"><thead><tr><th>活动名称 / ID</th><th>状态</th><th>活动时间（IST）</th><th>奖励配置</th><th>任务配置</th><th>参与数据</th><th>操作</th></tr></thead><tbody>'+items.map(item=>{
      const c=item.state.config,st=item.state,has=activityHasRecords(item),packets=E.allPackets(st);
      E.normalizeConfigTasks(c);
      const noviceCnt=(c.taskItems||[]).filter(x=>x.type==='novice').length;
      const prodCnt=(c.taskItems||[]).filter(x=>x.type==='product').length;
      return '<tr><td><strong>'+esc(item.name)+'</strong><br><small>'+esc(item.id)+' · '+esc(st.operatorId)+'</small></td><td data-rule="R-034"><span class="pill '+(c.activityEnabled?'success':'warn')+'">'+(c.activityEnabled?'已开启':E.admitted(st)?'已关闭':'未开启')+'</span><button type="button" role="switch" class="activity-switch '+(c.activityEnabled?'on':'off')+'" data-action="activity-toggle" data-id="'+esc(item.id)+'" aria-checked="'+String(!!c.activityEnabled)+'" aria-label="'+(c.activityEnabled?'关闭':'开启')+'活动" '+(readonly?'disabled':'')+'><span></span></button></td><td>'+date(c.start,false)+'<br>至 '+date(c.end,false)+'</td><td>开包 '+money(c.initial)+'<br>目标 '+money(c.target)+'<br>注册 '+money(c.registration)+' · 任务 '+money(c.taskAmount)+'</td><td>上限 '+c.taskCap+' 次<br>'+noviceCnt+' 项新手任务 · '+prodCnt+' 项三方任务</td><td>'+packets.length+' 个红包<br>'+st.friends.filter(fr=>fr.registered).length+' 位注册好友 · '+packets.filter(p=>p.payout).length+' 笔领取</td><td><div class="activity-actions">'+btn('编辑','activity-edit','inline-button',readonly,'data-id="'+esc(item.id)+'"')+btn('删除','activity-delete','inline-button danger-link',readonly||has,'data-id="'+esc(item.id)+'" title="'+(has?'已有业务记录，不能删除':'删除活动')+'"')+(has?'<small class="delete-block-hint">有业务记录，禁止删除</small>':'')+'</div></td></tr>';
    }).join('')+'</tbody></table></div>'+(!items.length?'<div class="table-empty">当前运营商暂无活动，请点击右上角「＋ 新增活动」。</div>':'')+'</section>');
  }

  function renderConfig(){
    const c=s.config,item=selectedActivity(),isNew=creatingActivity;
    return adminWrap('<div class="admin-title"><div><h2>'+(isNew?'新增活动':'编辑活动配置')+'</h2><p>'+esc(operators.find(o=>o.id===s.operatorId)?.name||s.operatorId)+' · '+(isNew?'填写活动规则并添加指定任务':'活动 '+esc(item?.id||'—'))+'</p></div>'+btn('返回活动列表','activity-cancel','secondary')+'</div><form id="config-form" novalidate><section class="admin-card"'+node('R-014')+'><div class="row"><h3>活动配置 '+tag(isNew?'新增':'修改')+'</h3>'+mark('R-014')+'</div><p style="margin-bottom:13px">保存后新开红包使用新配置，已开红包保留登记时规则快照。</p><div id="config-error" class="config-error" role="alert"'+(configError?'':' hidden')+'>'+esc(configError)+'</div><fieldset style="border:0;padding:0;margin:0" '+(adminAccess==='readonly'?'disabled':'')+'><div class="admin-config-grid">'+field('活动名称','name',c.name,'text',true)+field('开始时间（IST）','start',localDate(c.start),'datetime-local')+field('结束时间（IST）','end',localDate(c.end),'datetime-local')+field('开包初始金额（₹）','initial',c.initial/100,'number')+field('领取目标金额（₹）','target',c.target/100,'number')+field('注册助力金额（₹）','registration',c.registration/100,'number')+field('每次任务助力（₹）','taskAmount',c.taskAmount/100,'number')+field('每位好友任务助力上限（次/期）','taskCap',c.taskCap,'number')+field('弹窗间隔（分钟）','popupMinutes',c.popupMinutes,'number')+field('助力期（小时）','helpHours',c.helpHours,'number')+field('助力结束后领取时长（小时）','claimHours',c.claimHours,'number')+renderTaskRowEditor()+'</div></fieldset><div class="save-row"'+node('R-015')+'><span>'+(activityHasRecords(item||{state:s})?'已有活动记录保留活动配置快照。':'新开红包将按当前保存规则登记。')+mark('R-015')+'</span><button type="submit" class="primary" '+(adminAccess==='readonly'?'disabled':'')+'>保存活动配置</button></div></section></form><div class="notice">功能上线资格分界：'+date(c.launch)+' IST（演示值）。正式时间由实施填写，业务时区沿用 Kama 现有规则。</div>');
  }

  function allPackets(){return E.allPackets(s);}
  function filteredEvents(){
    if(emptyPreview.records)return [];
    return s.events.filter(x=>(recordType==='all'||x.type===recordType)&&(!recordFilter||[x.friend,x.message,x.ref,x.type].some(v=>String(v||'').toLowerCase().includes(recordFilter.toLowerCase()))));
  }

  function renderRecords(){
    const events=filteredEvents(),friendsList=emptyPreview.records?[]:s.friends.filter(x=>x.registered);
    return adminWrap('<div class="admin-title"><div><h2>参与与助力记录 '+tag('修改')+'</h2><p>当前活动：'+esc(selectedActivity()?.name||'—')+' · 记录红包参与、任务提交、回传与助力结果</p></div>'+mark('R-016')+'</div><section class="admin-card"'+node('R-016')+'><div class="row"><input id="record-search" class="filter-input" aria-label="搜索好友、单号或记录" placeholder="搜索好友、单号或记录" value="'+esc(recordFilter)+'"><select id="record-type" class="filter-input" aria-label="筛选记录类型"><option value="all">全部记录</option><option value="registration" '+(recordType==='registration'?'selected':'')+'>注册助力</option><option value="task" '+(recordType==='task'?'selected':'')+'>任务助力</option><option value="submit" '+(recordType==='submit'?'selected':'')+'>任务提交</option><option value="not-counted" '+(recordType==='not-counted'?'selected':'')+'>未计入助力</option></select>'+btn('查询','filter','quiet')+'</div><div class="table-scroll" style="margin-top:12px"><table class="data-table"><thead><tr><th>记录 / 周期</th><th>好友</th><th>类型与结果</th><th>实际金额</th><th>操作</th></tr></thead><tbody>'+events.map(x=>'<tr><td>'+esc(x.id)+' · 第'+x.cycle+'期<br><small>'+date(x.at,false)+' IST</small></td><td>'+esc(x.friend||'发起人 A')+'</td><td>'+esc(x.message)+'<br><small>'+esc(x.ref||'—')+'</small></td><td>'+(x.amount?money(x.amount):'—')+'</td><td>'+btn('详情','record-detail','inline-button',false,'data-id="'+x.id+'"')+'</td></tr>').join('')+'</tbody></table></div>'+(!events.length?'<div class="table-empty">暂无符合条件的参与与助力记录。</div>':'')+(recordDetail?'<div class="record-detail">'+esc(recordDetail)+'</div>':'')+'</section><section class="admin-card"><h3>好友归属</h3><div class="table-scroll"><table class="data-table"><thead><tr><th>好友</th><th>邀请发起人</th><th>归属周期</th><th>任务助力次数</th></tr></thead><tbody>'+friendsList.map(x=>'<tr><td>'+esc(x.id)+'</td><td>'+esc(x.sponsorId)+'</td><td>第 '+x.cycle+' 期</td><td>'+x.taskCount+'</td></tr>').join('')+'</tbody></table></div>'+(!friendsList.length?'<div class="table-empty">暂无已注册好友归属记录。</div>':'')+'</section>');
  }

  function renderRewards(){
    const packets=emptyPreview.rewards?[]:allPackets().filter(p=>p.payout);
    return adminWrap('<div class="admin-title"><div><h2>发奖记录 '+tag('修改')+'</h2><p>当前活动：'+esc(selectedActivity()?.name||'—')+' · 领取请求与钱包到账结果分开核对</p></div>'+mark('R-017')+'</div><section class="admin-card"'+node('R-017')+'><div class="table-scroll"><table class="data-table"><thead><tr><th>领取单 / 红包</th><th>金额</th><th>钱包状态</th><th>流水与操作</th></tr></thead><tbody>'+packets.map(p=>'<tr><td>'+esc(p.payout.id)+'<br><small>'+esc(p.id)+' · 第'+p.cycle+'期</small></td><td>'+money(p.payout.amount)+'</td><td><span class="pill '+(p.payout.status==='paid'?'success':'warn')+'">'+(p.payout.status==='paid'?'已到账':p.payout.status==='error'?'待核对':'确认中')+'</span><br><small>'+date(p.payout.requestedAt,false)+'</small></td><td>'+esc(p.payout.walletId||'暂无钱包流水')+'<br>'+btn('查看原单','reward-detail','inline-button',false,'data-id="'+p.id+'"')+'</td></tr>').join('')+'</tbody></table></div>'+(!packets.length?'<div class="table-empty">暂无领取单。达标申请领取后，此处展示原单与钱包回执。</div>':'')+'</section><div class="notice">不新增提现规则。钱包超时需核对原单，重复点击或刷新不得新增发奖。</div>'+(recordDetail?'<div class="record-detail">'+esc(recordDetail)+'</div>':''));
  }

  function renderStats(){
    const ps=emptyPreview.stats?[]:allPackets(),helps=ps.flatMap(p=>p.helps);
    const reg=emptyPreview.stats?0:s.friends.filter(x=>x.registered&&x.kind==='new').length;
    const task=helps.filter(h=>h.kind==='task'),users=new Set(task.map(h=>h.friend)).size;
    const qualified=ps.filter(p=>p.progress>=p.config.target).length,claimed=ps.filter(p=>p.payout).length;
    const paid=ps.filter(p=>p.payout?.status==='paid'),total=paid.reduce((n,p)=>n+p.payout.amount,0);
    const cards=[['邀请注册人数',reg,'通过本演示邀请注册'],['任务助力人数',users,'按好友去重'],['任务助力次数',task.length,'有效且实际计入'],['达标红包数',qualified,'目标进度已完成'],['已申请领取',claimed,'包含钱包确认中'],['实际到账金额',money(total),'以钱包成功回执为准']];
    return adminWrap('<div class="admin-title"><div><h2>活动效果统计 '+tag('修改')+'</h2><p>当前活动：'+esc(selectedActivity()?.name||'—')+' · 本次演示产生的各期记录汇总</p></div>'+mark('R-018')+'</div><div'+node('R-018')+'><div class="stat-grid">'+cards.map(([label,n,desc])=>'<div class="stat-card"><span>'+label+'</span><strong>'+n+'</strong><small>'+desc+'</small></div>').join('')+'</div><section class="admin-card"><h3>红包领取流程</h3>'+[['开红包',ps.length],['达到目标',qualified],['申请领取',claimed],['钱包到账',paid.length]].map(([label,n])=>'<div class="bar-row"><span>'+label+'</span><div class="bar-track"><i style="width:'+(ps.length?n/ps.length*100:0)+'%"></i></div><strong>'+n+'</strong></div>').join('')+'</section><section class="admin-card"><h3>两类助力构成</h3><div class="row"><p>注册助力 <strong>'+helps.filter(h=>h.kind==='registration').length+'</strong> 次</p><p>任务助力 <strong>'+task.length+'</strong> 次</p></div><p>人数与次数分开展示；同一任务重复有效完成可贡献多次。</p></section></div>');
  }

  function renderRuleCard(r,isCurrent,seqNum){
    const changeCls=r.change==='现有保留'?'existing':(r.change==='修改'?'modified':'added');
    const sceneLabel=titles[r.role]?.[r.scene]||r.scene;
    const filterHidden=ruleFilter!=='all'&&r.change!==ruleFilter;
    const logicHtml=(r.logic&&r.logic.length)?'<ul class="rule-logic-list">'+r.logic.map(item=>'<li>'+esc(item)+'</li>').join('')+'</ul>':'<p class="rule-fallback">'+esc(r.body)+'</p>';
    const gwtHtml=r.gwt?'<div class="rule-gwt"><div class="gwt-row"><span class="gwt-badge">前提</span><span>'+esc(r.gwt.given)+'</span></div><div class="gwt-row"><span class="gwt-badge">操作</span><span>'+esc(r.gwt.when)+'</span></div><div class="gwt-row"><span class="gwt-badge">结果</span><span>'+esc(r.gwt.then)+'</span></div></div>':'';
    const dotHtml=isCurrent&&seqNum?'<span class="rule-seq-dot">'+seqNum+'</span>':'';
    return '<article class="rule-card'+(selectedRule===r.id?' selected':'')+(isCurrent?' is-current':' is-other')+(filterHidden?' is-filtered-out':'')+'" id="rule-'+r.id+'" data-rule-target="'+r.id+'" tabindex="0" role="button" aria-label="定位 '+r.id+' '+esc(r.title)+'"><header class="rule-card-head"><div class="rule-head-left">'+dotHtml+'<span class="rule-id">'+r.id+'</span><span class="rule-scene-tag">'+esc(sceneLabel)+'</span></div><span class="rule-change '+changeCls+'">'+esc(r.change)+'</span></header><h3>'+esc(r.title)+'</h3>'+(r.trigger?'<div class="rule-struct"><div class="rule-block"><span class="rule-k">触发条件</span><p class="rule-v">'+esc(r.trigger)+'</p></div><div class="rule-block"><span class="rule-k">核心逻辑</span>'+logicHtml+'</div><div class="rule-block rule-block-warn"><span class="rule-k">异常反馈</span><p class="rule-v">'+esc(r.exception)+'</p></div>'+(gwtHtml?'<div class="rule-block rule-block-gwt"><span class="rule-k">验收场景</span>'+gwtHtml+'</div>':'')+'</div>':'<p class="rule-fallback">'+esc(r.body)+'</p>')+'</article>';
  }

  function renderRules(){
    const old=$('#rules-list').scrollTop;
    const currentRules=R.filter(r=>r.role===role&&r.scene===scene);
    const otherRules=R.filter(r=>!(r.role===role&&r.scene===scene));
    $('#rules-count').textContent=ruleScope==='current'?currentRules.length:R.length;
    if($('#mobile-rules-badge'))$('#mobile-rules-badge').textContent=currentRules.length;
    if($('#current-rules-count'))$('#current-rules-count').textContent=currentRules.length;
    if($('#all-rules-count'))$('#all-rules-count').textContent=R.length;
    document.querySelectorAll('[data-rule-scope]').forEach(b=>b.classList.toggle('active',b.dataset.ruleScope===ruleScope));
    document.querySelectorAll('[data-rule-filter]').forEach(b=>b.classList.toggle('active',b.dataset.ruleFilter===ruleFilter));
    const currentHtml=currentRules.length
      ?'<div class="rules-group-head"><span>当前页关联规则</span><small>'+currentRules.length+' 条</small></div>'+currentRules.map((r,i)=>renderRuleCard(r,true,i+1)).join('')
      :'<div class="rules-empty-tip">当前页面暂无专属新增规则，可展开下方其他页面规则查看。</div>';
    const otherHtml=otherRules.length
      ?(ruleScope==='all'
        ?'<div class="rules-group-head other"><span>其他页面规则</span><small>'+otherRules.length+' 条</small></div>'+otherRules.map(r=>renderRuleCard(r,false,0)).join('')
        :'<details class="other-rules-group"><summary><span>查看其他页面规则</span><small>'+otherRules.length+' 条（点击可跨页定位）</small></summary><div class="other-rules-body">'+otherRules.map(r=>renderRuleCard(r,false,0)).join('')+'</div></details>')
      :'';
    $('#rules-list').innerHTML=currentHtml+otherHtml;
    $('#rules-list').scrollTop=old;
  }

  function renderDemo(){
    $('#demo-controls').innerHTML='<div class="demo-content"><div class="demo-row"><span class="demo-label">运营商账号</span><select id="demo-operator" aria-label="演示账号所属运营商">'+operatorOptions()+'</select>'+(role==='admin'?'<span class="demo-label" style="margin-left:8px">后台权限</span><select id="admin-access" aria-label="后台演示权限"><option value="operator" '+(adminAccess==='operator'?'selected':'')+'>运营 · 可编辑</option><option value="readonly" '+(adminAccess==='readonly'?'selected':'')+'>数据分析 · 只读</option></select>':'<button type="button" class="demo-btn" data-action="new-cycle">切换新一期活动</button>')+'<span class="tiny muted">第 '+s.cycle+' 期 · 当前 '+stNameZh[E.status(s)]+' · 所有页面状态已前置至画布上方切换栏。</span></div></div>';
  }

  function annotateV4(){
    const mappings={
      activities:{'R-035':'.operator-context','R-036':'.activity-list-table'},
      h5Landing:{'R-007':'.h5-reward-box, .h5-hero p','R-008':'.h5-terms','R-011':'.h5-cta','R-024':'.h5-hero'},
      h5Register:{'R-025':'.h5-register>p','R-027':'.h5-register'},
      h5Tasks:{'R-026':'.h5-result .pill','R-028':'.h5-result','R-010':'.h5-result>p','R-019':'.card .notice','R-022':'.h5-entitlement h2','R-023':'.h5-disclaimer','R-029':'.h5-entitlement','R-032':'.h5-entitlement p','R-033':'.unified-task-list'},
      h5Install:{'R-030':'.card'}
    };
    const indexMap=currentSceneRuleIndexMap();
    const map=mappings[scene]||{};
    for(const [id,selector] of Object.entries(map)){
      const el=document.querySelector(selector);
      if(el)el.dataset.rule=id;
    }
    // 1. 清理非本页规则圆点与重复圆点
    const seen=new Set();
    const byId={};
    document.querySelectorAll('#product-mount [data-rule-link]').forEach(el=>{
      const id=el.dataset.ruleLink;
      if(!indexMap[id]||seen.has(id)){
        el.remove();
        return;
      }
      seen.add(id);
      el.textContent=String(indexMap[id]);
      byId[id]=el;
    });
    // 2. 校准每一条本页规则：确保圆点严格位于对应 [data-rule="R-xxx"] 高亮目标内部
    for(const [id,seq] of Object.entries(indexMap)){
      let target=document.querySelector('#product-mount [data-rule="'+id+'"]');
      let marker=byId[id];
      if(!target&&marker){
        marker.dataset.rule=id;
        target=marker;
      }
      if(!target)continue;
      if(!marker){
        target.insertAdjacentHTML('beforeend',mark(id));
        marker=target.querySelector('[data-rule-link="'+id+'"]');
      }else if(target!==marker&&!target.contains(marker)){
        // 若圆点错位在别处，直接迁移到真正的高亮目标内部
        const heading=target.querySelector(':scope > h2, :scope > h3, :scope > .card-head, :scope > p');
        if(heading&&heading.tagName!=='TABLE')heading.appendChild(marker);
        else target.appendChild(marker);
      }
      if(marker)marker.textContent=String(seq);
    }
  }

  function render(){
    persistActivity();
    const prevScroll=$('#phone-screen')?.scrollTop||0;
    document.querySelectorAll('[data-role]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.role===role)));
    $('#scene-title').textContent=titles[role][scene]||scene;
    $('#review-clock').textContent=date(s.now)+' IST · 演示时钟';
    $('#prototype-body').classList.toggle('admin-view',role==='admin');
    $('#scene-nav').innerHTML=(role==='admin'?'<h3>现金超级送</h3>':'<h3>PAGES / 页面</h3>')+Object.entries(titles[role]).map(([id,title],i)=>{
      const cnt=PAGE_STATES[id]?.length||0;
      return '<button data-scene="'+id+'" class="'+(scene===id?'active':'')+'"><span class="scene-no">'+String(i+1).padStart(2,'0')+'</span>'+esc(title)+(cnt?' <small style="opacity:.65">('+cnt+')</small>':'')+'</button>';
    }).join('')+'<div class="nav-foot">点击左侧切换页面<br>上方直达全部状态<br>右侧查看关联规则</div>';

    renderStateBar();

    const renders={
      activities:renderActivities,config:renderConfig,records:renderRecords,rewards:renderRewards,stats:renderStats,
      home:renderHome,popup:renderPopup,packet:renderPacket,share:renderShare,
      h5Landing:renderH5Landing,h5Register:renderH5Register,h5Tasks:renderH5Tasks,h5Install:renderH5Install
    };
    const content=renders[scene]();
    $('#product-mount').innerHTML=role==='admin'?content:phone(content);
    if(scene.startsWith('h5')){
      const screen=$('#phone-screen');
      screen?.insertAdjacentHTML('afterbegin','<div class="h5-browser">⌑ invite.kama.example <span>Cash Super Rewards</span></div>');
    }
    annotateV4();
    renderDemo();
    renderRules();
    if($('#phone-screen'))$('#phone-screen').scrollTop=prevScroll;
    try{
      sessionStorage.setItem('kama-cash-review-v4-1',JSON.stringify({schema:5,state:s,operatorActivities,currentActivityIds,currentActivityId,role,scene,modal}));
    }catch{}
  }

  function navigate(targetRole,targetScene,auto=false){
    if(role==='admin'&&scene==='config'&&targetScene!=='config')persistActivity();
    if(targetRole!=='admin'){
      const active=activityList().find(a=>a.state.config.activityEnabled);
      if(active&&active.id!==currentActivityId){
        currentActivityId=active.id;currentActivityIds[s.operatorId]=active.id;s=active.state;
      }
    }
    const previousScene=scene;
    role=targetRole;scene=targetScene;modal=false;sharePreview=false;recordDetail='';
    if(role==='helper')ensureFriend();
    if(role==='admin'&&scene==='config'){syncDraftRowsFromConfig();configError='';}
    if(auto&&scene==='home'){
      const safe=!['h5Landing','h5Register','h5Tasks','h5Install'].includes(previousScene)&&!['ready','pending','review'].includes(E.status(s));
      modal=E.popup(s,{safeToInterrupt:safe});
      if(modal)scene='popup';
    }else if(scene==='popup'){
      modal=true;
    }
    delete activeStateId[scene];
    render();
    if($('#phone-screen'))$('#phone-screen').scrollTop=0;
  }

  function selectRule(id){
    const r=R.find(x=>x.id===id);
    if(!r)return;
    selectedRule=id;
    if(role!==r.role||scene!==r.scene)navigate(r.role,r.scene);
    if(r.scene==='h5Tasks'&&!f()?.registered)applyPageState('just_registered');
    else if(id==='R-012'&&!['ready','pending','review','paid'].includes(E.status(s)))applyPageState('ready');
    else renderRules();
    const card=$('#rule-'+id);
    card?.scrollIntoView({behavior:'smooth',block:'nearest'});
    const target=document.querySelector('#product-mount [data-rule="'+id+'"]')||document.querySelector('[data-rule="'+id+'"]');
    document.querySelectorAll('.highlight-target').forEach(x=>x.classList.remove('highlight-target'));
    document.querySelectorAll('.rule-marker.active-marker').forEach(x=>x.classList.remove('active-marker'));
    const activeMarker=document.querySelector('#product-mount [data-rule-link="'+id+'"]');
    if(activeMarker)activeMarker.classList.add('active-marker');
    if(target){target.classList.add('highlight-target');target.scrollIntoView({behavior:'smooth',block:'nearest'});}
  }

  function delayed(action){
    if(busy)return;
    const started=s,cycle=s.cycle,subject=s.activeFriend;
    busy=true;render();
    setTimeout(()=>{
      if(s!==started||s.cycle!==cycle||s.activeFriend!==subject){busy=false;render();return;}
      busy=false;action();render();
    },350);
  }

  document.addEventListener('click',async event=>{
    const mobileRulesBtn=event.target.closest('#mobile-rules-toggle');
    if(mobileRulesBtn){
      document.body.classList.toggle('mobile-rules-open');
      return;
    }
    if(event.target.closest('#mobile-rules-close')||event.target.closest('#mobile-rules-backdrop')){
      document.body.classList.remove('mobile-rules-open');
      return;
    }
    const toggleBtn=event.target.closest('#toggle-annotations');
    if(toggleBtn){
      showAnnotations=!showAnnotations;
      document.body.classList.toggle('annotations-hidden',!showAnnotations);
      if(!showAnnotations){
        document.querySelectorAll('.highlight-target').forEach(x=>x.classList.remove('highlight-target'));
        document.querySelectorAll('.rule-marker.active-marker').forEach(x=>x.classList.remove('active-marker'));
      }
      toggleBtn.setAttribute('aria-pressed',String(showAnnotations));
      toggleBtn.textContent=showAnnotations?'隐藏标注':'显示标注';
      return;
    }
    const scopeBtn=event.target.closest('[data-rule-scope]');
    if(scopeBtn){ruleScope=scopeBtn.dataset.ruleScope;renderRules();return;}
    const filterBtn=event.target.closest('[data-rule-filter]');
    if(filterBtn){ruleFilter=filterBtn.dataset.ruleFilter;renderRules();return;}
    const stateChip=event.target.closest('[data-page-state]');
    if(stateChip){applyPageState(stateChip.dataset.pageState);return;}
    const ruleLink=event.target.closest('[data-rule-link]');
    if(ruleLink){
      event.preventDefault();
      event.stopPropagation();
      selectRule(ruleLink.dataset.ruleLink);
      if((window.innerWidth||1440)<=960)document.body.classList.add('mobile-rules-open');
      return;
    }
    const ruleCard=event.target.closest('[data-rule-target]');
    if(ruleCard){selectRule(ruleCard.dataset.ruleTarget);return;}
    const mode=event.target.closest('[data-role]');
    if(mode){navigate(mode.dataset.role,mode.dataset.role==='admin'?'activities':Object.keys(titles[mode.dataset.role])[0]);return;}
    const sc=event.target.closest('[data-scene]');
    if(sc){navigate(role,sc.dataset.scene);return;}
    const button=event.target.closest('[data-action]');
    if(!button||button.disabled)return;
    const action=button.dataset.action;

    if(action==='task-row-add'){
      if(adminAccess==='readonly')return;
      const enabledNovice=TH.enabledNoviceTasks(s.operatorId);
      const chosenNovice=new Set(draftTaskRows.filter(r=>r.type==='novice'&&r.taskId).map(r=>r.taskId));
      const nextType=chosenNovice.size<enabledNovice.length?'novice':'product';
      draftTaskRows.push({type:nextType,productId:'',taskId:''});
      configError='';render();return;
    }
    if(action==='task-row-remove'){
      if(adminAccess==='readonly')return;
      const idx=Number(button.dataset.index);
      draftTaskRows.splice(idx,1);
      configError='';render();return;
    }
    if(action==='activity-add'){if(adminAccess==='readonly'){toast('当前角色只有查看权限。',true);return;}createActivity();return;}
    if(action==='activity-cancel'){
      if(creatingActivity&&currentActivityId)operatorActivities[s.operatorId]=activityList().filter(a=>a.id!==currentActivityId);
      creatingActivity=false;editingActivityId=null;
      currentActivityId=activityList()[0]?.id||null;currentActivityIds[s.operatorId]=currentActivityId;
      if(currentActivityId)s=selectedActivity().state;else{s=E.create(s.operatorId);s.config.activityEnabled=false;}
      navigate('admin','activities');return;
    }
    if(action==='activity-edit'){if(adminAccess==='readonly')return;selectActivity(button.dataset.id,'config');return;}
    if(action==='activity-toggle'){
      if(adminAccess==='readonly')return;
      const item=activityList().find(a=>a.id===button.dataset.id);if(!item)return;
      if(!item.state.config.activityEnabled&&activityList().some(a=>a.id!==item.id&&a.state.config.activityEnabled)){
        toast('请先手动关闭当前已开启的活动，再开启此活动。',true);return;
      }
      item.state.config.activityEnabled=!item.state.config.activityEnabled;
      item.name=item.state.config.name;
      if(item.id===currentActivityId)s=item.state;
      persistActivity();render();
      toast(item.state.config.activityEnabled?'活动已开启。':'活动已关闭。');return;
    }
    if(action==='activity-delete'){deleteActivity(button.dataset.id);return;}
    if(['packet','share','home'].includes(action)){navigate('sender',action,action==='home');return;}
    if(['h5Landing','h5Register','h5Tasks','h5Install'].includes(action)){navigate('helper',action);return;}

    switch(action){
      case 'back':navigate(role,role==='helper'?'h5Landing':'home',role==='sender');break;
      case 'open-existing-wallet':toast('将跳转至平台现有「个人钱包」页（本次需求不改造钱包页）。');break;
      case 'open':{const fr=s.friends.find(x=>x.userId===s.account);if(fr)act(E.openOwn(s,fr));else act(E.open(s));break;}
      case 'open-own':{if(role!=='sender'){toast('请安装并登录 App 后打开本人红包。',true);break;}const fr=s.friends.find(x=>x.userId===s.account);const res=E.openOwn(s,fr);if(res.ok){role='sender';scene='packet';modal=false;render();toast(res.message);}else act(res);break;}
      case 'h5-start':if(f()?.registered)navigate('helper','h5Tasks');else navigate('helper','h5Register');break;
      case 'h5-back':navigate('helper',f()?.registered?'h5Tasks':'h5Landing');break;
      case 'h5-send-otp':{h5Form.otp=$('#h5-otp')?.value||'';h5Form.password=$('#h5-password')?.value||'';h5Form.phone=$('#h5-phone')?.value.trim()||'';h5Form.otpSent=true;h5Error='';render();toast('Verification code sent.');break;}
      case 'h5-submit-register':{
        if(f()?.registered){navigate('helper','h5Tasks');break;}
        h5Form.phone=$('#h5-phone')?.value.trim()||'';h5Form.otp=$('#h5-otp')?.value.trim()||'';h5Form.password=$('#h5-password')?.value||'';
        delayed(()=>{
          const existing=h5Form.phone&&s.friends.find(x=>x.registered&&x.phone===h5Form.phone&&x.id!==f()?.id);
          if(existing){h5Error='This mobile number is already registered. Please sign in to your account.';render();return;}
          const result=E.register(s);
          if(result.ok&&h5Form.phone)f().phone=h5Form.phone;
          if(result.ok){h5Error='';scene='h5Tasks';role='helper';delete activeStateId.h5Tasks;render();toast('Signed up! Helped your friend.');}
          else{h5Error=result.message;render();toast(result.message,true);}
        });break;
      }
      case 'install-app':navigate('helper','h5Install');break;
      case 'app-login':{const fr=ensureRegisteredFriendForTasks();const login=E.loginAs(s,fr.userId);if(login.ok){role='sender';scene='popup';activeStateId.popup='first';modal=true;render();toast('Signed in to Kamaai Kendra.');}else act(login);break;}
      case 'close-personal-popup':navigate('sender','home');break;
      case 'my-packet':role='sender';scene='packet';render();break;
      case 'modal-open':{modal=false;if(!s.packet){const fr=s.friends.find(x=>x.userId===s.account);if(fr)E.openOwn(s,fr);else E.open(s,s.account);}scene='packet';render();break;}
      case 'close-modal':navigate('sender','home');break;
      case 'submit-task':delayed(()=>act(E.submit(s,button.dataset.task)));break;
      case 'tg-open':{const fr=f();if(fr)fr.tgState='awaiting_return';render();toast('Channel opened. Return here and tap Verify.');break;}
      case 'tg-verify':act(E.telegramVerify(s,'joined'));break;
      case 'novice-complete':act(E.noviceComplete(s,button.dataset.task));break;
      case 'claim':delayed(()=>act(E.claim(s)));break;
      case 'query':toast('Checking payout status…');break;
      case 'copy-link':try{await navigator.clipboard.writeText(shareUrl());toast('Invite link copied.');}catch{toast('Invite link selected for copy.');}break;
      case 'share-channel':toast('Opening '+button.dataset.channel+' with invite message & link (auto-copies link or falls back to system share if not installed).');break;
      case 'close-share':navigate('sender','packet');break;
      case 'open-helper':ensureFriend();navigate('helper','h5Landing');break;
      case 'new-cycle':act(E.nextCycle(s));navigate('sender','home');break;
      case 'filter':recordFilter=$('#record-search').value;recordType=$('#record-type').value;render();break;
      case 'record-detail':{const e=s.events.find(x=>x.id===button.dataset.id);recordDetail=e?'记录 '+e.id+' / 第 '+e.cycle+' 期 / '+e.message+' / 来源 '+(e.ref||'无')+' / '+date(e.at)+' IST'+(e.amount?' / 实际增加 '+money(e.amount):''):'';render();break;}
      case 'reward-detail':{const p=allPackets().find(x=>x.id===button.dataset.id);recordDetail=p?'原领取单 '+p.payout.id+' / 金额 '+money(p.payout.amount)+' / 钱包状态 '+p.payout.status+' / 流水 '+(p.payout.walletId||'尚未确认，继续核对原单'):'';render();break;}
    }
  });

  document.addEventListener('keydown',event=>{
    const card=event.target.closest('[data-rule-target]');
    if(card&&['Enter',' '].includes(event.key)){event.preventDefault();selectRule(card.dataset.ruleTarget);}
  });

  document.addEventListener('input',event=>{
    if(event.target.id==='h5-phone')h5Form.phone=event.target.value;
    if(event.target.id==='h5-otp')h5Form.otp=event.target.value;
    if(event.target.id==='h5-password')h5Form.password=event.target.value;
  });

  document.addEventListener('change',event=>{
    if(['admin-operator','demo-operator'].includes(event.target.id)){switchOperator(event.target.value);return;}
    if(event.target.id==='admin-access'){adminAccess=event.target.value;activeStateId.activities=adminAccess==='readonly'?'readonly':'normal';render();return;}
    if(event.target.dataset.taskRowType!==undefined){
      const idx=Number(event.target.dataset.taskRowType);
      draftTaskRows[idx]={type:event.target.value,productId:'',taskId:''};
      configError='';render();return;
    }
    if(event.target.dataset.taskRowProduct!==undefined){
      const idx=Number(event.target.dataset.taskRowProduct);
      const prodId=event.target.value?Number(event.target.value):'';
      draftTaskRows[idx]={type:'product',productId:prodId,taskId:'',event:''};
      configError='';render();return;
    }
    if(event.target.dataset.taskRowSelect!==undefined){
      const idx=Number(event.target.dataset.taskRowSelect);
      const val=event.target.value;
      const row=draftTaskRows[idx];
      if(!row)return;
      if(row.type==='novice'){
        const nt=TH.findNoviceTask(val);
        draftTaskRows[idx]=nt?{type:'novice',taskId:nt.key,taskKey:nt.taskKey,label:nt.title}:{type:'novice',taskId:''};
      }else{
        const pt=TH.findProductTask(val);
        draftTaskRows[idx]=pt?{type:'product',productId:pt.productId,taskId:pt.key,event:pt.event,label:pt.product+' · '+pt.name}:{type:'product',productId:row.productId||'',taskId:''};
      }
      configError='';render();return;
    }
  });

  function showConfigError(message){
    configError=message;
    const el=$('#config-error');
    if(el){el.hidden=false;el.textContent=message;el.scrollIntoView({block:'nearest'});}
  }

  document.addEventListener('submit',event=>{
    if(event.target.id!=='config-form')return;
    event.preventDefault();
    if(adminAccess==='readonly'){toast('当前角色只有查看权限。',true);return;}
    const data=new FormData(event.target),c=E.clone(s.config),cash=['initial','target','registration','taskAmount'];
    c.activityEnabled=s.config.activityEnabled;
    for(const key of ['name','start','end',...cash,'taskCap','helpHours','claimHours','popupMinutes']){
      const v=data.get(key);
      if(v===null||String(v).trim()===''){showConfigError('请填写全部必填配置项。');return;}
      if(key==='name')c[key]=String(v).trim();
      else if(['start','end'].includes(key))c[key]=Date.parse(v+':00+05:30');
      else if(cash.includes(key)){
        if(!/^\d+(\.\d{1,2})?$/.test(v)){showConfigError('金额仅支持非负数，最多两位小数。');return;}
        c[key]=Math.round(Number(v)*100);
      }else c[key]=Number(v);
    }
    c.taskItems=E.clone(draftTaskRows);
    const enabledNoviceIds=new Set(TH.enabledNoviceTasks(s.operatorId).map(x=>x.key));
    const enabledProductIds=new Set(TH.enabledProductTasks().map(x=>x.key));
    configError=E.validate(c,{enabledNoviceIds,enabledProductIds});
    if(configError){showConfigError(configError);return;}
    E.normalizeConfigTasks(c);
    s.config=c;
    const item=selectedActivity();
    if(item){item.name=c.name;item.state=s;}
    else{
      const created={id:editingActivityId||nextActivityId(),name:c.name,state:s};
      operatorActivities[s.operatorId].push(created);
      currentActivityId=created.id;currentActivityIds[s.operatorId]=created.id;editingActivityId=created.id;
    }
    configError='';creatingActivity=false;editingActivityId=null;scene='activities';
    persistActivity();render();toast('活动配置已保存。');
  });

  $('#reset').addEventListener('click',()=>{
    openConfirmModal({
      title:'重置演示数据',
      message:'确定重置全部演示数据？已开红包、好友与回传记录将清空。',
      confirmText:'确认重置',
      cancelText:'取消',
      danger:true,
      onConfirm:()=>{
        s=E.create(s.operatorId);persistActivity();syncDraftRowsFromConfig();
        emptyPreview={activities:false,records:false,rewards:false,stats:false};
        activeStateId={};role='sender';scene='home';modal=E.firstHome(s);if(modal)scene='popup';
        busy=false;configError='';recordFilter='';recordType='all';recordDetail='';selectedRule='R-001';
        render();toast('演示已重置。');
      }
    });
  });

  if(scene==='home'){modal=E.firstHome(s);if(modal)scene='popup';}
  function initResizer(){
    const handle=$('#rules-resizer');
    if(!handle)return;
    const WIDTH_KEY='kama-rules-panel-width';
    const DEFAULT_W=410;
    const clamp=(w)=>Math.round(Math.max(300,Math.min(Math.min(760,Math.floor((window.innerWidth||1440)*0.58)),w)));
    const applyWidth=(w,save=false)=>{
      const finalW=clamp(w);
      document.documentElement.style.setProperty('--rules-width',finalW+'px');
      if(save){try{localStorage.setItem(WIDTH_KEY,String(finalW));}catch{}}
    };
    try{
      const saved=Number(localStorage.getItem(WIDTH_KEY));
      if(saved>=300)applyWidth(saved,false);
    }catch{}
    let dragging=false;
    const onMove=(e)=>{
      if(!dragging)return;
      const clientX=e.touches?e.touches[0].clientX:e.clientX;
      applyWidth(window.innerWidth-clientX,false);
    };
    const onUp=()=>{
      if(!dragging)return;
      dragging=false;
      handle.classList.remove('dragging');
      document.body.classList.remove('is-resizing');
      const cur=parseInt(getComputedStyle(document.documentElement).getPropertyValue('--rules-width'),10)||DEFAULT_W;
      applyWidth(cur,true);
    };
    handle.addEventListener('mousedown',e=>{
      e.preventDefault();
      dragging=true;
      handle.classList.add('dragging');
      document.body.classList.add('is-resizing');
    });
    window.addEventListener('mousemove',onMove);
    window.addEventListener('mouseup',onUp);
    handle.addEventListener('dblclick',()=>applyWidth(DEFAULT_W,true));
    handle.addEventListener('keydown',e=>{
      const cur=parseInt(getComputedStyle(document.documentElement).getPropertyValue('--rules-width'),10)||DEFAULT_W;
      if(e.key==='ArrowLeft'){e.preventDefault();applyWidth(cur+24,true);}
      else if(e.key==='ArrowRight'){e.preventDefault();applyWidth(cur-24,true);}
    });
  }

  initResizer();
  render();
})();
