# LESSONS — dsh-tac

> DeepSeek Harness 客户端插件（项目看板 / 悬浮会话列表 / 命令面板）；TypeScript 源码 + esbuild 产物（`client.js` / `index.js`），运行时零依赖。
> 本仓库从真实失误沉淀的「教训→规则」清单。**会话开始先全文阅读并遵循其中所有规则**；出现新失误按 §维护 追加。
> 权威依据：Anthropic Claude Code memory/best practices（<200 行、具体可验证、第二次犯同样错即写入）；社区 lessons.md 惯例（Boris Cherny，Anthropic）。
> 来源：本仓库 `CHANGELOG.md` 记录的真实修复（0.1.12、0.1.14、0.2.1–0.2.5）+ 0.3.0 TypeScript 重写过程中踩到的坑；预填为种子，后续由 Agent 在真实工作中增长。

- 失误：归档/取消归档写死调用 `optionalService(ctx,'workspaces')`，而宿主真实暴露该能力的是 `uiWorkspace` 服务（`archiveSession(sessionId, options)` / `unarchiveSession(sessionId)`），于是两条路径都返回 `unsupported`、按钮点了没反应（用户报告：归档与取消归档都无效，0.5.1）→ 规则：**客户端服务名与方法签名必须从宿主源码验证**（`resources/app.asar` 里的 `@deepseek-ai/dsh-client-ui-*`），不能从旧版本记忆推断；可选能力要按"实际方法存在"探测（尝试 `uiWorkspace` → 回退 `workspaces`），并且**测试要覆盖真实服务接线**（vm 沙箱里给 `uiWorkspace` 打桩断言调用），只测注入的 props 会漏掉服务名错误。
- 失误：HUD 为了让悬浮列表不挡对话，在对话滚动容器上写 `paddingLeft/Right`，而 `MutationObserver(childList, subtree)` 在每条流式消息的 DOM 变化上都会重跑 `apply()`——旧实现每次先清空再重设，一次回调两次布局失效；这会在宿主"回到底部"平滑滚动进行中打断它，表现为**偶尔点原生向下箭头跳不到最底**（0.5.2 修复）→ 规则：**对宿主元素写 style 必须是幂等的**，记住当前节点与值、值没变就完全不要碰 style；流式内容引起的回调非常频繁，任何"先清空再写回"的写法都等于持续制造布局抖动。回归测试用计数 style 代理断言"重复 mutation 不再产生写入"，并已验证旧实现会失败（22 次写 vs 7 次）。
## 维护

- **触发**：用户纠正 / Agent 自查到的失误 / 非显而易见的 gotcha。
- **格式**：`### <主题>` 下，每条 = 失误（具体场景）→ 规则（最小可执行指令），一行可验证。
- **只记项目特有、不可从代码推断的**；通用最佳实践不写；含糊措辞（"小心""注意"）删掉。
- **重复出现** → 升级进 `AGENTS.md` 硬规则；**月度审阅**裁剪过期项；目标 < 200 行。

## 源码与产物

- 失误：0.3.0 之前 `client.js` 既是源码又是产物，手改能"生效"，重构时无从下手 → 规则：只改 `src/`；`client.js` / `index.js` 由 `npm run build` 生成，手改必被覆盖（0.3.0）
- 失误：两个测试文件都 `readFileSync('client.js')`，只跑 `npm test` 验证的是**上一次构建**的结果 —— 改完源码不 build 就等于没验证 → 规则：验证顺序固定为 `build` → `test`；提交前跑 `npm run check`（它会校验产物与源码一致）
- 失误：产物 banner 里带 `package.json` 的 version，只改版本号不重建，产物版本与实际不符 → 规则：改版本必须 `npm run build` 并把产物一起提交；CI 用 `git diff --exit-code client.js index.js` 断言两者一致（0.3.0）
- 失误：0.3.0 TypeScript 重写后，之前直接改 `client.js` 的 macOS 适配随旧产物一起失效；若把那个旧提交 rebase 到重写后的 main，改动仍落在生成文件里、下次 build 被覆盖且 CI 报产物不一致 → 规则：同步上游重写后，把改动重新落到 `src/` 的对应模块（combos / styles / i18n / apply / features）再 `npm run build`，不 rebase 改产物的提交（0.3.1）

## 构建与检查脚本

- 失误：`check-bundle.cjs` 曾用正则从 `client.js` 里读 `__ModuleLoader__.load({ id: '…' })`；esbuild 把 id 编成变量引用（`id: MODULE_ID`），正则永远匹配不到 → 规则：产物只校验"能自洽的事实"（含包名字面量、存在 loader 调用），id 一致性读 `src/constants.ts`
- 失误：i18n 检查只数源码里的键，产物漏打包也发现不了 → 规则：`check-i18n.cjs` 读 `src/i18n/*.ts` 的字典，并额外断言产物里包含全部键（0.3.0）
- 失误：`en` 与 `zh` 靠人工对齐，删/加一个键只会在界面上显示缺字 → 规则：`en: Record<keyof typeof zh, string>`，键不一致是编译错误（0.3.0）
- 失误：`node --check` 只证明"能解析"，0.3.0 切换产物时要靠 `npm test` 的加载测试和本机热重载才确认真的挂载成功 → 规则：产物必须过一次真实运行（加载测试或本机热重载），不以语法检查代替

## 宿主客户端契约

- 失误：bundle 里 `import React` 会打出一份自己的 React，与宿主各持一份状态、hooks 直接报错 → 规则：不 import React；`src/runtime.ts` 在 `factory(require)` 里绑定宿主的 React，其它模块只用活绑定的 `h` / hooks（0.3.0）
- 失误：用 `display: contents` 的插槽锚点量宽度做头部折叠，`clientWidth` 恒为 0，折叠逻辑从未生效 → 规则：量原生中列 `[class*="_centerCol"]` 的 `getBoundingClientRect()`，并用它的 `ResizeObserver` 触发重算（0.1.14 修）
- 失误：`sidebarRight.isExpanded()` 在某个版本不可靠，按它判断"面板开着"导致 `Alt+N/B/V` 只能关不能开 → 规则：可见性用 DOM 判（`[class*="_panel"][data-sidebar-right-open]` + `sidebarRight.active().kind`），不依赖 `isExpanded()`
- 失误：曾把"有 `role=dialog`"一律当阻塞弹窗，窄窗口下侧栏会渲染成模态抽屉，于是 `Alt+W` 能开不能关 → 规则：`data-shortcut-modal="sidebar"` 的抽屉放行；只有真正的模态层抑制快捷键（0.2.1）
- 失误：假设宿主有"移动主列"的接口，实际只有左栏宽度与右栏轨道 → 规则：让位只在能改的地方改（对话滚动区 padding），改不了的不硬造，并在 `docs/architecture.md` 写明依据
- 失误：`installChatScrollListeners` 用匿名函数注册 `keyup/blur/keydown`，热重载后无法 `removeEventListener`，旧监听器叠加、一次按键被多次处理；诊断 `setTimeout` 也不在 `ctx.effect` cleanup 里（审阅：0.4.0）→ 规则：任何 `window/document.addEventListener` 与裸 `setTimeout` 都要**具名回调**、放回 `ctx.effect`，并让回调返回 dispose（`removeEventListener` / `clearTimeout`）

## 快捷键

