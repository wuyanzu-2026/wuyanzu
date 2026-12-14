# 验收日志（verification.md）

## 2026-12-13 · v1 首次交付验收

### 1. 本轮改动摘要
- 新建独立专题目录 `2026-12-13-现金超级送原生安卓与阶段任务/`，合并交付两项增量内容：
  1. **好友端「H5 改原生安卓端」**：保留极简外部 Web 活动介绍/下载页（触发动态打包 APK 注入邀请归因凭证）；注册、助力 A、任务完成（含站内原生新手任务直达、TG 验群与推广/累计阶段任务）及开启本人红包（支持随时返回帮 A 做任务、邀请 C 独立归属）全部迁入原生安卓 App；按用户提供的 Kama 参考图还原 C 端视觉风格，且 C 端严格保持自然印度英文与 `₹` 卢比、零中文残留。
  2. **运营后台「助力任务融合累计阶段」**：合入 `2026-12-12-现金超级送助力任务融合累计阶段` 的两框联动分组下拉、防重与跳选高阶阶段提示、开包规则快照预览、非创建运营商只读态、助力期内全新累计与每好友单任务限 1 次助力规则，以及推广产品侧关闭/删除被引用阶段的强拦截自定义模态框。
- 同源构建 `prd.html` 与 `rules.js`（共 14 条中文结构化业务规则 `R-001`～`R-014`）。

### 2. 自动化检查命令与精确结果
1. **通用基线、DOM、字号与英文 C 端零中文审计**：
   - 命令：`node "<skill_dir>/scripts/audit_prototype.cjs" "E:\case\Kama\2026-12-13-现金超级送原生安卓与阶段任务" --dom --strict-en-c-end`
   - 结果：`PASS`（`failures: 0`、`warnings: 0`、`jsChecked: 6`、`htmlChecked: 2`、`assetsChecked: 11`、`rulesCount: 14`、`ruleTargetsDirectMatched: 14`、`ruleTargetsDeferred: 0`、`cssSub12FontCount: 0`、`nativeDialogCalls: 0`、`domChecks: 66`、`stateChecks: 10`、`cEndScreenChecks: 4`、`demoPanelCollapsed: true`、`domErrors: 0`）。
2. **纯 Node 业务状态机与规则边界断言**：
   - 命令：`node "E:\case\Kama\2026-12-13-现金超级送原生安卓与阶段任务\verify.cjs"`
   - 结果：`PASS`（`11` 项业务断言全部通过，覆盖动态打包归因/降级、自动归因注册幂等、老用户拦截、任务上限与差额封顶、开启本人红包与 A→B→C 独立归属、累计阶段合并下拉、防重/跳选校验、产品侧强拦截与全新累计去重模拟）。
3. **隔离 DOM 交互与英文 C 端遍历断言**：
   - 命令：`node "E:\case\Kama\2026-12-13-现金超级送原生安卓与阶段任务\verify-dom.cjs"`
   - 结果：`PASS`（`37` 项 DOM 断言全部通过，`0` 运行时脚本错误，覆盖好友端 4 页全状态零中文检查、Web 下载 → 原生注册 → 好友任务 → 本人红包 → 返回帮 A 交互闭环、后台 6 态切换与引用强拦截自定义模态弹窗、标注显示/隐藏切换）。

### 3. 诚实边界声明
- 本轮验收仅覆盖**静态语法与本地资源审计、纯 Node 业务状态机断言、以及基于 `jsdom` 的隔离 DOM 交互模拟**。
- **未执行**真实浏览器/真机安卓像素级视觉排版验收，也**未接入**真实后端接口、真实动态打包 APK 服务、真实短信 OTP 或合作产品回调联调；所有金额、身份、下载与回传均为本地离线演示数据。

---

## 2026-12-13 · v1.1 按 4 张官方设计图精修验收

### 1. 本轮改动摘要
- 依据用户新提供的 4 张 `Kamaai Kendra` 官方设计图（奖励详情与领取页、活动介绍页、任务助力/未入群/助力次数已用完页），1:1 精修 C 端原型页面结构、色彩体系与英文文案：
  - **外部 Web 下载页（`webLanding`）**：还原顶部 `Kamaai Kendra` 品牌栏、深紫渐变大卡 + 居中卢比光环 + 半透明描边 `+ ₹6.00` 内框 + 暖金黄主按钮（改为 `Download Android App & Help Now`）+ 紫色编号 3 步说明卡与底部声明。
  - **原生安卓 · 好友助力任务页（`androidTasks`）**：还原顶部深紫大卡（居中绿色大对勾 `✓`、`Signed up / Helped +₹3.00`、`Keep helping your friend` 进度条）、`Tasks to help your friend` 提示条（正常/未入群/上限已满）、两行式任务卡片（上行图标+文案+棕色 `+₹2.00`，下行全宽电光紫 `GO` / 置灰 `Completed` / `Limit reached`）、`Recent activity` 卡片，以及暖米黄个人红包资格卡（在原生安卓内改为直接 `Activate My Cash Reward`，不再提示安装 App）。
  - **原生安卓 · 本人红包页（`androidOwnPacket`）**：还原 `MY CASH REWARDS` 深紫进度卡（`Start ₹38.88` / `Goal ₹50.00`）、黑底翻页倒计时块、`Invite friends to help` 暖金黄主按钮、双列浅米黄 `Sign-up help (+₹6)` / `Task help (+₹2)` 卡片、`Help history` 与 `How to claim`，并保留随时返回继续帮好友助力的入口。

