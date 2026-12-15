(function () {
  'use strict';

  const DATA = window.KAMA_STAGE_DERIVE_DATA;
  const ENGINE = window.KAMA_STAGE_DERIVE_ENGINE;
  const RULES = window.PROTOTYPE_RULES || [];

  const SCENES = {
    admin: [
      { id: 'activityConfig', index: '01', group: '现金超级送', title: '活动配置 · 助力任务' }
    ]
  };

  const SCENE_STATES = {
    activityConfig: [
      { id: 'default', label: '默认配置（普通+阶段）' },
      { id: 'validation', label: '防重与跳选校验态' },
      { id: 'readonly', label: '只读视角（跨运营商）' }
    ]
  };

  let state = DATA.createInitialState();
  let currentRole = 'admin';
  let currentScene = 'activityConfig';
  let currentStatePreset = 'default';
  let ruleScope = 'current';
  let ruleFilter = 'all';
  let activeRuleId = null;
  let annotationsVisible = true;
  let lastSavedPayload = null;
  let toastTimer = null;

  function escapeHtml(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  function openCustomModal({ title, bodyHtml, confirmText, cancelText, danger, onConfirm }) {
    const backdrop = document.getElementById('custom-modal-backdrop');
    const titleEl = document.getElementById('custom-modal-title');
    const bodyEl = document.getElementById('custom-modal-body');
    const footerEl = document.getElementById('custom-modal-footer');
    if (!backdrop || !titleEl || !bodyEl || !footerEl) return;

    titleEl.textContent = title || '提示';
    bodyEl.innerHTML = bodyHtml || '';
    footerEl.innerHTML = '';

    const close = () => {
      backdrop.hidden = true;
    };

    if (cancelText) {
      const cancelBtn = document.createElement('button');
      cancelBtn.type = 'button';
      cancelBtn.className = 'btn';
      cancelBtn.textContent = cancelText;
      cancelBtn.addEventListener('click', close);
      footerEl.appendChild(cancelBtn);
    }

    const okBtn = document.createElement('button');
    okBtn.type = 'button';
    okBtn.className = danger ? 'btn btn-danger' : 'btn btn-primary';
    okBtn.textContent = confirmText || '我知道了';
    okBtn.addEventListener('click', () => {
      close();
      if (typeof onConfirm === 'function') onConfirm();
    });
    footerEl.appendChild(okBtn);

    backdrop.hidden = false;
  }

  function applyStatePreset(sceneId, presetId) {
    currentStatePreset = presetId;
    const fresh = DATA.createInitialState();

    if (sceneId === 'activityConfig') {
      state.activity = fresh.activity;
      state.products = fresh.products;
      state.readOnlyMode = false;
      state.operatorScope = 'global';
      lastSavedPayload = null;

      if (presetId === 'validation') {
        state.activity.taskRows = [
          { uid: 't1', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:65' },
          { uid: 't2', type: 'partner', noviceCode: '', productId: 12, eventType: 'deposit_stage:73' },
          { uid: 't3', type: 'partner', noviceCode: '', productId: 12, eventType: 'deposit_stage:73' }
        ];
      } else if (presetId === 'readonly') {
        state.readOnlyMode = true;
        state.operatorScope = 'hangzhou';
      }
    }
  }

  function getSceneRules(sceneId) {
    return RULES.filter(r => r.scene === sceneId);
  }

  function renderHeaderTabs() {
    document.querySelectorAll('.mode-tabs button[role="tab"]').forEach(btn => {
      const selected = btn.getAttribute('data-role') === currentRole;
      btn.setAttribute('aria-selected', selected ? 'true' : 'false');
    });
  }

  function renderSceneNav() {
    const nav = document.getElementById('scene-nav');
    const list = SCENES[currentRole] || [];
    let lastGroup = '';
    const html = [];
    list.forEach(item => {
      if (item.group !== lastGroup) {
        html.push(`<div class="scene-nav-title">${escapeHtml(item.group)}</div>`);
        lastGroup = item.group;
      }
      const active = item.id === currentScene ? ' active' : '';
      html.push(
        `<button type="button" class="scene-btn${active}" data-scene-id="${item.id}" data-scene="${item.id}">
          <span class="scene-index">${escapeHtml(item.index)}</span>
          <span>${escapeHtml(item.title)}</span>
        </button>`
      );
    });
    nav.innerHTML = html.join('');
    nav.querySelectorAll('[data-scene-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const sid = btn.getAttribute('data-scene-id');
        switchScene(currentRole, sid);
      });
    });
  }

  function renderStateBar() {
    const bar = document.getElementById('state-bar');
    const titleEl = document.getElementById('scene-title');
    const sceneMeta = (SCENES[currentRole] || []).find(s => s.id === currentScene);
    if (titleEl && sceneMeta) titleEl.textContent = sceneMeta.title;

    const presets = SCENE_STATES[currentScene] || [];
    bar.innerHTML = presets.map(p => {
      const active = p.id === currentStatePreset ? ' active' : '';
      return `<button type="button" class="state-btn${active}" data-preset-id="${p.id}" data-page-state="${p.id}">${escapeHtml(p.label)}</button>`;
    }).join('');

    bar.querySelectorAll('[data-preset-id]').forEach(btn => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-preset-id');
        applyStatePreset(currentScene, pid);
        renderAll();
      });
    });
  }

  function renderAdminActivityConfig() {
    const act = state.activity;
    const ro = state.readOnlyMode;
    const validation = ENGINE.validateActivityTasks(state);
    const errorByUid = new Map();
    validation.errors.forEach(e => {
      if (e.uid) errorByUid.set(e.uid, e.message);
    });
    const warnByUid = new Map();
    validation.warnings.forEach(w => {
      if (w.uid) warnByUid.set(w.uid, w.message);
    });

    const rowsHtml = act.taskRows.map((row, idx) => {
      const merged = row.type === 'partner' && row.productId
        ? ENGINE.getMergedProductEventOptions(state, row.productId, row.eventType)
        : { normalEvents: [], stageEvents: [], disabledFallback: null };
      const parsedStageId = ENGINE.parseStageRuleId(row.eventType);
      const selectedStage = parsedStageId
        ? (merged.stageEvents.find(s => s.ruleId === parsedStageId) || merged.disabledFallback)
        : null;
      const rowErr = errorByUid.get(row.uid);
      const rowWarn = warnByUid.get(row.uid);
      const ruleAttr = idx === 2 ? ' data-rule="R-001"' : (idx === 3 ? ' data-rule="R-002"' : '');

      let eventControlHtml = '';
      if (row.type === 'novice') {
        eventControlHtml = `
          <select class="form-select select-event" data-row-field="noviceCode" data-uid="${row.uid}" ${ro ? 'disabled' : ''}>
            <option value="">请选择新手任务</option>
            ${DATA.NOVICE_TASKS.map(nt => `<option value="${nt.code}" ${row.noviceCode === nt.code ? 'selected' : ''}>${escapeHtml(nt.label)}</option>`).join('')}
          </select>`;
      } else if (row.type === 'partner') {
        const hasOptions = merged.normalEvents.length > 0 || merged.stageEvents.length > 0 || Boolean(merged.disabledFallback);
        eventControlHtml = `
          <select class="form-select select-product" data-row-field="productId" data-uid="${row.uid}" ${ro ? 'disabled' : ''}>
            <option value="">请选择推广产品</option>
            ${state.products.map(p => `<option value="${p.id}" ${Number(row.productId) === p.id ? 'selected' : ''}>${escapeHtml(p.name)}</option>`).join('')}
          </select>
          <select class="form-select select-event" data-row-field="eventType" data-uid="${row.uid}" ${ro || !row.productId ? 'disabled' : ''}>
            <option value="">${!row.productId ? '请先选择产品' : (hasOptions ? '请选择事件或累计阶段' : '该产品暂无可用事件或开启中的累计阶段')}</option>
            ${merged.normalEvents.length ? `
              <optgroup label="普通事件奖励">
                ${merged.normalEvents.map(ev => `<option value="${escapeHtml(ev.value)}" ${row.eventType === ev.value ? 'selected' : ''}>${escapeHtml(ev.label)}</option>`).join('')}
              </optgroup>` : ''}
            ${merged.stageEvents.length ? `
              <optgroup label="累计阶段奖励（自动派生内部事件）">
                ${merged.stageEvents.map(st => `<option value="${escapeHtml(st.value)}" ${row.eventType === st.value ? 'selected' : ''}>${escapeHtml(st.label)}</option>`).join('')}
              </optgroup>` : ''}
            ${merged.disabledFallback ? `
              <optgroup label="历史已停用阶段（需重新选择）">
                <option value="${escapeHtml(merged.disabledFallback.value)}" selected>${escapeHtml(merged.disabledFallback.label)}</option>
              </optgroup>` : ''}
          </select>`;
      }

      return `
        <div class="task-row-card ${rowErr ? 'has-error' : ''}"${ruleAttr}>
          <div class="task-row-main">
            <span class="task-order-tag">${idx + 1}</span>
            <select class="form-select select-type" data-row-field="type" data-uid="${row.uid}" ${ro ? 'disabled' : ''}>
              <option value="">请选择类型</option>
              <option value="novice" ${row.type === 'novice' ? 'selected' : ''}>新手任务</option>
              <option value="partner" ${row.type === 'partner' ? 'selected' : ''}>推广任务</option>
            </select>
            ${eventControlHtml}
            <div class="row-actions">
              <button type="button" class="btn btn-sm" data-row-action="up" data-uid="${row.uid}" ${ro || idx === 0 ? 'disabled' : ''}>上移</button>
              <button type="button" class="btn btn-sm" data-row-action="down" data-uid="${row.uid}" ${ro || idx === act.taskRows.length - 1 ? 'disabled' : ''}>下移</button>
              <button type="button" class="btn btn-sm btn-danger-outline" data-row-action="del" data-uid="${row.uid}" ${ro || act.taskRows.length <= 1 ? 'disabled' : ''}>删除</button>
            </div>
          </div>
          ${row.type === 'partner' && row.eventType ? `
            <div class="task-row-meta">
              ${selectedStage ? `
                <span class="badge ${selectedStage.disabled ? 'badge-red' : 'badge-blue'}">${selectedStage.disabled ? '已停用阶段' : '累计阶段'} · ${escapeHtml(selectedStage.scopeText)}</span>
                ${selectedStage.targetAmount != null ? `<span class="badge badge-green">门槛 ₹${selectedStage.targetAmount.toLocaleString()}</span>` : ''}
                ${selectedStage.baseEventType ? `<span class="badge badge-gray">累计事件：${escapeHtml(DATA.EVENT_LABELS[selectedStage.baseEventType] || selectedStage.baseEventType)}</span>` : ''}
              ` : `<span class="badge badge-gray">普通单次事件</span>`}
            </div>` : ''}
          ${rowWarn ? `<div class="row-warn-text">${escapeHtml(rowWarn)}</div>` : ''}
          ${rowErr ? `<div class="row-err-text">${escapeHtml(rowErr)}</div>` : ''}
        </div>`;
    }).join('');

    return `
      <div class="admin-page">
        ${ro ? `
          <div class="banner banner-warn">
            <strong>只读视角：</strong>当前以非创建运营商身份查看全局活动「${escapeHtml(act.name)}」，所有助力任务配置与保存按钮已禁用。
          </div>` : ''}

        <div class="admin-card" data-rule="R-006">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">现金超级送 · 活动基础信息 <span class="badge badge-green">开启中 · ID #${act.id}</span></h3>
              <p class="admin-card-sub">好友端按助力任务顺序展示；已打开红包保留开包时规则快照（含阶段门槛与累计口径）。</p>
            </div>
            <div style="display:flex;gap:8px;">
              <button type="button" class="btn btn-primary" id="btn-save-activity" ${ro ? 'disabled' : ''}>保存活动配置</button>
            </div>
          </div>
          <div class="meta-grid">
            <div class="meta-item"><div class="meta-label">活动名称 / 归属</div><div class="meta-value">${escapeHtml(act.name)}（${escapeHtml(act.operator)}）</div></div>
            <div class="meta-item"><div class="meta-label">上线资格分界 (IST)</div><div class="meta-value">${escapeHtml(act.helpEligibleFrom)}</div></div>
            <div class="meta-item"><div class="meta-label">单次任务助力 / 好友上限</div><div class="meta-value">₹${act.taskRs.toFixed(2)} · 每好友限 ${act.taskLimit} 次</div></div>
            <div class="meta-item"><div class="meta-label">红包助力有效期</div><div class="meta-value">${act.assistHours} 小时</div></div>
          </div>
        </div>

        <div class="admin-card" data-rule="R-003">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">助力任务配置 <span class="badge badge-blue">共 ${act.taskRows.length} 项</span></h3>
              <p class="admin-card-sub">无需改动表单结构：选择「推广任务」并选定产品后，事件下拉自动分组展示普通事件与已开启的累计阶段奖励。</p>
            </div>
            <button type="button" class="btn btn-primary" id="btn-add-task-row" ${ro ? 'disabled' : ''}>+ 添加任务</button>
          </div>

          ${!validation.ok ? `
            <div class="banner banner-error" style="margin-bottom:12px;">
              <div><strong>配置校验未通过：</strong>${validation.errors.map(e => escapeHtml(e.message)).join('；')}</div>
            </div>` : ''}

          <div class="task-rows-wrap">${rowsHtml}</div>
        </div>

        <div class="admin-card" data-rule="R-004">
          <div class="admin-card-header">
            <div>
              <h3 class="admin-card-title">累计阶段助力结算口径（已锁定）</h3>
              <p class="admin-card-sub">后台配置阶段派生事件后，线上触发严格遵循以下核心口径；详细场景数值举例与产品侧防呆规则见右上角「需求文档」。</p>
            </div>
            <a class="btn btn-sm" href="prd.html#sec-stage-cases" target="_blank">查看 PRD 场景举例 ↗</a>
          </div>
          <div class="meta-grid">
            <div class="meta-item">
              <div class="meta-label">累计时间口径</div>
              <div class="meta-value">严格按「助力期内全新累计」</div>
              <div class="admin-card-sub">双账本物理隔离，助力前历史累计金额不计入助力进度，也不补算已达标旧阶段。</div>
            </div>
            <div class="meta-item" data-rule="R-005">
              <div class="meta-label">单好友幂等去重口径</div>
              <div class="meta-value">每好友同任务限触发 1 次助力</div>
              <div class="admin-card-sub">无论按推广员累计还是按被推广用户累计，同任务不重复加助力；总次数受每好友上限封顶。</div>
            </div>
          </div>
        </div>

        ${lastSavedPayload ? `
          <div class="banner banner-info" id="save-summary-banner">
            <div><strong>保存成功：</strong>当前活动已配置 ${lastSavedPayload.totalCount} 项助力任务（其中累计阶段任务 ${lastSavedPayload.stageCount} 项），新打开的红包将按本次顺序与规则生效。</div>
          </div>` : ''}
      </div>`;
  }

  function renderPrototype() {
    const mount = document.getElementById('product-mount');
    mount.classList.add('admin-mode');
    mount.innerHTML = renderAdminActivityConfig();
    bindPrototypeEvents();
    injectRuleMarkers();
  }

  function bindPrototypeEvents() {
    document.querySelectorAll('[data-row-field]').forEach(sel => {
      sel.addEventListener('change', () => {
        const uid = sel.getAttribute('data-uid');
        const field = sel.getAttribute('data-row-field');
        const row = state.activity.taskRows.find(r => r.uid === uid);
        if (!row) return;
        lastSavedPayload = null;
        if (field === 'type') {
          row.type = sel.value;
          row.noviceCode = row.type === 'novice' ? 'join_tg_channel' : '';
          row.productId = '';
          row.eventType = '';
        } else if (field === 'noviceCode') {
          row.noviceCode = sel.value;
        } else if (field === 'productId') {
          row.productId = sel.value ? Number(sel.value) : '';
          row.eventType = '';
        } else if (field === 'eventType') {
          row.eventType = sel.value;
        }
        renderAll();
      });
    });

    document.querySelectorAll('[data-row-action]').forEach(btn => {
      btn.addEventListener('click', () => {
        const uid = btn.getAttribute('data-uid');
        const action = btn.getAttribute('data-row-action');
        const idx = state.activity.taskRows.findIndex(r => r.uid === uid);
        if (idx < 0) return;

        if (action === 'up' && idx > 0) {
          const tmp = state.activity.taskRows[idx - 1];
          state.activity.taskRows[idx - 1] = state.activity.taskRows[idx];
          state.activity.taskRows[idx] = tmp;
          lastSavedPayload = null;
          renderAll();
        } else if (action === 'down' && idx < state.activity.taskRows.length - 1) {
          const tmp = state.activity.taskRows[idx + 1];
          state.activity.taskRows[idx + 1] = state.activity.taskRows[idx];
          state.activity.taskRows[idx] = tmp;
          lastSavedPayload = null;
          renderAll();
        } else if (action === 'del') {
          if (state.activity.taskRows.length <= 1) {
            showToast('至少保留 1 项助力任务');
            return;
          }
          openCustomModal({
            title: '确认删除该助力任务行？',
            bodyHtml: '<p>删除后仅影响新开红包，已开红包继续沿用开包时的规则快照。</p>',
            cancelText: '取消',
            confirmText: '确认删除',
            danger: true,
            onConfirm: () => {
              state.activity.taskRows = state.activity.taskRows.filter(r => r.uid !== uid);
              lastSavedPayload = null;
              showToast('已删除该任务行');
              renderAll();
            }
          });
        }
      });
    });

    const addRowBtn = document.getElementById('btn-add-task-row');
    if (addRowBtn) {
      addRowBtn.addEventListener('click', () => {
        state.activity.taskRows.push({
          uid: 't_' + (++state.nextUid),
          type: 'partner',
          noviceCode: '',
          productId: '',
          eventType: ''
        });
        lastSavedPayload = null;
        renderAll();
      });
    }

    const saveBtn = document.getElementById('btn-save-activity');
    if (saveBtn) {
      saveBtn.addEventListener('click', () => {
        const check = ENGINE.validateActivityTasks(state);
        if (!check.ok) {
          openCustomModal({
            title: '无法保存活动配置',
            bodyHtml: `<p style="color:#D70015;font-weight:600;">${escapeHtml(check.errors[0].message)}</p>`,
            confirmText: '去修正'
          });
          return;
        }
        const snap = ENGINE.buildRedPacketSnapshot(state);
        lastSavedPayload = {
          totalCount: snap.length,
          stageCount: snap.filter(s => s.stageRuleId).length
        };
        showToast('活动配置保存成功（新开红包生效，存量红包保留快照）');
        renderAll();
      });
    }
  }

  // ===== 方案 B：数字圆点标注与右侧规则栏 =====

  function injectRuleMarkers() {
    document.querySelectorAll('.rule-marker').forEach(el => el.remove());
    const pageRules = getSceneRules(currentScene);
    const numMap = new Map();
    pageRules.forEach((r, idx) => numMap.set(r.id, idx + 1));

    const mounted = new Set();
    document.querySelectorAll('#product-mount [data-rule]').forEach(target => {
      const rid = target.getAttribute('data-rule');
      if (!numMap.has(rid) || mounted.has(rid)) return;
      mounted.add(rid);
      const ruleObj = pageRules.find(r => r.id === rid);
      const marker = document.createElement('button');
      marker.type = 'button';
      marker.className = 'rule-marker';
      marker.setAttribute('data-marker-rule', rid);
      marker.title = `${rid} · ${ruleObj ? ruleObj.title : ''}`;
      marker.textContent = String(numMap.get(rid));
      marker.addEventListener('click', e => {
        e.stopPropagation();
        focusRule(rid);
      });
      target.appendChild(marker);
    });
  }

  function renderRuleCard(rule, numLabel, isCurrentPage) {
    const selectedClass = activeRuleId === rule.id ? ' selected' : '';
    const dotClass = isCurrentPage ? 'rule-num-dot' : 'rule-num-dot muted';
    const badgeClass = rule.change === '新增' ? 'badge badge-blue' : 'badge badge-amber';
    const logicItems = rule.logic.map(item => `<li>${escapeHtml(item)}</li>`).join('');
    return `
      <article class="rule-card${selectedClass}" id="rule-${rule.id}" data-rule-card="${rule.id}" data-rule-target="${rule.id}">
        <div class="rule-card-head">
          <span class="${dotClass}">${numLabel}</span>
          <span class="rule-card-title">${escapeHtml(rule.title)}</span>
          <span class="${badgeClass}">${escapeHtml(rule.change)}</span>
          <span class="rule-code-muted">${escapeHtml(rule.id)}</span>
        </div>
        <div class="rule-block">
          <div class="rule-block-label">触发条件</div>
          <div>${escapeHtml(rule.trigger)}</div>
        </div>
        <div class="rule-block">
          <div class="rule-block-label">核心逻辑</div>
          <ul class="rule-logic-list">${logicItems}</ul>
        </div>
        <div class="rule-exception">
          <div class="rule-exception-title">异常反馈</div>
          <div>${escapeHtml(rule.exception)}</div>
        </div>
        <div class="rule-gwt">
          <div><strong>前提：</strong>${escapeHtml(rule.gwt.given)}</div>
          <div><strong>操作：</strong>${escapeHtml(rule.gwt.when)}</div>
          <div><strong>结果：</strong>${escapeHtml(rule.gwt.then)}</div>
        </div>
      </article>`;
  }

  function renderRulesPanel() {
    const listEl = document.getElementById('rules-list');
    const pageRulesAll = getSceneRules(currentScene);
    const numMap = new Map();
    pageRulesAll.forEach((r, idx) => numMap.set(r.id, idx + 1));

    const matchFilter = r => ruleFilter === 'all' || r.change === ruleFilter;
    const currentFiltered = pageRulesAll.filter(matchFilter);
    const otherFiltered = RULES.filter(r => r.scene !== currentScene && matchFilter(r));

    document.getElementById('rules-count').textContent = String(currentFiltered.length);
    document.getElementById('current-rules-count').textContent = String(pageRulesAll.length);
    document.getElementById('all-rules-count').textContent = String(RULES.length);
    const badge = document.getElementById('mobile-rules-badge');
    if (badge) badge.textContent = String(currentFiltered.length);

    let html = '';
    if (ruleScope === 'current') {
      html = `<div class="rules-section-label">本页规则（${currentFiltered.length}）</div>`;
      html += currentFiltered.map(r => renderRuleCard(r, numMap.get(r.id), true)).join('');
      if (otherFiltered.length) {
        html += `<details class="other-rules-details">
          <summary>其他页面规则（${otherFiltered.length}，点击卡片可直达跳转）</summary>
          <div class="other-rules-list">
            ${otherFiltered.map(r => renderRuleCard(r, '·', false)).join('')}
          </div>
        </details>`;
      }
    } else {
      html = `<div class="rules-section-label">全部规则（${RULES.filter(matchFilter).length}）</div>`;
      html += RULES.filter(matchFilter).map(r => {
        const isCurr = r.scene === currentScene;
        return renderRuleCard(r, isCurr ? numMap.get(r.id) : '·', isCurr);
      }).join('');
    }

    listEl.innerHTML = html;
    listEl.querySelectorAll('[data-rule-card]').forEach(card => {
      card.addEventListener('click', () => {
        const rid = card.getAttribute('data-rule-card');
        focusRule(rid);
      });
    });
  }

  function clearHighlights() {
    document.querySelectorAll('.highlight-target').forEach(el => el.classList.remove('highlight-target'));
  }

  function focusRule(ruleId) {
    const rule = RULES.find(r => r.id === ruleId);
    if (!rule) return;
    activeRuleId = ruleId;

    if (rule.role !== currentRole || rule.scene !== currentScene) {
      currentRole = rule.role;
      currentScene = rule.scene;
      const presets = SCENE_STATES[currentScene] || [];
      if (presets.length) {
        applyStatePreset(currentScene, presets[0].id);
      }
      renderAll();
    } else {
      const targetExists = Boolean(document.querySelector(`#product-mount [data-rule="${ruleId}"]`));
      if (!targetExists) {
        applyStatePreset(currentScene, 'default');
        renderAll();
      } else {
        renderRulesPanel();
      }
    }

    clearHighlights();
    if (annotationsVisible) {
      const target = document.querySelector(`#product-mount [data-rule="${ruleId}"]`);
      if (target) {
        target.classList.add('highlight-target');
        if (typeof target.scrollIntoView === 'function') {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }
    }

    const card = document.querySelector(`[data-rule-card="${ruleId}"]`);
    if (card && typeof card.scrollIntoView === 'function') {
      card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }
  }

  function renderDemoControls() {
    const el = document.getElementById('demo-controls');
    if (!el) return;
    el.innerHTML = `
      <label style="display:inline-flex;align-items:center;gap:6px;">
        <span>后台权限视角：</span>
        <select class="form-select" id="demo-ro-select" style="width:auto;">
          <option value="edit"${!state.readOnlyMode ? ' selected' : ''}>创建运营商（可编辑）</option>
          <option value="readonly"${state.readOnlyMode ? ' selected' : ''}>非创建运营商（只读）</option>
        </select>
      </label>
      <span style="color:#6E6E73;font-size:12px;">演示声明：所有金额、阶段配置与回传均为本地离线演示数据。</span>`;

    const sel = document.getElementById('demo-ro-select');
    if (sel) {
      sel.addEventListener('change', () => {
        state.readOnlyMode = sel.value === 'readonly';
        currentStatePreset = state.readOnlyMode ? 'readonly' : 'default';
        renderAll();
      });
    }
  }

  function switchScene(roleId, sceneId) {
    currentRole = roleId;
    currentScene = sceneId;
    activeRuleId = null;
    const presets = SCENE_STATES[sceneId] || [];
    if (presets.length) {
      applyStatePreset(sceneId, presets[0].id);
    }
    renderAll();
  }

  function renderAll() {
    renderHeaderTabs();
    renderSceneNav();
    renderStateBar();
    renderPrototype();
    renderRulesPanel();
    renderDemoControls();
  }

  function initGlobalEvents() {
    document.querySelectorAll('.mode-tabs button[role="tab"]').forEach(btn => {
      btn.addEventListener('click', () => {
        const rid = btn.getAttribute('data-role');
        const firstScene = (SCENES[rid] || [])[0];
        if (firstScene) switchScene(rid, firstScene.id);
      });
    });

    const toggleAnn = document.getElementById('toggle-annotations');
    if (toggleAnn) {
      toggleAnn.addEventListener('click', () => {
        annotationsVisible = !annotationsVisible;
        document.body.classList.toggle('annotations-hidden', !annotationsVisible);
        toggleAnn.setAttribute('aria-pressed', annotationsVisible ? 'true' : 'false');
        toggleAnn.textContent = annotationsVisible ? '隐藏标注' : '显示标注';
        if (!annotationsVisible) clearHighlights();
      });
    }

    const resetBtn = document.getElementById('reset');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        state = DATA.createInitialState();
        lastSavedPayload = null;
        activeRuleId = null;
        switchScene('admin', 'activityConfig');
        showToast('已重置为初始演示状态');
      });
    }

    document.querySelectorAll('[data-rule-scope]').forEach(btn => {
      btn.addEventListener('click', () => {
        ruleScope = btn.getAttribute('data-rule-scope');
        document.querySelectorAll('[data-rule-scope]').forEach(b => b.classList.toggle('active', b === btn));
        renderRulesPanel();
      });
    });

    document.querySelectorAll('[data-rule-filter]').forEach(btn => {
      btn.addEventListener('click', () => {
        ruleFilter = btn.getAttribute('data-rule-filter');
        document.querySelectorAll('[data-rule-filter]').forEach(b => b.classList.toggle('active', b === btn));
        renderRulesPanel();
      });
    });

    // 手机端规则抽屉
    const mobileToggle = document.getElementById('mobile-rules-toggle');
    const mobileClose = document.getElementById('mobile-rules-close');
    const mobileBackdrop = document.getElementById('mobile-rules-backdrop');
    const rulesPanel = document.getElementById('rules-panel');
    const setDrawer = open => {
      if (!rulesPanel || !mobileBackdrop) return;
      rulesPanel.classList.toggle('mobile-open', open);
      mobileBackdrop.classList.toggle('visible', open);
    };
    if (mobileToggle) mobileToggle.addEventListener('click', () => setDrawer(true));
    if (mobileClose) mobileClose.addEventListener('click', () => setDrawer(false));
    if (mobileBackdrop) mobileBackdrop.addEventListener('click', () => setDrawer(false));

    // 可拖拽分隔条
    const resizer = document.getElementById('rules-resizer');
    if (resizer) {
      let saved = null;
      try {
        saved = window.localStorage ? window.localStorage.getItem('kama_rules_width') : null;
      } catch (_) {}
      if (saved) document.documentElement.style.setProperty('--rules-width', saved);

      resizer.addEventListener('dblclick', () => {
        document.documentElement.style.setProperty('--rules-width', '410px');
        try {
          if (window.localStorage) window.localStorage.setItem('kama_rules_width', '410px');
        } catch (_) {}
      });

      resizer.addEventListener('mousedown', e => {
        e.preventDefault();
        resizer.classList.add('dragging');
        const onMove = ev => {
          const maxW = Math.floor(window.innerWidth * 0.58);
          const next = Math.max(300, Math.min(maxW, window.innerWidth - ev.clientX));
          document.documentElement.style.setProperty('--rules-width', next + 'px');
          try {
            if (window.localStorage) window.localStorage.setItem('kama_rules_width', next + 'px');
          } catch (_) {}
        };
        const onUp = () => {
          resizer.classList.remove('dragging');
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });
    }

    // 模态框点击遮罩或 Esc 关闭
    const modalBackdrop = document.getElementById('custom-modal-backdrop');
    if (modalBackdrop) {
      modalBackdrop.addEventListener('click', e => {
        if (e.target === modalBackdrop) modalBackdrop.hidden = true;
      });
    }
    document.addEventListener('keydown', e => {
      if (e.key === 'Escape' && modalBackdrop && !modalBackdrop.hidden) {
        modalBackdrop.hidden = true;
      }
    });
  }

  function boot() {
    initGlobalEvents();
    applyStatePreset(currentScene, currentStatePreset);
    renderAll();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