- 失误：`chat.autoHistory` 只传给了被动的 `installChatHistoryAutoLoad`，按住滚动的 `requestOlder` 没接这个开关——关掉设置后按住到顶仍会点「加载更早」→ 规则：一个设置如果影响两条路径（被动滚动监听 + 快捷键循环），必须共用同一个 `enabled` 取值并各自断言；同一类"开关没被快捷键尊重"的问题本轮是第 2 例（上一个是 `board.enabled`） → 证据：本轮修复，`src/features/chat-scroll.ts`、`src/apply.ts`、`test/shortcuts.test.cjs`

- 失误：设置项 `board.enabled` 只挡住了头部入口和看板内容，没挡住 `Alt+N/B/V`——关掉看板后快捷键仍会拉开右侧面板，显示"项目看板已在设置中关闭"的占位，而头部通往看板的入口其实是隐藏的 → 规则：任何"功能开关"都要在**分发器**里同步判断，关闭时把组合键让给应用（与关掉命令面板时的 `Alt+K` 同策略），并配一条"关闭后不消费按键、重新打开立刻恢复"的回归测试 → 证据：本轮修复，`src/features/palette.ts`、`test/shortcuts.test.cjs`

- 失误：按住滚动只在「分发器处理快捷键」的路径里收尾，用鼠标打开命令面板时循环仍在跑——被面板遮住的对话继续滚，而且焦点进入搜索框后松开的 `keyup` 可能收不到 → 规则：任何「抢占键盘 / 遮挡界面」的状态变化（命令面板打开）都必须主动 `stopHoldScroll`，不能只依赖 `keyup` → 证据：本轮修复，`src/features/palette.ts`、`test/shortcuts.test.cjs`

- 失误：曾用"焦点在输入框就跳过快捷键"，而输入框几乎总是聚焦 → 所有 Alt 组合被一刀切掉（0.1.14 修）→ 规则：不按焦点判断，只按"真模态"判断；测试必须覆盖"输入框内 Alt 仍生效"
- 失误：`Alt+K` 面板把自己当作阻塞弹窗 → 面板打开时方向键与 `Alt+I` / `Alt+,` 全部失效 → 规则：面板自己处理的组合放行，其余吞掉（同时避免 macOS Option 字符泄漏到输入框）
- 失误：全屏看板盖住整个框架，`Alt+W` 确实切了侧栏但被挡住，表现成"按了没反应" → 规则：先退出 fullscreen 再 toggle，并在日志里记 `leave-fullscreen`（0.2.4）
- 失误：客户端插件热重载会留下旧监听器，同一次按键被两个 listener 各 toggle 一次，互相抵消 → 规则：在事件对象上打 `pbxSidebarActed` 标记，只有真正生效的 listener 占有这次按键，后来者记 `leftSidebar:duplicate`（0.2.4）
- 失误：`layout.toggleSidebar` 失败时静默跳过，"接口不存在 / 调了没生效 / 键没到"三种情况分不清 → 规则：开关按 `layout.toggleSidebar` → `layout.panels.toggleSidebar` → `sidebarLeft.toggleExpanded` 兜底并记录实际路径；260ms 后核对布局，记 `applied` / `no-change` / `unverified`（0.2.1、0.2.3）
- 失误：热重载遗留的旧监听器会让"全局副作用型"快捷键执行两次——`Alt+E` 连发两个 `pbx-hud-toggle`（开又关，看起来没反应）、`Alt+U` 起两个 rAF 循环（滚动速度翻倍）、`Alt+Enter` 连点两次插话按钮（第二次只剩一条"没有排队消息"的误报）→ 规则：凡有全局副作用的动作（HUD、按住滚动、插话、回到底部、会话循环）执行前都用 `pbxShortcutActed` 认领这次按键；调色板 / 重命名 / 会话菜单的 store 属于插件实例，旧实例切换对用户不可见，**不要**认领（否则活跃实例会被误跳过）→ 证据：本轮修复，`test/shortcuts.test.cjs` 的 Alt+E / Alt+U 重复投递回归
- 失误：`pbxSidebarActed` 重复检测只加给了 `Alt+W`（leftSidebar），`Alt+N/B/V`（board）没有 → 热重载后 leaked 监听器让 Alt+N toggle 两次互相取消，用户看到"没反应" → 规则：给一个快捷键加重复检测时，检查**所有同类快捷键**是否都需要；board 快捷键用 `pbxBoardActed` 标记，与 sidebar 同模式（0.4.0）
- 失误：`healShortcutConflicts` 只挂在 `shortcutsVersion !== 1` 的一次性迁移里，迁移标记写完之后再出现的重复绑定（新动作的默认键撞上用户改过的键、手改存储）永远不会被修，表现为"其中一个快捷键按了没反应"，而且设置页只在录制时报冲突、加载时不报 → 规则：冲突自愈必须在每次 `mergeSettings` 时**幂等**执行（仅修重复，唯一绑定原样通过），并配一条"加载后同一组合只有一个占用者"的回归测试；自愈不了的残留（两个动作的默认键都被其他动作占用）必须在设置页 `data-self-conflict` 行显式列出 + 启动日志记 `duplicate binding` 警告，不能静默留一个死快捷键 → 证据：本轮修复，`src/core/settings.ts`、`src/features/settings.ts`、`src/apply.ts`、`test/shortcuts.test.cjs`

## 原生侧栏、看板与 HUD 状态

- 失误：`toggleNativeBoard('full')` 的「同键关闭」只调了 `toggleExpanded()`，没退出全屏展示态——与 0.2.4 的 `Alt+W` 是同一个坑（面板收起但全屏层还盖着页面）→ 规则：任何「收起 / 切换」路径都先退出 fullscreen 再收面板；写「同键关闭」的断言时不能只断言面板收起，还要断言全屏态被清掉 → 证据：本轮文档审计时补的 `alt+KeyV` 两次按下测试，`src/apply.ts`

