(function(root){
  'use strict';

  const DEFAULT_TIERS=[
    {minCount:0,maxCount:5,minAmount:450,maxAmount:550},
    {minCount:6,maxCount:10,minAmount:250,maxAmount:340},
    {minCount:11,maxCount:40,minAmount:50,maxAmount:140},
    {minCount:41,maxCount:null,minAmount:10,maxAmount:10}
  ];

  const clone=x=>JSON.parse(JSON.stringify(x));
  const money1=v=>'₹'+(Number(v||0)/100).toFixed(1);
  const money2=v=>'₹'+(Number(v||0)/100).toFixed(2);

  function tierLabel(t){
    if(!t)return '—';
    if(t.maxCount===null||t.maxCount===undefined||t.maxCount===''){
      return t.minCount>0?('大于 '+(t.minCount-1)+' 人'):'0 人及以上（不限）';
    }
    return t.minCount+'–'+t.maxCount+' 人';
  }

  function validateTiers(tiers){
    if(!Array.isArray(tiers)||!tiers.length){
      return '请至少配置 1 档注册助力人数与金额范围。';
    }
    for(let i=0;i<tiers.length;i++){
      const t=tiers[i],isLast=i===tiers.length-1;
      if(!t)return '第 '+(i+1)+' 档配置无效。';
      if(!Number.isSafeInteger(t.minCount)||t.minCount<0){
        return '第 '+(i+1)+' 档起始人数必须为非负整数。';
      }
      if(i===0&&t.minCount!==0){
        return '第 1 档起始人数必须从 0 开始。';
      }
      if(i>0){
        const prevMax=tiers[i-1].maxCount;
        if(t.minCount!==prevMax+1){
          return '第 '+(i+1)+' 档起始人数必须紧接上一档（应为 '+(prevMax+1)+'），不能存在断层或重叠。';
        }
      }
      if(isLast){
        if(t.maxCount!==null&&t.maxCount!==undefined){
          return '最后一档必须为无上限兜底档（大于上一档上限人数）。';
        }
      }else{
        if(!Number.isSafeInteger(t.maxCount)||t.maxCount<Math.max(1,t.minCount)){
          return '第 '+(i+1)+' 档截止人数必须为不小于起始人数的正整数。';
        }
      }
      if(!Number.isSafeInteger(t.minAmount)||!Number.isSafeInteger(t.maxAmount)||t.minAmount<=0||t.maxAmount<=0){
        return '第 '+(i+1)+' 档助力金额必须大于 0。';
      }
      if(t.minAmount%10!==0||t.maxAmount%10!==0){
        return '第 '+(i+1)+' 档助力金额最多支持 1 位小数（随机数按 0.1 步长生成）。';
      }
      if(t.minAmount>t.maxAmount){
        return '第 '+(i+1)+' 档最小助力金额不能大于最大助力金额。';
      }
    }
    return '';
  }

  function summarizeTiers(tiers){
    const list=Array.isArray(tiers)&&tiers.length?tiers:DEFAULT_TIERS;
    const minAmount=Math.min(...list.map(t=>t.minAmount));
    const maxAmount=Math.max(...list.map(t=>t.maxAmount));
    return {count:list.length,minAmount,maxAmount};
  }

  function matchTier(tiers,nth){
    const list=Array.isArray(tiers)&&tiers.length?tiers:DEFAULT_TIERS;
    return list.find(t=>nth>=t.minCount&&(t.maxCount===null||nth<=t.maxCount))||list[list.length-1];
  }

  function computeServerHelp({tiers=DEFAULT_TIERS,prevCount=0,remainingGap=5000,cycle=1,rng=Math.random}={}){
    const safePrev=Math.max(0,Math.floor(Number(prevCount)||0));
    const safeGap=Math.max(0,Math.round(Number(remainingGap)||0));
    const nth=safePrev+1;
    const tier=clone(matchTier(tiers,nth));
    const minSteps=Math.round(tier.minAmount/10);
    const maxSteps=Math.round(tier.maxAmount/10);
    const isFixed=minSteps===maxSteps;
    const randVal=Math.min(0.9999999999,Math.max(0,typeof rng==='function'?rng():Math.random()));
    const steps=isFixed?minSteps:(minSteps+Math.floor(randVal*(maxSteps-minSteps+1)));
    const rawAmount=steps*10;
    const grantedAmount=Math.min(rawAmount,safeGap);
    const cappedByGap=grantedAmount<rawAmount;
    const nextRemainingGap=Math.max(0,safeGap-grantedAmount);
    return {
      cycle,
      nth,
      tierLabel:tierLabel(tier),
      tier,
      mode:isFixed?'fixed':'random',
      rawAmount,
      grantedAmount,
      cappedByGap,
      remainingGapBefore:safeGap,
      remainingGapAfter:nextRemainingGap,
      responsePayload:{
        code:0,
        message:'ok',
        data:{
          cycle,
          registerHelpRank:nth,
          matchedRange:tierLabel(tier),
          calcMode:isFixed?'FIXED':'RANDOM_1DP',
          calculatedAmount:Number((rawAmount/100).toFixed(1)),
          grantedAmount:Number((grantedAmount/100).toFixed(2)),
          cappedByRemainingGap:cappedByGap,
          remainingGapAfter:Number((nextRemainingGap/100).toFixed(2))
        }
      }
    };
  }

  function validateActivityConfig(c,catalogOpts=null){
    if(!c||!String(c.name||'').trim())return '请输入活动名称。';
    if(!Number.isFinite(c.start)||!Number.isFinite(c.end)||c.start>=c.end)return '活动开始时间必须早于结束时间。';
    if(!Number.isSafeInteger(c.initial)||c.initial<0||!Number.isSafeInteger(c.target)||c.target<=c.initial)return '初始金额应不小于 0，且低于目标金额；金额最多两位小数。';
    const tierErr=validateTiers(c.tiers);
    if(tierErr)return tierErr;
    if(!Number.isSafeInteger(c.taskAmount)||c.taskAmount<=0)return '每次任务助力金额必须大于 0，且最多两位小数。';
    if(![c.taskCap,c.helpHours,c.claimHours,c.popupMinutes].every(x=>Number.isSafeInteger(x)&&x>0))return '次数、小时数和弹窗间隔必须是正整数。';
    const items=Array.isArray(c.taskItems)?c.taskItems:[];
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

  const api={DEFAULT_TIERS,clone,money1,money2,tierLabel,validateTiers,validateActivityConfig,summarizeTiers,matchTier,computeServerHelp};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.RegTierEngine=api;
})(typeof window!=='undefined'?window:globalThis);
