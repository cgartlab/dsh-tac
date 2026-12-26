# 每日维护：定时任务、判定清单与协作工作流

> 每天定时检查 `cgartlab/dsh-tac` 的 open PR：没问题就合并；有问题先在 PR 分支上修好再合并；
> 发版 PR 合并后按发布流程打 tag 与 release。本文是这套流程的可重建说明，不依赖任何对话记忆。

## 定时任务（当前生效）

| 项 | 值 |
| --- | --- |
| 时间 | 每天 **09:00（Asia/Shanghai）** |
| 标题 | 同步 main 分支并巡检修复插件 |
| 任务 id | `schedule-acac5041-2e65-4873-ad03-1c7ab5d5f6f0` |
| 投递目标 | 固定投递到本维护会话（`this_session`），cwd `/Users/chenyang/Documents/github-repos/dsh-project-board`（mac-mbp） |
| 授权范围 | 同步 main、只读巡检（macOS 兼容 + 全功能回归）、修有证据的问题并重建产物、推独立分支 + 开 PR；**不直接 push main、不自动合并任何 PR** |

重建方法：`schedule_create` 一次，`rrule` 用

```
DTSTART;TZID=Asia/Shanghai:YYYYMMDDT090000
RRULE:FREQ=DAILY;BYHOUR=9;BYMINUTE=0
```

`target` 选 `this_session`（固定投递到本维护会话），prompt 直接复用本文「处理流程」「团队分工」「版本发布流程」三节——它们是
任务 prompt 的权威副本，改流程时两边一起改。**注意**：任务 prompt 里的提交身份若与本机不一致，按
`identity/devices/_index.md` 的「设备×代理」取（mac-mbp × DSH = `mbp-dsh`），不照抄别的机器。

## 判定清单（全过才算「没问题」）

a) CI：`headRefOid` 那个 commit 上的 `check` workflow 为 SUCCESS（别拿旧 commit 的绿充数）。
b) 可合并：`mergeable: MERGEABLE` 且 `mergeStateStatus: CLEAN`（无冲突、无待处理 review）。
c) 改动面：`gh pr diff <n> --name-only` 落在插件范围内；无密钥 / 真实 token / 私钥；无无关的全仓格式化。
d) 产物一致：改了 `src/`、`scripts/` 或 `package.json` 就必须带重建后的 `client.js`（`index.js` 同理）；
   本地复算 `npm run build` 后 `git diff --exit-code client.js index.js` 必须干净。
e) 工程规则：只改 `src/`、不手改产物；快捷键五处同步；用户可见文案 zh + en 齐全；主题 token；不新增运行时依赖。
f) 文档与版本：`CHANGELOG.md` 有条目；改快捷键 / 设置 / 界面要同步 `README(.zh).md`、`docs/`；
   改 `version` 时 `package-lock.json` 同步、有对应版本小节、产物 banner 版本一致、PR 写明 tag 计划。
g) 测试：`npm test` 全绿；新行为有回归测试；不得为变绿删测试或放宽断言。

## 处理流程

1. **同步**（`main-sync`）：`git fetch origin`，失败最多重试 2 次，仍失败写「没查成」+ 原始错误，**禁止写成「无更新」**。
   当前分支相对 `origin/main` 有独有提交时用 `git rebase origin/main` 把补丁重新应用，冲突立即停下上报，
   **绝不 merge、绝不 force**；无独有提交则 `git pull --ff-only`。报告 ahead/behind 与
   `package.json` / `package-lock.json` / `CHANGELOG.md` 的版本一致性。
2. **只读巡检**（`macos-compat` 与 `feature-audit` 并行）：各自产出问题清单，逐条标明「已验证 / 没查成 / 未验证」。
   检查域见本文「团队分工」。