- 失误：用侧栏列宽判断"开没开"，读到的是宽度动画的中途值，HUD 让位滞后半秒或落错位置 → 规则：读帧的 `grid-template-columns` 第一轨 + `data-sidebar-collapsed`；只有读不到网格才退回测量宽度，且要求连续两次读数一致（0.2.2）
- 失误：dock 的跟随定时器（80ms / 320ms）在侧栏已经关闭后仍在跑，把胶囊挪到旧的贴边位置 → 规则：dock/restore 之间所有定时器集中 `clear`，并用 `autoDock` 标志短路后续定位
- 失误：把"看板全屏"误判成"原生侧栏展开"，打开看板时 HUD 被无故收起 → 规则：全屏看板 ≠ 侧栏展开，判定口径见 `docs/architecture.md` 的诊断表（0.1.14 修）
- 失误：往输入框加 margin 给 HUD 让位，窄窗口下溢出到面板外 → 规则：只给对话滚动区加 padding（单一机制），记住被垫节点、按会话中心判左右、剩余宽度不足约 360px 时不做（0.1.14）
- 失误：贴边吸附后自动收起再展开，胶囊"浮"到上面去 → 规则：收起/展开时按旧盒子的右/下贴边重新计算坐标，而不是复用左上角（0.1.12）
- 失误：切换会话时对话区 scroller 被替换，但 HUD padding effect 的依赖（collapsed/hudWidth/pos/rows.length）不含会话变化 → effect 不重跑 → 新 scroller 不被 padding → HUD 挡住对话 + 宽度跳变 → 规则：padding/位置 effect 如果操作的 DOM 元素会被宿主替换（如会话切换重建 scroller），必须加 MutationObserver 检测元素替换，不能只靠 React state 依赖；MutationObserver 回调是微任务（在下次渲染前执行），直接调 apply() 可在浏览器画之前设好 padding，消除 1-frame flash；apply() 幂等所以每次 mutation 直接调安全；ResizeObserver 仍用 schedule()（rAF）合并列宽变化（0.4.0）
- 失误：BoardSessionGuard 的 enforce 重试 setTimeout(enforce, 120) 未被 effect cleanup 追踪——只有首触发 timer 被清理 → 会话切换期间旧 retry 携带过期闭包触发 setBoardState(oldWant)，与新 effect 的恢复互相竞争 → 规则：effect 内部的递归/链式 setTimeout 必须用单一变量追踪最新 timer ID，cleanup 清除它；不能只清理首触发而漏掉 retry（0.4.0）
- 失误：`main` slot 的看板占满整个内容区，没有返回对话的入口，用户进去就出不来 → 规则：往 `main` slot 注册占满内容区的面板时，必须提供一个显式退出路径（`closePanel` → `layout.selectPanel(null)`）；退出按钮只注入给 main 实例，不要污染右侧栏实例（0.4.0）
- 失误：`showNativeBoard()` 无条件 `requestBoardView('projects')`，导致「已打开面板 → 按 Alt+B/V 调整大小」时把用户正在看的「会话」视图弹回「项目」→ 规则：视图重置只属于"从未显示→显示"的打开语义；给 show 函数加 `resetView` 参数，resize / 进入全屏都传 `false`（0.4.0）
- 失误：窄版（compact）分支完全不渲染「项目 / 会话」切换，右栏拖窄后用户无法查看会话列表 → 规则：响应式降级只改变呈现形式（表格→卡片、六列→统计chip），**不能删掉导航能力**；每个视图在 compact 下都要有等价入口（0.4.0）
- 失误：面板开合检测 `Boolean(querySelector('[class*="_panel"][data-sidebar-right-open]'))` 只看属性存在、不看值，把关闭态读成打开态（反之亦然）→ 会话切换的保持逻辑据此判断"状态一致"，并在不一致时反复 toggle，产生可见的开关抖动 → 规则：读 data-* 布尔属性必须读值（缺失=关闭，显式 false/0/off=关闭）；**不要用 `|| 宽度>0` 兜底**——右栏折叠时仍保留非零盒子，OR 之后每个关闭态都被读成打开态，恢复路径于是跳过本该执行的 toggle（0.4.0）
- 失误：会话切换后恢复面板状态用 `setBoardState` 每 120ms 重试最多 20 次 → 每次重试都是一次 toggle，任何检测分歧都会变成来回横跳 → 规则：状态恢复类操作**最多执行一次**（一次动作 + 一次延迟确认探测），之后接受宿主状态；且首次动作要等宿主自己的切换流程结束（~320ms），不要抢在它前面（0.4.0）
- 失误：看板视图（项目/会话）用 `useState(配置默认值)` 初始化，而恢复面板状态会重新挂载组件 → 用户在「会话」页切换会话后被弹回「项目」→ 规则：需要跨重挂保留的 UI 状态必须存在组件外（共享 store），组件初始化时**优先从 store 读**，每次变更**写回 store**；不能用 useState 默认值当地址（0.4.0）
- 失误：设置页 `readSection` 直接返回 `config[section]`——旧版本存的设置没有新加的 section 键，`values[key]` 于是在渲染时抛错，整页打不开 → 规则：设置页读 section 必须回退到 `DEFAULT_SETTINGS[section]`，写入时也要以默认值为基底再合并；新增 section 时先确认旧配置能渲染（0.4.0）
- 失误：给宿主聊天区做"滚动自动加载"时，最初按 `scrollHeight > clientHeight` + 最小高度筛滚动容器，实测不触发——宿主的对话用限高组拼装，分页状态的容器 `scrollHeight` 可能等于 `clientHeight` → 规则：判定"读者滚到顶"只依赖 `scrollTop <= 阈值`，不要用可滚动高度/容器高度做前置筛选；wheel 滚动可能以 document 为目标，要先用 `document.scrollingElement` 归一（0.4.0）
- 失误：想复用宿主的分页能力时，第一反应是找内部 controller 的 `loadOlder()` → 规则：优先**点宿主自己的控件**（文本匹配多语言文案），这样加载指示、错误提示、滚动锚点补偿全都由宿主负责；只有在找不到控件时才考虑公开 API（`ctx.sessions.binding(id).session.loadOlder()`）（0.4.0）
- 失误：宿主内部 DOM 选择器（`_frame`/`_centerCol`/`_panel`/`_rightbarCol`/`data-sidebar-*`）散落在 `apply.ts`、`header.ts`、`hud.ts`，一处宿主改名要改三四个文件，每个点还各自 try/catch → 规则：**所有宿主 DOM 探测只允许出现在 `src/core/dom.ts`**，统一回落到安全默认值（`false`/`0`/`null`）；`features/chat-dom.ts` 例外（它读官方 `data-slot` 契约）。官方文档明确不鼓励靠宿主 DOM 做布局，新需求先找 slot props 或服务（0.4.0）
- 失误：`features/board.ts` 逐渐变成全插件的类型枢纽，guard/header/hud/notifications/palette/settings 都从它 import 宿主快照类型，`settings.ts` 还跨 feature 借类型 → 规则：宿主快照形状放 `src/core/snapshot.ts`，feature 之间不互相借类型；「最小契约」（如 `SessionSummaryLike`）留在用它做判定的那个模块（0.4.0）
- 失误：延时补做（等宿主动画结束再设面板宽度、再退出全屏）用裸 `window.setTimeout`，插件卸载后仍会执行，于是可能在"已经没有这个插件"的会话里改面板状态 → 规则：会把副作用施加到宿主/全局的定时器必须登记到统一集合，由一个 `ctx.effect` 在卸载时全部 `clearTimeout`；「toast 自动消失」这类只操作插件自身 store 的定时器反而**不该**清（清了会留下僵尸 toast）（0.4.0）
- 失误：可选服务 `shortcuts`/`workspaces` 直接塞进 `INJECT` 会让缺少该服务的 profile **整个插件不激活**（看板/HUD 一起失效），而不声明又违反官方「optional services 放 inject」的建议 → 规则：INJECT 只放"没有它插件就没意义"的服务；纯增强型可选服务用 `optionalService()` 每次使用时探测，缺了只降级该功能，并把理由写在 INJECT 旁边（0.4.0）
- 失误：命令面板是模态搜索框，但列表在下方持续刷新（会话推送、状态变化）时光标会掉出输入框，接着打的字去了别处——用户描述为"面板自己跳出" → 规则：**模态输入框必须有焦点守卫**（capture 监听 focusin/focusout），但只在焦点掉到 `body`/`documentElement` 时抢回；焦点停在真实元素说明用户主动点走了（行、筛选 chip、别的对话框），抢回会与用户打架。同理，所有"聚焦输入框"的快捷键处理必须先检查模态层是否打开（`isPaletteOpen()`），不能隔着模态框抢光标（0.4.0）
- 失误：「同一快捷键再按一次关闭」依赖"按实测宽度判定当前档位"，而窄档又用"上次拖到的宽度"打开 → 拖宽过之后窄档被判定成中档，再按变成调整宽度，按键看起来失效 → 规则：**toggle 键的"打开档位"必须是固定的可判定值**（`BOARD_NARROW_WIDTH = 380`），不能复用持久化的用户偏好；档位阈值的字面量只写一次（`BOARD_NARROW_MAX`），打开路径与判定路径共用（0.4.0）
- 失误：状态模型里 `'full'` 同时表示「宽度 ≥72% 的非全屏」和「真全屏」，恢复时无法还原原状——用户把面板拖到 ~75% 宽，切会话时被恢复成 100% 全屏 → 规则：**一档位只对应一种呈现**；能用宿主明确标记（全屏 flag）判定就不要用几何近似，且状态里要带上实测宽度，恢复时优先用它（0.4.0）
- 失误：尺寸键的语义随当前档位漂移（`Alt+B` 在中版是关闭、在窄版是调宽），用户必须先知道自己在哪档才能预测按键行为；全屏下又不对称 → 规则：**toggle 键的语义必须与当前状态无关**（开着就关、关着就以自己的参数打开），"调尺寸"不该藏在 toggle 键里（0.4.0）
- 失误：长列表一次渲染全部行，几百条会话时每次输入都重渲一遍 → 规则：超过阈值（200）分批渲染 + 显式「显示更多」，并且**筛选/搜索变化时重置回第一批**（否则上一次的展开会让窄结果失去分批意义）（0.4.0）
- 失误：外部 HTTP 请求没有超时，网络挂起时 UI 永久停在加载态（`fetch` 不会自己失败） → 规则：任何会驱动 UI 加载态的请求都必须带超时（AbortController + 定时 abort），abort 要映射成用户能理解的"超时"文案；分页/限流状态除了 403 还要认 429（0.4.0）
- 失误：父功能关闭后，它自己的子设置仍可编辑但毫无效果，用户会以为设置坏了 → 规则：**开关关闭时把从属项禁用并变灰**（原生 `disabled` + 视觉提示），但开关本身永远可点，否则无法恢复（0.4.0）
- 失误：同一组件的两个挂载点（右侧面板 / 主面板）共用一个 view store，动一个把另一个的 tab 切走 → 规则：**同一组件的多个同时可见实例必须各自持有状态**，用 surface 标识区分，不要分享"当前选中"这类实例级状态（0.4.0）
- 失误：「带到前台」的动作顺带重置了视图，用户切到「会话」后再打开看板就被踢回「项目」 → 规则：区分「打开」（可以落默认值）与「带到前台」（必须保留现状），用"当前是否已打开"来选路径（0.4.0）
- 失误：模态（命令面板）打开时，不同快捷键的处置规则不一致——有的执行并关闭，有的让位，用户无法预测 → 规则：按**作用对象**分类并写进文档——作用于窗口 UI 的键「执行 + 关模态」，作用于模态背后内容（对话）的键「让位」，同一类必须完全一致（0.4.0）
- 失误：相对时间只写到「天」，极旧时间输出「1635 天」这类无意义数字 → 规则：相对时间要有上限单位（>=365 天 → 年），否则读者需要自己换算（0.4.0）
- 失误：并发写入同一工作区时，另一个进程用旧文件覆盖了我刚加的两个守卫，且**没有任何报错**（直到测试断言 `thresholdUses.length` 不符才暴露） → 规则：**在多来源写同一棵树时，提交前必须逐个验证自己每处改动仍在位**（grep 关键标识符），不能相信"我刚改过"；冲突解决后要重跑全量测试，因为对方的测试可能正好断言你要改的旧行为（0.4.0）
- 失误：延时回调（点宿主的插话按钮、给宿主节点挂/撤高亮、等动画结束设宽度）只在 `apply` 的闭包里登记，**feature 模块里用裸 `setTimeout` 的那些漏了** → 卸载后仍会去点宿主按钮 → 规则：所有"延时对宿主施加动作"的定时器必须走同一个生命周期模块（`core/lifecycle`），`apply` 开头 `setDisposed(false)`、卸载时 `setDisposed(true)` 统一清空；逐模块清点 `setTimeout` 是唯一可靠办法（0.4.0）
- 失误：同一动作的多个入口里，**只要有一个入口不经过插件**（宿主自己的菜单/命令），它的行为就会和其他入口不一致，而且没人会想起来测它 → 规则：对"插件控制不了的入口"，用状态跳变观察器（关闭→打开）补齐同一套规则，并用 intent 时间戳把插件自己触发的打开区分开，否则守卫恢复面板时会被误判成外部打开而丢掉用户正在看的分页（0.4.0）
- 失误：英文文案 `{n} rows` 在 n=1 时输出 "1 rows"；i18n 只有 `{n}` 占位替换，没有复数规则 → 规则：**计数型文案按单复数拆成两个键**（`count.row` / `count.rows`），调用点按 n 选择；不要指望占位替换处理语法（0.4.0）

