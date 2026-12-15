(function (root) {
  'use strict';

  const DATA = root.KAMA_STAGE_DERIVE_DATA;

  function makeStageEventCode(ruleId) {
    return `deposit_stage:${ruleId}`;
  }

  function parseStageRuleId(eventType) {
    if (typeof eventType !== 'string') return null;
    const m = /^deposit_stage:(\d+)$/.exec(eventType.trim());
    return m ? Number(m[1]) : null;
  }

  function getProductById(state, productId) {
    const pid = Number(productId);
    return state.products.find(p => p.id === pid) || null;
  }

  function getMergedProductEventOptions(state, productId, selectedEventType) {
    const product = getProductById(state, productId);
    if (!product) return { normalEvents: [], stageEvents: [], disabledFallback: null };
    const scopeText = DATA.SCOPE_LABELS[product.depositStageScope] || product.depositStageScope;
    const normalEvents = product.rewardEvents
      .filter(ev => ev.enabled)
      .map(ev => ({
        value: ev.eventType,
        kind: 'event',
        label: `${ev.label} (${ev.eventType})`,
        rawLabel: ev.label
      }));
    const stageEvents = product.stageRules
      .filter(st => st.enabled)
      .slice()
      .sort((a, b) => a.stageNo - b.stageNo)
      .map(st => ({
        value: makeStageEventCode(st.ruleId),
        kind: 'deposit_stage',
        ruleId: st.ruleId,
        stageNo: st.stageNo,
        baseEventType: st.eventType,
        targetAmount: st.targetAmount,
        scope: product.depositStageScope,
        scopeText,
        title: st.title,
        label: `[阶段${st.stageNo}] ${st.title}（${scopeText}）`
      }));

    let disabledFallback = null;
    if (selectedEventType) {
      const selectedRuleId = parseStageRuleId(selectedEventType);
      if (selectedRuleId && !stageEvents.some(s => s.ruleId === selectedRuleId)) {
        const disabledRule = product.stageRules.find(st => st.ruleId === selectedRuleId);
        if (disabledRule) {
          disabledFallback = {
            value: makeStageEventCode(disabledRule.ruleId),
            kind: 'deposit_stage_disabled',
            ruleId: disabledRule.ruleId,
            stageNo: disabledRule.stageNo,
            baseEventType: disabledRule.eventType,
            targetAmount: disabledRule.targetAmount,
            scope: product.depositStageScope,
            scopeText,
            title: disabledRule.title,
            disabled: true,
            label: `[阶段${disabledRule.stageNo}] ${disabledRule.title}（${scopeText} · 已关闭）`
          };
        } else {
          disabledFallback = {
            value: selectedEventType,
            kind: 'deposit_stage_disabled',
            ruleId: selectedRuleId,
            stageNo: null,
            baseEventType: null,
            targetAmount: null,
            scope: product.depositStageScope,
            scopeText,
            title: selectedEventType,
            disabled: true,
            label: `[已失效阶段] ${selectedEventType}（已删除/停用）`
          };
        }
      }
    }

    return { normalEvents, stageEvents, disabledFallback };
  }

  function findActiveStageReferences(state, productId, ruleId) {
    const code = makeStageEventCode(ruleId);
    const refs = [];
    if (state.activity.enabled) {
      const hit = state.activity.taskRows.some(
        r => r.type === 'partner' && Number(r.productId) === Number(productId) && r.eventType === code
      );
      if (hit) {
        refs.push({
          activityId: state.activity.id,
          activityName: state.activity.name,
          operator: state.activity.operator
        });
      }
    }
    for (const act of state.otherActivities) {
      if (!act.enabled) continue;
      const hit = act.taskRefs.some(
        ref => Number(ref.productId) === Number(productId) && ref.eventType === code
      );
      if (hit) {
        refs.push({
          activityId: act.id,
          activityName: act.name,
          operator: act.operator
        });
      }
    }
    return refs;
  }

  function validateActivityTasks(state) {
    const errors = [];
    const warnings = [];
    const seenKeys = new Map();
    const rows = state.activity.taskRows;

    if (!rows.length) {
      errors.push({ uid: null, message: '至少保留 1 项助力任务。' });
      return { ok: false, errors, warnings };
    }

    const selectedStagesByProduct = new Map();
    for (const row of rows) {
      if (row.type === 'partner' && row.productId && parseStageRuleId(row.eventType)) {
        const pid = Number(row.productId);
        const prod = getProductById(state, pid);
        const ruleId = parseStageRuleId(row.eventType);
        const st = prod ? prod.stageRules.find(s => s.ruleId === ruleId) : null;
        if (st) {
          if (!selectedStagesByProduct.has(pid)) selectedStagesByProduct.set(pid, new Set());
          selectedStagesByProduct.get(pid).add(st.stageNo);
        }
      }
    }

    rows.forEach((row, idx) => {
      const lineNo = idx + 1;
      if (!row.type) {
        errors.push({ uid: row.uid, message: `第 ${lineNo} 行未选择任务类型。` });
        return;
      }
      if (row.type === 'novice') {
        if (!row.noviceCode) {
          errors.push({ uid: row.uid, message: `第 ${lineNo} 行未选择具体新手任务。` });
          return;
        }
        const key = `novice:${row.noviceCode}`;
        if (seenKeys.has(key)) {
          errors.push({ uid: row.uid, message: `第 ${lineNo} 行与第 ${seenKeys.get(key)} 行新手任务重复。` });
        } else {
          seenKeys.set(key, lineNo);
        }
        return;
      }
      if (row.type === 'partner') {
        if (!row.productId) {
          errors.push({ uid: row.uid, message: `第 ${lineNo} 行未选择推广产品。` });
          return;
        }
        if (!row.eventType) {
          errors.push({ uid: row.uid, message: `第 ${lineNo} 行未选择产品事件或累计阶段。` });
          return;
        }
        const merged = getMergedProductEventOptions(state, row.productId);
        const allValid = [
          ...merged.normalEvents.map(e => e.value),
          ...merged.stageEvents.map(e => e.value)
        ];
        if (!allValid.includes(row.eventType)) {
          errors.push({ uid: row.uid, message: `第 ${lineNo} 行所选事件/阶段已失效或未开启，请重新选择。` });
          return;
        }
        const key = `partner:${row.productId}:${row.eventType}`;
        if (seenKeys.has(key)) {
          errors.push({ uid: row.uid, message: `第 ${lineNo} 行与第 ${seenKeys.get(key)} 行重复选择了相同产品事件/阶段。` });
          return;
        }
        seenKeys.set(key, lineNo);

        const ruleId = parseStageRuleId(row.eventType);
        if (ruleId) {
          const prod = getProductById(state, row.productId);
          const st = prod.stageRules.find(s => s.ruleId === ruleId);
          if (st && st.stageNo > 1) {
            const picked = selectedStagesByProduct.get(prod.id) || new Set();
            const missingPrev = [];
            for (let s = 1; s < st.stageNo; s++) {
              if (!picked.has(s)) missingPrev.push(`阶段${s}`);
            }
            if (missingPrev.length > 0) {
              warnings.push({
                uid: row.uid,
                message: `第 ${lineNo} 行（${prod.name} 阶段${st.stageNo}）未配置前置 ${missingPrev.join('、')}：按助力期内全新累计顺序接力规则，好友需先在助力期内完成前置阶段门槛后才开始累计本阶段。`
              });
            }
          }
        }
      }
    });

    return { ok: errors.length === 0, errors, warnings };
  }

  function buildRedPacketSnapshot(state) {
    return state.activity.taskRows.map((row, idx) => {
      if (row.type === 'novice') {
        return { order: idx + 1, type: 'novice', noviceCode: row.noviceCode };
      }
      const prod = getProductById(state, row.productId);
      const ruleId = parseStageRuleId(row.eventType);
      if (ruleId && prod) {
        const st = prod.stageRules.find(s => s.ruleId === ruleId);
        return {
          order: idx + 1,
          type: 'partner',
          productId: prod.id,
          productName: prod.name,
          eventType: row.eventType,
          stageRuleId: st ? st.ruleId : ruleId,
          stageNo: st ? st.stageNo : null,
          baseEventType: st ? st.eventType : null,
          targetAmount: st ? st.targetAmount : null,
          depositStageScope: prod.depositStageScope,
          title: st ? st.title : ''
        };
      }
      return {
        order: idx + 1,
        type: 'partner',
        productId: Number(row.productId),
        productName: prod ? prod.name : '',
        eventType: row.eventType
      };
    });
  }

  function toggleProductStageEnabled(state, productId, ruleId, nextEnabled) {
    const prod = getProductById(state, productId);
    if (!prod) return { ok: false, blocked: false, message: '产品不存在' };
    const st = prod.stageRules.find(s => s.ruleId === Number(ruleId));
    if (!st) return { ok: false, blocked: false, message: '阶段规则不存在' };

    if (!nextEnabled && st.enabled) {
      const refs = findActiveStageReferences(state, productId, ruleId);
      if (refs.length > 0) {
        return {
          ok: false,
          blocked: true,
          action: 'disable',
          refs,
          stage: st,
          product: prod,
          message: `阶段 ${st.stageNo} 正被 ${refs.length} 个开启中的现金超级送活动引用，禁止关闭。请先前往对应活动移除该助力任务。`
        };
      }
    }
    st.enabled = Boolean(nextEnabled);
    return { ok: true, blocked: false, stage: st };
  }

  function checkDeleteProductStage(state, productId, ruleId) {
    const prod = getProductById(state, productId);
    if (!prod) return { ok: false, blocked: false, message: '产品不存在' };
    const st = prod.stageRules.find(s => s.ruleId === Number(ruleId));
    if (!st) return { ok: false, blocked: false, message: '阶段规则不存在' };
    const refs = findActiveStageReferences(state, productId, ruleId);
    if (refs.length > 0) {
      return {
        ok: false,
        blocked: true,
        action: 'delete',
        refs,
        stage: st,
        product: prod,
        message: `阶段 ${st.stageNo} 正被 ${refs.length} 个开启中的现金超级送活动引用，禁止删除。请先从活动中移除该助力任务后再删除。`
      };
    }
    return { ok: true, blocked: false, stage: st, product: prod };
  }

  function deleteProductStageConfirmed(state, productId, ruleId) {
    const check = checkDeleteProductStage(state, productId, ruleId);
    if (!check.ok) return check;
    const prod = getProductById(state, productId);
    prod.stageRules = prod.stageRules.filter(s => s.ruleId !== Number(ruleId));
    return { ok: true, blocked: false, deletedRuleId: Number(ruleId) };
  }

  function evaluateStageAssistSimulation({
    scope,
    targetAmount,
    taskRewardRs,
    taskLimit,
    existingAssistsCount,
    historyAmountBeforeWindow,
    events
  }) {
    let productLedgerTotal = historyAmountBeforeWindow || 0;
    const productUserLedgers = {};
    let assistLedgerPromoter = 0;
    const assistLedgerByUser = {};
    let taskGranted = false;
    let totalGrantedRs = 0;
    let totalAssistsUsed = existingAssistsCount || 0;
    const trace = [];

    for (const ev of events) {
      const subUser = ev.subUser || 'User-1';
      if (scope === 'promoter') {
        productLedgerTotal += ev.amount;
      } else {
        productUserLedgers[subUser] = (productUserLedgers[subUser] || 0) + ev.amount;
      }

      if (!ev.inAssistWindow) {
        trace.push({
          ...ev,
          assistProgressAfter: scope === 'promoter' ? assistLedgerPromoter : (assistLedgerByUser[subUser] || 0),
          status: 'ignored_window',
          statusText: ev.isBeforeWindow ? '助力期前历史事件（不计入助力全新累计）' : '已过助力有效期（不计入）',
          grantedRs: 0
        });
        continue;
      }

      let currentProgress = 0;
      if (scope === 'promoter') {
        assistLedgerPromoter += ev.amount;
        currentProgress = assistLedgerPromoter;
      } else {
        assistLedgerByUser[subUser] = (assistLedgerByUser[subUser] || 0) + ev.amount;
        currentProgress = assistLedgerByUser[subUser];
      }

      if (currentProgress < targetAmount) {
        trace.push({
          ...ev,
          assistProgressAfter: currentProgress,
          status: 'accumulating',
          statusText: `累计中（₹${currentProgress} / ₹${targetAmount}）`,
          grantedRs: 0
        });
      } else if (taskGranted) {
        trace.push({
          ...ev,
          assistProgressAfter: currentProgress,
          status: 'dedup_blocked',
          statusText: '已达门槛，但该好友本任务已触发过 1 次助力（幂等去重拦截）',
          grantedRs: 0
        });
      } else if (totalAssistsUsed >= taskLimit) {
        trace.push({
          ...ev,
          assistProgressAfter: currentProgress,
          status: 'limit_blocked',
          statusText: `已达门槛，但已达每好友任务助力上限（${taskLimit}次）`,
          grantedRs: 0
        });
      } else {
        taskGranted = true;
        totalAssistsUsed += 1;
        totalGrantedRs += taskRewardRs;
        trace.push({
          ...ev,
          assistProgressAfter: currentProgress,
          status: 'granted',
          statusText: `达成阶段门槛！触发助力 +₹${taskRewardRs}`,
          grantedRs: taskRewardRs
        });
      }
    }

    return {
      productLedgerTotal,
      productUserLedgers,
      assistLedgerPromoter,
      assistLedgerByUser,
      taskGranted,
      totalGrantedRs,
      totalAssistsUsed,
      trace
    };
  }

  root.KAMA_STAGE_DERIVE_ENGINE = {
    makeStageEventCode,
    parseStageRuleId,
    getProductById,
    getMergedProductEventOptions,
    findActiveStageReferences,
    validateActivityTasks,
    buildRedPacketSnapshot,
    toggleProductStageEnabled,
    checkDeleteProductStage,
    deleteProductStageConfirmed,
    evaluateStageAssistSimulation
  };
})(typeof window !== 'undefined' ? window : globalThis);
