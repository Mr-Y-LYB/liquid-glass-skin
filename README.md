# Liquid Glass Skin

> 给 DeepSeek Harness（DSH）Web/Desktop 界面的液态玻璃皮肤。
> 保留当前主题的配色与色相，只降低背景不透明度 —— 与 `dsh-claude-style` **叠加**工作，不替换它。

```bash
dsh plugin --profile desktop add dsh-liquid-glass-skin
```

---

## 来源与致谢

本插件是**独立实现**，并非从零发明。以下项目/信息构成了设计与实现的直接依据：

| 来源 | 作用 |
|---|---|
| [`dsh-glass-skin`](https://github.com/InkStain258/dsh-glass-skin)（MIT, © InkStain258 contributors） | **出发点**。本项目的起因是它：其 `CLIENT` 侧用 `ctx.theme.overrideTokens()` 做半透明表面，思路正确但我实测发现它无法与 Claude 皮肤共存（原因见下）。本插件沿用它的「叠加而非替换」理念，重写了覆盖层。`GLASS_TOKENS` 的取值思路、`z-index:-1` 空固定层放模糊的做法，均来自该项目的设计与文档。 |
| [`dsh-claude-style`](https://github.com/Nwflower/dsh-claude-style)（MIT, © Nwflower） | **被兼容的对象**。本插件通过阅读其 `lib/client.js` 得知它使用私有变量 `--dsh-claude-canvas` / `--dsh-claude-card` / `--dsh-claude-sidebar-canvas` 等上色，而非主题令牌。这些变量名与语义是从该包的实际产物中读取的，未复制其代码。 |
| [`@deepseek-ai/dsh-client-ui-theme`](https://www.npmjs.com/package/@deepseek-ai/dsh-client-ui-theme) | **机制依据**。`ThemePresenter.apply()` 把主题令牌写成 `body` 内联自定义属性，这是「内联样式优先于样式表」这一结论的来源。 |
| [`@deepseek-ai/dsh-client-ui-settings`](https://www.npmjs.com/package/@deepseek-ai/dsh-client-ui-settings) | **设置页契约**。`settings.section` 槽位的 `SettingsSectionOwnerProps`、注册选项 `id`/`order`/`label` 的语义，以及「owner 不传 props」这一关键约束，均来自该包的 `slots.ts`。 |
| `@deepseek-ai/dsh-client-ui-settings-models` | **排版参照**。`ModelsSection.module.css` 的 16/24 标题、14/22 说明、13/20 行标题、12/18 描述与 `--dsw-alias-settings-card-*` 卡片，是本插件设置页对齐原生观感的依据。 |
| [`dshmarket`](https://github.com/dsh-market/dsh-market) / [`awesome-dsh-plugin`](https://awesome-dsh-plugin.com) | **分发渠道**。插件市场的收录来源是 `https://awesome-dsh-plugin.com/plugins.json`；本插件发布到 npm 后即遵循该生态的安装与更新方式。 |

本插件自身代码为 MIT，© 2026 Mr-Y-LYB。上游项目的版权与其各自 LICENSE 一致。

---

## 它和别家液态玻璃插件的区别

市面上多数 DSH 玻璃主题会**整层替换主题色板**，于是装了玻璃就等于扔掉你原来的主题。

这个皮肤走另一条路：**它只改透明度，不改颜色**。

### 技术原因

DSH 的主题服务把令牌写成 `body` 的**内联**自定义属性：

```js
// ui-layout/lib/client.js → ThemePresenter.apply()
body.style.setProperty(name, value)
```

内联样式优先级高于任何样式表规则。所以用 `theme.overrideTokens()` 写进去的值，会盖掉主题自己的一切。

更关键的问题是：`dsh-claude-style` **根本不用主题令牌**。它自带一套私有变量
（`--dsh-claude-canvas`、`--dsh-claude-card`、`--dsh-claude-sidebar-canvas`、
`--dsh-claude-hover-bg` …），并用元素级规则上色：

```css
background: var(--dsh-claude-card) !important;
```

这些变量不在主题注册表里，主题服务看不见它们。所以只改 `--dsw-alias-*`
会漏掉 Claude 真正在画的那一层 —— 玻璃是有了，配色全丢。

### 本插件的做法

在**同一个元素**上以**同等或更高特异度**重新声明 Claude 自己的那批变量，
每个值用 `color-mix()` 包一层透明度：

```css
html[data-dsh-glass] body[data-dsh-claude-style]:not([data-ds-dark-theme]) {
  --dsh-claude-canvas: color-mix(in srgb, <读取到的原色> 34%, transparent);
}
```

色相与配色切换（claude / deepseek / parchment / rose）全部保留，只有 alpha 变化。

没有装 Claude 皮肤时，走另一条分支改 `--dsw-alias-*`，所以裸 DSH 上同样有效。

---

## 功能

| 类别 | 项目 |
|---|---|
| 材质 | 玻璃浓度、模糊半径、饱和度、背景亮度、边缘折射 |
| 壁纸 | 内置 4 套渐变、拖入图片导入（存本机 IndexedDB，不上传）、壁纸不透明度 |
| 行为 | 总开关、遵循系统「减少透明度」 |

设置页位于 **左下角头像 → 设置 → 左侧栏「液态玻璃」**，排版对齐 DSH 原生设置页。

---

## 安装

从插件市场（dshmarket）搜索 `dsh-liquid-glass-skin` 一键安装，或：

```bash
dsh plugin --profile desktop add dsh-liquid-glass-skin
```

安装后需**完全退出并重开** DeepSeek Harness（客户端包在启动时加载，刷新页面不够）。

## 更新

```bash
dsh plugin --profile desktop update dsh-liquid-glass-skin
```

或在插件页面对它点「更新」。

## 卸载

```bash
dsh plugin --profile desktop remove dsh-liquid-glass-skin
```

只写 `localStorage` 与 IndexedDB，不碰任何系统文件。

---

## 设计约束（有意为之）

- **不做窗口透视桌面。** 那需要改 `app.asar` 注入 Electron
  `backgroundMaterial:"acrylic"`，DSH 每次更新都会失效并需重打补丁。本插件保持在
  纯插件边界内，卸载即干净。
- **模糊放在一个独立的固定层上。** `backdrop-filter` 会让元素成为
  fixed 定位子元素的包含块，如果加在应用外框上，所有菜单与弹窗都会被重新锚定到
  那一层 —— Windows 上还会整体下移一个标题栏高度。所以模糊放在一个 `z-index:-1`、
  无子节点的空固定元素上。
- **菜单与弹窗保持不透明。** 它们本来就浮在玻璃上方，保持不透明才读得清。
- 尊重 `prefers-reduced-transparency`：系统要求减少透明度时自动停用，而不是硬顶。

## 已知限制

- 设置在 `localStorage` 里，**按浏览器**保存；换浏览器或清站会回到默认值。
- 导入的壁纸存在 `IndexedDB`，同样按浏览器与站点源保存。
- 边缘折射依靠结构化选择器（`[class*="composer"]` 等）给输入框、气泡、弹窗打标记；
  DSH 若改掉这些类名，折射会失效，但玻璃本身不受影响。

## 开发自测

```bash
node scripts/smoke.mjs              # 模块形状与 apply 装配
node scripts/probe-claude-branch.mjs # Claude 皮肤共存分支
```

## 许可

MIT