## React 组件纪律

- 失误：`FloatingStatus` 把 `if (rows.length === 0) return null` 写在 hooks 之前，会话行数 0↔>0 时 hooks 数量变化 → 崩溃（0.1.14 修）→ 规则：所有 hooks 在条件返回之前；需要多挂一帧做退场时用 `present` 状态，不提前 return
- 失误：外观浮层的 outside-click 把触发它的图标也算"外部"，点开即被自己关掉 → 规则：opener 排除在 outside 判定之外，或延迟一帧再绑定监听（0.1.14 修）
- 失误：拖拽结束后的 click 被 drag-moved 标志吞掉，点胶囊没反应 → 规则：抑制只作用于紧随的一次 click，并在 220ms 后复位标志（0.1.14 修）
- 失误：用普通可变对象 `boardViewRef` 作为 prop 传给 React 组件，`requestBoardView` 原地 mutate `seq` 但对象引用不变 → React 不重渲染 → viewRequest effect 不触发 → Alt+N 打开看板时视图不切换 → 规则：跨组件传递可变状态用 `createUiStore`（`.set()` 产生新快照 + emit 订阅者），不用裸对象；组件内用 `useEffect` + `useState` 订阅 store（0.4.0）
- 失误：GitHub fetch effect 依赖 `githubRepos` 对象引用，而 `mergeSettings` 每次保存都 `cloneJson` 产生新引用 → 改任意设置都重新 fetch 所有仓库 → 规则：effect 依赖用**稳定指纹**（JSON.stringify 关键字段），不用对象引用（0.4.0）
- 失误：`fetchRepoStats` 的 pulls 请求失败时静默返回 `prs=0`，用户看到"0 个 PR"而不是错误 → 规则：partial success 也报错（pulls !ok → `errorFor`），只有 releases 404（无发布）合法留 `undefined`（0.4.0）
- 失误：命令面板新增「只看已归档」筛选时，只把它接进了列表过滤，没接进"打开/关闭时重置"和"筛选变化时重置高亮"两处 → 关面板再打开仍停在归档列表（像会话全没了）、切换筛选后高亮停在旧序号（可能一行都不亮）→ 规则：新增一个筛选维度 = 同时改四处（过滤函数、索引重置依赖、滚动到高亮依赖、开关面板的重置清单），并各配一条回归测试 → 证据：0.5.0 后的修复，`src/features/palette.ts`、`test/shortcuts.test.cjs`
- 失误：行内的「取消归档」按钮没有 in-flight 去重，连点两次会对同一会话发两次请求，第二次落在已恢复的会话上弹无意义错误 → 规则：会改远端状态的按钮在 `await` 期间按 key 去重（`useRef(new Set())`），失败/成功都清掉 → 证据：同上
- 失误：`createUiStore` 的 `emit()` 用 `catch (error) { /* ignore */ }` 吞掉订阅回调的异常——某个组件订阅时抛错，它就停在旧画面上不再跟随 store，而日志里一行都没有（`grep` 找不到任何线索）→ 规则：**遍历回调的 catch 也必须留痕**，但级别按"是否影响其他人"定：单个订阅者失败不能中断其余订阅者（继续循环），同时 `logEvent('warn','store','listener threw', …)` 记下消息前 200 字；这与 `log.ts` / `json.ts` 里"日志和存储失败不能拖垮功能"的静默不同，那些是**自身能力**失效，这里是**别人的 bug 被掩盖** → 证据：`src/core/store.ts`、`test/store.test.cjs`

