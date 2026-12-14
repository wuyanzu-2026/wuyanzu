(function () {
  'use strict';

  const DATA = window.KAMA_COMBINED_DATA;
  const ENGINE = window.KAMA_COMBINED_ENGINE;
  const RULES = window.PROTOTYPE_RULES || [];

  const ROLES = [
    { id: 'helper', label: '好友端' },
    { id: 'admin', label: '运营后台' }
  ];

  const SCENES = {
    helper: [
      { id: 'webLanding', index: '01', group: 'Web 承接', title: 'Web 下载页' },
      { id: 'androidRegister', index: '02', group: 'App 端', title: '注册页' },
      { id: 'androidHome', index: '03', group: 'App 端', title: '首页入口' },
      { id: 'androidPopup', index: '04', group: 'App 端', title: '活动弹窗' },
      { id: 'androidHub', index: '05', group: 'App 端', title: '活动页' }
    ],
    admin: [
      { id: 'activityConfig', index: '01', group: '现金超级送', title: '活动配置 · 助力任务' }
    ]
  };

  const SCENE_STATES = {
    webLanding: [
      { id: 'valid', label: '有效邀请' },
      { id: 'installed', label: '已安装唤端' },
      { id: 'ended', label: '好友红包已结束' },
      { id: 'invalid', label: '链接参数异常' }
    ],
    androidRegister: [
      { id: 'ready', label: '自动归因待注册' },
      { id: 'otp_sent', label: '已发验证码' },
      { id: 'already_registered', label: '手机号已注册' },
      { id: 'network_error', label: '网络异常' },
      { id: 'no_attribution', label: '无归因普通注册' }
    ],
    androidHome: [
      { id: 'enabled', label: '活动已开启（80px横幅）' },
      { id: 'disabled', label: '活动已关闭（无进行中红包隐藏）' },
      { id: 'closed_with_active', label: '活动已关闭（有未终态红包保留）' }
    ],
    androidPopup: [
      { id: 'first', label: '待开启' },
      { id: 'progress', label: '进行中' },
      { id: 'ready', label: '已满额' }
    ],
    androidHub: [
      { id: 'just_registered', label: '刚注册(落Help Friend)' },
      { id: 'my_unopened', label: 'My Reward(未开启红包)' },
      { id: 'my_opened', label: 'My Reward(已开启助力中)' },
      { id: 'help_failed', label: '帮好友(验证失败)' },
      { id: 'my_invited_c', label: '已邀请C(A→B→C独立)' },
      { id: 'help_done_hide_tab', label: '帮好友已满(收起双Tab)' }
    ],
    activityConfig: [
      { id: 'default', label: '默认配置（普通+阶段）' },
      { id: 'validation', label: '防重与跳选校验态' },
      { id: 'readonly', label: '只读视角（跨运营商）' }
    ]
  };

  let state = DATA.createInitialState();
  let currentRole = 'helper';
  let currentScene = 'webLanding';
  let currentStatePreset = 'valid';
  let ruleScope = 'current';
  let ruleFilter = 'all';
  let activeRuleId = null;
  let annotationsVisible = true;
  let lastSavedPayload = null;
  let hubActiveTab = 'help'; // 'my' | 'help'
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

    if (sceneId === 'webLanding') {
      state.helper = fresh.helper;
      state.helper.linkStatus = presetId;
      state.helper.inviterPacketStatus = presetId === 'ended' ? 'ended' : 'active';
      state.helper.attributionDetected = presetId !== 'invalid';
      return;
    }

    if (sceneId === 'androidRegister') {
      state.helper = fresh.helper;
      state.helper.apkDownloaded = true;
      state.helper.registerState = presetId;
      state.helper.attributionDetected = presetId !== 'no_attribution';
      return;
    }

    if (sceneId === 'androidHome') {
      state.helper = fresh.helper;
      state.helper.apkDownloaded = true;
      state.helper.attributionDetected = true;
      ENGINE.submitAndroidRegister(state);
      state.helper.homeActivityEnabled = presetId === 'enabled';
      if (presetId === 'closed_with_active') {
        ENGINE.openOwnRedPacket(state);
      }
      return;
    }

    if (sceneId === 'androidPopup') {
      state.helper = fresh.helper;
      state.helper.apkDownloaded = true;
      state.helper.attributionDetected = true;
      ENGINE.submitAndroidRegister(state);
      state.helper.homeActivityEnabled = true;
      state.helper.popupMode = presetId;
      if (presetId === 'progress') {
        ENGINE.openOwnRedPacket(state);
      } else if (presetId === 'ready') {
        ENGINE.openOwnRedPacket(state);
        state.helper.ownPacketProgressRs = state.helper.targetRs;
      }
      return;
    }

    if (sceneId === 'androidHub') {
      state.helper = fresh.helper;
      state.helper.apkDownloaded = true;
      state.helper.attributionDetected = true;
      ENGINE.submitAndroidRegister(state);
      hubActiveTab = 'help';
      if (presetId === 'just_registered') {
        hubActiveTab = 'help';
      } else if (presetId === 'my_unopened') {
        hubActiveTab = 'my';
      } else if (presetId === 'my_opened') {
        ENGINE.triggerHelperTask(state, 'ht_bank', 'completed');
        ENGINE.openOwnRedPacket(state);
        hubActiveTab = 'my';
      } else if (presetId === 'help_failed') {
        ENGINE.triggerHelperTask(state, 'ht_tg', 'failed');
        hubActiveTab = 'help';
      } else if (presetId === 'my_invited_c') {
        ENGINE.triggerHelperTask(state, 'ht_bank', 'completed');
        ENGINE.openOwnRedPacket(state);
        ENGINE.simulateFriendCAssist(state, 'Priya S.', 5.0);
        hubActiveTab = 'my';
      } else if (presetId === 'help_done_hide_tab') {
        ENGINE.triggerHelperTask(state, 'ht_tg', 'completed');
        ENGINE.triggerHelperTask(state, 'ht_bank', 'completed');
        ENGINE.triggerHelperTask(state, 'ht_umoney_s1', 'completed');
        ENGINE.openOwnRedPacket(state);
        hubActiveTab = 'my';
      }
      return;
    }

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

  // ===== C 端渲染（严格印度英文 + ₹ 卢比，零中文残留） =====

  function renderPhoneShell(innerHtml, isWeb) {
    const topBar = isWeb
      ? ''
      : `<div class="android-status-bar">
           <span>9:41</span>
           <div class="android-status-icons"><span>5G</span><span>Wi-Fi</span><span>92%</span></div>
         </div>`;

    return `
      <div class="phone-stage">
        <div class="phone-frame">
          <div id="phone-screen">
            ${topBar}
            ${innerHtml}
          </div>
        </div>
      </div>`;
  }

  function renderWebLanding() {
    const h = state.helper;
    const isEnded = h.linkStatus === 'ended';
    const isInvalid = h.linkStatus === 'invalid';
    const isInstalled = h.linkStatus === 'installed';

    let statusNotice = '';
    if (isEnded) {
      statusNotice = `<div class="kk-notice warn" data-rule="R-002" style="margin-bottom:0;">
        Your friend's reward has ended, but your own <strong>₹${h.targetRs.toFixed(0)}</strong> cash bonus is still ready!
      </div>`;
    } else if (isInvalid) {
      statusNotice = `<div class="kk-notice warn" data-rule="R-002" style="margin-bottom:0;">
        Invite link expired. Download ${escapeHtml(h.brandName)} to claim your own <strong>₹${h.targetRs.toFixed(0)}</strong> cash bonus!
      </div>`;
    } else {
      statusNotice = `<div class="kk-notice neutral" data-rule="R-002" style="margin-bottom:0;">
        Invited by <strong>${escapeHtml(h.inviterName)}</strong> (${escapeHtml(h.inviterMaskedPhone)}) · Your ₹${h.targetRs.toFixed(0)} cash bonus is waiting!
      </div>`;
    }

    const ctaText = isInstalled
      ? `Open App & Get ₹${h.targetRs.toFixed(0)}`
      : `Download App & Get ₹${h.targetRs.toFixed(0)}`;

    const html = `
      <div class="kk-brand-bar">
        <div class="kk-app-logo">KK</div>
        <div>
          <div class="kk-brand-name">${escapeHtml(h.brandName)}</div>
          <div class="kk-brand-sub">CASH SUPER REWARDS · Welcome Bonus</div>
        </div>
      </div>
      <div class="phone-scroll">
        ${statusNotice}
        <div class="kk-purple-hero" data-rule="R-001">
          <div class="kk-hero-eyebrow">YOUR ₹${h.targetRs.toFixed(0)} BONUS IS READY</div>
          <div class="kk-orb-badge"><div class="kk-orb-coin">₹</div></div>
          <p class="kk-hero-subline">Welcome gift on ${escapeHtml(h.brandName)}</p>
          <h2 class="kk-hero-h1"><span class="gold">₹${h.targetRs.toFixed(0)} Cash Reward</span><br>Ready to Claim!</h2>
          <p class="kk-hero-desc">Download the ${escapeHtml(h.brandName)} app &amp; sign up in 10 seconds to claim your ₹${h.targetRs.toFixed(0)} cash reward — and help your friend earn too.</p>
          <div class="kk-inner-glass">
            <div class="kk-glass-label">Your Welcome Cash Reward</div>
            <div class="kk-glass-amount">₹${h.targetRs.toFixed(2)}</div>
            <div class="kk-glass-foot">Direct to Wallet · Also boosts ${escapeHtml(h.inviterName)} when you sign up</div>
          </div>
          <div style="margin-top:14px;">
            <button type="button" class="kk-gold-btn" id="btn-download-apk">${escapeHtml(ctaText)}</button>
          </div>
        </div>

        <div class="kk-card">
          <div class="kk-step-list">
            <div>
              <div class="kk-step-head"><span class="kk-step-badge">1</span><span>Download &amp; Open the App</span></div>
              <p class="kk-step-body">Install ${escapeHtml(h.brandName)} from this page. Your ₹${h.targetRs.toFixed(0)} bonus is linked automatically.</p>
            </div>
            <div>
              <div class="kk-step-head"><span class="kk-step-badge">2</span><span>Sign Up with Mobile Number</span></div>
              <p class="kk-step-body">Verify with OTP in seconds to unlock your ₹${h.targetRs.toFixed(0)} reward and give your friend a free boost.</p>
            </div>
            <div>
              <div class="kk-step-head"><span class="kk-step-badge">3</span><span>Complete Goal &amp; Withdraw</span></div>
              <p class="kk-step-body">Finish simple tasks or invite friends, then withdraw ₹${h.targetRs.toFixed(2)} straight to your Wallet.</p>
            </div>
          </div>
        </div>

        <p class="kk-footnote">
          Cash rewards are added to your ${escapeHtml(h.brandName)} Wallet once claimed. Standard withdrawal terms apply.
        </p>
      </div>`;

    return renderPhoneShell(html, true);
  }

  function renderAndroidRegister() {
    const h = state.helper;
    const noAttr = !h.attributionDetected || h.registerState === 'no_attribution';
    const isOtpSent = h.registerState === 'otp_sent';
    const isAlready = h.registerState === 'already_registered';
    const isNetErr = h.registerState === 'network_error';

    const inviteBanner = noAttr
      ? `<div class="kk-notice neutral" data-rule="R-004" style="margin-bottom:0;">
           Welcome to ${escapeHtml(h.brandName)}! Sign up with your mobile number to start earning cash rewards.
         </div>`
      : `<div class="kk-purple-hero compact" data-rule="R-003">
           <div class="kk-packet-head-row">
             <span class="kk-hero-eyebrow" style="margin:0;">YOUR ₹${h.targetRs.toFixed(0)} BONUS IS READY</span>
             <span class="kk-packet-pill">Invite Applied</span>
           </div>
           <h2 class="kk-hero-h1" style="font-size:19px;">Sign Up &amp; Claim ₹${h.targetRs.toFixed(0)}</h2>
           <p class="kk-hero-desc" style="margin-bottom:0;">Verify your mobile number to unlock your ₹${h.targetRs.toFixed(2)} cash reward and automatically boost ${escapeHtml(h.inviterName)} (+₹${h.registerAssistConfigRs.toFixed(2)}).</p>
         </div>`;

    let feedbackBanner = '';
    if (isOtpSent) {
      feedbackBanner = `<div class="kk-notice green" style="margin-bottom:0;">OTP sent to +91 ${escapeHtml(h.registeredPhone)}. Valid for 5 mins.</div>`;
    } else if (isAlready) {
      feedbackBanner = `<div class="kk-notice warn" data-rule="R-004" style="margin-bottom:0;">This mobile number is already registered. Please log in instead.</div>`;
    } else if (isNetErr) {
      feedbackBanner = `<div class="kk-notice warn" style="margin-bottom:0;">Slow network. Your details are saved — please tap Sign Up again.</div>`;
    }

    const html = `
      <div class="native-topbar">
        <button type="button" class="native-back-btn" id="btn-back-web">← Back</button>
        <span class="native-title">Sign Up</span>
        <span style="width:52px;"></span>
      </div>
      <div class="phone-scroll">
        ${inviteBanner}
        ${feedbackBanner}
        <div class="kk-card" data-rule="${noAttr ? 'R-003' : 'R-004'}">
          <form class="kama-form" id="android-register-form">
            <div class="kama-field">
              <label for="reg-phone">Mobile Number (+91)</label>
              <input class="kama-input" id="reg-phone" type="text" value="${escapeHtml(h.registeredPhone)}" placeholder="Enter 10-digit mobile number">
            </div>
            <div class="kama-field">
              <label for="reg-otp">OTP</label>
              <div class="kama-input-row">
                <input class="kama-input" id="reg-otp" type="text" value="${isOtpSent ? '482916' : ''}" placeholder="Enter 6-digit OTP">
                <button type="button" class="kama-otp-btn" id="btn-send-otp">${isOtpSent ? 'Resend (48s)' : 'Get OTP'}</button>
              </div>
            </div>
            <div class="kama-field">
              <label for="reg-pass">Create Password</label>
              <input class="kama-input" id="reg-pass" type="password" value="Kama2026" placeholder="6-20 characters">
            </div>
            <button type="submit" class="kk-gold-btn" id="btn-submit-register">
              ${noAttr ? 'Sign Up Now' : `Sign Up & Get ₹${h.targetRs.toFixed(0)}`}
            </button>
          </form>
        </div>
      </div>`;

    return renderPhoneShell(html, false);
  }

  function buildHelpFriendContentHtml() {
    const h = state.helper;
    const isEnded = h.inviterPacketStatus === 'ended';
    const limitReached = h.taskAssistsUsed >= h.taskAssistLimit;
    const hasFailed = h.tasks.some(t => t.status === 'failed');
    const taskPct = Math.min(100, Math.round((h.taskAssistsUsed / h.taskAssistLimit) * 100));

    let noticeHtml = `<div class="kk-notice neutral">Complete any task below to help your friend earn +₹${h.taskAssistConfigRs.toFixed(2)} each time.</div>`;
    if (isEnded) {
      noticeHtml = `<div class="kk-notice warn">${escapeHtml(h.inviterName)}'s cash reward has ended. No more task helps can be added.</div>`;
    } else if (limitReached) {
      noticeHtml = `<div class="kk-notice warn">You have completed all ${h.taskAssistLimit} task helps for your friend!</div>`;
    } else if (hasFailed) {
      noticeHtml = `<div class="kk-notice warn">Membership not detected yet. Join the channel and tap Verify.</div>`;
    }

    const taskItemsHtml = h.tasks.map(t => {
      const done = t.status === 'completed';
      const failed = t.status === 'failed';
      const disabled = isEnded || (!done && limitReached);

      let btnLabel = 'GO';
      let btnClass = 'kk-go-btn';
      if (done) {
        btnLabel = 'Completed';
        btnClass += ' muted';
      } else if (isEnded) {
        btnLabel = 'Ended';
        btnClass += ' muted';
      } else if (limitReached) {
        btnLabel = 'Limit reached';
        btnClass += ' muted';
      } else if (failed) {
        btnLabel = 'Verify';
      }

      const subText = done
        ? `Completed! You helped your friend earn +₹${t.rewardRs.toFixed(2)}.`
        : t.subtitle;

      return `
        <div class="kk-task-item">
          <div class="kk-task-top">
            <div class="kk-task-icon ${escapeHtml(t.iconClass || 'app')}">${escapeHtml(t.iconBadge || 'GO')}</div>
            <div class="kk-task-info">
              <div class="kk-task-title">${escapeHtml(t.title)}</div>
              <div class="kk-task-sub">${escapeHtml(subText)}</div>
            </div>
            <div class="kk-task-amt">+₹${t.rewardRs.toFixed(2)}</div>
          </div>
          <button type="button" class="${btnClass}" data-helper-task="${t.id}" ${done || disabled ? 'disabled' : ''}>${btnLabel}</button>
        </div>`;
    }).join('');

    const recentTaskLogs = h.assistHistoryForA.filter(x => x.type === 'task');
    const recentActivityCard = recentTaskLogs.length
      ? `<div class="kk-card">
           <h3 class="kk-card-title">Recent activity : ${recentTaskLogs.length}</h3>
           <div class="kk-task-list" style="gap:8px;">
             ${recentTaskLogs.map(log => `
               <div class="kk-history-row">
                 <div>
                   <div class="kk-task-title" style="font-size:13px;">${escapeHtml(log.label)}</div>
                   <div class="kk-task-sub">${escapeHtml(log.time)}</div>
                 </div>
                 <span class="kk-done-green">Done</span>
               </div>`).join('')}
           </div>
         </div>`
      : '';

    return `
      <div class="kk-purple-hero">
        <div class="kk-orb-badge"><div class="kk-orb-check">✓</div></div>
        <h2 class="kk-hero-h1">Signed up<br>Helped <span class="gold">+₹${h.registerAssistGrantedRs.toFixed(2)}</span></h2>
        <div class="kk-inner-glass left">
          <div class="kk-glass-label" style="font-size:15px;font-weight:800;margin-bottom:4px;">Keep helping ${escapeHtml(h.inviterName)}</div>
          <div class="kk-glass-foot">Task helps completed: ${h.taskAssistsUsed} / ${h.taskAssistLimit}</div>
          <div class="kk-progress-track">
            <div class="kk-progress-fill" style="width:${taskPct}%"></div>
          </div>
          <div class="kk-glass-foot">+₹${h.taskAssistConfigRs.toFixed(2)} per task</div>
        </div>
      </div>

      <div class="kk-card" data-rule="R-006">
        <h3 class="kk-card-title">Tasks to help your friend</h3>
        ${noticeHtml}
        <div class="kk-task-list">
          ${taskItemsHtml}
        </div>
      </div>

      ${recentActivityCard}`;
  }

  function buildMyRewardUnopenedHtml() {
    const h = state.helper;
    return `
      <div class="kk-purple-hero" data-rule="R-007">
        <div class="kk-hero-eyebrow">CASH SUPER REWARDS</div>
        <div class="kk-orb-badge"><div class="kk-orb-coin">₹</div></div>
        <h2 class="kk-hero-h1">You have a <span class="gold">₹${h.targetRs.toFixed(2)}</span><br>cash reward!</h2>
        <p class="kk-hero-desc">Open now to unlock your starter progress and start your 24-hour countdown.</p>
        <div style="margin-top:12px;">
          <button type="button" class="kk-gold-btn" id="btn-open-own-packet">Open Cash Reward</button>
        </div>
      </div>

      <div class="kk-card" data-rule="R-008">
        <h3 class="kk-card-title">How it works</h3>
        <div class="kk-step-list">
          <div>
            <div class="kk-step-head"><span class="kk-step-badge">1</span><span>Open to start your 24h timer</span></div>
            <p class="kk-step-body">Your countdown starts only after you tap Open Cash Reward above.</p>
          </div>
          <div>
            <div class="kk-step-head"><span class="kk-step-badge">2</span><span>Invite friends &amp; reach ₹${h.targetRs.toFixed(2)}</span></div>
            <p class="kk-step-body">Share your invite link to get sign-up and task boosts toward your own goal.</p>
          </div>
          <div>
            <div class="kk-step-head"><span class="kk-step-badge">3</span><span>Claim straight to Wallet</span></div>
            <p class="kk-step-body">Once your goal is reached, claim ₹${h.targetRs.toFixed(2)} directly into your ${escapeHtml(h.brandName)} Wallet.</p>
          </div>
        </div>
      </div>`;
  }

  function buildMyRewardOpenedHtml() {
    const h = state.helper;
    const progress = h.ownPacketProgressRs;
    const remaining = Math.max(0, Math.round((h.targetRs - progress) * 100) / 100);
    const pct = Math.min(100, Math.round((progress / h.targetRs) * 100));

    const cListHtml = h.ownPacketAssistsFromC.length
      ? h.ownPacketAssistsFromC.map(item => `
          <div class="kk-history-row">
            <div>
              <div class="kk-task-title" style="font-size:13px;">${escapeHtml(item.friend)} <span class="kk-history-tag">Sign-up</span></div>
              <div class="kk-task-sub">${escapeHtml(item.time)}</div>
            </div>
            <div class="kk-task-amt">+ ₹${item.amountRs.toFixed(2)}</div>
          </div>`).join('')
      : `<p class="kk-card-sub">No friend helps yet. Invite new friends to sign up and complete tasks!</p>`;

    return `
      <div class="kk-purple-hero compact" data-rule="R-008">
        <div class="kk-packet-head-row">
          <span class="kk-hero-eyebrow" style="margin:0;">MY CASH REWARDS</span>
          <span class="kk-packet-pill">In progress</span>
        </div>
        <div class="kk-glass-foot">Current progress</div>
        <div class="kk-packet-big">₹${progress.toFixed(2)}</div>
        <div class="kk-progress-track">
          <div class="kk-progress-fill" style="width:${pct}%"></div>
        </div>
        <div class="kk-packet-foot">
          <span>Start ₹${h.ownPacketInitialRs.toFixed(2)}</span>
          <span>Goal ₹${h.targetRs.toFixed(2)}</span>
        </div>
      </div>

      <div class="kk-card" style="text-align:center;">
        <h3 class="kk-card-title" style="font-size:18px;">Only <span style="color:#A66B17;">₹${remaining.toFixed(2)}</span> more to claim</h3>
        <p class="kk-card-sub">Invite new friends to sign up and complete tasks.</p>

        <div class="kk-timer-box">
          <span class="kk-timer-label">TIME LEFT</span>
          <div class="kk-timer-blocks">
            <div class="kk-t-cell">00<span class="kk-t-unit">D</span></div>
            <div class="kk-t-cell">23<span class="kk-t-unit">H</span></div>
            <div class="kk-t-cell">59<span class="kk-t-unit">M</span></div>
            <div class="kk-t-cell">45<span class="kk-t-unit">S</span></div>
          </div>
        </div>

        <button type="button" class="kk-gold-btn" id="btn-invite-friend-c">Invite friends to help</button>

        <div class="kk-dual-grid" style="text-align:left;">
          <div class="kk-mini-cream">
            <div class="kk-mini-title">Sign-up help</div>
            <div class="kk-mini-sub">Max per new friend</div>
            <div class="kk-mini-amt">+₹${h.registerMaxDisplayRs.toFixed(0)}</div>
          </div>
          <div class="kk-mini-cream">
            <div class="kk-mini-title">Task help</div>
            <div class="kk-mini-sub">Up to ${h.taskAssistLimit} times</div>
            <div class="kk-mini-amt">+₹${h.taskAssistConfigRs.toFixed(0)}</div>
          </div>
        </div>
      </div>

      <div class="kk-card" data-rule="R-007">
        <h3 class="kk-card-title">Help history</h3>
        <div class="kk-task-list" style="gap:8px;margin-top:8px;">
          ${cListHtml}
        </div>
      </div>

      <div class="kk-card">
        <h3 class="kk-card-title">How to claim</h3>
        <p class="kk-card-sub">Once you reach ₹${h.targetRs.toFixed(2)}, tap Claim to receive the cash in your Wallet within 72 hours. Withdrawals follow standard Wallet rules.</p>
      </div>`;
  }

  function buildAndroidHomeInnerHtml(isPopupBackground) {
    const h = state.helper;
    const activityEnabled = h.homeActivityEnabled !== false;
    const hasActivePacket = h.ownPacketOpened && h.ownPacketProgressRs <= h.targetRs;
    const showBanner = activityEnabled || hasActivePacket;
    const bannerTag = !activityEnabled && hasActivePacket ? 'In Progress' : '₹120 Cash';
    const bannerCta = !activityEnabled && hasActivePacket ? 'Continue ›' : 'Explore ›';
    const bannerSub = h.ownPacketOpened
      ? `Current progress ₹${h.ownPacketProgressRs.toFixed(2)} / ₹${h.targetRs.toFixed(0)} · Tap to continue`
      : 'Invite friends & complete tasks to unlock ₹120';

    const bannerHtml = showBanner
      ? `<button type="button" class="kk-cash-banner" id="btn-home-cash-banner" ${isPopupBackground ? '' : 'data-rule="R-015"'} aria-label="Open Cash Super Rewards">
           <span class="kk-cash-banner-coin">₹</span>
           <span class="kk-cash-banner-copy">
             <span class="kk-cash-banner-title">
               <span>Cash Super Rewards</span>
               <span class="kk-cash-banner-tag">${bannerTag}</span>
             </span>
             <span class="kk-cash-banner-sub">${escapeHtml(bannerSub)}</span>
           </span>
           <span class="kk-cash-banner-cta">${bannerCta}</span>
         </button>`
      : '';

    return `
      <div class="kk-home-shell"${!showBanner && !isPopupBackground ? ' data-rule="R-015"' : ''}>
        <div class="kk-home-topbar">
          <div class="kk-home-brand">
            <strong>Kamaai</strong>
            <span>KENDRA</span>
          </div>
          <span class="kk-home-wallet-pill">Wallet ₹245.50</span>
        </div>

        <div class="kk-home-scroll">
          <div class="kk-home-hero">
            <div class="kk-home-hero-kicker">Featured Partner Program</div>
            <h2 class="kk-home-hero-title">Promote apps.<br>Grow your daily earnings.</h2>
            <p class="kk-home-hero-sub">Instant UPI &amp; bank withdrawal directly from Wallet.</p>
          </div>

          ${bannerHtml}

          <div class="kk-home-quick-grid">
            <div class="kk-home-quick-card">
              <span class="kk-home-quick-icon">★</span>
              <div>
                <div class="kk-home-quick-title">Ranking List</div>
                <div class="kk-home-quick-sub">Top earners today</div>
              </div>
            </div>
            <div class="kk-home-quick-card">
              <span class="kk-home-quick-icon">₹</span>
              <div>
                <div class="kk-home-quick-title">Bounty Tasks</div>
                <div class="kk-home-quick-sub">Daily bonus pool</div>
              </div>
            </div>
          </div>

          <div class="kk-home-sec-head">
            <h3 class="kk-home-sec-title">Trending Tasks</h3>
            <span class="kk-home-sec-more">View all ›</span>
          </div>

          <div class="kk-home-task-row">
            <div class="kk-task-icon umoney">U</div>
            <div class="kk-task-info">
              <div class="kk-task-title">UMoney Partner Payout</div>
              <div class="kk-task-sub">Stage rewards up to ₹100 per invite</div>
            </div>
            <div class="kk-task-amt">+₹100</div>
          </div>

          <div class="kk-home-task-row">
            <div class="kk-task-icon partner">BC</div>
            <div class="kk-task-info">
              <div class="kk-task-title">BC567 Recharge Sprint</div>
              <div class="kk-task-sub">Multi-stage cumulative commission</div>
            </div>
            <div class="kk-task-amt">+₹170</div>
          </div>
        </div>

        <div class="kk-home-tabbar" aria-label="Bottom Navigation">
          <div class="kk-home-tabitem active"><span class="kk-home-tabdot">●</span><span>Home</span></div>
          <div class="kk-home-tabitem"><span class="kk-home-tabdot">○</span><span>Tasks</span></div>
          <div class="kk-home-tabitem"><span class="kk-home-tabdot">○</span><span>Team</span></div>
          <div class="kk-home-tabitem"><span class="kk-home-tabdot">○</span><span>Wallet</span></div>
        </div>
      </div>`;
  }

  function renderAndroidHome() {
    return renderPhoneShell(buildAndroidHomeInnerHtml(false), false);
  }

  function buildPopupCashArtSvg() {
    return `
      <svg viewBox="0 0 180 140" fill="none" aria-hidden="true">
        <defs>
          <radialGradient id="kkGlow" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stop-color="#F7EEFF" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="#FFFFFF" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="kkGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FFF2A6"/>
            <stop offset="50%" stop-color="#F8C23B"/>
            <stop offset="100%" stop-color="#C97D0C"/>
          </linearGradient>
        </defs>
        <circle cx="90" cy="70" r="64" fill="url(#kkGlow)"/>
        <!-- Green banknote -->
        <g transform="rotate(-24 54 66)">
          <rect x="34" y="28" width="44" height="72" rx="4" fill="#BBD4BE" stroke="#6E8E72" stroke-width="1.5"/>
          <rect x="39" y="33" width="34" height="62" rx="2" fill="#D5E8D7" stroke="#85A78A" stroke-width="1"/>
          <text x="56" y="64" text-anchor="middle" font-size="18" font-weight="800" fill="#46634A">₹</text>
        </g>
        <!-- Purple banknote -->
        <g transform="rotate(-4 86 58)">
          <rect x="64" y="18" width="46" height="76" rx="4" fill="#D6A9DC" stroke="#885891" stroke-width="1.5"/>
          <rect x="69" y="23" width="36" height="66" rx="2" fill="#EAD0EE" stroke="#9F6FA8" stroke-width="1"/>
          <text x="87" y="54" text-anchor="middle" font-size="20" font-weight="800" fill="#492751">₹</text>
        </g>
        <!-- Stone banknote -->
        <g transform="rotate(18 118 62)">
          <rect x="96" y="22" width="48" height="78" rx="4" fill="#D5C8BC" stroke="#807166" stroke-width="1.5"/>
          <rect x="101" y="27" width="38" height="68" rx="2" fill="#E8DFD7" stroke="#9A8B7E" stroke-width="1"/>
          <text x="120" y="60" text-anchor="middle" font-size="22" font-weight="800" fill="#453A31">₹</text>
        </g>
        <!-- Left coin stack -->
        <ellipse cx="64" cy="108" rx="22" ry="8" fill="#B87009"/>
        <rect x="42" y="96" width="44" height="12" fill="url(#kkGold)"/>
        <ellipse cx="64" cy="96" rx="22" ry="8" fill="#FFE68A" stroke="#C97D0C" stroke-width="1.2"/>
        <rect x="42" y="84" width="44" height="12" fill="url(#kkGold)"/>
        <ellipse cx="64" cy="84" rx="22" ry="8" fill="#FFE68A" stroke="#C97D0C" stroke-width="1.2"/>
        <text x="64" y="88" text-anchor="middle" font-size="11" font-weight="900" fill="#9E5A06">₹</text>
        <!-- Middle tall coin stack -->
        <ellipse cx="96" cy="106" rx="20" ry="7.5" fill="#B87009"/>
        <rect x="76" y="70" width="40" height="36" fill="url(#kkGold)"/>
        <ellipse cx="96" cy="94" rx="20" ry="7" fill="none" stroke="#C97D0C" stroke-width="1"/>
        <ellipse cx="96" cy="82" rx="20" ry="7" fill="none" stroke="#C97D0C" stroke-width="1"/>
        <ellipse cx="96" cy="70" rx="20" ry="7.5" fill="#FFE894" stroke="#C97D0C" stroke-width="1.2"/>
        <text x="96" y="74" text-anchor="middle" font-size="11" font-weight="900" fill="#9E5A06">₹</text>
        <!-- Front standing gold coin -->
        <circle cx="118" cy="102" r="24" fill="#C97D0C"/>
        <circle cx="115" cy="102" r="23" fill="url(#kkGold)" stroke="#FFF2A6" stroke-width="1.5"/>
        <circle cx="115" cy="102" r="17" fill="none" stroke="#B87009" stroke-width="1.3" stroke-dasharray="2 2"/>
        <text x="115" y="110" text-anchor="middle" font-size="22" font-weight="900" fill="#9E5A06">₹</text>
        <!-- Sparkles -->
        <path d="M26 44 L28 38 L30 44 L36 46 L30 48 L28 54 L26 48 L20 46 Z" fill="#F8C23B"/>
        <path d="M150 56 L151.5 51 L153 56 L158 57.5 L153 59 L151.5 64 L150 59 L145 57.5 Z" fill="#F8C23B"/>
        <path d="M52 14 L53.5 9 L55 14 L60 15.5 L55 17 L53.5 22 L52 17 L47 15.5 Z" fill="#F8C23B"/>
      </svg>`;
  }

  function renderAndroidPopup() {
    const h = state.helper;
    const mode = h.popupMode || 'first';
    const gap = Math.max(0, h.targetRs - (h.ownPacketOpened ? h.ownPacketProgressRs : h.ownPacketInitialRs));

    let bodyContent = '';
    if (mode === 'first') {
      bodyContent = `
        <h2 class="kk-popup-title" id="kk-popup-title">You have a ₹${h.targetRs.toFixed(2)}<br>cash reward!</h2>
        <p class="kk-popup-desc">Open now to unlock your starter progress and start your 24-hour countdown.</p>
        <button type="button" class="kk-popup-btn" id="btn-popup-cta">Open Cash Reward</button>`;
    } else if (mode === 'progress') {
      bodyContent = `
        <div class="kk-popup-status-pill"><span class="kk-popup-status-dot"></span><span>In progress</span></div>
        <div class="kk-popup-amount-go" id="kk-popup-title">₹${gap.toFixed(2)} to go</div>
        <p class="kk-popup-desc">Invite more friends to reach your goal</p>
        <button type="button" class="kk-popup-btn" id="btn-popup-cta">View my reward</button>
        <p class="kk-popup-foot">Claimed rewards go directly to your Wallet.</p>`;
    } else {
      bodyContent = `
        <h2 class="kk-popup-title" id="kk-popup-title">Goal reached! Claim now</h2>
        <p class="kk-popup-desc">Tap below to view your reward and claim to your Wallet.</p>
        <button type="button" class="kk-popup-btn" id="btn-popup-cta">View my reward</button>
        <p class="kk-popup-foot">Claimed rewards go directly to your Wallet.</p>`;
    }

    const html = `
      <div class="kk-popup-scene">
        <div class="kk-popup-bg" aria-hidden="true">${buildAndroidHomeInnerHtml(true)}</div>
        <div class="kk-popup-backdrop" role="dialog" aria-modal="true" aria-labelledby="kk-popup-title">
          <div class="kk-popup-card" data-rule="R-016">
            <div class="kk-popup-header">
              <span class="kk-popup-kicker">CASH SUPER REWARDS</span>
              <button type="button" class="kk-popup-close" id="btn-popup-close" aria-label="Close activity popup">×</button>
            </div>
            <div class="kk-popup-art">${buildPopupCashArtSvg()}</div>
            ${bodyContent}
          </div>
        </div>
      </div>`;

    return renderPhoneShell(html, false);
  }

  // 定稿方案 A：统一活动页 + 顶部双 Tab（My Reward 在前，Help Friend 在后）
  function renderAndroidHub() {
    const h = state.helper;
    const remainingTasks = Math.max(0, h.taskAssistLimit - h.taskAssistsUsed);
    const showDualTabs = h.inviterPacketStatus !== 'ended' && remainingTasks > 0;
    const activeTab = showDualTabs ? hubActiveTab : 'my';

    const tabsHtml = showDualTabs
      ? `<div class="kk-seg-tabs" role="tablist" aria-label="Reward View Switch" data-rule="R-005">
           <button type="button" class="kk-seg-btn${activeTab === 'my' ? ' active' : ''}" data-hub-tab="my">
             <span>My Reward</span>
             ${!h.ownPacketOpened ? '<span class="kk-seg-badge">New</span>' : ''}
           </button>
           <button type="button" class="kk-seg-btn${activeTab === 'help' ? ' active' : ''}" data-hub-tab="help">
             <span>Help Friend</span>
             <span class="kk-seg-badge">${remainingTasks}</span>
           </button>
         </div>`
      : '';

    let bodyHtml = '';
    if (activeTab === 'help') {
      bodyHtml = buildHelpFriendContentHtml();
    } else if (!h.ownPacketOpened) {
      bodyHtml = buildMyRewardUnopenedHtml();
    } else {
      bodyHtml = buildMyRewardOpenedHtml();
    }

    const html = `
      <div class="native-topbar"${!showDualTabs ? ' data-rule="R-005"' : ''}>
        <button type="button" class="native-back-btn" id="btn-back-register">←</button>
        <span class="native-title">Cash Super Rewards</span>
        <span style="width:36px;"></span>
      </div>
      ${tabsHtml}
      <div class="phone-scroll">
        ${bodyHtml}
      </div>`;

    return renderPhoneShell(html, false);
  }

  // ===== 02 运营后台渲染（100% 对齐 2026-12-12 视觉与结构规范） =====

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
      const ruleAttr = idx === 2 ? ' data-rule="R-009"' : (idx === 3 ? ' data-rule="R-010"' : '');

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
                <span class="badge badge-blue">累计阶段 · ${escapeHtml(selectedStage.scopeText)}</span>
                <span class="badge badge-green">门槛 ₹${selectedStage.targetAmount.toLocaleString()}</span>
                <span class="badge badge-gray">累计事件：${escapeHtml(DATA.EVENT_LABELS[selectedStage.baseEventType] || selectedStage.baseEventType)}</span>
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

        <div class="admin-card" data-rule="R-014">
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

        <div class="admin-card" data-rule="R-011">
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

        <div class="admin-card" data-rule="R-012">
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
              <div class="admin-card-sub">助力前历史累计金额不计入助力进度，也不补算已达标旧阶段。</div>
            </div>
            <div class="meta-item" data-rule="R-013">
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
    const isAdmin = currentRole === 'admin';
    mount.classList.toggle('admin-mode', isAdmin);

    if (currentScene === 'webLanding') {
      mount.innerHTML = renderWebLanding();
    } else if (currentScene === 'androidRegister') {
      mount.innerHTML = renderAndroidRegister();
    } else if (currentScene === 'androidHome') {
      mount.innerHTML = renderAndroidHome();
    } else if (currentScene === 'androidPopup') {
      mount.innerHTML = renderAndroidPopup();
    } else if (currentScene === 'androidHub') {
      mount.innerHTML = renderAndroidHub();
    } else {
      mount.innerHTML = renderAdminActivityConfig();
    }

    bindPrototypeEvents();
    injectRuleMarkers();
  }

  function bindPrototypeEvents() {
    // 1. Web 下载页
    const dlBtn = document.getElementById('btn-download-apk');
    const handleDownload = () => {
      const res = ENGINE.triggerApkDownload(state);
      showToast(res.attributed ? '动态打包 APK 已就绪（已自动注入邀请归因），正在进入原生安卓注册页' : '标准安卓安装包已就绪，正在进入原生安卓注册页');
      currentScene = 'androidRegister';
      currentStatePreset = res.attributed ? 'ready' : 'no_attribution';
      state.helper.registerState = currentStatePreset;
      renderAll();
    };
    if (dlBtn) dlBtn.addEventListener('click', handleDownload);

    // 2. 原生安卓注册页
    const backWeb = document.getElementById('btn-back-web');
    if (backWeb) {
      backWeb.addEventListener('click', () => switchScene('helper', 'webLanding'));
    }
    const otpBtn = document.getElementById('btn-send-otp');
    if (otpBtn) {
      otpBtn.addEventListener('click', () => {
        state.helper.registerState = 'otp_sent';
        currentStatePreset = 'otp_sent';
        showToast('验证码已发送（演示环境）');
        renderAll();
      });
    }
    const regForm = document.getElementById('android-register-form');
    if (regForm) {
      regForm.addEventListener('submit', e => {
        e.preventDefault();
        const phoneInput = document.getElementById('reg-phone');
        if (phoneInput && phoneInput.value.trim()) {
          state.helper.registeredPhone = phoneInput.value.trim();
        }
        const res = ENGINE.submitAndroidRegister(state);
        if (!res.ok) {
          showToast(res.message);
          return;
        }
        showToast(res.grantedRs > 0 ? `注册成功！已自动为好友助力 ₹${res.grantedRs.toFixed(2)}` : '注册成功！');
        currentScene = 'androidHub';
        currentStatePreset = 'just_registered';
        hubActiveTab = 'help';
        renderAll();
      });
    }

    // 2.5 App 首页入口 & 活动弹窗事件
    const homeBannerBtn = document.getElementById('btn-home-cash-banner');
    if (homeBannerBtn) {
      homeBannerBtn.addEventListener('click', () => {
        hubActiveTab = 'my';
        currentScene = 'androidHub';
        currentStatePreset = state.helper.ownPacketOpened ? 'my_opened' : 'my_unopened';
        showToast('从首页横幅进入活动页，默认落入 My Reward');
        renderAll();
      });
    }

    const popupCloseBtn = document.getElementById('btn-popup-close');
    if (popupCloseBtn) {
      popupCloseBtn.addEventListener('click', () => {
        currentScene = 'androidHome';
        currentStatePreset = 'enabled';
        showToast('已关闭活动弹窗，返回 App 首页（未提前计时）');
        renderAll();
      });
    }

    const popupCtaBtn = document.getElementById('btn-popup-cta');
    if (popupCtaBtn) {
      popupCtaBtn.addEventListener('click', () => {
        const mode = state.helper.popupMode || 'first';
        if (mode === 'first' && !state.helper.ownPacketOpened) {
          ENGINE.openOwnRedPacket(state);
          showToast('已通过活动弹窗开启本人红包，24 小时倒计时开始');
        } else {
          showToast('正在前往活动页 My Reward');
        }
        hubActiveTab = 'my';
        currentScene = 'androidHub';
        currentStatePreset = 'my_opened';
        renderAll();
      });
    }

    // 3. 统一活动页（My Reward | Help Friend 双 Tab）事件
    const backReg = document.getElementById('btn-back-register');
    if (backReg) {
      backReg.addEventListener('click', () => switchScene('helper', 'androidRegister'));
    }

    document.querySelectorAll('[data-hub-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        const nextTab = btn.getAttribute('data-hub-tab');
        hubActiveTab = nextTab;
        if (nextTab === 'my') {
          currentStatePreset = state.helper.ownPacketOpened ? 'my_opened' : 'my_unopened';
        } else {
          currentStatePreset = 'just_registered';
        }
        renderAll();
      });
    });

    document.querySelectorAll('[data-helper-task]').forEach(btn => {
      btn.addEventListener('click', () => {
        const tid = btn.getAttribute('data-helper-task');
        const res = ENGINE.triggerHelperTask(state, tid, 'completed');
        showToast(res.ok ? `任务完成，已为好友助力 +₹${res.grantedRs.toFixed(2)}` : res.message);
        renderAll();
      });
    });

    const openOwnBtn = document.getElementById('btn-open-own-packet');
    if (openOwnBtn) {
      openOwnBtn.addEventListener('click', () => {
        const res = ENGINE.openOwnRedPacket(state);
        if (res.ok) {
          showToast(res.reopened ? '已恢复本人红包' : '已开启本人红包，24 小时倒计时开始');
          hubActiveTab = 'my';
          currentStatePreset = 'my_opened';
          renderAll();
        }
      });
    }

    const inviteCBtn = document.getElementById('btn-invite-friend-c');
    if (inviteCBtn) {
      inviteCBtn.addEventListener('click', () => {
        const res = ENGINE.simulateFriendCAssist(state, 'Priya S.', 5.0);
        if (res.ok) {
          showToast(`新好友 C 注册助力 +₹${res.grantedRs.toFixed(2)}（仅计入 B 本人红包，不改写 A→B 归属）`);
          currentStatePreset = 'my_invited_c';
          renderAll();
        }
      });
    }

    // 5. 运营后台事件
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
      if (currentScene === 'androidHub') {
        if (ruleId === 'R-006') applyStatePreset('androidHub', 'just_registered');
        else if (ruleId === 'R-007') applyStatePreset('androidHub', 'my_unopened');
        else if (ruleId === 'R-008') applyStatePreset('androidHub', 'my_opened');
      }
      renderAll();
    } else {
      if (currentScene === 'androidHub') {
        if (ruleId === 'R-006' && hubActiveTab !== 'help') {
          applyStatePreset('androidHub', 'just_registered');
          renderAll();
        } else if (ruleId === 'R-007' && (hubActiveTab !== 'my' || state.helper.ownPacketOpened)) {
          applyStatePreset('androidHub', 'my_unopened');
          renderAll();
        } else if (ruleId === 'R-008' && (hubActiveTab !== 'my' || !state.helper.ownPacketOpened)) {
          applyStatePreset('androidHub', 'my_opened');
          renderAll();
        } else {
          renderRulesPanel();
        }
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
      <span style="color:#6E6E73;font-size:12px;">演示声明：所有金额、归因、下载与回传均为本地离线演示数据。</span>`;

    const sel = document.getElementById('demo-ro-select');
    if (sel) {
      sel.addEventListener('change', () => {
        state.readOnlyMode = sel.value === 'readonly';
        if (currentScene === 'activityConfig') {
          currentStatePreset = state.readOnlyMode ? 'readonly' : 'default';
        }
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
        switchScene('helper', 'webLanding');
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
