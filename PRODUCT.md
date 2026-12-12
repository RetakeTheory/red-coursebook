# 红课题本

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

备考习概和毛概的学生，在电脑和手机上分次练题、复习、做模拟测试。

## Product Purpose

选择课程和练习范围，作答后直接看懂正误和漏选。测试交卷前隐藏判题结果，交卷后可回看。错题与星标题可重练或导出。

## Operating Context

原生 JavaScript 模块共用一套题库与判分逻辑。网页版默认使用游客模式，登录题本独立账号后跨设备同步学习记录。浏览器游客记录、Windows 和 macOS 桌面应用、Android WebView 各自保存本机进度。打包应用离线可用。

## Capabilities and Constraints

- 电脑左侧和手机底栏提供练习、测试、复习、错题本。顶部工具栏可切换课程，折叠菜单打开设置、鸣谢窗口。
- 交卷都要确认，未答完标明剩余题数，确认按钮用淡粉色，全部完成则用绿色。
- 错题本按当前课程导出 Word 或 Markdown。选项与答案使用题库原始顺序。
- 保留既有本机记录、判分、准备度、重练和批注行为。

## Brand Commitments

练习菜单优先展示选择题型、继续练习和进度。采用珊瑚红，站娘探头图仅用于菜单，标志为微微歪头、闭眼笑的 Q 版小头像。文案简短、活泼，保留「提交叭～」「等等，你要交卷？！」「不要力……」「交卷！」。减少功能提示。

## Evidence on Hand

site/bank.json、site/mao.json、site/model.mjs、site/readiness.mjs 以及当前设备的本机记录。

## Product Principles

- 答题时优先保证能读题、选答、切题。
- 区分选中、待确认、已答和已判题。星标独立于判题结果。
- 根据实际练习情况显示进度，避免虚构统计。

## Accessibility & Inclusion

支持键盘操作、浅色和深色外观、减少动效。颜色以外保留图形或文字反馈。