## 验证与调试

- 失误：测试把共享夹具 `SESSION_FIXTURE.byId.s2` 存成**引用**再 `delete retainedBy`，"还原"时赋回的还是被改过的同一个对象 → 这个文件里**之后所有测试都在"没有当前会话"的状态下跑**，`Alt+R` / `Alt+D` 那几条"没有重复弹窗"的断言一直是空过的（本轮全量冒烟才发现） → 规则：共享夹具的保存必须**深拷贝**（`JSON.parse(JSON.stringify(x))`）或用 `try/finally` 重新构造；更彻底的做法是让 harness 自己持有夹具副本（`createHarness` 深拷贝 + `patchSessions(mutate)` 每次从常量重建），测试**不允许**直接改模块级夹具 → 证据：`test/shortcuts.test.cjs`
- 失误：虚拟滚动容器把 `scrollTop` 当普通字段，而插件用 `node.scrollTop = node.scrollHeight` 这个"到底"哨兵依赖浏览器**自动 clamp**，测试里就成了 `2000`（越界值），看起来像 bug → 规则：夹具里给 `scrollTop` 写 setter 并按 `scrollHeight - clientHeight` 限制，和真实元素一致 → 证据：本轮矩阵测试
- 失误：多条快捷键在"匹配到了但目标不存在"时完全静默（没有对话时 `Alt+U`/`Alt+S`、没有指令时跳转、没有当前会话时 `Alt+R`），真机上用户只会看到"按键没反应"，日志也帮不上忙 → 规则：凡"匹配后无事可做"的分支都留一条 debug 日志（`hold:no-chat` / `scrollBottom:no-chat` / `userJump:no-target` / `rename:blocked` 等），让每一次按键都能在日志里找到归属 → 证据：`test/shortcuts.test.cjs` 的 no-target 测试
- 失误：沙箱里没有 `WheelEvent` 构造器，而插件在 `try/catch` 里 `new WheelEvent(...)` 发送"解除滚动锚点"信号——于是这条特性在测试中**从未执行过**，测试一直绿只是因为它被 catch 吞掉了 → 规则：`vm` 沙箱要提供浏览器里真实存在的全局构造器（`WheelEvent` 等），并给这类"workaround 分支"补一条可观测断言；同理，"测试绿"不等于"这行代码跑过" → 证据：本轮补的 wheel 信号测试

- 失误：想用 SendKeys / AppActivate / PostMessage 往 DSH 窗口注入快捷键来验证，Windows 前台锁 + 无地址化的 Chromium 子窗口，全部失败 → 规则：快捷键只能由人按，Agent 只读插件日志验证；日志必须有 scope 粒度（`shortcut` / `sidebar` / `hud`）
- 失误：想用浏览器客户端 `?token=` 连 `127.0.0.1` 验证，桌面端 token 是启动时临时签发 → 401 → 规则：不用 web 客户端代跑验证，走桌面端插件日志
- 失误：日志级别停在默认档时，`Alt+W` 的 info 记录看不到 → 规则：排查前先把「日志与排查」级别调到「常规」，或直接读 localStorage 里的 `entries`
- 失误：只写"修好了"而没有可复现的判断依据，下一轮又是猜 → 规则：每次行为修复配一条回归测试（`test/` 下两个测试文件的回归测试就是地基），并在 `docs/architecture.md` 留判定口径
- 失误：构造宿主布局夹具时把 `grid-template-columns: 280px …` 整串塞进 `frame.style.gridTemplateColumns`，而插件的 `readExpanded()` 用 `parseFloat` 读它 → `NaN` → 悄悄退到"量列宽"分支，测试看着绿其实没走 grid 目标态；同样的问题让"侧栏关闭后 HUD 复位"一直测不出来 → 规则：夹具必须还原 DOM 语义——`element.style.<prop>` 只放**值**，整条声明放 `getAttribute('style')`，否则测的是回落路径而不是主路径

## 本机网络与工具

- 失误：本机 `git` 全局配了 HTTP 代理，本地代理没启动时 `git fetch/push` 直接失败（`Failed to connect to github.com port 443`），而 `gh` 走 API 一切正常，很容易误判成"仓库/权限坏了" → 规则：先看 `git config --get http.proxy` 与端口是否有监听；绕过用 `git -c http.proxy= -c https.proxy= …`，大 pack 传输再叠加 `-c http.version=HTTP/1.1`（2026-11-06 实测：HTTP/2 直连会被 reset，HTTP/1.1 能过）
- 失误：`git pull` 会在网络阶段再 fetch 一次，网络抖动时明明已经 `fetch` 成功却 pull 失败 → 规则：已经 `git fetch` 到本地后，用 `git merge --ff-only origin/main` 完成快进，不重复走网络
- 失误：用占位符写提交身份时抄错一个字符（`{{EMAIL_…}}` 少一位），git 不会校验，commit author 变成未替换的字面量；两次都是推送前才靠 `git log -1 --format='%an <%ae>'` 发现 → 规则：每次 `commit` 之后、`push` 之前都跑一次 `git log -1 --format='%an <%ae>'`；发现错了用 `git commit --amend --no-edit --reset-author`（amend 会保留原 author，必须带 `--reset-author`），已推送的不要改写
- 失误：在本仓库用 `git log --format='%ae' --author='mbp-dsh' -1` 推导身份邮箱——本仓库没有该身份的历史提交，命令**返回空字符串**，脚本没校验就 `git -c user.email="$EMAIL" commit`，产出 `mbp-dsh <>` 的空邮箱提交；`git log --format='%ae'` 只显示空白，很容易当成"格式没对齐"放过（2026-12-27 每日维护）。同轮 `--amend --no-edit` 又只换了 committer、author 仍是空邮箱，第二次才用 `--reset-author` 修对 → 规则：推导身份后先 `test -n "$EMAIL"` 校验，**空值立即停下**，不要提交；跨仓推导要指定已知有该身份历史的仓库（`git -C <repo> log --author=…`，例如共享知识库 `cgartlab-ai-memory` 的 `identity/devices/_index.md` 对应的提交），本仓库没有该身份时不要退回全局 git 配置当 fallback；提交后 `git log -1 --format='%an <%ae>'` 自检，amend 改身份必须带 `--reset-author`

