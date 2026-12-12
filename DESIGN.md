---
name: "红课题本"
description: "珊瑚红标出操作，题目和练习进度分栏呈现。"
colors:
  primary: "#cf403b"
  on-primary: "white"
  coral: "#e35650"
  accent: "#bd3834"
  ring: "#cd433c"
  active: "#ffebe7"
  accent-soft: "#fff5f3"
  track: "#ffe2dc"
  green: "#137653"
  green-soft: "#e6f7ef"
  red: "#b5324f"
  red-soft: "#ffedf0"
  purple: "#694b98"
  purple-soft: "#f2edfb"
  star: "#875907"
  star-bg: "#fff2d1"
  pink: "#fbd4df"
  berry: "#702a49"
  mint: "#bdebd1"
  pine: "#154d34"
  bg: "#f6f7fa"
  surface: "#fff"
  soft: "#f7f8fa"
  nav: "#eef0f4"
  ink: "#24262e"
  muted: "#575c69"
  line: "#dfe1e7"
  strong-line: "#bfc3cd"
typography:
  headline:
    fontFamily: "\"Segoe UI Variable Text\",\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei UI\",\"Noto Sans CJK SC\",system-ui,sans-serif"
    fontSize: "clamp(25px,2.4vw,34px)"
    fontWeight: 750
    lineHeight: 1.34
  title:
    fontFamily: "\"Segoe UI Variable Text\",\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei UI\",\"Noto Sans CJK SC\",system-ui,sans-serif"
    fontSize: "clamp(19px,1.55vw,23px)"
    fontWeight: 600
    lineHeight: 1.62
    letterSpacing: ".005em"
  body:
    fontFamily: "\"Segoe UI Variable Text\",\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei UI\",\"Noto Sans CJK SC\",system-ui,sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.55
  action:
    fontFamily: "\"Segoe UI Variable Text\",\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei UI\",\"Noto Sans CJK SC\",system-ui,sans-serif"
    fontSize: "14px"
    fontWeight: 600
    lineHeight: 1.55
  label:
    fontFamily: "\"Segoe UI Variable Text\",\"Segoe UI\",\"PingFang SC\",\"Microsoft YaHei UI\",\"Noto Sans CJK SC\",system-ui,sans-serif"
    fontSize: "12px"
    fontWeight: 650
    lineHeight: 1.55
rounded:
  tag: "6px"
  control: "8px"
  option: "9px"
  strip: "10px"
  panel: "12px"
spacing:
  xs: "6px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "24px"
  gutter: "clamp(18px,2vw,34px)"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-primary}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 15px"
  button-ghost:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.muted}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 15px"
  button-ghost-hover:
    backgroundColor: "{colors.active}"
    textColor: "{colors.accent}"
  button-danger:
    backgroundColor: "{colors.red-soft}"
    textColor: "{colors.red}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 15px"
  button-quiet:
    textColor: "{colors.muted}"
    rounded: "{rounded.control}"
    padding: "0 12px"
  note-input:
    backgroundColor: "{colors.soft}"
    textColor: "{colors.ink}"
    typography: "{typography.body}"
    rounded: "{rounded.control}"
    padding: "9px"
  nav-mobile-current:
    backgroundColor: "{colors.active}"
    textColor: "{colors.accent}"
    rounded: "{rounded.option}"
    padding: "6px 1px"
  badge:
    backgroundColor: "{colors.accent-soft}"
    textColor: "{colors.accent}"
    rounded: "{rounded.tag}"
    typography: "{typography.label}"
    padding: "3px 11px"
  badge-multi:
    backgroundColor: "{colors.purple-soft}"
    textColor: "{colors.purple}"
  progress-card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.panel}"
    padding: "clamp(18px,2vw,30px)"
  answer-option:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.option}"
    padding: "11px 14px"
    typography: "{typography.body}"
  answer-option-selected:
    backgroundColor: "{colors.accent-soft}"
  answer-option-correct:
    backgroundColor: "{colors.green-soft}"
    textColor: "{colors.green}"
  answer-option-incorrect:
    backgroundColor: "{colors.red-soft}"
    textColor: "{colors.red}"
  submit-early:
    backgroundColor: "{colors.pink}"
    textColor: "{colors.berry}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 19px"
  submit-complete:
    backgroundColor: "{colors.mint}"
    textColor: "{colors.pine}"
    typography: "{typography.action}"
    rounded: "{rounded.control}"
    padding: "8px 19px"
---

# Design System: 红课题本

## Overview

**Creative North Star: "红课题本"**

浅灰桌面衬出白色题页。左侧列出题型和已答题数，右侧的进度环显示当前范围的完成比例。进入练习后，题干和选项占据主栏，答题卡保留当前位置。

闭眼笑、微微歪头的 Q 版小头像跟随书名。探头站娘只出现在练习菜单。作答时，图标和短句直接说明选了什么、还差什么。