### 2. 自动化检查结果
- `audit_prototype.cjs --dom --strict-en-c-end`：`PASS`（`failures: 0`、`warnings: 0`、`rulesCount: 14`、`ruleTargetsDirectMatched: 14`、`cssSub12FontCount: 0`、`nativeDialogCalls: 0`、`domChecks: 66`、`stateChecks: 10`、`cEndScreenChecks: 4`、`domErrors: 0`）。
- `node verify.cjs`：`PASS`（`11` 项业务断言通过）。
- `node verify-dom.cjs`：`PASS`（`37` 项隔离 DOM 断言通过，`0` 运行时错误）。

### 3. 诚实边界声明
- 同 v1：仅完成静态审计、纯 Node 状态机与 `jsdom` 隔离 DOM 模拟验收；未执行真实浏览器/真机像素级截图对比与真实后端联调。

---

## 2026-12-13 · v1.2 外部 Web 下载页核心利益点优化验收

### 1. 本轮改动摘要
- 将外部 Web 下载页（`webLanding`）主视觉主题由“帮助好友助力”切换为**「你的 ₹120 现金奖励已准备好（₹120 Cash Reward Is Ready for You!）」**，首屏玻璃内框聚焦新用户本人可领的 `₹120.00` 现金奖励，主 CTA 更新为 `Download App & Claim ₹120`（已安装态为 `Open App & Claim ₹120`），顺带在次要文案中说明注册同时为好友助力。
- 同步对齐原生安卓注册页承接标题（`Sign Up to Unlock ₹120.00`）、`data.js` 目标金额 `₹120`、`rules.js`（`R-001`）与 `prd.html` 描述。

### 2. 自动化检查结果
- `audit_prototype.cjs --dom --strict-en-c-end`：`PASS`（`failures: 0`、`warnings: 0`、`rulesCount: 14`、`ruleTargetsDirectMatched: 14`、`cssSub12FontCount: 0`、`nativeDialogCalls: 0`、`domChecks: 66`、`stateChecks: 10`、`cEndScreenChecks: 4`、`domErrors: 0`）。
- `node verify.cjs`：`PASS`（`11` 项业务断言通过）。
- `node verify-dom.cjs`：`PASS`（`37` 项隔离 DOM 断言通过，`0` 运行时错误）。

### 3. 诚实边界声明
- 仅完成静态审计、纯 Node 状态机与 `jsdom` 隔离 DOM 模拟验收；未执行真实浏览器/真机视觉排版验收与真实后端联调。

---

## 2026-12-13 · v1.3 方案 A（顶部双 Tab）与方案 B（底部浮层）交互对比验收

### 1. 本轮改动摘要
- 依据用户需求，将原割裂的「好友助力任务页」与「本人红包页」重构为两套完整可交互的原生 App 衔接方案并列呈现供体验拍板：
  - **方案 A · 顶部双 Tab（`androidHubTabs`）**：统一单活动页，顶部提供 `Help Friend (剩余次数)` / `My Reward` 分段切换；B 注册后默认落在 `Help Friend`，点击 `Activate My Cash Reward` 或顶部 `My Reward` 自动开包并切至纯净的本人红包视图；任务做完或好友红包结束时自动收起双 Tab。
  - **方案 B · 底部浮层（`androidHubSheet`）**：本人红包页始终保持 100% 纯净，有剩余帮好友任务时仅在顶部右上角展示轻量胶囊 `Help Friend (剩余次数)`，点击拉起底部抽屉浮层（Bottom Sheet）直接完成任务并实时扣减次数；任务上限用完后自动隐藏角标。
- 移除多余的底部 4 栏 Tab，所有页面保持独立全屏原生结构。

### 2. 自动化检查结果
- `audit_prototype.cjs --dom --strict-en-c-end`：`PASS`（`failures: 0`、`warnings: 0`、`rulesCount: 14`、`ruleTargetsDirectMatched: 14`、`cssSub12FontCount: 0`、`nativeDialogCalls: 0`、`domChecks: 66`、`stateChecks: 10`、`cEndScreenChecks: 4`、`domErrors: 0`）。
- `node verify.cjs`：`PASS`（`11` 项业务断言通过）。
- `node verify-dom.cjs`：`PASS`（`40` 项隔离 DOM 断言通过，`0` 运行时错误）。

---