3. **修复**（`patch-delivery`）：汇总去重定级，**只修有真实证据的问题**；改动落在 `src/` → `npm run build`；
   每改一处回读并跑相关测试。有用户可见改动时 bump patch 版本（`package.json` + `package-lock.json` + `CHANGELOG.md`），
   重建产物一起提交。四项自检必须全绿，且重建后 `git diff --exit-code client.js index.js` 干净；
   绿不了就如实报告阻塞，不硬提交、不删测试绕过检查。一次一个意图提交。
   提交身份按本机取（mac-mbp × DSH = `mbp-dsh`，邮箱用 `git log --format='%ae' --author='mbp-dsh' -1` 推导，不手敲）。
4. **推 PR**：推到独立分支（`fix/` `feat/` `docs/` `chore/` 前缀，工作区 hooks 会校验），
   `gh pr create` 到 `main`，正文写动机 / 改动 / 验证 / 文档与版本一致性。开 PR 前先查同 head 是否已有开放 PR。
   **不直接 push 到 `main`、不自动合并任何 PR**（合并由人或值守流程在判定通过后执行）。
5. **报告**：同步到哪个 commit、发现 / 修复了什么、四项自检结果、PR 编号与链接、未验证项、待人工处理项。
   **「没查成」不得写成「没有」**：查不到、权限不足、CI 未出结果都要写明原因。

## 值守：判定清单与合并

人工或值守会话处理 open PR 时用这套（每日任务只开 PR，不做合并）：

1. 没有 open PR → 报告「今天没有 PR」，不动任何东西；Draft PR 跳过并列出。
2. 不达标 → `gh pr checkout <n>`，在分支上修（只改 `src/`）→ `npm run build` → 四项自检全绿 → 推回同一分支，**绝不 force push**。
3. 修不了（需求不清 / 需产品决策 / 涉及权限或密钥）→ 不动 PR，报告卡点并跳过。
4. 四层判定全过才合并：`gh pr merge <n> --squash --delete-branch`；随后 `git checkout main && git fetch origin && git merge --ff-only origin/main`，
   确认 `git log -1` 是这次 squash 的提交、CI 在 main 最新 commit 上跑绿。

## 版本发布流程

- **发版 PR**（改了 version + 有 `[<version>]` CHANGELOG 小节 + 已重建产物）合并后，按仓库自动化发布流程（根目录 `AGENTS.md`「发布」）：
  1. `npm run release:preflight` —— 必须打印 `READY`（校验版本面一致、产物与 src 一致、CHANGELOG 有该版本小节、registry 尚无该版本、`check`/`test` 全绿、tracked 树干净；未跟踪草稿不影响）；
  2. `npm run release:tag` —— 打 annotated tag `v<version>` 并 push（触发 `.github/workflows/publish.yml` 用 OIDC 可信发布 `npm publish`，无需 token）、`gh release create --latest`、再轮询 registry 直到出现该版本。
  发版后核对：tag 指向 main 的 merge commit、`gh release list --limit 1` 正确、产物 banner 版本与 tag 一致；再跑 `npm run version:report` 核对所有版本面（`package.json` / 锁文件 / 两个产物 banner / CHANGELOG / tag / npm latest / 市场目录），有 `MISMATCH` 就先修再继续。
  **市场目录 `dsh-plugin-catalog` 每天约 04:50 UTC 重建**，发行后市场页会滞后到次日重建——报告里显示 `lags` 属正常等待，不是漏发；次日重建后再跑一次报告确认它已收录。重启应用后可用 `npm run version:report -- --gui=http://127.0.0.1:<端口>` 问运行中的应用装的是哪个版本；但 **DSH 0.3.0 起桌面端整条 HTTP 路由都要启动令牌**，不带令牌会返回 401（报告里标 `needs the launch token` 并跳过）。0.3 上请改用磁盘 + 日志核对：`dsh plugin --profile desktop list` 看安装版本、`cmp client.js ~/.dsh/profiles/desktop/node_modules/dsh-tac/client.js` 比字节、读插件日志里 `plugin ready` 的时间戳与 `panelFlag` / `hud dock` 等字段确认新版本真的在跑。
- **普通 PR**：不 bump 版本、不打 tag；只确认 `CHANGELOG.md` 的 `[未发布]` 里有该改动
  （缺就补一条，单独一次 `docs:` 提交推到 main），并在报告里写「该发版了」。
