# 红课题本

红课题本可在浏览器中在线刷题，也可在 Android、Windows 和 macOS 上离线刷题。2026 秋季版内置两门课的题干、选项和答案，打开程序后可在页面顶部切换题库。

网页版配置的入口为 [red.rettheory.top](https://red.rettheory.top)，适配手机和电脑。完成 Cloudflare 发布后即可访问。作答记录保存在当前浏览器，换浏览器或设备会使用各自的记录。

| 题库 | 单选 | 多选 | 范围 |
| --- | ---: | ---: | --- |
| 习概《习近平新时代中国特色社会主义思想概论》 | 70 | 30 | 全册 100 题 |
| 毛概《毛泽东思想和中国特色社会主义理论体系概论》 | 197 | 143 | 导论和第一至第八章，共 340 题 |

## 下载

前往 [Releases](https://github.com/RetakeTheory/red-coursebook/releases) 下载对应系统的文件。

| 系统 | 使用方法 |
| --- | --- |
| Android 8.0 或更新版本 | 在手机上打开 `RedCoursebook-Android.apk` 安装，随后从桌面打开「红课题本」。 |
| Windows x64 | 双击 `RedCoursebook-Windows-x64.exe`。界面使用系统的 Microsoft Edge WebView2 运行时。 |
| macOS 14 或更新版本 | 解压 `RedCoursebook-macOS-universal.zip`，打开「红课题本.app」。同一个包支持 Apple Silicon 和 Intel。 |

Mac 版可拖动顶部系统标题栏移动窗口，用左上角的窗口按钮缩放或进入全屏。若上次的窗口超出当前屏幕，重新打开时会自动移回可见区域。点右上角「更多」可以打开设置或鸣谢。在设置中可切换外观、减少动效。系统开启减少动态效果时会自动减少动效。

## 作答

- **练习模式**可选全部、单选或多选。单选点选后立即显示答案，多选点「提交叭～」后判题。未提交的多选题在答题卡上显示为「待确认」。在「练习设置」点「重置练习进度」并确认，即可清零当前课程全部章节的练习作答、位置和用时，保留错题本、测试记录和另一门课的进度。
- **满分准备度**显示在练习页上方，点开可以看全册明细。已练过的题占 20%，最近一次答对的题占 50%，答对巩固的题占 30%。同一道题连续两次答对就算巩固，当天重做也计入，之后答错会重新累计这道题。全册一次全对是 70%，每道题都巩固后达到 100%。练习判题、错题本重练和测试交卷时的已答题都会计入。升级接续旧版已答对和已巩固的结果。重置练习进度也会清零本课程的准备度。
- 毛概可在「练习章节」选择全册或单章，再选择题型。题目卡显示所属章节，答题卡按章排列。第一章原单选区第 17 题给出的答案是 A、C、E，题本按多选判分，并保留原题号。
- **随机测试**适用于习概和毛概。单选卷抽 20 道单选，每题 3 分。多选卷抽 12 道多选，每题 5 分。混合卷抽 10 道单选和 6 道多选，单选每题 3 分，多选每题 5 分。三种卷型满分都是 60 分，同一张卷内题目不重复，各卷型独立保存进度和成绩。
- **毛概全做 340 题**有单独入口，按导论至第八章的顺序覆盖全册，包括 197 道单选和 143 道多选，每题 3 分，满分 1020 分。「测试设置」可切换试卷。升级前已有的 14 单选加 6 多选试卷可继续作答或查看成绩，沿用开卷时的分值。
- **测试作答**可随时切换逐题和整卷。整卷按题型分组。选中题干或选项中的文字可划线、写批注，点题目旁的「批注」可再编辑。答题卡显示进度，可筛选星标题并随时交卷。提前交卷时会显示未答数供确认。多选须全部选对才得分，未答单独统计、计 0 分。
- **错题本**分为「星标题」和「答错的题」。点题目旁的五角星即可标记，有星标题时优先打开星标栏。已标星的错题只在星标栏出现一次，取消星标后仍有错题记录的题会回到错题栏。重练答对会消除错题记录，星标可手动取消。
- **复习模式**把正确选项的文字填回题干。点击蒙版可揭开答案，再点可遮回。答题卡记录已揭晓的题目。
- 开始作答前可选择**打乱选项顺序**。屏幕上的字母会随选项重新排列，本轮返回题目或重开程序时沿用相同顺序。
- **导出错题本**时可选择当前课程的全部收录题、星标题或答错的题，保存为 Word（.docx）或 Markdown（.md）。文件包含题干、原序选项和对应的正确答案，已标星的错题只出现一次。文件在本机生成。
- 在电脑左侧或手机底栏切换练习、测试、复习和错题本。手机版点右上角「答题卡」展开。测试从开卷计时至交卷，交卷前都会弹窗确认，未答完显示剩余题数和淡粉色按钮，全部答完显示绿色按钮。本机分别保存两门课的星标、批注和复习进度。
- 两门课程分别保存练习位置、答题、错题和测试。打开新版会接续旧版的习概、毛概记录。

## 构建

网页版使用相同的题库与判分模块。运行 `node build-web.mjs` 生成 `build/web`，再运行 `npx wrangler deploy -c web/wrangler.jsonc` 发布到配置中的 Cloudflare 自定义域名。

使用 Node.js 22 或更新版本、npm 和 Python 3。从项目根目录运行下列命令。准备脚本会校验指定版本的框架下载文件，也可传入已有的官方压缩包路径。

```sh
npm ci
python prepare_runtime.py
npm test
npm run build
```

Windows 可执行文件位于 `build/dist/RedCoursebook/`。在 macOS 上首次运行 `npm run build` 时需要 Xcode 命令行工具、CMake 和 Ninja。它从固定版本的 Neutralino 源码构建 Intel 窗口读取修复，并与官方 Apple Silicon 运行时合成通用文件。之后使用 Pillow 和系统的 `codesign` 打包。

```sh
python -m pip install Pillow
python package_mac.py
```

如需在 Windows 为 Mac 打包，先从上述 macOS 构建复制 `build/mac-runtime/neutralino-mac_universal` 到相同位置，准备 `rcodesign.exe`，再运行 `npm run build` 和 `python package_mac.py`。

Android 版使用系统 WebView，共用桌面版的题库和判分逻辑。构建时使用 JDK 17 或更新版本、Android SDK Platform 35 和 Build Tools 35.0.0。设置 `JAVA_HOME` 与 `ANDROID_HOME` 后，在项目根目录运行以下命令生成未签名 APK。

```sh
npm ci --prefix android
python android/build.py
```

生成可安装的签名版时，用环境变量 `REDBOOK_KEYSTORE_PASSWORD` 提供本机密钥库密码，再运行 `python android/build.py --keystore <密钥库路径> --alias <别名>`。成品位于 `build/release/RedCoursebook-Android.apk`。

习概结构化题库位于 `site/bank.json`，可用 `python import_bank.py "习概题库.docx"` 重新生成。毛概结构化题库位于 `site/mao.json`，可将原始 Word 97–2003 文档另存为 DOCX，再运行 `python import_mao.py "毛概题库.docx"`。毛概题目标识保留了原章、原题型区和原题号。

## 鸣谢与许可

**reshi** 开发红课题本，**Miraitowa** 提供习概题库，**ailing** 提供毛概题库。本项目软件采用 [MIT License](LICENSE)。题库按提供的课程材料整理，鸣谢头像由提供者提供。第三方组件的许可随程序保留。

题干和标题使用按题库用字裁剪的霞鹜文楷，字体随程序离线提供。[字体项目](https://github.com/lxgw/LxgwWenKai/tree/f4cc16fa07f7d115135d203065e711d43c3076d3) / [SIL Open Font License 1.1](site/Font-OFL.txt)
