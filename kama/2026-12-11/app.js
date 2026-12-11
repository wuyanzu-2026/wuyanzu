(function(){
  'use strict';

  const E=window.RegTierEngine;
  const R=window.TIER_RULES;
  const TH=window.KAMA_TASK_HELPER;
  const $=q=>document.querySelector(q);
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const HOUR=3600000;
  const at=v=>Date.parse(v);
  const localDate=v=>new Date(v+5.5*HOUR).toISOString().slice(0,16);
  const fmtDate=v=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(v));

  const OPERATORS=[
    {id:'OP-A',name:'运营商 A（印度主站）'},
    {id:'OP-B',name:'运营商 B（独立渠道）'}
  ];

  const SCENES=[
    {id:'activities',no:'01',label:'活动列表'},
    {id:'config',no:'02',label:'活动配置（新增 / 编辑）'}
  ];

  const PAGE_STATES={
    activities:[
      {id:'normal',label:'正常列表（含阶梯摘要）'},
      {id:'readonly',label:'只读查看态'},
      {id:'empty',label:'空列表态'}
    ],
    config:[
      {id:'edit',label:'编辑活动（完整表单 + 默认 4 档）'},
      {id:'new',label:'新增活动（预置 4 档）'},
      {id:'customized',label:'自定义阶梯修改示例'},
      {id:'validation_error',label:'阶梯校验拦截态'},
      {id:'readonly',label:'只读查看态'}
    ]
  };

  function defaultTasksFor(opId){
    if(opId==='OP-B'){
      return [
        {type:'novice',taskId:'NOVICE:102',taskKey:'join_tg_channel',label:'Join Operator B Telegram Channel'},
        {type:'product',taskId:'P12:task_success',productId:12,event:'task_success',label:'UMoney · 做任务成功'}
      ];
    }
    return [
      {type:'novice',taskId:'NOVICE:2',taskKey:'join_tg_channel',label:'Join Our Telegram Channel'},
      {type:'product',taskId:'P12:task_success',productId:12,event:'task_success',label:'UMoney · 做任务成功'},
      {type:'product',taskId:'P30:task_success',productId:30,event:'task_success',label:'RupeeMint12 · 做任务成功'}
    ];
  }

  function createInitialActivities(){
    return {
      'OP-A':[
        {
          id:'OP-A-ACT-001',
          name:'现金超级送 · 第一期',
          enabled:true,
          hasRecords:true,
          start:at('2026-12-09T00:00:00+05:30'),
          end:at('2026-12-16T23:59:00+05:30'),
          launch:at('2026-12-09T00:00:00+05:30'),
          initial:3888,
          target:5000,
          tiers:E.clone(E.DEFAULT_TIERS),
          taskAmount:200,
          taskCap:3,
          popupMinutes:60,
          helpHours:24,
          claimHours:72,
          taskItems:defaultTasksFor('OP-A')
        }
      ],
      'OP-B':[
        {
          id:'OP-B-ACT-001',
          name:'现金超级送 · 渠道专享期',
          enabled:true,
          hasRecords:false,
          start:at('2026-12-09T00:00:00+05:30'),
          end:at('2026-12-20T23:59:00+05:30'),
          launch:at('2026-12-09T00:00:00+05:30'),
          initial:3500,
          target:6000,
          tiers:E.clone(E.DEFAULT_TIERS),
          taskAmount:200,
          taskCap:3,
          popupMinutes:60,
          helpHours:24,
          claimHours:72,
          taskItems:defaultTasksFor('OP-B')
        }
      ]
    };
  }

  let scene='activities';
  let operatorId='OP-A';
  let adminAccess='operator';
  let activeState={activities:'normal',config:'edit'};
  let selectedRule='R-001';
  let ruleScope='current';
  let ruleFilter='all';
  let showAnnotations=true;
  let configError='';
  let creatingNew=false;
  let emptyListPreview=false;
  let toastTimer=null;

  let activitiesByOp=createInitialActivities();
  let editingActivityId=activitiesByOp['OP-A'][0].id;
  let draftForm=null;
  let draftTiers=[];
  let draftTaskRows=[];

  function toDraftTiers(tiers){
    return (tiers||E.DEFAULT_TIERS).map(t=>({
      minCount:String(t.minCount),
      maxCount:t.maxCount===null||t.maxCount===undefined?'':String(t.maxCount),
      minAmount:(Number(t.minAmount||0)/100).toFixed(1),
      maxAmount:(Number(t.maxAmount||0)/100).toFixed(1)
    }));
  }

  function currentList(){return activitiesByOp[operatorId]||[];}
  function currentActivity(){return currentList().find(a=>a.id===editingActivityId)||currentList()[0]||null;}

  function syncDraftFromActivity(act){
    const src=act||currentActivity();
    const base=src||{
      name:'现金超级送 · 新活动',
      start:at('2026-12-12T00:00:00+05:30'),
      end:at('2026-12-19T23:59:00+05:30'),
      launch:at('2026-12-09T00:00:00+05:30'),
      initial:3888,
      target:5000,
      tiers:E.clone(E.DEFAULT_TIERS),
      taskAmount:200,
      taskCap:3,
      popupMinutes:60,
      helpHours:24,
      claimHours:72,
      taskItems:[{type:'novice',taskId:''}]
    };
    draftForm={
      name:base.name,
      start:localDate(base.start),
      end:localDate(base.end),
      launch:base.launch||at('2026-12-09T00:00:00+05:30'),
      initial:(base.initial/100).toFixed(2),
      target:(base.target/100).toFixed(2),
      taskAmount:(base.taskAmount/100).toFixed(2),
      taskCap:String(base.taskCap),
      popupMinutes:String(base.popupMinutes),
      helpHours:String(base.helpHours),
      claimHours:String(base.claimHours)
    };
    draftTiers=toDraftTiers(base.tiers);
    draftTaskRows=(base.taskItems||[]).map(item=>{
      const copy=E.clone(item);
      if(copy.type==='product'&&!copy.productId&&copy.taskId){
        const pt=TH.findProductTask(copy.taskId);
        if(pt){copy.productId=pt.productId;copy.event=pt.event;}
      }
      return copy;
    });
    configError='';
  }
  syncDraftFromActivity(activitiesByOp['OP-A'][0]);

  function toast(msg,isError=false){
    const el=$('#toast');
    if(!el)return;
    el.textContent=msg;
    el.className='toast show'+(isError?' error':'');
    clearTimeout(toastTimer);
    toastTimer=setTimeout(()=>el.classList.remove('show'),3200);
  }

  function currentSceneRuleSeqMap(){
    const map={};
    R.filter(r=>r.scene===scene).forEach((r,i)=>{map[r.id]=i+1;});
    return map;
  }

  function mark(id){
    const r=R.find(x=>x.id===id);
    const num=currentSceneRuleSeqMap()[id]||id.replace(/^R-0*/,'');
    const tip=r?(id+' · '+r.title):id;
    return '<button type="button" class="rule-marker" data-rule-link="'+id+'" title="'+esc(tip)+'" aria-label="查看规则 '+esc(tip)+'">'+num+'</button>';
  }

  function applyPageState(targetScene,stateId){
    scene=targetScene;
    activeState[targetScene]=stateId;
    if(targetScene==='activities'){
      emptyListPreview=stateId==='empty';
      adminAccess=stateId==='readonly'?'readonly':'operator';
    }else if(targetScene==='config'){
      configError='';
      if(stateId==='edit'){
        adminAccess='operator';creatingNew=false;
        syncDraftFromActivity(currentActivity());
      }else if(stateId==='new'){
        adminAccess='operator';creatingNew=true;
        syncDraftFromActivity(null);
      }else if(stateId==='customized'){
        adminAccess='operator';creatingNew=false;
        syncDraftFromActivity(currentActivity());
        draftTiers=[
          {minCount:'0',maxCount:'3',minAmount:'5.0',maxAmount:'6.0'},
          {minCount:'4',maxCount:'10',minAmount:'2.0',maxAmount:'3.0'},
          {minCount:'11',maxCount:'30',minAmount:'0.5',maxAmount:'1.2'},
          {minCount:'31',maxCount:'',minAmount:'0.2',maxAmount:'0.2'}
        ];
      }else if(stateId==='validation_error'){
        adminAccess='operator';creatingNew=false;
        syncDraftFromActivity(currentActivity());
        draftTiers[1].minAmount='4.0';
        draftTiers[1].maxAmount='2.5';
        configError='第 2 档最小助力金额不能大于最大助力金额。';
      }else if(stateId==='readonly'){
        adminAccess='readonly';creatingNew=false;
        syncDraftFromActivity(currentActivity());
      }
    }
    const firstRule=R.find(r=>r.scene===scene);
    if(firstRule&&!R.some(r=>r.id===selectedRule&&r.scene===scene))selectedRule=firstRule.id;
    render();
  }

  function formatTiersCompact(tiers){
    return tiers.map(t=>{
      const isFixed=t.minAmount===t.maxAmount;
      const amt=isFixed?('固定 '+E.money1(t.minAmount)):(E.money1(t.minAmount)+'–'+E.money1(t.maxAmount)+' 随机');
      return E.tierLabel(t)+'：'+amt;
    }).join(' / ');
  }

  function renderActivitiesPage(){
    const readonly=adminAccess==='readonly';
    const opName=OPERATORS.find(o=>o.id===operatorId)?.name||operatorId;
    const list=emptyListPreview?[]:currentList();

    const rowsHtml=list.map(item=>{
      const sum=E.summarizeTiers(item.tiers);
      const noviceCnt=(item.taskItems||[]).filter(x=>x.type==='novice').length;
      const prodCnt=(item.taskItems||[]).filter(x=>x.type==='product').length;
      return '<tr>'+
        '<td><strong>'+esc(item.name)+'</strong><br><small class="muted-cell">'+esc(item.id)+' · '+esc(operatorId)+'</small></td>'+
        '<td><span class="pill '+(item.enabled?'random':'warn')+'">'+(item.enabled?'已开启':'已关闭')+'</span>'+
          '<button type="button" role="switch" class="activity-switch '+(item.enabled?'on':'off')+'" data-action="toggle-activity" data-id="'+esc(item.id)+'" aria-checked="'+String(!!item.enabled)+'" aria-label="'+(item.enabled?'关闭':'开启')+'活动" '+(readonly?'disabled':'')+'><span></span></button></td>'+
        '<td>'+fmtDate(item.start)+'<br>至 '+fmtDate(item.end)+'</td>'+
        '<td>开包 '+E.money2(item.initial)+' · 目标 '+E.money2(item.target)+'<br><strong>注册阶梯 '+sum.count+' 档（'+E.money1(sum.minAmount)+'–'+E.money1(sum.maxAmount)+'）</strong><br><small class="muted-cell">'+esc(formatTiersCompact(item.tiers))+'</small><br>任务助力 '+E.money2(item.taskAmount)+'</td>'+
        '<td>上限 '+item.taskCap+' 次/期<br>'+noviceCnt+' 项新手任务 · '+prodCnt+' 项三方任务</td>'+
        '<td><div class="activity-actions">'+
          '<button type="button" class="inline-btn" data-action="edit-activity" data-id="'+esc(item.id)+'" '+(readonly?'disabled':'')+'>编辑</button>'+
          '<button type="button" class="inline-btn danger" data-action="delete-activity" data-id="'+esc(item.id)+'" '+(readonly||item.hasRecords?'disabled':'')+' title="'+(item.hasRecords?'已有业务记录，禁止删除':'删除活动')+'">删除</button>'+
          (item.hasRecords?'<small class="delete-hint">有记录禁删</small>':'')+
        '</div></td>'+
      '</tr>';
    }).join('');

    return '<div class="admin-shell">'+
      '<div class="admin-top"><strong>运营商后台 / 现金超级送 / 活动列表</strong><span>'+esc(opName)+' · '+(readonly?'只读权限':'可编辑权限')+'</span></div>'+
      '<div class="admin-content">'+
        '<div class="admin-title"><div><h2>现金超级送 · 活动列表</h2><p>奖励配置列同步展示本次改造后的「注册助力阶梯」档位数与金额区间；同运营商同一时间仅允许开启 1 个活动。</p></div><button type="button" class="btn-primary" data-action="add-activity" '+(readonly?'disabled':'')+'>＋ 新增活动</button></div>'+
        '<section class="admin-card" data-rule="R-001">'+
          '<div class="card-head"><h3>活动管理 <span class="tag modified">本次修改摘要列</span>'+mark('R-001')+'</h3><span class="pill">共 '+list.length+' 个活动</span></div>'+
          '<div class="table-scroll"><table class="data-table"><thead><tr><th>活动名称 / ID</th><th>状态</th><th>活动时间（IST）</th><th>奖励配置（含注册助力阶梯）</th><th>任务配置</th><th>操作</th></tr></thead><tbody>'+rowsHtml+'</tbody></table></div>'+
          (!list.length?'<div class="table-empty">当前运营商暂无活动，请点击右上角「＋ 新增活动」。</div>':'')+
        '</section>'+
      '</div>'+
    '</div>';
  }

  function formField(label,name,value,type='text',wide=false){
    const stepAttr=type==='number'?(' min="0" step="'+(['initial','target','taskAmount'].includes(name)?'0.01':'1')+'"'):'';
    return '<label class="cfg-field'+(wide?' wide':'')+'"><span>'+label+'</span><input name="'+name+'" data-form-field="'+name+'" type="'+type+'" value="'+esc(value)+'"'+stepAttr+' required></label>';
  }

  function renderTaskRowEditor(readonly){
    const enabledNovice=TH.enabledNoviceTasks(operatorId);
    const enabledProduct=TH.enabledProductTasks();
    const products=[...new Map(enabledProduct.map(p=>[p.productId,{productId:p.productId,product:p.product}])).values()];
    const chosenNovice=new Set(draftTaskRows.filter(r=>r.type==='novice'&&r.taskId).map(r=>r.taskId));
    const chosenProduct=new Set(draftTaskRows.filter(r=>r.type==='product'&&r.taskId).map(r=>r.taskId));

    const rowsHtml=draftTaskRows.length?draftTaskRows.map((row,idx)=>{
      const isNovice=row.type==='novice';
      let selectHtml='';
      if(isNovice){
        const opts='<option value="">请选择已开启的新手任务</option>'+enabledNovice.map(nt=>{
          const dup=chosenNovice.has(nt.key)&&row.taskId!==nt.key;
          return '<option value="'+esc(nt.key)+'" '+(row.taskId===nt.key?'selected':'')+' '+(dup?'disabled':'')+'>ID '+nt.id+' · '+esc(nt.taskKey)+' · '+esc(nt.title)+(dup?'（已添加）':'')+'</option>';
        }).join('');
        selectHtml='<select class="task-row-select" data-task-row-select="'+idx+'" aria-label="选择新手任务" '+(readonly?'disabled':'')+'>'+opts+'</select>';
      }else{
        const prodId=row.productId?String(row.productId):'';
        const prodSel='<select class="task-row-product" data-task-row-product="'+idx+'" aria-label="选择三方产品" '+(readonly?'disabled':'')+'><option value="">请选择三方产品</option>'+products.map(p=>'<option value="'+p.productId+'" '+(prodId===String(p.productId)?'selected':'')+'>'+esc(p.product)+' (ID '+p.productId+')</option>').join('')+'</select>';
        const evts=prodId?enabledProduct.filter(pt=>String(pt.productId)===prodId):[];
        const evtOpts='<option value="">'+(prodId?'请选择已开启的产品事件':'请先选择三方产品')+'</option>'+evts.map(pt=>{
          const dup=chosenProduct.has(pt.key)&&row.taskId!==pt.key;
          return '<option value="'+esc(pt.key)+'" '+(row.taskId===pt.key?'selected':'')+' '+(dup?'disabled':'')+'>'+esc(pt.name)+' ['+esc(pt.event)+']'+(dup?'（已添加）':'')+'</option>';
        }).join('');
        const evtSel='<select class="task-row-select" data-task-row-select="'+idx+'" aria-label="选择产品事件" '+(readonly||!prodId?'disabled':'')+'>'+evtOpts+'</select>';
        selectHtml=prodSel+evtSel;
      }

      let metaHtml='';
      if(isNovice&&row.taskId){
        const nt=TH.findNoviceTask(row.taskId);
        if(nt)metaHtml='<div class="task-row-meta"><span>来源：平台新手任务（'+esc(nt.operator)+'）</span><span>状态：<strong>正常</strong></span><span>原奖励 '+esc(nt.rewardAmount)+'</span></div>';
      }else if(!isNovice&&row.taskId){
        const pt=TH.findProductTask(row.taskId);
        if(pt)metaHtml='<div class="task-row-meta"><span>来源：推广产品奖励说明</span><span>产品 <strong>'+esc(pt.product)+'</strong></span><span>事件 <code>'+esc(pt.event)+'</code></span><span>原奖励 '+esc(pt.value)+'</span></div>';
      }

      return '<div class="task-row-item"><div class="task-row-controls'+(isNovice?'':' has-product')+'"><span class="tier-idx">#'+(idx+1)+'</span><select class="task-row-type" data-task-row-type="'+idx+'" aria-label="任务类型" '+(readonly?'disabled':'')+'><option value="novice" '+(isNovice?'selected':'')+'>新手任务</option><option value="product" '+(!isNovice?'selected':'')+'>三方产品任务</option></select>'+selectHtml+'<button type="button" class="tier-remove-btn" data-action="task-row-remove" data-index="'+idx+'" '+(readonly?'disabled':'')+'>删除</button></div>'+metaHtml+'</div>';
    }).join(''):'<div class="table-empty">暂未添加指定推广任务，请至少添加 1 条。</div>';

    return '<section class="wide task-rows-section" aria-label="指定推广任务配置">'+
      '<div class="card-head"><h3>指定推广任务（动态增行） <span class="pill">沿用现有</span></h3><span class="pill">已配置 '+draftTaskRows.filter(r=>r.taskId).length+' 项</span></div>'+
      '<p class="sub-copy">原有功能保持不变：选择新手任务（状态=正常）或三方产品二级联动事件，同一任务/事件不可重复添加；共用外层“每次任务助力”与“每好友上限”。</p>'+
      '<div class="reg-tiers-list">'+rowsHtml+'</div>'+
      '<div class="tier-footer"><button type="button" class="btn-outline" data-action="task-row-add" '+(readonly?'disabled':'')+'>＋ 添加任务</button><span class="save-hint">至少保留 1 条有效指定推广任务。</span></div>'+
    '</section>';
  }

  function renderConfigPage(){
    const readonly=adminAccess==='readonly';
    const opName=OPERATORS.find(o=>o.id===operatorId)?.name||operatorId;
    const act=currentActivity();

    const rowsHtml=draftTiers.map((row,idx)=>{
      const isLast=idx===draftTiers.length-1;
      const isOnly=draftTiers.length===1;
      const a=Number(row.minAmount),b=Number(row.maxAmount);
      const isFixed=row.minAmount!==''&&row.maxAmount!==''&&Number.isFinite(a)&&Number.isFinite(b)&&a===b;
      const prevMax=idx>0?draftTiers[idx-1].maxCount:'0';

      const rangeCell=isLast
        ?(idx===0
          ?'<div class="reg-tier-range"><span class="reg-tier-static">0 人及以上（不限）</span></div>'
          :'<div class="reg-tier-range"><span class="reg-tier-prefix">大于</span><input type="number" class="reg-tier-input" data-tier-index="'+idx+'" data-tier-field="gtThreshold" value="'+esc(prevMax)+'" readonly tabindex="-1" aria-label="第'+(idx+1)+'档大于人数阈值"><span class="reg-tier-suffix">人（兜底档）</span></div>')
        :'<div class="reg-tier-range"><input type="number" class="reg-tier-input" data-tier-index="'+idx+'" data-tier-field="minCount" value="'+esc(row.minCount)+'" min="0" step="1" aria-label="第'+(idx+1)+'档起始人数" '+(readonly?'disabled':'')+'><span class="reg-tier-sep">至</span><input type="number" class="reg-tier-input" data-tier-index="'+idx+'" data-tier-field="maxCount" value="'+esc(row.maxCount)+'" min="1" step="1" aria-label="第'+(idx+1)+'档截止人数" '+(readonly?'disabled':'')+'><span class="reg-tier-suffix">人</span></div>';

      const amountCell='<div class="reg-tier-amount"><span class="reg-tier-prefix">₹</span><input type="number" class="reg-tier-input" data-tier-index="'+idx+'" data-tier-field="minAmount" value="'+esc(row.minAmount)+'" min="0.1" step="0.1" aria-label="第'+(idx+1)+'档最小金额" '+(readonly?'disabled':'')+'><span class="reg-tier-sep">至</span><span class="reg-tier-prefix">₹</span><input type="number" class="reg-tier-input" data-tier-index="'+idx+'" data-tier-field="maxAmount" value="'+esc(row.maxAmount)+'" min="0.1" step="0.1" aria-label="第'+(idx+1)+'档最大金额" '+(readonly?'disabled':'')+'><span class="pill '+(isFixed?'fixed':'random')+'" data-tier-mode="'+idx+'">'+(isFixed?'固定':'随机')+'</span></div>';

      return '<div class="reg-tier-row" data-reg-tier-index="'+idx+'"><span class="tier-idx">#'+(idx+1)+'</span>'+rangeCell+amountCell+'<button type="button" class="tier-remove-btn" data-action="tier-remove" data-index="'+idx+'" '+(readonly||isLast||isOnly?'disabled':'')+' title="'+(isLast?'最后一档为兜底档，不可删除':'删除此档位')+'">删除</button></div>';
    }).join('');

    return '<div class="admin-shell">'+
      '<div class="admin-top"><strong>运营商后台 / 现金超级送 / 活动配置</strong><span>'+esc(opName)+' · '+(creatingNew?'新增活动':esc(act?.id||'—'))+'</span></div>'+
      '<div class="admin-content">'+
        '<div class="admin-title"><div><h2>'+(creatingNew?'新增活动':'编辑活动配置')+'</h2><p>完整展示活动配置全部字段：其中<strong>「注册助力阶梯配置」</strong>为本次新增改造项，替换原单一固定「注册助力金额」输入框；其余字段均保留原规则。</p></div><button type="button" class="btn-secondary" data-action="back-list">← 返回活动列表</button></div>'+
        '<form id="tier-config-form" novalidate>'+
          '<section class="admin-card">'+
            '<div class="card-head"><h3>完整活动配置表单</h3><span class="pill fixed">高亮区为本次改动</span></div>'+
            '<div id="config-error" class="config-error" role="alert"'+(configError?'':' hidden')+'>'+esc(configError)+'</div>'+
            '<fieldset style="border:0;padding:0;margin:0" '+(readonly?'disabled':'')+'>'+
              '<div class="admin-config-grid">'+
                formField('活动名称','name',draftForm.name,'text',true)+
                formField('开始时间（IST）','start',draftForm.start,'datetime-local')+
                formField('结束时间（IST）','end',draftForm.end,'datetime-local')+
                formField('开包初始金额（₹）','initial',draftForm.initial,'number')+
                formField('领取目标金额（₹）','target',draftForm.target,'number')+

                '<section class="wide reg-tiers-section reg-tiers-highlight" data-rule="R-002" aria-label="注册助力阶梯配置">'+
                  '<div class="card-head"><h3>注册助力阶梯配置（人数范围 + 金额范围） <span class="tag">本次改造 · 替换原单一注册助力金额</span>'+mark('R-002')+'</h3><span class="pill">共 '+draftTiers.length+' 档</span></div>'+
                  '<p class="sub-copy">注册助力金额随用户本期红包邀请的注册助力人数递增而递减；人数与金额均支持修改，最小 = 最大时自动作为固定金额发放（默认大于 40 人固定 ₹0.1）。</p>'+
                  '<div class="reg-tier-header"><span>档位</span><span>注册助力人数范围（本期累计）</span><span>单次助力金额范围（₹，1 位小数）</span><span>操作</span></div>'+
                  '<div class="reg-tiers-list" id="reg-tiers-list">'+rowsHtml+'</div>'+
                  '<div class="tier-footer" data-rule="R-003">'+
                    '<button type="button" class="btn-outline" data-action="tier-add" '+(readonly?'disabled':'')+'>＋ 新增阶梯档位</button>'+
                    '<span class="save-hint">校验：首档从 0 起、区间连续无重叠、末档无上限、金额 &gt; 0 且最多 1 位小数 '+mark('R-003')+'</span>'+
                  '</div>'+
                  '<div class="meta-strip" style="margin-top:6px;margin-bottom:0">'+
                    '<div class="meta-item" data-rule="R-004"><span>服务端统计与随机精度 '+mark('R-004')+'</span><strong>本期红包累计 · 1 位小数 · 新一期重置</strong></div>'+
                    '<div class="meta-item" data-rule="R-005"><span>服务端算额返回前端 '+mark('R-005')+'</span><strong>服务端算额返回 · 剩余差额封顶</strong></div>'+
                    '<div class="meta-item" data-rule="R-006"><span>规则快照与权限 '+mark('R-006')+'</span><strong>仅对新开红包生效 · 只读禁编辑</strong></div>'+
                    '<div class="meta-item"><span>兜底固定金额</span><strong>min = max 即固定（默认 &gt;40 人 ₹0.1）</strong></div>'+
                  '</div>'+
                '</section>'+

                formField('每次任务助力（₹）','taskAmount',draftForm.taskAmount,'number')+
                formField('每位好友任务助力上限（次/期）','taskCap',draftForm.taskCap,'number')+
                formField('弹窗间隔（分钟）','popupMinutes',draftForm.popupMinutes,'number')+
                formField('助力期（小时）','helpHours',draftForm.helpHours,'number')+
                formField('助力结束后领取时长（小时）','claimHours',draftForm.claimHours,'number')+
                renderTaskRowEditor(readonly)+
              '</div>'+
            '</fieldset>'+
            '<div class="save-row">'+
              '<span class="save-hint">'+(act?.hasRecords&&!creatingNew?'该活动已有参与记录：保存后仅对新开红包生效，已开红包沿用开包时规则快照。':'新开红包将按当前保存规则登记。')+'</span>'+
              '<div class="sim-actions">'+
                '<button type="button" class="btn-secondary" data-action="restore-default" '+(readonly?'disabled':'')+'>恢复默认 4 档阶梯</button>'+
                '<button type="submit" class="btn-primary" '+(readonly?'disabled':'')+'>保存活动配置</button>'+
              '</div>'+
            '</div>'+
          '</section>'+
        '</form>'+
        '<div class="notice-bar">功能上线资格分界：'+fmtDate(draftForm.launch)+' IST（沿用现有配置）。业务时区统一使用 Asia/Kolkata。</div>'+
      '</div>'+
    '</div>';
  }

  function renderRuleCard(r,seqNum){
    const cls=r.change==='修改'?'modified':'';
    const logicHtml='<ul class="rule-logic-list">'+r.logic.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>';
    const gwtHtml='<div class="rule-gwt"><div><strong>前提</strong>'+esc(r.gwt.given)+'</div><div><strong>操作</strong>'+esc(r.gwt.when)+'</div><div><strong>结果</strong>'+esc(r.gwt.then)+'</div></div>';
    return '<article class="rule-card'+(selectedRule===r.id?' selected':'')+'" id="rule-'+r.id+'" data-rule-target="'+r.id+'" tabindex="0">'+
      '<div class="rule-card-head"><div class="rule-card-left"><span class="rule-seq">'+seqNum+'</span><span class="rule-id">'+r.id+'</span></div><span class="tag '+cls+'">'+esc(r.change)+'</span></div>'+
      '<h3>'+esc(r.title)+'</h3>'+
      '<div class="rule-block"><span class="rule-k">触发条件</span>'+esc(r.trigger)+'</div>'+
      '<div class="rule-block"><span class="rule-k">核心逻辑</span>'+logicHtml+'</div>'+
      '<div class="rule-block rule-exception"><span class="rule-k">异常反馈</span>'+esc(r.exception)+'</div>'+
      '<div class="rule-block"><span class="rule-k">验收场景</span>'+gwtHtml+'</div>'+
    '</article>';
  }

  function renderRulesPanel(){
    const seqMap=currentSceneRuleSeqMap();
    const currentRules=R.filter(r=>r.scene===scene);
    const otherRules=R.filter(r=>r.scene!==scene);
    const matchFilter=r=>ruleFilter==='all'||r.change===ruleFilter;
    const curFiltered=currentRules.filter(matchFilter);
    const otherFiltered=otherRules.filter(matchFilter);
    $('#rules-count').textContent=String(R.length);
    $('#current-rules-count').textContent=String(currentRules.length);
    $('#all-rules-count').textContent=String(R.length);
    $('#mobile-rules-badge').textContent=String(currentRules.length);
    if(ruleScope==='all'){
      const allFiltered=R.filter(matchFilter);
      $('#rules-list').innerHTML=allFiltered.length
        ?allFiltered.map(r=>renderRuleCard(r,seqMap[r.id]||r.id.replace(/^R-0*/,''))).join('')
        :'<div class="table-empty">当前筛选条件下暂无规则。</div>';
      return;
    }
    const curHtml=curFiltered.length
      ?curFiltered.map(r=>renderRuleCard(r,seqMap[r.id]||r.id.replace(/^R-0*/,''))).join('')
      :'<div class="table-empty">本页当前筛选条件下暂无规则。</div>';
    const otherHtml=otherFiltered.length
      ?'<details class="other-rules-group"><summary>其他页面规则（'+otherFiltered.length+' 条，点击展开或定位）</summary><div class="other-rules-body">'+otherFiltered.map(r=>renderRuleCard(r,r.id.replace(/^R-0*/,''))).join('')+'</div></details>'
      :'';
    $('#rules-list').innerHTML=curHtml+otherHtml;
  }

  function highlightRuleTarget(id){
    document.querySelectorAll('.highlight-target').forEach(el=>el.classList.remove('highlight-target'));
    const target=document.querySelector('[data-rule="'+id+'"]');
    if(target){
      target.classList.add('highlight-target');
      target.scrollIntoView({behavior:'smooth',block:'nearest'});
    }
  }

  function selectRule(id){
    const r=R.find(x=>x.id===id);
    if(!r)return;
    selectedRule=id;
    if(r.scene!==scene){
      scene=r.scene;
      render();
    }else{
      renderRulesPanel();
    }
    const card=$('#rule-'+id);
    if(card)card.scrollIntoView({behavior:'smooth',block:'nearest'});
    highlightRuleTarget(id);
  }

  function openConfirmModal({title,message,confirmText='确定',cancelText='取消',danger=false,onConfirm}){
    $('#kama-confirm-overlay')?.remove();
    const overlay=document.createElement('div');
    overlay.id='kama-confirm-overlay';
    overlay.className='kama-modal-overlay';
    overlay.innerHTML='<div class="kama-modal-card" role="dialog" aria-modal="true" aria-labelledby="kama-confirm-title"><h3 id="kama-confirm-title">'+esc(title)+'</h3><p>'+esc(message)+'</p><div class="kama-modal-actions"><button type="button" class="kama-modal-cancel" data-confirm-cancel>'+esc(cancelText)+'</button><button type="button" class="kama-modal-ok'+(danger?' danger':'')+'" data-confirm-ok>'+esc(confirmText)+'</button></div></div>';
    const close=()=>{overlay.remove();document.removeEventListener('keydown',onKey);};
    const onKey=e=>{if(e.key==='Escape')close();};
    overlay.addEventListener('click',e=>{
      if(e.target===overlay||e.target.closest('[data-confirm-cancel]')){close();return;}
      if(e.target.closest('[data-confirm-ok]')){close();if(onConfirm)onConfirm();}
    });
    document.addEventListener('keydown',onKey);
    document.body.appendChild(overlay);
  }

  function render(){
    document.querySelectorAll('[data-scene-tab]').forEach(btn=>{
      btn.setAttribute('aria-selected',String(btn.dataset.sceneTab===scene));
    });
    $('#scene-title').textContent=SCENES.find(x=>x.id===scene)?.label||'';

    const states=PAGE_STATES[scene]||[];
    $('#state-bar').innerHTML='<span class="state-bar-label">页面状态</span><div class="state-chips">'+states.map(st=>'<button type="button" class="state-chip'+(activeState[scene]===st.id?' active':'')+'" data-page-state="'+st.id+'">'+esc(st.label)+'</button>').join('')+'</div>';

    $('#scene-nav').innerHTML='<h3>本次修改页面</h3>'+SCENES.map(sc=>'<button type="button" class="'+(scene===sc.id?'active':'')+'" data-scene-nav="'+sc.id+'"><span class="scene-no">'+sc.no+'</span><span>'+esc(sc.label)+'</span></button>').join('');

    $('#product-mount').innerHTML=scene==='activities'?renderActivitiesPage():renderConfigPage();

    $('#demo-controls').innerHTML='<label>当前运营商 <select id="ctx-operator">'+OPERATORS.map(o=>'<option value="'+o.id+'" '+(o.id===operatorId?'selected':'')+'>'+esc(o.name)+'</option>').join('')+'</select></label>'+
      '<label>后台权限 <select id="ctx-access"><option value="operator" '+(adminAccess==='operator'?'selected':'')+'>可编辑运营</option><option value="readonly" '+(adminAccess==='readonly'?'selected':'')+'>只读查看</option></select></label>';

    document.body.classList.toggle('annotations-hidden',!showAnnotations);
    const annBtn=$('#toggle-annotations');
    if(annBtn){
      annBtn.setAttribute('aria-pressed',String(showAnnotations));
      annBtn.textContent=showAnnotations?'隐藏标注':'显示标注';
    }

    renderRulesPanel();
  }

  function parseAndSaveConfig(){
    if(adminAccess==='readonly'){toast('当前为只读权限，不可保存修改。',true);return;}
    const cashKeys=['initial','target','taskAmount'];
    const numKeys=['taskCap','popupMinutes','helpHours','claimHours'];
    for(const k of ['name','start','end',...cashKeys,...numKeys]){
      if(String(draftForm[k]??'').trim()===''){configError='请填写全部必填配置项。';render();return;}
    }
    for(const k of cashKeys){
      if(!/^\d+(\.\d{1,2})?$/.test(String(draftForm[k]).trim())){configError='金额仅支持非负数，最多两位小数。';render();return;}
    }
    const parsedTiers=[];
    for(let i=0;i<draftTiers.length;i++){
      const row=draftTiers[i],isLast=i===draftTiers.length-1;
      if(!/^\d+$/.test(String(row.minCount).trim())){configError='第 '+(i+1)+' 档起始人数必须为非负整数。';render();return;}
      if(!isLast&&!/^\d+$/.test(String(row.maxCount).trim())){configError='第 '+(i+1)+' 档截止人数必须为正整数。';render();return;}
      if(!/^\d+(\.\d)?$/.test(String(row.minAmount).trim())||!/^\d+(\.\d)?$/.test(String(row.maxAmount).trim())){configError='第 '+(i+1)+' 档助力金额仅支持非负数且最多 1 位小数。';render();return;}
      parsedTiers.push({
        minCount:Number(row.minCount),
        maxCount:isLast?null:Number(row.maxCount),
        minAmount:Math.round(Number(row.minAmount)*100),
        maxAmount:Math.round(Number(row.maxAmount)*100)
      });
    }

    const nextCfg={
      name:String(draftForm.name).trim(),
      start:Date.parse(draftForm.start+':00+05:30'),
      end:Date.parse(draftForm.end+':00+05:30'),
      launch:draftForm.launch,
      initial:Math.round(Number(draftForm.initial)*100),
      target:Math.round(Number(draftForm.target)*100),
      tiers:parsedTiers,
      taskAmount:Math.round(Number(draftForm.taskAmount)*100),
      taskCap:Number(draftForm.taskCap),
      popupMinutes:Number(draftForm.popupMinutes),
      helpHours:Number(draftForm.helpHours),
      claimHours:Number(draftForm.claimHours),
      taskItems:E.clone(draftTaskRows)
    };

    const enabledNoviceIds=new Set(TH.enabledNoviceTasks(operatorId).map(x=>x.key));
    const enabledProductIds=new Set(TH.enabledProductTasks().map(x=>x.key));
    const err=E.validateActivityConfig(nextCfg,{enabledNoviceIds,enabledProductIds});
    if(err){configError=err;render();return;}

    configError='';
    if(creatingNew){
      const id=operatorId+'-ACT-'+String(currentList().length+1).padStart(3,'0');
      activitiesByOp[operatorId].push({id,enabled:false,hasRecords:false,...nextCfg});
      editingActivityId=id;
      creatingNew=false;
    }else{
      const act=currentActivity();
      if(act)Object.assign(act,nextCfg);
    }

    emptyListPreview=false;
    scene='activities';
    activeState.activities='normal';
    render();
    toast('活动配置已保存，列表摘要已更新。');
  }

  document.addEventListener('click',e=>{
    const marker=e.target.closest('[data-rule-link]');
    if(marker){e.stopPropagation();selectRule(marker.dataset.ruleLink);return;}

    const ruleCard=e.target.closest('[data-rule-target]');
    if(ruleCard){selectRule(ruleCard.dataset.ruleTarget);return;}

    const tab=e.target.closest('[data-scene-tab]');
    if(tab){
      scene=tab.dataset.sceneTab;
      if(scene==='config'&&!creatingNew)syncDraftFromActivity(currentActivity());
      render();return;
    }

    const nav=e.target.closest('[data-scene-nav]');
    if(nav){
      scene=nav.dataset.sceneNav;
      if(scene==='config'&&!creatingNew)syncDraftFromActivity(currentActivity());
      render();return;
    }

    const stBtn=e.target.closest('[data-page-state]');
    if(stBtn){applyPageState(scene,stBtn.dataset.pageState);return;}

    const scopeBtn=e.target.closest('[data-rule-scope]');
    if(scopeBtn){
      ruleScope=scopeBtn.dataset.ruleScope;
      document.querySelectorAll('[data-rule-scope]').forEach(b=>b.classList.toggle('active',b.dataset.ruleScope===ruleScope));
      renderRulesPanel();
      return;
    }

    const filterBtn=e.target.closest('[data-rule-filter]');
    if(filterBtn){
      ruleFilter=filterBtn.dataset.ruleFilter;
      document.querySelectorAll('[data-rule-filter]').forEach(b=>b.classList.toggle('active',b.dataset.ruleFilter===ruleFilter));
      renderRulesPanel();
      return;
    }

    if(e.target.closest('#toggle-annotations')){showAnnotations=!showAnnotations;render();return;}
    if(e.target.closest('#mobile-rules-toggle')){document.body.classList.add('mobile-rules-open');return;}
    if(e.target.closest('#mobile-rules-close')||e.target.closest('#mobile-rules-backdrop')){document.body.classList.remove('mobile-rules-open');return;}

    if(e.target.closest('#reset')){
      openConfirmModal({
        title:'重置演示数据',
        message:'确定恢复默认活动列表与 4 档注册助力阶梯配置？',
        confirmText:'确认重置',
        cancelText:'取消',
        danger:true,
        onConfirm:()=>{
          activitiesByOp=createInitialActivities();
          operatorId='OP-A';adminAccess='operator';creatingNew=false;emptyListPreview=false;
          editingActivityId=activitiesByOp['OP-A'][0].id;
          syncDraftFromActivity(activitiesByOp['OP-A'][0]);
          activeState={activities:'normal',config:'edit'};
          scene='activities';
          render();
          toast('已重置为默认活动列表与 4 档配置。');
        }
      });
      return;
    }

    const actionBtn=e.target.closest('[data-action]');
    if(!actionBtn||actionBtn.disabled)return;
    const action=actionBtn.dataset.action;

    if(action==='add-activity'){
      creatingNew=true;
      syncDraftFromActivity(null);
      scene='config';
      activeState.config='new';
      render();
      return;
    }
    if(action==='edit-activity'){
      creatingNew=false;
      editingActivityId=actionBtn.dataset.id;
      syncDraftFromActivity(currentActivity());
      scene='config';
      activeState.config='edit';
      render();
      return;
    }
    if(action==='toggle-activity'){
      const item=currentList().find(a=>a.id===actionBtn.dataset.id);
      if(!item)return;
      if(!item.enabled&&currentList().some(a=>a.id!==item.id&&a.enabled)){
        toast('同运营商仅允许开启 1 个活动，请先手动关闭当前开启活动。',true);
        return;
      }
      item.enabled=!item.enabled;
      render();
      toast(item.enabled?'活动已开启。':'活动已关闭。');
      return;
    }
    if(action==='delete-activity'){
      const item=currentList().find(a=>a.id===actionBtn.dataset.id);
      if(!item||item.hasRecords)return;
      openConfirmModal({
        title:'删除活动',
        message:'确定删除活动“'+item.name+'”？此操作不可撤销。',
        confirmText:'确认删除',
        cancelText:'取消',
        danger:true,
        onConfirm:()=>{
          activitiesByOp[operatorId]=currentList().filter(a=>a.id!==item.id);
          editingActivityId=currentList()[0]?.id||null;
          render();
          toast('活动已删除。');
        }
      });
      return;
    }
    if(action==='back-list'){
      creatingNew=false;
      configError='';
      scene='activities';
      render();
      return;
    }
    if(action==='tier-add'){
      const lastIdx=draftTiers.length-1;
      const prev=lastIdx>0?draftTiers[lastIdx-1]:null;
      const newMin=prev?(Number(prev.maxCount||0)+1):0;
      const newMax=newMin===0?5:(newMin+9);
      draftTiers.splice(Math.max(0,lastIdx),0,{minCount:String(newMin),maxCount:String(newMax),minAmount:'0.5',maxAmount:'1.0'});
      draftTiers[draftTiers.length-1].minCount=String(newMax+1);
      configError='';
      render();
      return;
    }
    if(action==='tier-remove'){
      const idx=Number(actionBtn.dataset.index);
      if(idx<0||idx>=draftTiers.length-1||draftTiers.length<=1)return;
      draftTiers.splice(idx,1);
      if(idx===0&&draftTiers.length>0)draftTiers[0].minCount='0';
      for(let i=1;i<draftTiers.length;i++){
        const pm=Number(draftTiers[i-1].maxCount);
        if(Number.isSafeInteger(pm)&&pm>=0)draftTiers[i].minCount=String(pm+1);
      }
      configError='';
      render();
      return;
    }
    if(action==='task-row-add'){
      const enabledNovice=TH.enabledNoviceTasks(operatorId);
      const chosenNovice=new Set(draftTaskRows.filter(r=>r.type==='novice'&&r.taskId).map(r=>r.taskId));
      draftTaskRows.push({type:chosenNovice.size<enabledNovice.length?'novice':'product',productId:'',taskId:''});
      configError='';
      render();
      return;
    }
    if(action==='task-row-remove'){
      draftTaskRows.splice(Number(actionBtn.dataset.index),1);
      configError='';
      render();
      return;
    }
    if(action==='restore-default'){
      draftTiers=toDraft(E.DEFAULT_TIERS);
      configError='';
      activeState.config='edit';
      render();
      toast('已恢复默认 4 档（点击保存生效）。');
      return;
    }
  });

  document.addEventListener('input',e=>{
    if(e.target.dataset.formField!==undefined){
      draftForm[e.target.dataset.formField]=e.target.value;
      return;
    }
    if(e.target.dataset.tierField!==undefined){
      const idx=Number(e.target.dataset.tierIndex);
      const fieldName=e.target.dataset.tierField;
      const val=e.target.value.trim();
      if(draftTiers[idx]){
        draftTiers[idx][fieldName]=val;
        if(fieldName==='maxCount'&&idx<draftTiers.length-1&&/^\d+$/.test(val)){
          const nextMin=Number(val)+1;
          draftTiers[idx+1].minCount=String(nextMin);
          const nextMinInput=document.querySelector('[data-tier-index="'+(idx+1)+'"][data-tier-field="minCount"]');
          if(nextMinInput)nextMinInput.value=String(nextMin);
          const nextGtInput=document.querySelector('[data-tier-index="'+(idx+1)+'"][data-tier-field="gtThreshold"]');
          if(nextGtInput)nextGtInput.value=val;
        }
        const badge=document.querySelector('[data-tier-mode="'+idx+'"]');
        if(badge){
          const a=Number(draftTiers[idx].minAmount),b=Number(draftTiers[idx].maxAmount);
          const isFixed=draftTiers[idx].minAmount!==''&&draftTiers[idx].maxAmount!==''&&Number.isFinite(a)&&Number.isFinite(b)&&a===b;
          badge.textContent=isFixed?'固定':'随机';
          badge.className='pill '+(isFixed?'fixed':'random');
        }
      }
    }
  });

  document.addEventListener('change',e=>{
    if(e.target.id==='ctx-operator'){
      operatorId=e.target.value;
      creatingNew=false;
      editingActivityId=currentList()[0]?.id||null;
      syncDraftFromActivity(currentActivity());
      render();
      return;
    }
    if(e.target.id==='ctx-access'){
      adminAccess=e.target.value;
      activeState[scene]=adminAccess==='readonly'?'readonly':(scene==='activities'?'normal':'edit');
      render();
      return;
    }
    if(e.target.dataset.taskRowType!==undefined){
      const idx=Number(e.target.dataset.taskRowType);
      draftTaskRows[idx]={type:e.target.value,productId:'',taskId:''};
      configError='';render();return;
    }
    if(e.target.dataset.taskRowProduct!==undefined){
      const idx=Number(e.target.dataset.taskRowProduct);
      const prodId=e.target.value?Number(e.target.value):'';
      draftTaskRows[idx]={type:'product',productId:prodId,taskId:'',event:''};
      configError='';render();return;
    }
    if(e.target.dataset.taskRowSelect!==undefined){
      const idx=Number(e.target.dataset.taskRowSelect);
      const val=e.target.value;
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

  document.addEventListener('submit',e=>{
    if(e.target.id!=='tier-config-form')return;
    e.preventDefault();
    parseAndSaveConfig();
  });

  document.addEventListener('keydown',e=>{
    const card=e.target.closest('[data-rule-target]');
    if(card&&['Enter',' '].includes(e.key)){e.preventDefault();selectRule(card.dataset.ruleTarget);}
  });

  function initResizer(){
    const handle=$('#rules-resizer');
    if(!handle)return;
    const KEY='kama-reg-tier-rules-w';
    const DEFAULT_W=420;
    const clamp=w=>Math.round(Math.max(300,Math.min(Math.min(720,Math.floor((window.innerWidth||1440)*0.55)),w)));
    const apply=w=>{document.documentElement.style.setProperty('--rules-width',clamp(w)+'px');};
    try{const saved=Number(localStorage.getItem(KEY));if(saved)apply(saved);}catch{}
    let dragging=false,startX=0,startW=DEFAULT_W;
    handle.addEventListener('mousedown',e=>{
      dragging=true;startX=e.clientX;
      startW=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rules-width'))||DEFAULT_W;
      handle.classList.add('dragging');
      e.preventDefault();
    });
    window.addEventListener('mousemove',e=>{if(!dragging)return;apply(startW+(startX-e.clientX));});
    window.addEventListener('mouseup',()=>{
      if(!dragging)return;
      dragging=false;handle.classList.remove('dragging');
      try{localStorage.setItem(KEY,String(parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--rules-width'))||DEFAULT_W));}catch{}
    });
    handle.addEventListener('dblclick',()=>{apply(DEFAULT_W);try{localStorage.removeItem(KEY);}catch{}});
  }

  initResizer();
  render();
})();