## 文案、设置与迁移

- 失误：新增设置段没 bump 对应的迁移版本，老配置读不出来（`boardProjVersion` 就漏过一次）→ 规则：加/改设置段必须 bump `*Version` 并在 `mergeSettings` 写迁移，保存统一走 `writeSettings`（0.1.14 补）
- 失误：`boardProjVersion` 迁移标记在 `mergeSettings` 写进 `board.boardProjVersion`（嵌套），判定却读顶层 `boardProjVersion`，两处各存各的，升级后反复触发迁移（审阅：0.4.0）→ 规则：迁移标记与判定必须读/写**同一层**；`Settings.boardProjVersion` 留在顶层，嵌套的 `BoardSettings.boardProjVersion` 是误加，删除
- 失误：`headerButtons` 迁移先逐 id 叠加用户 `side/hidden/order`，紧接着又 `cloneJson(DEFAULT_SETTINGS.headerButtons)` 整组替换，用户改过的按钮全被清掉（审阅：0.4.0）→ 规则：迁移只做**增量叠加**，绝不整组重置；特殊 legacy 信号（如 `header.capsule===false`）在叠加之上单独应用
- 失误：通知 / Toast 层级一度盖在模态背板之上 → 规则：新增浮层先决定它属于"模态背板之下"（Toast、通知 dock）还是"之上"（命令面板、弹窗），层级在 `src/styles.ts` 里成组管理，不临时加 z-index（0.1.14 修）
- 失误：README 里写死的快捷键说明与实际默认值漂移 → 规则：改快捷键默认值必须同步 `README.md` / `README.en.md` 的快捷键表与设置页文案，以及 `docs/architecture.md` 里点名的具体键（如 `Alt+U` / `Alt+M`）
- 失误：用户在 GitHub token 输入框填了 DSH 密钥引用 `{{API_KEY_...}}`（不是真实 PAT），插件把它当 token 发给 GitHub API → 401 → 规则：接受凭据的输入框检测框架占位符模式（`{{...}}`），显示警告提示用户填真实值（0.4.0）
- 失误：fallback 模式（无 workspace）下 path 输入用受控 `value` + row `key` 随 path 变 → 每次击键 row 重建、input 失焦 → 规则：path 输入用 `defaultValue` + `onBlur`（非受控，失焦时提交），不用 path 做 row key（0.4.0）

## 平台检测与修饰键文案

- 失误：`IS_MAC` 在 platform 非空时直接 return，只拿 platform 字符串排除 iphone/ipad/ipod；iPadOS Safari 请求桌面网站时是 `platform='MacIntel'` + UA 含 `iPad`，于是被当成 macOS、界面显示 ⌥/⌘ → 规则：平台判定无条件先查 UA 的 iOS 标记（`iphone|ipad|ipod`，忽略大小写）并立即返回 false，再走 `userAgentData.platform > navigator.platform > UA` 优先级；改检测必须给 `test/load.test.cjs` 的 `loadModule` 传 UA / userAgentData 变体做回归 → 证据：a6e314c，`src/core/combos.ts`、`test/load.test.cjs`
- 失误：`zh` / `en` 字典把 macOS 与 Windows 两套修饰键术语塞进同一句（「Option（⌥，Windows 为 Alt）」），字典拿不到当前平台，macOS 用户看到「Windows 为 Alt」、Windows 用户看到 ⌥/⌘ → 规则：用户可见的修饰键名一律用 `{ctrl}/{alt}/{meta}/{shift}` 占位符，渲染处传 `src/core/combos.ts` 导出的 `MODIFIER_LABELS`（与 `comboDisplay` 同一张 IS_MAC 派生的表），zh/en 同步，不写死 ⌥/⌘ 或 `Alt on Windows` → 证据：a6e314c，`src/i18n/zh.ts`、`src/i18n/en.ts`、`src/features/settings.ts`、`src/features/board.ts`

## 字典占位符与产物同步

- 失误：0.3.2 把 `sort.hint` 等字典改成 `{shift}` 占位符、settings.ts 渲染点已传 `MODIFIER_LABELS`，但 `src/features/board.ts` 的 3 个 `t('sort.hint')` 漏传第二参数（列头 tooltip 显示字面量 `{shift}`）；同时合并含 src 改动的 PR 时 `client.js` 没跟着重建，旧产物仍是修复前代码 → main CI step 7「The committed bundle matches src/」失败、`npm test` 在 HEAD 产物上 18 条中 2 条失败，运行时没有任何修复 → 规则：改字典占位符后必须 grep 全部 `t('<key>')` 渲染点并逐一传参；合并任何含 `src/` 改动的 PR 后必须 `npm run build`、`git diff --exit-code -- client.js index.js`，并确认 CI 的「产物一致」step 绿 → 证据：fe3f948，`src/features/board.ts`、`src/features/settings.ts`、`src/i18n/zh.ts`、`src/i18n/en.ts`、`test/load.test.cjs`、`client.js`
- 失误：`check-i18n.cjs` 只比对两本字典"有没有同一个键"，从不看值里的 `{placeholder}`——zh 写 `{count}`、en 写 `{n}` 时键都在、检查全绿，英文界面直接露出字面量 `{n}` → 规则：键级检查之外必须再做**值级**检查（同名占位符集合两边一致），否则"键齐全"会给出虚假的安全感；这类缺口只能靠"检查脚本自己有没有被测试过"来防——新检查一律配一条负向测试（在临时副本里制造漂移、断言 exit 1）→ 证据：`scripts/check-i18n.cjs`、`test/version-consistency.test.cjs`（`check-i18n rejects a key whose placeholders differ between the languages`）

## 宿主契约与版本适配

- 失误：0.6.2 修好"收不起来"后，重开变成"空面板"——只验证了列宽 380，没有验证面板里有没有内容；宿主隐藏列时会卸载标签内容，而 `active()` 仍报看板激活，于是打开路径跳过了唯一能挂回内容的 `openTab` → 规则：**几何不等于内容**，可见性/可用性必须验证用户真正看到的东西（面板内的 body 与文字），宿主隐藏面板后重新打开一律**无条件重新放置标签**，不能用 `active()` 推断内容还在 → 证据：`src/apply.ts`（`openDockBoard` 无条件 `openTab` + `verifyBoardOpened`）、`test/shortcuts.test.cjs`（`bodyMounted` 回归）

- 失误：0.6.1 之前一直按 DSH 0.2.2-rc.1 的 `remote.schedule.catalog()` 读任务（记录顶层带 `sessionId`）；DSH 升到 rc.3 后记录改成 `target` 判别联合，顶层字段没了，服务名与方法名却完全没变——插件照常激活、日志全绿，只有"自动化任务"徽标/类型筛选静默失效（用户看不出是坏了还是没数据）→ 规则：DSH 每次大版本（甚至 rc 之间）升级后，逐一对照插件读过的每个宿主记录形状（`schedule.catalog`、`agentPresets.list`、`workspaces.list`、`session.binding`、快捷键 `catalog`）反查新版类型定义；读取处一律写成"兼容形状"并配一份**当前宿主形状**的 fixture 测试 → 证据：`2bef7d4` 之前的 rc.1 写法、本轮 `src/core/schedule.ts` + `test/shortcuts.test.cjs`（rc.3 记录样例）
- 失误：右侧看板打开一直只调 `sidebarRight.toggleExpanded()`；rc.3 把"右侧栏是否出现"挪到 frame 层（`layout.openRightbar(track, fullscreen)` / `closeRightbar()`），dock 的展开标志已推不动栏宽，于是 Alt+N 只换了活动标签、栏宽始终 0（同一份代码在 rc.1 正常）→ 规则：宿主服务的方法名没变不代表语义没变；凡是宿主"开/关某个布局区域"的动作，改成优先走新版 frame/布局 API 并保留旧接口兜底，同时用两代宿主形状各写一条测试（`connectBoardPane({ frame: true })` / 默认 dock 形态） → 证据：本轮 `src/apply.ts`（`openDockBoard` / `closeDockBoard`）、`test/shortcuts.test.cjs`

