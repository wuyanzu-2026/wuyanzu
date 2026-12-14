(function (root) {
  'use strict';

  const SCOPE_LABELS = {
    promoter: '按推广员累计',
    product_user: '按被推广用户累计'
  };

  const EVENT_LABELS = {
    register: '注册',
    active: '活跃',
    deposit_success: '充值成功',
    withdraw_success: '提现成功',
    task_success: '做任务成功',
    bet_success: '下注成功',
    usdt_task_success: 'usdt代付任务',
    first_task_success: '新手任务奖励',
    first_deposit_success: '首充成功',
    phone_bind_success: '绑定手机',
    deposit_order: '充值下单',
    email_open: '打开邮件',
    bet_100_success: '下注100',
    second_deposit_success: '二充成功',
    third_deposit_success: '三充成功',
    payout_success: '代付成功（含 USDT）'
  };

  const NOVICE_TASKS = [
    { code: 'join_tg_channel', label: '加入官方 Telegram 频道 (join_tg_channel)' },
    { code: 'bind_bank', label: '绑定提现银行卡 (bind_bank)' },
    { code: 'invite_paying_users', label: '邀请 5 位付费玩家 (invite_paying_users)' }
  ];

  function createHelperTasks() {
    return [
      {
        id: 'ht_tg',
        title: 'Join Our Telegram Channel',
        subtitle: 'Complete this task to help your friend earn +₹2.00.',
        rewardRs: 2,
        actionMode: 'external_verify',
        iconBadge: 'TG',
        iconClass: 'tg',
        ctaLabel: 'GO',
        status: 'idle',
        statusNote: ''
      },
      {
        id: 'ht_bank',
        title: 'Bind Withdrawal Bank Account',
        subtitle: 'Complete directly inside Kamaai Kendra to earn +₹2.00.',
        rewardRs: 2,
        actionMode: 'native_in_app',
        iconBadge: 'APP',
        iconClass: 'app',
        ctaLabel: 'GO',
        status: 'idle',
        statusNote: ''
      },
      {
        id: 'ht_umoney_s1',
        title: 'Complete a task on UMoney',
        subtitle: 'Complete this task to help your friend earn +₹2.00.',
        rewardRs: 2,
        actionMode: 'partner_stage',
        iconBadge: 'U',
        iconClass: 'umoney',
        ctaLabel: 'GO',
        status: 'idle',
        statusNote: ''
      },
      {
        id: 'ht_bc567_s1',
        title: 'Complete a task on BC567 (Stage 1)',
        subtitle: 'Reach ₹100 recharge during assist window for +₹2.00.',
        rewardRs: 2,
        actionMode: 'partner_stage',
        iconBadge: 'BC',
        iconClass: 'partner',
        ctaLabel: 'GO',
        status: 'idle',
        statusNote: ''
      }
    ];
  }

  function createInitialState() {
    return {
      // ===== 01 好友端（外部 Web 下载页 + 原生安卓） =====
      helper: {
        brandName: 'Kamaai Kendra',
        inviterName: 'Rahul K.',
        inviterMaskedPhone: '98****41',
        cycleLabel: 'Cycle 12',
        operatorName: 'Global Default',
        targetRs: 120,
        inviterProgressRs: 96.0,
        inviterPacketStatus: 'active', // active | ended
        linkStatus: 'valid', // valid | installed | ended | invalid
        apkDownloaded: false,
        attributionDetected: true, // 动态打包 APK 注入归因凭证自动识别
        registerState: 'ready', // ready | otp_sent | already_registered | network_error | no_attribution
        registered: false,
        registeredPhone: '9876543210',
        referrerLocked: null,
        registerAssistGrantedRs: 0,
        registerAssistConfigRs: 3.0,
        registerMaxDisplayRs: 6.0,
        taskAssistConfigRs: 2.0,
        taskAssistLimit: 3,
        taskAssistsUsed: 0,
        tasks: createHelperTasks(),
        ownPacketQualified: false,
        ownPacketOpened: false,
        ownPacketInitialRs: 38.88,
        ownPacketProgressRs: 0,
        ownPacketRemainingHours: 24,
        ownPacketAssistsFromC: [],
        assistHistoryForA: []
      },

      // ===== 02 运营后台（助力任务融合累计阶段） =====
      operatorScope: 'global',
      readOnlyMode: false,
      activity: {
        id: 54,
        name: 'Cash Super Rewards',
        operator: '全局活动',
        enabled: true,
        startAt: '2026-12-11 18:30',
        endAt: '2027-12-11 18:30',
        helpEligibleFrom: '2026-12-11 18:30',
        initialRs: 20,
        targetRs: 120,
        taskRs: 15,
        assistHours: 24,
        taskLimit: 5,
        taskRows: [
          { uid: 't1', type: 'novice', noviceCode: 'join_tg_channel', productId: '', eventType: '' },
          { uid: 't2', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_success' },
          { uid: 't3', type: 'partner', noviceCode: '', productId: 8, eventType: 'deposit_stage:64' },
          { uid: 't4', type: 'partner', noviceCode: '', productId: 12, eventType: 'deposit_stage:73' }
        ]
      },
      otherActivities: [
        {
          id: 58,
          name: 'Diwali Bonus Sprint',
          operator: '杭州团队',
          enabled: true,
          taskRefs: [{ productId: 8, eventType: 'deposit_stage:65' }]
        },
        {
          id: 41,
          name: 'Old Nov Cash Gift (已关闭)',
          operator: 'YLan',
          enabled: false,
          taskRefs: [{ productId: 8, eventType: 'deposit_stage:66' }]
        }
      ],
      products: [
        {
          id: 8,
          name: 'BC567',
          category: '游戏',
          depositStageScope: 'promoter',
          rewardEvents: [
            { eventType: 'deposit_success', label: '充值成功', enabled: true, desc: '首次有效充值奖励' }
          ],
          stageRules: [
            {
              ruleId: 64,
              stageNo: 1,
              eventType: 'deposit_success',
              targetAmount: 100,
              rewardAmount: 20,
              enabled: true,
              title: 'Stage 1: Recharge ₹100',
              tutorialCount: 2
            },
            {
              ruleId: 65,
              stageNo: 2,
              eventType: 'deposit_success',
              targetAmount: 500,
              rewardAmount: 50,
              enabled: true,
              title: 'Stage 2: Recharge ₹500',
              tutorialCount: 1
            },
            {
              ruleId: 66,
              stageNo: 3,
              eventType: 'deposit_success',
              targetAmount: 1000,
              rewardAmount: 100,
              enabled: true,
              title: 'Stage 3: Recharge ₹1,000',
              tutorialCount: 0
            }
          ]
        },
        {
          id: 12,
          name: 'UMoney',
          category: '应用',
          depositStageScope: 'product_user',
          rewardEvents: [
            { eventType: 'usdt_task_success', label: 'usdt代付任务', enabled: true, desc: '首次代付任务奖励' }
          ],
          stageRules: [
            {
              ruleId: 73,
              stageNo: 1,
              eventType: 'payout_success',
              targetAmount: 10000,
              rewardAmount: 100,
              enabled: true,
              title: 'Invited user successfully paid ₹10,000',
              tutorialCount: 3
            }
          ]
        },
        {
          id: 15,
          name: 'AF.GAME',
          category: '游戏',
          depositStageScope: 'promoter',
          rewardEvents: [
            { eventType: 'register', label: '注册', enabled: true, desc: '注册奖励' },
            { eventType: 'deposit_success', label: '充值成功', enabled: true, desc: '充值奖励' },
            { eventType: 'bet_success', label: '下注成功', enabled: true, desc: '下注奖励' }
          ],
          stageRules: []
        },
        {
          id: 24,
          name: 'MONO GAME',
          category: '游戏',
          depositStageScope: 'promoter',
          rewardEvents: [
            { eventType: 'deposit_success', label: '充值成功', enabled: true, desc: '充值奖励' }
          ],
          stageRules: []
        },
        {
          id: 28,
          name: 'Kamai Go',
          category: '应用',
          depositStageScope: 'promoter',
          rewardEvents: [
            { eventType: 'task_success', label: '做任务成功', enabled: true, desc: '任务奖励' }
          ],
          stageRules: []
        }
      ],
      selectedProductId: 8,
      nextUid: 10
    };
  }

  root.KAMA_COMBINED_DATA = {
    SCOPE_LABELS,
    EVENT_LABELS,
    NOVICE_TASKS,
    createHelperTasks,
    createInitialState
  };
})(typeof window !== 'undefined' ? window : globalThis);
