# Craft Flow · Mac 版快速上手

在 Antigravity 里用自己的 Google Flow 积分生图、生视频。首次在常用 Chrome 登录，之后在插件里查价、确认生成和取回作品。这条路径无需 API Key、Chrome 扩展或单独安装 Node.js。官网改版或权限受限时，可从 Google Flow 下载原件，拖入插件。

English instructions are in the “English · Mac quick start” section below.

准备好 Mac 上的 Antigravity App 2.34.0 或更新版本、普通 Google Chrome 和[可使用 Google Flow 的个人 Google 账号](https://support.google.com/flow/answer/16353333)。Google 要求年满 18 岁、完成年龄验证且所在地区受支持。部分功能还需 Google AI 订阅。

## 安装一次

日常使用推荐 [Mac 正式版 0.3.6](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.3.6)。使用多个 Chrome 个人资料、新版英文 Chats 界面，或想试用 Flow Music 和 Lyria 4，请选 [Mac 0.4.4 预览版](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.4.4-preview)。两版使用同一插件目录，请只安装一个版本。

升级前请等正在下载的文件完成，把旧的 craft-flow 文件夹移到插件目录外备份，保留数据和本机恢复记录。请勿合并两个版本。

1. 双击 Mac 版 ZIP 解压。找到包含 plugin.json 的 craft-flow 文件夹，保留这个访达窗口。
2. 在访达按 ⌘N 新开窗口，再按 ⇧⌘G 打开「前往文件夹」。复制下面这一行，粘贴并按回车。

       ~/.gemini/config/plugins/

3. 若找不到目录，先前往 ~/.gemini/，按 ⇧⌘N 依次新建缺少的 config 和 plugins 文件夹。将整个 craft-flow 文件夹拖入 plugins。安装后检查文件位置。

       ~/.gemini/config/plugins/craft-flow/plugin.json

4. 打开 Antigravity 左侧的 Plugins，选择 Craft Flow。预览版点顶部的「登录 Google Flow」，正式版点「Google Flow」。预览版识别到已连接或已保存的项目后，按钮也会显示「Google Flow」。找不到插件时，先确认没有多套一层文件夹。仍未显示时，保存工作，等其他任务完成后再重新打开 Antigravity。

升级后，请等当前任务结束，在 Customizations → Installed → Craft Flow → MCP 中重启 **studio**，关闭旧面板再打开。无需重启其他插件。

## 连接你的 Google Flow

macOS 的「辅助功能」允许 Antigravity 控制其他应用。Craft Flow 使用它操作 Chrome 的 Flow 网页、核对账号和积分、取回作品。若同意，点「打开辅助功能设置」，在「系统设置 → 隐私与安全性 → 辅助功能」里开启 Antigravity。列表中没有时，点「+」从「应用程序」添加。返回插件后会自动检查，也可以点「重新检查」。不授权时仍能在官网生成、下载后拖入原件。

建议使用简体中文或英文的 Chrome 和 Flow 界面。其他语言下，插件可能无法识别网页按钮。根据你的情况选择入口。

- **已有项目**　在 Chrome 打开目标项目的素材库，把它放在其他 Chrome 窗口前面，回插件点「连接当前项目」。再次使用时也可点「继续上次项目」。
- **首次登录**　点「用 Google 账号登录 Flow」，在 Chrome 亲自选账号、完成 Google 验证和「开始使用」等提示。登录本身不会新建项目。
- **已登录或有多个 Gmail**　在目标账号的 Chrome 窗口打开 [Flow 首页](https://flow.google.com/)，放在其他 Chrome 窗口前面，回插件点「使用当前 Flow 窗口」。登录中也能这样换窗口。

若需要空白项目，先点官网头像核对账号和权益，再回插件点一次「确认账号并新建项目」。新建空白项目不扣积分。若官网弹出首次使用提示，点「查看 Flow 窗口」亲自处理，然后等原项目打开。请勿重复新建。

看到「已连接」后，核对邮箱、项目名和剩余积分。余额没显示时，可点「检查连接」或在官网头像下查看。**保持项目标签页选中，Chrome 窗口可以放在后台，请勿最小化。**

## 第一次先查价，不花积分

**新版 Chats 界面（0.4.4 预览版）**　新版目前匹配英文控件。展开侧栏并停在 **All media**。在官网空白框键入 `/`，点选 `/image` 或 `/video`，看到 **Describe the image** 或 **Describe the video** 后回插件查价。不用发送消息。切换类型时，先移除旧的模式标签再选新模式。

1. 选「生图」或「生视频」，输入想法，比如「清晨的湖面上漂着一只薄荷色纸船」。
2. 点「查看所需积分」。查价会选定模型和单份输出，但不会提交任务。只想测试连接，到这里就可以停下。
3. 准备生成时，请核对账号、项目、参数和积分，在两分钟内点一次「确认生成」。实际扣点由 Google Flow 结算。提交期间请勿同时编辑官网项目。
4. 保持面板和 Chrome 开启，让 Chrome 把原件存入系统「下载」文件夹。系统若询问下载或文件访问权限，请自行确认。面板约每 6 秒检查一次进度，最多检查 30 分钟。插件会尝试把原图加入图层，把 MP4 加入时间线。

**哪些功能另收费？** Google Flow 面板使用当前连接账号的积分。自动拆层、Omni API 和部分工作流使用另行配置的服务，按该服务计费。聊天里的视频工具不使用 Flow 积分。剪辑和导出可能需要 FFmpeg。

## 给短片配乐 · Mac 0.4.4 音乐预览版

**以下 Lyria 4 功能仅在 Mac 0.4.4 音乐预览版中提供。正式版 0.3.6 仍使用 Lyria 3.5。** 在左侧点 **配音乐** 打开 **音轨工坊**，任选一种方式。

### Flow Music · 免 Key

Mac 的自动取回功能仍在实验阶段，尚待插件内全流程实测。音乐积分与图片、视频分开计算，单次扣点和出歌数量未知，余额可能延迟更新。

1. 在 **Flow Music** 点 **打开 Flow Music**。用常用 Chrome 登录，自行决定是否授权 Google One 权益。在制作人设置里选 **Lyria 4**，保持对话标签页选中、窗口未最小化。
2. 确认 Antigravity 已有 Mac 辅助功能权限。回插件点 **连接当前音乐对话**，核对账号、模型和音乐积分余额。
3. 写下配乐描述，点 **准备官网草稿**。这一步只填写官网输入框。核对无误且接受未知扣点时，点 **发送一次 · 扣点未知**。
4. 保持面板打开。插件尝试下载唯一匹配的 MP3，在「下载」中最多用 60 秒匹配本次文件。空配乐轨会自动加入新曲。已有配乐时，新曲只存入 **工程音轨**。

没收到时先检查原对话和「下载」。回原工程重新连接同一账号与对话，点 **检查作品**。插件不会自动重发。**结束本机跟踪** 只清除本机的待取回记录，不会取消官网任务。也可用 **导入本地音乐** 选择 MP3 或 WAV（最大 64 MiB）。

### Lyria API · 单独计费

使用已开通付费服务的 Gemini API Key，选 **Lyria 4**，写下配乐风格，按需 **添加器乐参考**，再点生成。对显示 **修改 · API** 的音轨，可指定要改的时间段，生成新版本。每次生成或修改都单独计费。

**选择配乐段落**　若要切换配乐，试听后点 **挂入时间线**。在 **剪成片** 里播放原曲，听到想用的段落时点 **设为入点**，再填 **淡入淡出各（秒）**。

## 换一个 Gmail

1. 先处理待取回的作品。点「切换账号」选择目标邮箱。可将两个账号的项目分别放在两个 Chrome 窗口，各自选中项目标签页，然后点「刷新列表」。
2. 记住的项目若已关窗，点「在 Chrome 打开」，等插件重新核对账号。列表里没有目标账号时，点「添加账号」，在 Chrome 里切换或登录，再按首次连接的步骤连接项目。
3. 切换后请核对邮箱和项目，重新查价。无法核实时，先在官网核对头像，再重新连接。切换 Flow 账号不会更改可选的 Craft Flow 个人资料或 API 设置。

## 排队太久或没收到作品

以下步骤适用于生图、生视频。配乐请用音轨工坊的 **检查作品**。请先看原工程、官网项目和「下载」文件夹。**不要为了取回作品重复生成。**

- **提交后 30 分钟内**　关闭面板或点「暂停检查」会暂停自动检查。回到同一个本地工程，打开 Google Flow。若看到「继续检查并自动取回」，点它即可继续。
- **0.4.4 预览版**　若旧版漏掉了带「。」等标点的作品，保留本机记录，升级后在原工程点「查找已生成的作品」。若提示同名，请点「打开原项目」，按画面核对后下载原件，再点「导入作品」。无需重新生成。
- **提交后 7 天内**　暂停、自动检查到期、插件服务重启或取回失败后，可在原工程点「查找已生成的作品」。需要能访问原账号和原项目。查找不扣积分，不会重新生成或自动下载。
- **找回原件**　若还在排队，可稍后再查。项目已关闭时，点「打开原项目」，等素材库加载后回插件点「刷新作品」。核对标题和类型，选中要取回的结果，再点「取回原图」或「取回原片」。
- **手动导入**　官网界面变化、标题重名、下载位置不同或超过 7 天，都可能影响取回。可从官网下载原件，拖入面板或点「导入作品」。支持 PNG、JPEG、WebP 图片（最大 6 MB）和 MP4 视频（最大 128 MB）。

若生成时尚未建本地工程，取回前请先留在原页面。没有原工程可切回时，请在原 Flow 项目下载原件，拖入插件，核对导入成功后再清除本机记录。

本机一次只保留一笔待检查记录，完成取回后才能再次生成或切换账号。若已手动导入或不再需要找回，点「放弃取回」，再点「清除本机记录」。这不会取消官网任务。要稍后再查，请选「保留记录」。

## 遇到问题

- **登录检查暂停**　关掉面板或等待 5 分钟后，可在首次点击起 30 分钟内点「继续登录」或「继续连接项目」。若插件服务重启、超时或已点「停止等待」，请重新连接已有项目。
- **误关 Chrome 窗口**　还没请求新建时，点「重新打开 Chrome」。已请求新建时，点「打开 Flow 首页」，找到刚才的项目并打开素材库，再点「连接当前项目」。
- **进度没有更新**　回到 Antigravity，保持原项目窗口未最小化，必要时让它露出一角。使用其他 Chrome 窗口时，取回可能暂停。插件有时会把项目移到其他 Chrome 窗口前面，让页面更新。
- **插件打开空白**　在 Customizations → Installed → Craft Flow → MCP 中找到 studio，点旁边的 ⋮ → Restart，仅重启该插件服务。已提交的作品请按上方步骤找回。

## 数据与卸载

Google 登录和验证由你在 Chrome 完成。插件从 Flow 网页读取当前邮箱和积分，不读取密码或 Cookie。提交时提示词会发给 Google Flow。每次取回原件最多用 60 秒匹配「下载」中的新文件名。导入的作品保存在本地工程中。

- 本机记住上次的项目编号和网址中可选的账号数字路径，并为最近最多 10 个账号分别保存邮箱摘要、打码邮箱和最近项目路径。
- 图片和视频的待取回记录包含项目路径、状态和比对摘要。可查找期为提交后 7 天，过期后插件会在下次读取时尝试清理。
- Flow Music 为每个工程单独保存待取回任务编号、时间和账号对话及配乐描述的比对摘要。取回成功或点 **结束本机跟踪** 后清除。
- 这些连接与找回记录不保存完整邮箱、余额、密码、Cookie、提示词或提交授权。若另行在「设置」中保存 API Key，密钥会写入本机配置文件。请勿分享该文件。

点「切换账号 → 忘记 → 确认忘记」可忘记其他账号的项目，当前连接可点「断开并忘记」。这些操作会保留官网项目和 Google 登录状态。仍打开的项目还可能出现在列表中。

卸载前请备份本地作品。打开 Customizations → Installed，在 Craft Flow 旁点 ⋮ → Uninstall。没有此项时，将 craft-flow 文件夹移出 plugins。可在 macOS 系统设置中撤销 Antigravity 的辅助功能权限，注意这也会影响依赖该权限的其他功能。

## English · Mac quick start

Use your own Google Flow credits to create images and videos in Craft Flow. You’ll need Antigravity App 2.34.0 or later, regular Google Chrome and [a personal Google account eligible for Flow](https://support.google.com/flow/answer/16353333?hl=en). You don’t need an API key, Chrome extension or separate Node.js installation for this workflow. If site changes or permission settings interrupt the connection, download the original from Flow and drag it into Craft Flow.

### Install once

Choose [Mac 0.3.6 stable](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.3.6) for everyday use or the [Mac 0.4.4 preview](https://github.com/ZSeven-W/craft-flow/releases/tag/v0.4.4-preview) for multiple Chrome profiles, the new English Chats layout, Flow Music or Lyria 4. Both use the same folder. Install only one version at a time.

Wait for active downloads to finish. Back up the old craft-flow folder outside the plugins directory and keep your data and recovery records. Keep the two versions separate.

1. Unzip the Mac download and locate the craft-flow folder containing plugin.json.
2. Open a second Finder window. Press Shift–Command–G, paste this line and press Return.

       ~/.gemini/config/plugins/

3. If needed, go to ~/.gemini/ and create the missing config and plugins folders. Drag the entire craft-flow folder into plugins. Check the final location.

       ~/.gemini/config/plugins/craft-flow/plugin.json

4. Open Plugins → Craft Flow in Antigravity. Choose **Sign in to Google Flow** in the preview or **Google Flow** in the stable version. The preview also shows **Google Flow** once it recognizes your project. If the plugin is missing, check for an extra nested folder. If necessary, save your work and let running tasks finish before reopening Antigravity.

After upgrading, wait for active jobs to finish. Restart **studio** under Customizations → Installed → Craft Flow → MCP and reopen the panel. For best results, use Chrome and Flow in English or Simplified Chinese. Controls in other languages may go unrecognized.

### Connect your account

Mac Accessibility access lets Antigravity control other apps. Craft Flow uses it to operate the Flow page in Chrome, check credits and retrieve work. If you agree, choose **Open Accessibility settings** and enable Antigravity in System Settings → Privacy & Security → Accessibility. Use + to add it from Applications if needed. Return to the panel and choose **Check again** if prompted. Without access, you can still generate on the website and drop in a downloaded original.

- **Existing project** — Bring its media library to the front of Chrome and choose **Connect current project** in Craft Flow. Next time you can choose **Continue last project**.
- **New to Flow** — Choose **Sign in to Flow with Google**. Select your account, complete verification and review welcome prompts yourself in Chrome. Signing in alone creates nothing.
- **Already signed in or using multiple accounts** — Bring the desired account’s [Flow home page](https://flow.google.com/) to the front of Chrome and choose **Use current Flow window**. This also works during sign-in.

If you need a blank project, check your account and benefits under the Flow avatar, then choose **Confirm account and create project** once. Creating a blank project costs no credits. If a welcome prompt appears, choose **Show Flow window**, review it yourself and wait for the requested project. Avoid creating a second project.

Check your email, project and balance. If the balance is missing, choose **Check connection** or check the Flow avatar. Keep the project tab selected. Chrome can stay in the background. **Leave its window open without minimizing it.**

### Start with a free price check

**Chats layout (0.4.4 preview)** — Keep the English sidebar expanded on **All media**. In the empty web composer, type `/` and click `/image` or `/video`. Return to Craft Flow without sending. To switch, remove the old command first.

1. Select **Image** or **Video** and enter a prompt such as “A mint-green paper boat drifting on a lake at dawn.”
2. Choose **Check credits**. This selects the model and a single output. You can stop here without submitting a job or spending credits.
3. To generate, review the account, project, settings and cost. Choose **Confirm generation** once within two minutes. Google Flow charges the credits. Avoid editing the online project during submission.
4. Keep Chrome and the panel open. Save originals to your Mac’s Downloads folder and review any permission prompts. Craft Flow checks progress about every 6 seconds for up to 30 minutes. It tries to import the original image as a layer or the MP4 as a timeline clip.

**Other costs** — Automated layer extraction, Omni API and some workflows use separately billed services. The chat video tool does not use Flow credits. Editing or exporting may require FFmpeg.

### Add a soundtrack · Mac 0.4.4 music preview

**The Lyria 4 controls below are in the Mac 0.4.4 music preview. The stable 0.3.6 release uses Lyria 3.5.** Select **Audio** to open **Audio Studio**.

#### Flow Music · no API key

Automatic retrieval on Mac is experimental and still needs end-to-end verification in the plugin. Music credits are separate from image and video credits. The cost and number of songs per request are unknown. The balance may update later.

1. Under **Flow Music**, choose **Open Flow Music**. Sign in through regular Chrome and decide whether to grant access to Google One benefits. Select **Lyria 4** in Producer settings. Keep the chat tab selected and the window unminimized.
2. Check that Antigravity has Mac Accessibility access. In the panel, choose **Connect current music chat**. Verify the account, model and music credit balance.
3. Describe your music and choose **Prepare draft**. This only fills the website composer. Review the text and choose **Send once · cost unknown** if you accept the unknown charge.
4. Leave the panel open. Craft Flow tries to download a single matching MP3 and watches Downloads for that file for up to 60 seconds. It adds the track to an empty music slot. If the timeline already has music, the new track stays in **Project tracks**.

If the track is missing, check the original chat and Downloads first. Reconnect to the same account and chat from the original project and choose **Check track**. Craft Flow never resends automatically. **Stop tracking locally** clears the local record and leaves the website job running. You can also choose **Import audio** for an MP3 or WAV up to 64 MiB.

#### Lyria API · separate billing

With a paid Gemini API key, choose **Lyria 4**, describe your soundtrack, optionally add an **Instrumental reference** and generate. On tracks with **Edit · API**, specify the section to revise and create a new version. Every generation or edit is billed separately.

**Choose a section.** To switch tracks, preview the new track and choose **Add to timeline**. In **Scenes**, play the source track and click **Set in-point** where the music should start. Set **Each fade (s)** for the intro and outro.

### Switch accounts

Finish any pending import first. Choose **Switch account**. Keep each account’s project selected in its own Chrome window, choose **Refresh list** and select an email. Choose **Open in Chrome** for a remembered project that is closed, or **Add account** to switch or sign in yourself. Reconnect if needed. Check the new email and project and request a new quote. The optional Craft Flow profile and API settings stay unchanged.

### Recover a result

These steps apply to images and videos. For music, use **Check track** in Audio Studio. Check your local project, the Flow website and Downloads first. **Never generate again to recover a download.**

- **Within 30 minutes of submission**, return to the same local project and choose **Resume and import** if offered. Closing the panel or choosing **Pause checks** pauses tracking.
- **0.4.4 preview** · If an earlier version missed a title containing punctuation, keep the local record and choose **Find completed work** in the original project after upgrading. For duplicate names, choose **Open original project**, check the preview, download the right original and choose **Import media**. No need to generate again.
- **Within 7 days of submission**, choose **Find completed work** after a pause, timeout, service restart or failed import. You need the original account and project. Searching spends no credits and never submits or downloads anything.
- **To retrieve an original**, choose **Open original project** if it is closed. Once the library loads, select **Refresh results**. If still queued, check later. Verify the title and type, select the result and choose **Import original image** or **Import original video**.
- **For manual import**, download from Flow and drag into the panel or choose **Import media**. This also works after 7 days or if site changes, duplicate titles or a custom download folder prevent retrieval. PNG, JPEG and WebP files up to 6 MB and MP4 files up to 128 MB are supported.

This Mac keeps one pending record at a time. Finish importing before generating again or switching accounts. If you have imported manually or no longer need recovery, choose **Stop recovery** and confirm **Clear local record**. This does not cancel the job on Flow. Choose **Keep record** to check later.

If you started without a local project, wait for the import before opening a project. If you cannot return to the original local project, download the original from Flow and drag it into the plugin. Verify the import before clearing the local record.

### Troubleshooting

- If sign-in pauses after 5 minutes or you close the panel, choose **Continue sign-in** or **Continue connecting** within 30 minutes of starting in the same plugin process. After a restart or timeout, reconnect the existing project.
- If the window closed, choose **Reopen Chrome**. If you already requested a project, choose **Open Flow home**, find it and choose **Connect current project**.
- Activity in another Chrome window can pause retrieval. Return to Antigravity and keep part of the project window visible if progress stalls. Craft Flow may bring it ahead of other Chrome windows to update the page.
- For a blank panel, go to Customizations → Installed → Craft Flow → MCP → studio → ⋮ → Restart. This restarts only the plugin service. Recover any submitted work using the steps above.

### Privacy and removal

You handle sign-in and verification in Chrome. Craft Flow reads the email and balance shown on Flow, never passwords or cookies. Submitting sends your prompt to Flow. Each import checks new filenames in Downloads for up to 60 seconds. Imported work stays in your local project.

This Mac remembers the last project ID and optional numeric account path. For up to 10 recent accounts it keeps an email hash, masked address and last project path. The image and video recovery record contains the project path, status and comparison hashes. Recovery lasts 7 days from submission. Craft Flow tries to clear an expired record the next time it reads it.

Flow Music keeps a separate pending record per project with the request ID, time and hashes of the account and chat combination and of the music prompt. Successful retrieval or **Stop tracking locally** clears it.

These records omit full addresses, balances, passwords, cookies, prompts and submission approvals. If you separately save an API key in Settings, it is written to a local configuration file. Keep that file private.

Choose **Switch account → Forget → Confirm removal** for a saved account or **Disconnect and forget** for the current connection. Your Google sign-in and online projects remain intact. Open projects may still appear in the list.

After backing up your work, choose Customizations → Installed → Craft Flow → ⋮ → Uninstall or move the craft-flow folder out of plugins. Revoking Antigravity’s Accessibility access in System Settings may affect other features that rely on it.

## 官方说明 · Official guides

- [Antigravity 本地插件安装与卸载 · Install and remove plugins](https://antigravity.google/docs/plugins/)
- [Antigravity 插件界面与服务重启 · App views and service restarts](https://antigravity.google/docs/mcp-apps/)
- [Mac 辅助功能权限 · Accessibility access](https://support.apple.com/guide/mac-help/allow-accessibility-apps-to-access-your-mac-mh43185/mac)
- [访达中前往文件夹 · Go to Folder in Finder](https://support.apple.com/guide/mac-help/go-directly-to-a-specific-folder-on-mac-mchlp1236/mac)

Craft Flow 是独立插件，与 Google 无隶属关系。Craft Flow is an independent plugin unaffiliated with Google.