- 发版前四项自检必须全绿：`npm run typecheck` / `npm run build` / `npm run check` / `npm test`。

## 安全边界

- 禁止：force push、改写远程历史、改 PR 的 base 分支、关闭或改写他人在审的 PR、在 `main` 上直接改代码
  （唯一例外：给 `[未发布]` 补一条 CHANGELOG 的 `docs:` 提交）。
- 允许：推 PR 分支、squash 合并通过判定的 PR（含 `--delete-branch`）、发版 PR 的 tag 与 release。
- 网络 / CI / 凭据查询失败必须写明「没查成」及原始错误，不得写成「没有」。

## 网络注意

- 若 `git fetch` / `git push` 报「Failed to connect to github.com:443」或「Recv failure: Connection was reset」，先分清是代理没起来、还是 `NO_PROXY` 把 github.com 排除了。`gh`（走 API）通常不受影响，可用它区分「网络整体不通」和「git 传输被重置」。
- 排查：`git config --get http.proxy` 和 `NO_PROXY` 一起看。`NO_PROXY` 含 `github.com` 时 git 一律直连，`http.proxy` 形同虚设；直连的 `ls-remote` 可能通，`push` 的 POST 却被重置——**只测到 `ls-remote` 通不代表能推**。
- 绕过（2026-12-24 在 **win-main** 实测唯一有效的写法，单条命令内生效、不改任何配置；PowerShell 语法）：
  `$env:NO_PROXY=''; git -c http.proxy=http://127.0.0.1:7897 -c https.proxy=http://127.0.0.1:7897 -c http.version=HTTP/1.1 push origin main`。
  反效果写法：`git -c http.proxy=`（清空代理）会让 git 直连，在那台机器上只会更快失败。
  **macOS 上等价写法是把 `$env:NO_PROXY=''` 换成命令前缀 `NO_PROXY= git -c … push …`，本机尚未实测**——没验证过的写法不要写成结论。
- 仍失败再改用 `gh api` 读写文件（在服务端产生提交），不要用 reset / force 硬来。

## 团队分工（每日任务使用）

每日 09:00 任务用固定四人团队（`send_message` / `team_task_create` 派发，**主会话不要自己重做它们的检查**）；
`team_task_create` 建任务时在 `write_scopes` 声明范围。

| 成员 | 职责 | 写范围 |
| --- | --- | --- |
| `main-sync` | 同步、ahead/behind、版本与 CHANGELOG 一致性 | 无（只读 + git refs） |
| `macos-compat` | macOS 兼容：IS_MAC、`⌥` 标签与规范顺序、安全区与全屏、真实 GUI 0 错误 | 无 |
| `feature-audit` | 全功能回归：四项自检、功能矩阵、i18n、文档一致、真实 GUI、远程足迹 | 无（可跑命令） |
| `patch-delivery` | 汇总去重定级、修复、重建产物、提交、推分支 + 开 PR | `src/`、`package*.json`、`CHANGELOG.md`、`README*.md`、`test/*`、`docs/*`、`client.js`、`index.js` |

**为什么只有一个写者**：`src/` 里多个模块会一起改（combos / styles / i18n / apply / features），
并发写同一批文件必然冲突；三名检查员只读并产出问题清单，由 `patch-delivery` 串行修复。
合并由每日定时任务（或人）在判定通过后执行，`patch-delivery` 只负责把 PR 准备好。

## 仓库规则速查（0.3.0 起）

- 源码 `src/`（TypeScript，strict），产物 `client.js` / `index.js` 由 esbuild 生成。
- 只改 `src/` + `npm run build`；改版本必须重建产物（banner 带版本）。
- 任何用户可见文案 zh + en 都要有；`en: Record<keyof typeof zh, string>` 让缺键编译失败。
- 每次行为修复配一条回归测试；修 bug 把「为什么会发生」写进 `LESSONS.md`。
- 分支与提交规约、发布流程见根目录 `AGENTS.md` / `LESSONS.md`。