## 2026-12-13 · v1.4 定稿方案 A（My Reward 在前 + 未开启红包待激活态）验收

### 1. 本轮改动摘要
- 正式收口定稿为**方案 A（统一活动页 `androidHub`）**，移除对比用的方案 B：
  - 顶部双 Tab 顺序固定为左 **`My Reward`**（未开包时带 `New` 角标）、右 **`Help Friend`**（带剩余任务次数角标）；
  - B 在 App 注册成功当次立即落入 `Help Friend` Tab，后续所有再次进入均默认落入 `My Reward` Tab；帮好友任务已满或好友红包已结束时自动收起双 Tab；
  - 移除 `Help Friend` 底部与 `My Reward` 冲突的 `Activate My Cash Reward` 卡片；
  - 在 `My Reward` Tab 内完整区分「**未开启红包待激活态**（仅展示 ₹120.00 目标与 `Open Cash Reward` 按钮，不展示初始进度、不启动 24h 倒计时）」与「**已开启助力中态**（主动点击 `Open Cash Reward` 后才建包并开始 24h 倒计时）」。
- 同步更新 `rules.js`（`R-005`～`R-008`）、`prd.html`、`plan.md` 与 `verify-dom.cjs`。

### 2. 自动化检查结果
- `audit_prototype.cjs --dom --strict-en-c-end`：`PASS`（`failures: 0`、`warnings: 0`、`rulesCount: 14`、`ruleTargetsDirectMatched: 14`、`cssSub12FontCount: 0`、`nativeDialogCalls: 0`、`domChecks: 66`、`stateChecks: 10`、`cEndScreenChecks: 4`、`domErrors: 0`）。
- `node verify.cjs`：`PASS`（`11` 项业务断言通过）。
- `node verify-dom.cjs`：`PASS`（`36` 项隔离 DOM 断言通过，`0` 运行时错误）。

---

## 2026-12-13 · v1.5 完整对齐 `2026-12-12` 原型设计规范验收

### 1. 本轮改动摘要
- 完整拷贝复用 `2026-12-12-现金超级送助力任务融合累计阶段/styles.css` 作为审阅台与运营后台标准样式（独立自包含），对齐顶栏双层分割线、`32px` 标准工具按钮、左侧带等宽编号 `01 / 02 / 03` 的 `.scene-btn`、`.state-btn`、以及右侧规则卡片（`.rule-card.selected` / `.rule-exception` / `.rule-gwt`）。
- 1:1 复刻 `2026-12-12` 运营后台「活动配置 · 助力任务」3 张标准白卡（活动基础信息卡、带行内蓝/绿/灰阶段徽标的助力任务配置卡、累计阶段助力结算口径卡）及 3 个精炼状态（`默认配置（普通+阶段）`、`防重与跳选校验态`、`只读视角（跨运营商）`）。

### 2. 自动化检查结果
- `audit_prototype.cjs --dom --strict-en-c-end`：`PASS`（`failures: 0`、`warnings: 0`、`rulesCount: 14`、`ruleTargetsDirectMatched: 14`、`cssSub12FontCount: 0`、`nativeDialogCalls: 0`、`domChecks: 85`、`stateChecks: 18`、`cEndScreenChecks: 15`、`demoPanelCollapsed: true`、`domErrors: 0`）。
- `node verify.cjs`：`PASS`（`11` 项业务断言通过）。
- `node verify-dom.cjs`：`PASS`（`36` 项隔离 DOM 断言通过，`0` 运行时错误）。

---

## 2026-12-13 · v1.6 原型、规则与文档全量对齐终检

### 1. 本轮改动摘要
- 移除 Web 下载页已安装态多余的 `Download APK Again` 次要按钮，保持单一主按钮。
- 全量核对并同步对齐 `index.html` / `app.js` / `rules.js` / `prd.html` / `plan.md`：
  - 页面命名与文案统一（Web 下载页、注册页、活动页、活动配置 · 助力任务）；
  - 规则 `R-001`、`R-003`、`R-005`～`R-008` 与原型交互、按钮文案（`Download App & Get ₹120`、`Sign Up & Get ₹120`、`Open Cash Reward`）100% 一致；
  - `prd.html` 验收标准与 `plan.md` 规划记录全部同步至最终定稿版（v1.6）。

### 2. 自动化检查结果
- `audit_prototype.cjs --dom --strict-en-c-end`：`PASS`（`failures: 0`、`warnings: 0`、`rulesCount: 14`、`ruleTargetsDirectMatched: 14`、`cssSub12FontCount: 0`、`nativeDialogCalls: 0`、`domChecks: 85`、`stateChecks: 18`、`cEndScreenChecks: 15`、`demoPanelCollapsed: true`、`domErrors: 0`）。
- `node verify.cjs`：`PASS`（`11` 项业务断言通过）。
- `node verify-dom.cjs`：`PASS`（`36` 项隔离 DOM 断言通过，`0` 运行时错误）。