- 失误：0.6.1 用"面板属性 + 宽度回退"两层推断看板是否打开；rc.3 关闭后仍把面板挂在 DOM 里（属性保持 true、面板宽度仍是全宽），两层推断都把"已关闭"读成"已打开"，Alt+N 于是永远走关闭分支——用户看到的是"怎么按都收不起来"→ 规则：**可见性判据只能有一个，而且必须是渲染结果**（frame 列宽度），属性/服务标志一律只用于*执行*动作，不能用于*判断*状态；任何"是否显示"的探测都要能被用户肉眼复核 → 证据：`src/core/dom.ts`（列宽权威）、`src/apply.ts`（`boardPaneShown`）、`test/shortcuts.test.cjs`（`connectBoardPane` 复刻 rc.3 的陈旧标志 + 开→关→再开回归）
- 失误：0.6.4 的可见性判据要求"看板内容在右栏列内"，而全屏时面板是覆盖整个 frame 的 overlay、内容比列更宽，于是全屏被读成"隐藏"，Alt+V 第二次按下仍走打开分支（只能开不能关）→ 规则：同一功能的展示形态不止一种（停靠 / 半宽 / 全屏），**判据必须覆盖所有形态**：先认宿主给的形态标记（`data-rightbar-fullscreen`），再按该形态应有的几何读尺寸；每种形态都要有一条回归测试 → 证据：`src/core/dom.ts`（`boardPanePainted` 先判全屏）、`test/shortcuts.test.cjs`（Alt+V 两条用例）

- 失误：DSH 0.3.0 把右侧栏换成带标签页的停靠面板，`[class*="_panel"][data-sidebar-right-open]` 这个 0.2 的标记只剩全屏时还在，于是 `isRightPanelExpanded()` 在"停靠展开"时返回 false，诊断日志把展开写成已收起；同一版里 `sidebarRight.closeTab()` 也被 `close(tabId)` 取代，插件里以「方法存在」为条件的替换路径静默跳过，表面全绿只有日志在骗人 → 规则：宿主大版本改版后，先读随包发布的**源码与类型**（`app.asar` 里带 `src/**.ts` 与 README，比压缩后的 `client.js` 可信），逐条核对插件读过的每个属性与服务方法；**"属性还在"不等于"语义还在"**，能力探测（`typeof x.fn === 'function'`）要在每次大版本重新点名核对；布局类状态一律"新版标记优先 + 旧版兼容 + 几何兜底"三层，并把优先级写进注释 → 证据：DSH 0.3.0-rc.1 的 `dsh-client-ui-layout`（frame 的 `data-rightbar-collapsed`）、`dsh-client-ui-sidebar-right/src/client/service.ts`（`close(tabId)` 取代 `closeTab()`）、本轮 `src/core/dom.ts`

- 失误：0.6.5 每关闭一次停靠看板就记一条 `board:close-concealed` **warning**，而那其实是 DSH 0.3 的正常现象——列被夹到 0，标签内容仍按全宽挂在 `overflow:visible` 的列里，必须由插件自己隐藏 → 规则：凡是"插件替宿主收尾"的动作，日志级别按**是否偏离宿主预期**定：正常收尾记 info，只有宿主没执行动作（列宽仍在）才 warn；否则健康环境会被自己的日志判成故障，排查时先怀疑错对象 → 证据：本轮 `src/apply.ts`（`concealStray`）

- 失误：给悬浮列表加"看板打开时让位"时，逻辑链（识别看板列 → 收起 → 移到列左侧）全部正确、日志也证明了 `dock{kind:'board'}`，但屏幕上药丸一动不动——因为列表默认定位模式会**丢弃程序设置的坐标**，只认"用户拖动过"或"记住上次位置"两种模式；同一段代码里还有两个坑：`lastKey === null` 同时被当作"未初始化"和"当前无占用"导致首次分支永远命中，以及重新锚定时没有重新发布渲染状态（只在首次让位 setState），于是从"侧栏让位"切到"看板让位"不生效 → 规则：位置/尺寸这类"程序想控制但默认由 CSS/用户控制"的属性，先确认渲染层是否采纳程序值（定位模式、受控/非受控），再谈算法；用独立布尔表达"未初始化"，不要拿业务值 null 兼任；锚点切换必须在每次重锚时同步更新渲染状态，不能只在首次 → 证据：本轮 `src/features/hud.ts`（`reserveKind` 每次 `dock` 都发布、`initialized` 独立、`useSavedPosition` 加入 `boardReserved`）
- 失误：让位优先级按"左栏第一、看板第二"写，而左栏默认就是展开的，于是看板永远排不上、药丸始终压在看板工具栏上（本地实测 overlap=true 连续三版）→ 规则：多个"占用者"排序的依据只能是**它是否真的占用药丸所在的位置**，不能按宿主的默认展开状态或直觉顺序；默认角落被谁覆盖，谁优先 → 证据：`src/features/hud.ts`（`readReserve` 看板先于侧栏）、`test/shortcuts.test.cjs`（`the floating list yields to the board column…`，同时断言左栏展开时仍以看板为准）

- 失误：DSH 升到 0.4.0-rc.1 后，插件在桌面端**根本没被加载**——`dsh plugin --profile desktop list` 直接给出 `incompatible-version`（`requirements {"engines.dsh":">=0.2.2-rc.3 <0.4.0-0"}`），profile 启动时把它拒绝（deny），日志里也不再有新的 `plugin ready`（`leveldb` 里最后一条还停在 12-27 00:34）→ 规则：**宿主升次版本后第一件事是看 `engines.dsh` 有没有把新版本挡在门外**，不要只看 UI 有没有坏（插件没加载，UI 会「什么都没有」，表面像没改过）；读 `dsh plugin --profile desktop list` 的 warning、以及宿主自带的 `docs/upgrade-guide/README.md`（在 `app.asar` 里，用 Node 读，见 `DSH_INSTALL_DIR`）逐条对照插件用到的 API；放宽范围前先在临时实例上跑 `live-check` 证明 0.4 真能跑 → 证据：`dsh plugin --profile desktop list` 的拒绝文案、`engines.dsh` 改为 `<0.5.0-0`、0.4.0-rc.1 上 live-check 15/15
- 失误：0.4.0-alpha.1 的升级指南说 Cordis 关联服务键名从 `remote.session` 改成 `remote:session`（`connection:authentication`、`uiSession:sessionStatus` 同理），运行时有**静默**的 `.`→`:` 兼容层；插件 `INJECT` 里仍写 `remote.session` 也能跑，但该兼容「将在后续破坏性发布时移除」→ 规则：宿主说某写法是过渡兼容的，当次就改，别等它真的移除；`ctx.remote.session` 的属性访问保持点号不变，只有 `inject`/`get`/`set` 这些**键名**用冒号 → 证据：`src/apply.ts` 的 INJECT 改成 `remote:session` / `remote:schedule` / `remote:agentPresets`，宿主自己的 `dsh-client-ui-schedule` 的 inject 也是这样写的

