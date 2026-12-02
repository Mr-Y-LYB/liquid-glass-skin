# Liquid Glass Skin

> 给 DeepSeek Harness（DSH）Web/Desktop 界面的液态玻璃皮肤。
> 保留当前主题的配色与色相，只降低背景不透明度 —— 与 `dsh-claude-style` **叠加**工作，不替换它。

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

内联样式优先级高于任何样式表规则。所以上游 `dsh-glass-skin` 用
`theme.overrideTokens()` 写进去的值，会盖掉主题自己的一切。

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

设置页位于 **左下角头像 → 设置 → 左侧栏「液态玻璃」**，排版对齐 DSH 原生设置页
（16/24 标题、14/22 说明、13/20 行标题、12/18 描述，`--dsw-alias-settings-card-*` 卡片）。

---

## 安装

```bash
# 从本地目录安装到 desktop profile
dsh plugin --profile desktop add "file:C:/path/to/liquid-glass-skin"
```

然后重启 DeepSeek Harness（不是刷新页面 —— 客户端包在启动时加载）。

## 卸载

```bash
dsh plugin --profile desktop remove liquid-glass-skin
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

## 许可

MIT
