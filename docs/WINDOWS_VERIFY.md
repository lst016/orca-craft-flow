# Windows x64 预览版验收 · Windows x64 preview verification

本清单供测试人员使用。首次安装请按照 [快速上手](./WINDOWS_QUICKSTART.md) 复制插件文件夹。两个 Windows 组件尚未签名。已在 Windows 11 和 Chrome 158 上用已登录的项目验证了连接、账号和余额读取、模式切换及图片和视频查价。首次登录、实际扣点与自动取回仍待验证。若 Windows 或单位策略阻止运行，请记录提示并停止，保持安全保护开启。

## 不花积分的检查

1. 在 Windows x64 中以普通权限打开 Antigravity App 2.34.0 或更新版本和普通 Chrome，确认 Craft Flow 出现在插件列表中。点顶部的「登录 Google Flow」打开面板，识别到项目后检查按钮是否显示「Google Flow」。截图前遮住邮箱、项目和作品。
2. 首次使用时，点「用 Google 账号登录 Flow」，由本人在 Chrome 中完成登录、验证和首次提示，确认登录本身没有创建项目。已有项目时，把目标账号的 Flow 项目素材库放到最前面，保持窗口未最小化。回到插件点「连接当前项目」，对比官网头像下的邮箱和余额。若需新项目，须由本人确认并只新建一次。无法核实账号时不要提交。没有余额读数时，应显示「未显示余额」，不能把未知值显示成 0。
3. 写一条测试提示词，分别在生图和生视频模式查看价格。核对官网的账号、项目、模式、数量和积分。确认官网没有新增任务。不要点「确认生成」。
4. 有第二个 Gmail 时，在另一个普通 Chrome 窗口选中它的 Flow 项目。回插件切换账号，核对邮箱、项目和余额，确认旧报价已清空。再次打开面板检查连接。若只有一个账号，记录此项未测。
5. 有可用样片时，尝试将已下载的原图和 MP4 分别拖入面板，核对图层显示和时间线播放。把手动导入和自动回传的结果分开记录。

### 复测 Chrome 158 和 159 的项目识别

请用插件文件夹里**同一版本**的 `verify-windows.ps1` 和 `dist/windows/flow-ui.exe`。如果首页停在 Quick Flows，选「项目」(Projects)。先打开已有图片或视频的项目，即使素材按「今天」等日期分组，也应显示正确的项目名。旧版应显示 `Heading 1`，允许出现日期标题。请先关闭 Flow Agent。新版英文界面请停在 **All media**，保持侧栏展开。自检应显示 `DocumentTitle 1`、`MediaHeading 1` 和 `ChatsLink 1`。此时 `Heading 0` 是正常的。空白聊天区会显示 `ChatBox 1` 和 `Prompt 0`，图片或视频直接模式会显示 `DirectBox 1` 和 `Prompt 1`。在插件内分别查价，看到报价就停。如果提示手动选择模式，请在官网空输入框键入 `/`，点选 `/image` 或 `/video`，不要按回车。返回插件重新查价。若失败，请只提供版本、失败步骤和脱敏后的诊断结果。

## 可选诊断

在资源管理器打开已安装的 craft-flow 文件夹。在此目录打开 PowerShell，使用普通权限。请先确认文件来源可信。若系统或单位策略限制运行，请停止，记录错误并反馈。不要绕过执行策略或关闭安全保护。

默认诊断只做离线检查。

```powershell
.\verify-windows.ps1
```

需要检查已打开的 Flow 项目时，先在普通 Chrome 里把该项目素材库置前，再回到 PowerShell 运行下面的命令。它只核对当前项目，不创建项目、不生成，也不消耗积分。

```powershell
.\verify-windows.ps1 -Flow
```

自检通过只表示相应组件可以运行。还需在插件面板核实真实账号、报价、提交和取回行为。

## 单独确认后才测试生成

仅当账号本人明确同意本次测试和预算，且面板与官网的价格和参数一致时，才确认生成。每项只提交一次。优先在报价为 0 积分时验证图片回传。视频测试请单独核对积分上限、时间线播放和声音。核对生成后的实际扣点。

有待取回作品时，确认无法直接切换账号或再次提交。关闭面板，提交后 30 分钟内回到同一工程恢复检查。若错过自动检查期，在提交后 7 天内从原账号和原项目查找。确认恢复没有再次提交。测试放弃取回时先选「保留记录」，验证可以继续查找。仅在已备份原件且本人不再需要跟踪时才清除本机记录，清除后官网作品仍应保留。网页状态不明时先查看官网，不要重试生成。

请记录插件、Windows、Chrome、Antigravity 的版本，以及操作步骤、预期结果、实际结果、首次出错位置和是否扣点。请不要附带密码、验证码、Cookie、API Key、完整邮箱、项目链接或敏感作品。区分真实等待和人为延后检查。

## English

For Chrome 158 and 159, use the script and helper from the same ZIP. Switch from Quick Flows to Projects and open a project containing date groups. In the classic layout expect `Heading 1` and turn Flow Agent off. In the English Chats layout, open **All media** with the sidebar expanded. Expect `DocumentTitle 1`, `MediaHeading 1` and `ChatsLink 1`. The old counters may show `Heading 0` and `Prompt 0` in chat. Direct mode should show `DirectBox 1` and `Prompt 1`. Check both prices in the panel. If prompted, type `/` in the empty web composer and click `/image` or `/video` without sending. Return to the panel and stop at the quote. Do not share email addresses, project URLs or credentials.

This optional test plan follows the [Windows quick start](./WINDOWS_QUICKSTART.md). Both Windows helpers are unsigned. On Windows 11 with Chrome 158, we checked a signed-in project, account and balance display, mode switching and both image and video quotes. First sign-in, spending and automatic downloads still need testing.

- Check plugin discovery and panel startup with Antigravity App 2.34.0 or later and regular Chrome under a standard Windows x64 account. On first sign-in, complete verification yourself and check that signing in alone creates no project. Use an existing project if possible. Only the account owner should confirm creation of a new one. Compare the account, balance and project with Flow. Missing credits must stay unknown.
- Check both image and video prices without confirming. Verify no submission. If two accounts are available, switch between projects in separate windows. Verify the old quote is gone. Record manual file import separately from automatic retrieval.
- From the installed craft-flow folder, use the first PowerShell command above for offline checks. The second checks only the existing Flow project, without creating or generating anything. If local policy blocks execution, stop. Keep security protections enabled.
- Only test generation with the account owner’s explicit approval and budget. Confirm once per approved item. Check actual credit usage, image layers and timeline playback including audio. If uncertain, check Flow first.
- While an import is pending, check that account switching and another submission are blocked. Reopen the same project within 30 minutes of submission to check recovery. For up to 7 days, check the original project for results without resubmitting. Verify Keep record preserves recovery. Only clear the record after saving the result and checking that the owner no longer needs tracking. Verify the work remains on Flow.
- Record versions, observed behavior, whether credits were spent and the first failing step. Redact identity, credentials, project links and private media. Label simulated delays separately from real queue time.