## 验证方法

- 失误：0.6.2/0.6.3 用"列宽 0"当"已关闭"，用户实际看到的是宿主把列夹到 0、标签内容仍以全宽挂在绝对定位层上继续显示（"画布变宽、看板还在，像开了两层"）→ 规则：**几何测量必须对准真正绘制的内容**——判断面板是否可见要看"内容是否画在面板范围内且尺寸非零"，并同时检查"有没有画在外面的残留副本"；只测容器尺寸会把被夹住的绝对定位层判成已隐藏 → 证据：`src/core/dom.ts` 的 `boardPanePainted` / `strayBoardBody`，`test/shortcuts.test.cjs` 的 "a body left painted after the column clamps" 回归

- 失误：连续三轮都用“自己开的无头浏览器 + 合成事件”验收，程序侧每次全绿，用户按 Alt+N 依旧完全没反应；真相是用户操作的**桌面窗口**里跑的是旧 bundle（其日志停在修复前的 `shown/active` 字段），而我只验证了另一条渲染链 → 规则：验收必须命中用户真正使用的运行环境；本机桌面窗口的日志在 `%APPDATA%\@deepseek-ai\dsh-desktop\Local Storage\leveldb`，改完先读它——看到 `plugin ready` 与 `board:toggle` 才会出现新字段（`shown/width`），据此判断窗口是否已加载新代码，再谈功能是否正常 → 证据：2026-11-16 的 leveldb 导出（旧 bundle 只有 `{"mode":"narrow"}`）
- 失误：只截“打开”的图就宣称双向可用，用户质疑“你截不出关闭的状态” → 规则：涉及开关、折叠、显隐的演示必须**成对呈现**（开/关各一帧，最好一张含四格时序的对照图），并在同一段录制里连续按出全部状态，不拿单帧代表全过程 → 证据：`docs/demo/alt-n-toggle-sheet.jpg`
## 测试与时间

- 失误：分组测试用固定偏移造样本（`now - 2 天` 期望落到「本周」），周一/周二的周界一变，这条测试就从绿变红，卡住了自动发布预检（2026-11-16 周一边界复现）→ 规则：凡是和「今天 / 昨天 / 本周 / 更早」这类日历边界有关的行为，测试样本必须**用与实现相同的边界函数推导**（startOfToday / startOfWeek / 星期偏移），并对边界不可达的情况（周一
- 失误：`npm test` 曾两次跑漏新测试文件（先漏 `test/github.test.cjs`，后漏 `test/notifications.test.cjs`），因为脚本里是**逐个枚举**的文件名，新增文件不会自动进来，CI 也就跟着漏 → 规则：测试入口用 glob（`node --test "test/*.test.cjs"`），不枚举文件；新增测试文件不需要改任何配置就能被执行，`node --test test/` 目录形式在本机 Node 26 上会按模块解析失败、不可用 → 证据：`package.json` 的 `test` 脚本、`.github/workflows/check.yml` 直接 `npm test`没有「本周」样本）显式分支，不用裸时间戳 → 证据：`test/shortcuts.test.cjs` 的 `weekSample` / `earlierSample`，`src/features/board.ts` 的 `timeGroup`
## 发版与合并

- 失误：v0.6.8 发版时 `chore(release)` 只把 `## [未发布]` 改成 `## [0.6.8] - 日期`，而插在节末给维护者看的占位注释 `<!-- 发版时把这一节的条目搬到… -->` 留在了标题之下、成了 0.6.8 小节的内容；`release-tag.mjs` 与 `changelogSection` 都原样取整段 → GitHub release 正文里混进一条 HTML 注释（页面上看不见，但 `version:report` 的 release-notes / CHANGELOG 对比立刻报 MISMATCH；市场目录因此前的每日重建滞后属正常）。规则：版本小节里的 HTML 注释是维护者提示，取 release notes 的提取器（`version-report.cjs` 的 `changelogSection` 与 `release-tag.mjs` 各一份）必须一起剥掉 `<!-- … -->` 再 trim，并给提取器留一条带注释的样例测试；已发布的 release 正文用 `gh release edit --notes-file` 对齐 CHANGELOG 小节 → 证据：v0.6.8 release body 与 `[0.6.8]` 仅差该注释行、正文已修，脚本修复随当日 PR
- 失误：在 `79e9d54` 解决 CHANGELOG 冲突时整体取了旧文件，把已随 v0.3.2 发布的 13 条又写回 `[未发布]`，同一批条目在两个小节重复——下一个版本会再"发"一遍已发布内容，读者也无法判断哪些真的没发 → 规则：解决 CHANGELOG 冲突以**已发布 tag 的版本小节**为准；发版后再合并分支，先按「条目前 40 字」比对 `[未发布]` 与各版本小节，重叠即删 → 证据：`76e6d81`（折叠）、`79e9d54`（merge 回退）、本轮修复

- 失误：0.6.9 发版用 `release:tag -- --install` 收尾，tag 与 registry 都成功了，最后一步却崩在 `spawnSync pnpm ENOENT`——同一文件里第 30 行早就写好了 `exec()`（注释原文："npm/pnpm 是 .cmd shim，Node 26 拒绝直接 spawn 批处理"），而新加的 `--install` 分支自己写了裸 `execFileSync('pnpm', …, { shell: false })`，正好绕过了为这个问题准备的辅助函数 → 规则：Windows 上调用 npm/pnpm/npx 一律走既有的 shim 转发，不新写裸 `execFileSync`；加代码前先在同一文件里找"是不是已经有人为同一个问题写过辅助函数"，绕过它比写错更隐蔽（错误信息只报 ENOENT，看起来像"没装 pnpm"，实际 `pnpm.cmd` 就在 PATH 上） → 证据：`scripts/release-tag.mjs` 的 `exec()` / `SHELL_SHIM` 与 `--install` 分支

## 主题与颜色

- 失误：0.6.13 的收起灯条用 `--dsw-alias-brand-primary` 当蓝光，在 DSH 亮色主题下它解析成近黑前景色（`--dsw-static-neutral-bluish-1000`），灯条变成黑色而不是 DeepSeek 蓝光（用户报告：亮色模式收缩后是黑的）→ 规则：DSH 的 `--dsw-alias-brand-primary` 是前景墨色（亮色近黑 / 暗色近白），**品牌蓝 / 强调色必须用 `--dsw-alias-brand-primary-new-colorprimary-new-color`**（亮色 `#4176E6`、暗色 `#5686FE`，贴近 logo `#4D6BFE`）；改颜色前先从宿主 `app.asar` 的主题变量表核对两个主题下的实际值，不要从 token 名字推断颜色 → 证据：`src/styles.ts` 的 `.pbx-hud.collapsed` / `pbxHudBarGlow` / `pbxHudBarPulse`、`test/load.test.cjs` 的颜色回归、宿主文档「Emphasis takes the platform's accent, never `--dsw-alias-brand-primary`」