**Key Characteristics:**
- 珊瑚红突出操作，图形和文字标明答题状态。
- 题型按行排列，题数靠右，进度随选择更新。
- 电脑用左栏切换模式，手机用底栏，顺序一致。

## Colors

浅灰和白色划分阅读区域，珊瑚红标出下一步操作，判题和交卷各有独立配色。

### Primary
珊瑚红用于进度弧、单选圆点和大屏练习按钮。常规主按钮与当前课程用较深的红色。选中行铺淡粉底，当前模式再加深一档。

### Secondary
绿色标答对，莓红标答错，紫色标多选题与待确认，金色标星。漏选项保留绿色虚线框和「漏选」文字，即使同题还有误选也要显示。

### Tertiary
交卷确认有两组配色。未答完用淡粉底配莓色字，答完用薄荷底配松绿字。纸飞机与确认按钮同色。

### Neutral
纸白承载内容，墨黑用于题干，灰字用于说明，输入框用浅灰底和较深描边。上方色值对应浅色外观。深色外观沿用 `site/style.css` 中的同名变量，主按钮文字也随主题切换。

**The Selection Rule.** 珊瑚色勾表示已选。判题后才用绿色勾、红色叉或「漏选」说明结果。

## Typography

正文采用系统无衬线字体，中文回退到苹方、微软雅黑 UI 或 Noto Sans CJK SC。Android 以 Roboto 和 Noto Sans CJK SC 为先。模式标题、题干、正文和标签逐级缩小。长题干保留换行，空缺处用短横线。

练习菜单单独放大标题和操作行。手机上菜单标题、分区标题和题型行依次为 25、18、15 px。宽度不超过 360 px 时菜单标题缩至 23 px。

**The Tabular Figures Rule.** 题数、百分比和计时使用等宽数字。更新计时时，数字的右边缘保持对齐。

## Layout

导航保持可见，主区独立滚动。内容区变窄时，先收紧侧栏，再把进度放到题型下方。

- **电脑**　顶部工具栏放书名、课程切换和「更多」，左栏依次放练习、测试、复习、错题本。主区最宽 1320 px。练习菜单按 1.73 ∶ 1 分栏，答题时右栏宽 222–286 px，题号区独立滚动。
- **窄窗**　宽度不超过 940 px 时，导航图标移到文字上方，菜单改为 1.6 ∶ 1。高度不超过 740 px 的电脑窗口压缩菜单留白。
- **手机**　网页版在 700 px 及以下切换为四等分底栏。课程移到页标题上方，先放题型，再放进度。进度环居左，明细居右。答题卡从底部打开。Android 始终保留底栏，宽度达到 701 px 时练习菜单恢复双栏。

## Elevation & Depth

**The Flat Panel Rule.** 常驻题页和进度面板用细边框分区，浮在内容上方的菜单和交卷确认框才投下阴影。

工具菜单用短阴影（`0 9px 28px #152b4320`）。交卷框配深色遮罩和宽阴影（`0 16px 64px #0c192830`），取消按钮先获得焦点。

## Shapes

题页用 1 px 细边和 12 px 圆角。标签、按钮、选项、反馈条的圆角依次为 6、8、9、10 px。图标使用圆端线条，进度环从顶端顺时针延伸。

## Components

### 导航与标志
工具栏直接使用已镜像的 `site/icon.png`。设置和鸣谢收进「更多」。`site/mascot.png` 在电脑上搭住进度面板上沿，手机上移到题型面板右上角，打开对话框时隐藏。

### 题型与进度
题型整行可选，左侧圆点配合标题加粗，右侧显示「已判题数 / 总题数」。下方依次放打乱选项开关、开始或继续练习、重置进度。进度环按当前范围计算，未完成时最多显示 99%。有待确认题目时才在菜单单列该项。

### 按钮与输入
「下一题」用实底，「上一题」用描边。「重置进度」用下划线，确认重置才用红色描边。主按钮悬停略微变暗，次按钮悬停显示粉底。禁用操作降低不透明度，已判题选项保持清晰。章节选择和批注输入共用 2 px 焦点框。

### 答题与交卷
练习单选即时判题，多选点「提交叭～」后判题。切题时短距离横移，判题时画出勾或叉。测试中只区分已答和未答。交卷时询问「等等，你要交卷？！」，若有未答题则突出剩余题数。「不要力……」返回作答，「交卷！」确认提交。

## Do's and Don'ts

### Do
- **Do** 保留单选的圆形字母和多选的方形字母，让题型一眼可辨。
- **Do** 让星标单独占答题卡格子的右上角，左下角留给答题状态。
- **Do** 在减少动效时直接显示最终状态，保留焦点框、图标和文字。

### Don't
- **Don't** 把待确认的多选计入练习完成数，也不要在交卷前显示判题结果。
- **Don't** 把探头站娘放进题干、答题卡或弹窗，也不要用它替换工具栏头像。
