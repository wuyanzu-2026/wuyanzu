(function (root) {
  'use strict';

  const DATA = root.KAMA_COMBINED_DATA;

  function roundMoney(n) {
    return Math.round(Number(n) * 100) / 100;
  }

  // ===== 01 好友端（外部 Web 下载页 + 原生安卓）状态机 =====

  function triggerApkDownload(state) {
    const h = state.helper;
    h.apkDownloaded = true;
    if (h.linkStatus === 'invalid') {
      h.attributionDetected = false;
      return {
        ok: true,
        attributed: false,
        message: 'Standard Android package ready without invite attribution.'
      };
    }
    h.attributionDetected = true;
    return {
      ok: true,
      attributed: true,
      message: 'Dynamic Android APK prepared with invite attribution.'
    };
  }

  function submitAndroidRegister(state, options) {
    const opts = options || {};
    const h = state.helper;

    if (h.registered) {
      return {
        ok: true,
        duplicate: true,
        grantedRs: h.registerAssistGrantedRs,
        message: 'Account already registered; existing assist record preserved.'
      };
    }

    if (opts.alreadyRegistered || h.registerState === 'already_registered') {
      return {
        ok: false,
        code: 'already_registered',
        grantedRs: 0,
        message: 'This phone number is already registered. Please sign in.'
      };
    }

    if (opts.networkError || h.registerState === 'network_error') {
      return {
        ok: false,
        code: 'network_error',
        grantedRs: 0,
        message: 'Network unstable. Your inputs are saved—please try again.'
      };
    }

    h.registered = true;
    h.ownPacketQualified = true;

    if (!h.attributionDetected || h.registerState === 'no_attribution') {
      h.referrerLocked = null;
      h.registerAssistGrantedRs = 0;
      return {
        ok: true,
        attributed: false,
        grantedRs: 0,
        message: 'Signed up successfully. Own cash reward unlocked.'
      };
    }

    h.referrerLocked = h.inviterName;

    if (h.inviterPacketStatus === 'ended' || h.linkStatus === 'ended') {
      h.registerAssistGrantedRs = 0;
      return {
        ok: true,
        attributed: true,
        inviterEnded: true,
        grantedRs: 0,
        message: 'Signed up successfully. Friend reward already ended, own reward unlocked.'
      };
    }

    const gap = Math.max(0, roundMoney(h.targetRs - h.inviterProgressRs));
    const granted = roundMoney(Math.min(h.registerAssistConfigRs, gap));
    h.inviterProgressRs = roundMoney(h.inviterProgressRs + granted);
    h.registerAssistGrantedRs = granted;
    if (granted > 0) {
      h.assistHistoryForA.unshift({
        type: 'register',
        label: 'Sign-up Boost',
        amountRs: granted,
        time: 'Just now (IST)'
      });
    }

    return {
      ok: true,
      attributed: true,
      grantedRs: granted,
      message: granted > 0
        ? `Signed up! You helped ${h.inviterName} earn ₹${granted.toFixed(2)}.`
        : 'Signed up! Friend already reached the reward goal.'
    };
  }

  function triggerHelperTask(state, taskId, outcome) {
    const h = state.helper;
    const task = h.tasks.find(t => t.id === taskId);
    if (!task) return { ok: false, message: 'Task not found.' };
    if (!h.registered || !h.referrerLocked) {
      return { ok: false, message: 'Sign up with a valid invite first.' };
    }
    if (task.status === 'completed') {
      return { ok: true, duplicate: true, grantedRs: 0, message: 'Task already counted.' };
    }
    if (h.inviterPacketStatus === 'ended' || h.linkStatus === 'ended') {
      return { ok: false, code: 'ended', grantedRs: 0, message: 'Friend reward has ended.' };
    }
    if (h.taskAssistsUsed >= h.taskAssistLimit) {
      return { ok: false, code: 'limit_reached', grantedRs: 0, message: 'Assist task limit reached for this cycle.' };
    }

    const mode = outcome || 'completed';
    if (mode === 'pending') {
      task.status = 'pending';
      task.statusNote = 'Awaiting confirmation. Tap Refresh to check again.';
      return { ok: true, status: 'pending', grantedRs: 0, message: task.statusNote };
    }
    if (mode === 'failed') {
      task.status = 'failed';
      task.statusNote = 'Not verified yet. Complete the step and try again.';
      return { ok: false, status: 'failed', grantedRs: 0, message: task.statusNote };
    }

    const gap = Math.max(0, roundMoney(h.targetRs - h.inviterProgressRs));
    const granted = roundMoney(Math.min(task.rewardRs || h.taskAssistConfigRs, gap));
    h.inviterProgressRs = roundMoney(h.inviterProgressRs + granted);
    h.taskAssistsUsed += 1;
    task.status = 'completed';
    task.statusNote = granted > 0
      ? `Boosted +₹${granted.toFixed(2)} for ${h.inviterName}`
      : 'Completed (friend goal already reached)';

    if (granted > 0) {
      h.assistHistoryForA.unshift({
        type: 'task',
        label: task.title,
        amountRs: granted,
        time: 'Just now (IST)'
      });
    }

    return { ok: true, status: 'completed', grantedRs: granted, message: task.statusNote };
  }

  function openOwnRedPacket(state) {
    const h = state.helper;
    if (!h.ownPacketQualified) {
      return { ok: false, message: 'Complete sign-up in Kama App first.' };
    }
    if (h.ownPacketOpened) {
      return {
        ok: true,
        reopened: true,
        progressRs: h.ownPacketProgressRs,
        remainingHours: h.ownPacketRemainingHours,
        message: 'Existing personal cash packet restored.'
      };
    }
    h.ownPacketOpened = true;
    h.ownPacketProgressRs = h.ownPacketInitialRs;
    h.ownPacketRemainingHours = 24;
    return {
      ok: true,
      reopened: false,
      progressRs: h.ownPacketProgressRs,
      remainingHours: h.ownPacketRemainingHours,
      message: `Personal cash packet opened with ₹${h.ownPacketInitialRs.toFixed(2)} starter progress.`
    };
  }

  function simulateFriendCAssist(state, friendName, amountRs) {
    const h = state.helper;
    if (!h.ownPacketOpened) {
      return { ok: false, message: 'Open personal cash packet first.' };
    }
    const raw = typeof amountRs === 'number' ? amountRs : 5.0;
    const gap = Math.max(0, roundMoney(h.targetRs - h.ownPacketProgressRs));
    const granted = roundMoney(Math.min(raw, gap));
    h.ownPacketProgressRs = roundMoney(h.ownPacketProgressRs + granted);
    h.ownPacketAssistsFromC.unshift({
      friend: friendName || 'Priya S.',
      label: 'Sign-up Boost',
      amountRs: granted,
      time: 'Just now (IST)'
    });
    return {
      ok: true,
      grantedRs: granted,
      ownProgressRs: h.ownPacketProgressRs,
      inviterProgressRs: h.inviterProgressRs,
      referrerLocked: h.referrerLocked
    };
  }

  // ===== 02 运营后台（助力任务融合累计阶段）引擎 =====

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

  root.KAMA_COMBINED_ENGINE = {
    triggerApkDownload,
    submitAndroidRegister,
    triggerHelperTask,
    openOwnRedPacket,
    simulateFriendCAssist,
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
