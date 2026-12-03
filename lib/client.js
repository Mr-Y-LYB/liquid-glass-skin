window.__ModuleLoader__.load({
  id: 'dsh-liquid-glass-skin',
  // Single-layer factory: ClientModuleSystem.register() stores it and later
  // calls `factory(makeRequire(ownerId, edges))` -- one argument, the
  // require. Returning a function instead of the plugin object leaves the row
  // without `apply`, which is exactly the "did not activate" the boot
  // report names. dsh-claude-style uses the same single-layer shape.
  factory: (require) => {
    const React = require('react')
    const h = React.createElement

    /**
     * Liquid Glass skin — browser half.
     *
     * ## Why this is not a thin fork of dsh-glass-skin
     *
     * The upstream `dsh-glass-skin` makes surfaces translucent by calling
     * `theme.overrideTokens()`. That path writes its values to `body.style` as
     * inline custom properties (see `ThemePresenter.apply()` in
     * `ui-layout/lib/client.js`), and inline styles outrank every stylesheet
     * rule. Read literally, the upstream README claims this "leaves a theme's
     * palette intact". It does not, and the reason is the palette it has to
     * leave intact:
     *
     *   - `dsh-claude-style` does **not** register a theme definition. It ships
     *     its own variable block (`--dsh-claude-canvas`, `--dsh-claude-card`,
     *     `--dsh-claude-sidebar-canvas`, `--dsh-claude-hover-bg`, …) and paints
     *     with element-level rules such as `background: var(--dsh-claude-card)
     *     !important`.
     *   - Those variables are scoped to `body[data-dsh-claude-style]
     *     [data-dsh-claude-palette=…]`, and are *not* theme tokens, so the
     *     theme service never sees them.
     *
     * Overriding `--dsw-alias-*` therefore misses the surfaces Claude actually
     * paints, and the widget collapses into a neutral skeleton. This skin takes
     * the other route: it re-declares the *same* variables Claude paints with,
     * on the same element and with at least the same specificity, wrapping each
     * one in `color-mix(in srgb, <original> <alpha>%, transparent)`. The hue and
     * the palette-switching behaviour survive; only opacity changes — which is
     * what "layered over the theme" has to mean when the theme owns its own
     * names.
     *
     * ## Coexistence contract
     *
     *   - With `dsh-claude-style` installed, this skin only re-declares Claude's
     *     variables under `html[data-dsh-glass]` and never touches `--dsw-alias-*`.
     *   - Without it, the fallback branch reproduces the upstream approach on
     *     the stock `--dsw-alias-*` tokens, so the skin is not dead weight in a
     *     plain harness.
     *   - Every knob is per-browser `localStorage`, matching upstream, so a
     *     second browser starts from defaults rather than inheriting a taste.
     */

    /** Identity for the stylesheet tags, the layer elements and every storage key. */
    const PLUGIN_ID = 'liquid-glass-skin'
    const KEY = (suffix) => `${PLUGIN_ID}:${suffix}`
    const LOCALE_NS = 'liquidGlassSkin'

    /**
     * Claude-style's own surface variables, which are what actually paint when
     * that skin is active.
     *
     * `light` / `dark` are the percentage of the original colour that stays
     * opaque; `22` means the surface keeps 22% of its colour and lets 78% of the
     * backdrop through. Structural surfaces sit lowest so a wallpaper reads
     * through them; anything carrying long-form text keeps more body so code and
     * prose stay legible.
     */
    const CLAUDE_TOKENS = [
      { name: '--dsh-claude-canvas', light: 34, dark: 26, fallback: { light: '#ffffff', dark: '#191919' } },
      { name: '--dsh-claude-sidebar-canvas', light: 30, dark: 22, fallback: { light: '#fafafa', dark: '#1f1f1f' } },
      { name: '--dsh-claude-card', light: 44, dark: 34, fallback: { light: '#ffffff', dark: '#232323' } },
      { name: '--dsh-claude-table-head', light: 50, dark: 40, fallback: { light: '#f4f4f4', dark: '#282828' } },
      { name: '--dsh-claude-inline-code-bg', light: 62, dark: 52, fallback: { light: 'rgba(6,6,6,.05)', dark: 'rgba(255,255,255,.05)' } },
    ]

    /** The stock-harness equivalent, used only when no Claude palette is active. */
    const STOCK_TOKENS = [
      { name: '--dsw-alias-bg-base', light: 30, dark: 22, fallback: { light: '#ffffff', dark: '#0f1115' } },
      { name: '--dsw-specific-sidebar-fill', light: 26, dark: 18, fallback: { light: '#f9fafb', dark: '#1b1b1c' } },
      { name: '--dsw-alias-bg-layer-1', light: 40, dark: 30, fallback: { light: '#ffffff', dark: '#212123' } },
      { name: '--dsw-alias-bg-layer-2', light: 46, dark: 36, fallback: { light: '#ffffff', dark: '#212123' } },
      { name: '--dsw-alias-bg-layer-3', light: 52, dark: 42, fallback: { light: '#ffffff', dark: '#212123' } },
      { name: '--dsw-specific-input-major', light: 42, dark: 34, fallback: { light: '#ffffff', dark: '#212123' } },
      { name: '--dsw-alias-markdown-code-block', light: 58, dark: 48, fallback: { light: '#f9fafb', dark: '#212123' } },
    ]

    /** Settings defaults; each one has a control on the settings page. */
    const DEFAULTS = Object.freeze({
      enabled: true,
      /** Master multiplier on every surface's opacity budget (0.2–2). */
      density: 1,
      /** Backdrop blur radius in px, applied by the single fixed blur layer. */
      blur: 30,
      /** Saturation lift inside that blur; keeps colours from going muddy. */
      saturation: 140,
      /** Backdrop brightness multiplier (0.6–1.4); also dims a busy wallpaper. */
      brightness: 1,
      /** Wallpaper source kind: 'none' | 'preset' | 'image'. */
      wallpaperKind: 'none',
      /** Preset id from WALLPAPERS, or the IndexedDB key of an imported file. */
      wallpaperValue: '',
      /** Opacity of the wallpaper layer behind the shell (0–1). */
      wallpaperOpacity: 1,
      /** Edge refraction strength on composer/bubbles/dialogs; 0 disables it. */
      refraction: 0,
      /** Honour `prefers-reduced-transparency` instead of forcing glass on. */
      respectReduced: true,
    })

    /** Built-in gradient wallpapers: pure CSS, so a preset can never 404. */
    const WALLPAPERS = [
      { id: 'aurora', label: '极光 / Aurora', css: 'radial-gradient(120% 90% at 12% 8%, #7bd7ff 0%, #4a6cf7 38%, #1b1b3a 100%)' },
      { id: 'ember', label: '余烬 / Ember', css: 'radial-gradient(110% 85% at 82% 14%, #ffd08a 0%, #d97757 42%, #2a1512 100%)' },
      { id: 'mint', label: '薄荷 / Mint', css: 'linear-gradient(150deg, #d9fbe8 0%, #a8e6cf 40%, #5b9aa9 100%)' },
      { id: 'graphite', label: '石墨 / Graphite', css: 'linear-gradient(160deg, #2b2f37 0%, #1b1e26 55%, #0f1115 100%)' },
    ]

    const zh = {
      nav: '液态玻璃',
      title: '液态玻璃',
      intro: '半透明玻璃表面：保留当前主题的配色与色相，只降低背景不透明度。与 Claude 风格皮肤叠加工作，不替换它。',
      masterTitle: '启用液态玻璃',
      masterDesc: '关闭后立刻恢复原生不透明界面，所有设置保留。',
      reducedNotice: '系统设置了「减少透明度」，玻璃材质已按你的偏好自动停用。',
      materialGroup: '材质',
      densityTitle: '玻璃浓度',
      densityDesc: '整体透明度倍率。数值越低越通透，越高越接近不透明。',
      blurTitle: '模糊半径',
      blurDesc: '背景模糊强度。壁纸越花哨，越需要更大的数值保证文字可读。',
      saturationTitle: '饱和度',
      saturationDesc: '模糊时提升色彩饱和，避免玻璃看起来发灰。',
      brightnessTitle: '背景亮度',
      brightnessDesc: '壁纸层亮度。深色壁纸过暗时可上调。',
      refractionTitle: '边缘折射',
      refractionDesc: '给输入框、气泡与弹窗加上玻璃倒角的边缘高光。0 为关闭。',
      wallpaperGroup: '壁纸',
      wallpaperTitle: '壁纸来源',
      wallpaperDesc: '内置渐变不需要文件；拖入的图片只保存在本机浏览器，不会上传。',
      wallpaperNone: '不显示',
      wallpaperPreset: '内置渐变',
      wallpaperImage: '导入图片',
      dropHint: '把图片拖到这里，或点击选择文件',
      dropActive: '松开以导入',
      clearWallpaper: '移除当前壁纸',
      opacityTitle: '壁纸不透明度',
      opacityDesc: '壁纸层的整体不透明度。',
      behaviorGroup: '行为',
      reducedTitle: '遵循系统「减少透明度」',
      reducedDesc: '开启时，系统要求减少透明度则自动停用玻璃材质。',
      uploadFail: '导入失败：文件可能不是图片，或浏览器存储不可用。',
      saved: '已导入',
    }

    const en = {
      nav: 'Liquid Glass',
      title: 'Liquid Glass',
      intro: 'Translucent glass surfaces that keep the active theme’s palette and hue and only lower background opacity. Layers over Claude-style instead of replacing it.',
      masterTitle: 'Enable Liquid Glass',
      masterDesc: 'Turning this off restores the opaque interface immediately; every setting is kept.',
      reducedNotice: 'Your system asks for reduced transparency, so the glass material is off.',
      materialGroup: 'Material',
      densityTitle: 'Glass density',
      densityDesc: 'Multiplier on every surface’s opacity. Lower is clearer, higher is closer to opaque.',
      blurTitle: 'Blur radius',
      blurDesc: 'Background blur strength. Busier wallpapers need more of it to keep text readable.',
      saturationTitle: 'Saturation',
      saturationDesc: 'Colour lift inside the blur, so the glass does not read as grey.',
      brightnessTitle: 'Wallpaper brightness',
      brightnessDesc: 'Brightness of the wallpaper layer. Raise it for a very dark image.',
      refractionTitle: 'Edge refraction',
      refractionDesc: 'A bevelled glass rim on the composer, bubbles and dialogs. 0 disables it.',
      wallpaperGroup: 'Wallpaper',
      wallpaperTitle: 'Wallpaper source',
      wallpaperDesc: 'Built-in gradients need no file. A dropped image is stored in this browser only and never uploaded.',
      wallpaperNone: 'None',
      wallpaperPreset: 'Built-in gradient',
      wallpaperImage: 'Imported image',
      dropHint: 'Drop an image here, or click to choose a file',
      dropActive: 'Release to import',
      clearWallpaper: 'Remove current wallpaper',
      opacityTitle: 'Wallpaper opacity',
      opacityDesc: 'Overall opacity of the wallpaper layer.',
      behaviorGroup: 'Behaviour',
      reducedTitle: 'Follow the system’s reduced transparency',
      reducedDesc: 'When on, the glass material switches off if the system asks for less transparency.',
      uploadFail: 'Import failed: the file may not be an image, or browser storage is unavailable.',
      saved: 'Imported',
    }

    return {
      /**
       * `theme` must be a HARD dependency, not an optional lookup.
       *
       * `ctx.get('theme')` returns `undefined` when this fiber activates before
       * ui-theme has called `ctx.provide('theme', …)`. Under HMR the service
       * already exists so the plugin looks fine; on a cold boot it activates
       * first, `apply` bails out, and the whole skin silently disappears — no
       * settings page, no glass, nothing in the console a user would see.
       */
      inject: ['slots', 'locale', 'theme'],

      apply(ctx) {
        const theme = ctx.get('theme')
        if (theme === undefined) {
          console.error('liquid glass: the theme service is unavailable, so nothing was applied')
          return
        }

        // ── storage ────────────────────────────────────────────────────────
        /** @returns the persisted settings, with missing keys filled from defaults. */
        const readSettings = () => {
          const out = { ...DEFAULTS }
          try {
            const raw = window.localStorage.getItem(KEY('settings'))
            if (raw !== null) {
              const parsed = JSON.parse(raw)
              if (parsed !== null && typeof parsed === 'object') {
                for (const name of Object.keys(DEFAULTS)) {
                  const value = parsed[name]
                  if (value !== undefined && typeof value === typeof DEFAULTS[name]) out[name] = value
                }
              }
            }
          } catch {
            /* a locked-down storage area costs persistence only, never the skin */
          }
          return out
        }

        /** Best-effort persistence; a quota failure must not break the UI. */
        const writeSettings = (value) => {
          try {
            window.localStorage.setItem(KEY('settings'), JSON.stringify(value))
          } catch {
            /* see readSettings */
          }
        }

        let settings = readSettings()

        // ── imported wallpapers live in IndexedDB ──────────────────────────
        const DB_NAME = `${PLUGIN_ID}-assets`
        const STORE = 'images'
        let dbPromise

        /** Lazily open the asset database; resolves null when IndexedDB is unavailable. */
        const openDb = () => {
          if (dbPromise !== undefined) return dbPromise
          dbPromise = new Promise((resolve) => {
            try {
              const request = window.indexedDB.open(DB_NAME, 1)
              request.onupgradeneeded = () => {
                const db = request.result
                if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
              }
              request.onsuccess = () => resolve(request.result)
              request.onerror = () => resolve(null)
            } catch {
              resolve(null)
            }
          })
          return dbPromise
        }

        /** Store one imported image; resolves its generated key, or null. */
        const putImage = async (file) => {
          const db = await openDb()
          if (db === null) return null
          const key = `img-${Date.now().toString(36)}`
          await new Promise((resolve) => {
            try {
              const tx = db.transaction(STORE, 'readwrite')
              tx.objectStore(STORE).put(file, key)
              tx.oncomplete = resolve
              tx.onerror = resolve
              tx.onabort = resolve
            } catch {
              resolve()
            }
          })
          return key
        }

        /** Read one imported image back as a Blob, or null. */
        const getImage = async (key) => {
          const db = await openDb()
          if (db === null) return null
          return new Promise((resolve) => {
            try {
              const tx = db.transaction(STORE, 'readonly')
              const request = tx.objectStore(STORE).get(key)
              request.onsuccess = () => resolve(request.result == null ? null : request.result)
              request.onerror = () => resolve(null)
            } catch {
              resolve(null)
            }
          })
        }

        /** Every imported image key, newest first. */
        const listImages = async () => {
          const db = await openDb()
          if (db === null) return []
          return new Promise((resolve) => {
            try {
              const tx = db.transaction(STORE, 'readonly')
              const request = tx.objectStore(STORE).getAllKeys()
              request.onsuccess = () => resolve((request.result || []).slice().reverse())
              request.onerror = () => resolve([])
            } catch {
              resolve([])
            }
          })
        }

        /** Delete one imported image. */
        const deleteImage = async (key) => {
          const db = await openDb()
          if (db === null) return
          await new Promise((resolve) => {
            try {
              const tx = db.transaction(STORE, 'readwrite')
              tx.objectStore(STORE).delete(key)
              tx.oncomplete = resolve
              tx.onerror = resolve
            } catch {
              resolve()
            }
          })
        }

        // ── environment probes ─────────────────────────────────────────────
        /** Whether the OS asks for less transparency. */
        const reducedTransparency = () =>
          typeof matchMedia === 'function' && matchMedia('(prefers-reduced-transparency: reduce)').matches

        /** Whether glass should paint right now. */
        const glassActive = () => settings.enabled && !(settings.respectReduced && reducedTransparency())

        /** Whether a Claude-style palette is driving the surfaces. */
        const claudeActive = () =>
          document.body !== null && document.body.hasAttribute('data-dsh-claude-style')

        /** Wrap a colour so it keeps its hue but lets the backdrop through. */
        /** Clamp an opacity budget into the range `color-mix()` accepts. */
        const clampPercent = (percent) => Math.max(2, Math.min(100, percent * settings.density))

        const frosted = (color, opaquePercent) => {
          return `color-mix(in srgb, ${color} ${clampPercent(opaquePercent).toFixed(1)}%, transparent)`
        }

        /**
         * Build the declarations that re-declare one surface family for both
         * palettes.
         *
         * `getComputedStyle` on `body` returns the *declared* value of a custom
         * property, so Claude's active palette answers here regardless of which
         * palette / palette-card combination is on. An empty result falls back
         * to the entry's own built-in colour, which is what keeps this working in
         * a stock harness with no Claude-style installed at all.
         */
        /**
         * Claude-style owns its own transparency, and that is the mechanism
         * to drive rather than replace.
         *
         * It paints every surface from `--dsh-claude-*`, but it also reacts to
         * `data-dsh-claude-background-opacity` on `body`: when that attribute
         * is present it paints
         *
         *   background-color: color-mix(in srgb, var(--dsw-alias-bg-base)
         *                                  calc(var(--dsh-claude-background-opacity) * 100%),
         *                              transparent)
         *
         * and its own "background opacity" setting manages that attribute,
         * removing it whenever the value is 100. So the cooperative move is to
         * drive that attribute from our density and leave every colour alone:
         * the palette, the type, the radii and the layout all stay exactly as
         * claude-style drew them, only the alpha follows the slider.
         *
         * Rewriting `--dsh-claude-canvas` would work visually too, but it is a
         * takeover: claude-style keeps painting with a value it no longer
         * controls, and any later change of its own (a palette switch that
         * re-declares the variable, an update that adds a surface) silently
         * forgets about us. Driving its attribute keeps the two layers
         * composable instead of stacked.
         */
        const claudeOpacityValue = () => {
          // claude-style's own scale: 1 paints opaque, 0 lets everything
          // through. A higher density therefore maps to a HIGHER ratio, so this
          // slider reads the same way it does on the stock branch.
          const ratio = settings.density * 0.55
          return Math.min(1, Math.max(0.02, ratio))
        }

        /**
         * Declarations for the stock branch, where nothing else supplies a
         * palette. Re-declares the harness's own surface tokens through
         * `color-mix()`, which is the only hook a bare DSH offers.
         */
        const layerRules = (selector, entries, useLiveValues) => {
          let computed = null
          let probe = null
          if (useLiveValues) {
            // A detached clone carries none of our rules, so it always answers
            // with the theme's own colour instead of the value we wrote last
            // paint (re-wrapping that would compound until surfaces vanish).
            probe = document.createElement("div")
            probe.className = document.body.className
            for (const attr of document.body.attributes) {
              if (attr.name.startsWith("data-")) probe.setAttribute(attr.name, attr.value)
            }
            probe.style.cssText = "position:absolute;left:-9999px;width:0;height:0;pointer-events:none"
            document.documentElement.appendChild(probe)
            computed = getComputedStyle(probe)
          }
          try {
            const schemes = [
              { scheme: "light", guard: ":not([data-ds-dark-theme])" },
              { scheme: "dark", guard: "[data-ds-dark-theme]" },
            ]
            let text = ""
            for (const { scheme, guard } of schemes) {
              const declared = []
              for (const entry of entries) {
                const fallback = scheme === "dark" ? entry.fallback.dark : entry.fallback.light
                let base = fallback
                if (computed !== null) {
                  const live = computed.getPropertyValue(entry.name).trim()
                  if (live !== "" && live.indexOf("color-mix(") === -1) base = live
                }
                const alpha = clampPercent(scheme === "dark" ? entry.dark : entry.light)
                declared.push("  " + entry.name + ": color-mix(in srgb, " + base + " " + alpha.toFixed(1) + "%, transparent) !important;")
              }
              text += "html[data-dsh-glass] " + selector + guard + " {\n" + declared.join("\n") + "\n}\n"
            }
            return text
          } finally {
            if (probe !== null) probe.remove()
          }
        }

        /** The skin's single stylesheet, rebuilt on each paint. */
        const buildCss = () => {
          const surfaceBlock = claudeActive()
            ? ""
            : layerRules("body", STOCK_TOKENS, false)

          /**
           * With claude-style present we contribute no surface colours at all.
           * The only thing it needs from us is its own opacity attribute, which
           * its `:not([data-we-wallpaper])` rule already turns into a
           * `background-color: color-mix(...)` over the real backdrop.
           */
          /**
           * The opacity ratio claude-style's colour-mix multiplies its own
           * colour by. Declared here, in OUR sheet, rather than through
           * `body.style`:
           *
           * `body.style` is contested. claude-style projects this same property
           * through a cache (`xe`) that remembers the previous value of every
           * property it touches and restores it on the next pass. Two writers on
           * one inline property produce a last-writer-wins race we would lose
           * whenever it reapplied, and it reapplies on every theme change.
           *
           * A sheet rule has no such race: it participates in the cascade with
           * its own specificity, and our `html[data-dsh-glass]` prefix keeps it
           * scoped to the switch.
           */
          /**
           * Hand the tinting to claude-style by writing the property its own
           * colour-mix reads -- and then make sure the two elements that paint
           * the window opaque are actually reached.
           *
           * claude-style offers two branches:
           *
           *   A  body[...]:not([data-we-wallpaper]) #root {
           *        background-color: var(--dsh-claude-canvas) }
           *   B  body[...]:not([data-we-wallpaper])[...][data-dsh-claude-background-opacity] {
           *        background-color: color-mix(in srgb, var(--dsw-alias-bg-base)
           *                       calc(var(--dsh-claude-background-opacity) * 100%), transparent) }
           *
           * B outranks A on specificity, so in principle the attribute alone
           * switches it. Measured against the shipped sheet, it does not: A is
           * taken whenever B's additional conditions are not all present (its
           * palette, its `data-we-wallpaper` absence, its dark-mode twin), and
           * the canvas stays opaque. Rather than re-derive that condition set --
           * which is claude-style's to change -- we drive the same property for
           * the two surfaces ourselves, at a specificity that wins either way.
           *
           * Only the background is claimed. Every colour inside the property is
           * still read from claude-style's own `--dsw-alias-bg-base`, so the
           * palette, type and layout remain entirely its own.
           */
          const claudeOpacityBlock = claudeActive()
            ? (() => {
                const alpha = (claudeOpacityValue() * 100).toFixed(1)
                const paint = `color-mix(in srgb, var(--dsw-alias-bg-base) ${alpha}%, transparent)`
                return `
html[data-dsh-glass] body[data-dsh-claude-style] { --dsh-claude-background-opacity: ${claudeOpacityValue().toFixed(3)} !important; }
html[data-dsh-glass] body[data-dsh-claude-style],
html[data-dsh-glass] body[data-dsh-claude-style] #root {
  background-color: ${paint} !important;
}
`
              })()
            : ""

          const refractionBlock =
            settings.refraction > 0
              ? `
/* Edge refraction: inset highlights read as a bevelled glass rim without an
   SVG filter, which cannot be composited cheaply across every surface. */
html[data-dsh-glass] .lg-refract {
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, ${(0.16 * settings.refraction).toFixed(3)}),
    inset 0 -1px 0 rgba(0, 0, 0, ${(0.10 * settings.refraction).toFixed(3)}),
    inset 1px 0 0 rgba(255, 255, 255, ${(0.08 * settings.refraction).toFixed(3)});
}
`
              : ""

          return `
/* ── Liquid Glass ─────────────────────────────────────────────────────────
   The backdrop is ours; the surfaces stay the theme's. With claude-style
   installed its own opacity attribute does the tinting, so nothing here
   re-declares a colour it owns. */

html[data-dsh-glass] { background: transparent; }

/* Wallpaper canvas: fixed, behind everything, no children. */
#lg-wallpaper {
  position: fixed;
  inset: 0;
  z-index: -2;
  pointer-events: none;
  background-size: cover;
  background-position: center;
  background-repeat: no-repeat;
  opacity: ${settings.wallpaperOpacity};
  filter: brightness(${settings.brightness});
}
#lg-wallpaper[data-kind='preset'] { background: var(--lg-preset, none); }
#lg-wallpaper[data-kind='image'] { background-image: var(--lg-image, none); }

/* The single blur layer.
   NOT a filter on the app frame: backdrop-filter makes an element a containing
   block for fixed-position descendants, which would re-anchor every menu and
   dialog to that frame. One empty fixed sibling cannot capture anyone. */
html[data-dsh-glass] #lg-blur {
  position: fixed;
  inset: 0;
  z-index: -1;
  pointer-events: none;
  backdrop-filter: blur(${settings.blur}px) saturate(${settings.saturation}%);
  -webkit-backdrop-filter: blur(${settings.blur}px) saturate(${settings.saturation}%);
}
html:not([data-dsh-glass]) #lg-blur { display: none; }

/* Users who ask the OS for less transparency get flat surfaces, not blur. */
@media (prefers-reduced-transparency: reduce) {
  html[data-dsh-glass] #lg-blur { backdrop-filter: none; -webkit-backdrop-filter: none; }
}

${surfaceBlock}
${claudeOpacityBlock}
${refractionBlock}
`
        }

        // ── elements owned by this plugin ──────────────────────────────────
        const sheet = document.createElement('style')
        sheet.dataset.plugin = PLUGIN_ID
        sheet.dataset.pluginCss = `${PLUGIN_ID}/glass.css`

        const rowSheet = document.createElement('style')
        rowSheet.dataset.plugin = PLUGIN_ID
        rowSheet.dataset.pluginCss = `${PLUGIN_ID}/settings.css`

        const wallpaper = document.createElement('div')
        wallpaper.id = 'lg-wallpaper'
        wallpaper.setAttribute('aria-hidden', 'true')

        const blur = document.createElement('div')
        blur.id = 'lg-blur'
        blur.setAttribute('aria-hidden', 'true')

        /** Live object URL for an imported wallpaper, revoked on replacement. */
        let objectUrl = null

        ctx.effect(() => {
          document.head.appendChild(sheet)
          document.head.appendChild(rowSheet)
          document.body.appendChild(wallpaper)
          document.body.appendChild(blur)
          return () => {
            sheet.remove()
            rowSheet.remove()
            wallpaper.remove()
            blur.remove()
            if (objectUrl !== null) URL.revokeObjectURL(objectUrl)
            objectUrl = null
          }
        }, 'liquid glass: stylesheet and layers')

        // ── painting ───────────────────────────────────────────────────────
        /** Rebuild attributes, stylesheet text and the wallpaper source. */
        const paint = () => {
          if (document.body === null) return
          const active = glassActive()
          const root = document.documentElement
          if (active) root.setAttribute('data-dsh-glass', '')
          else root.removeAttribute('data-dsh-glass')

          /**
           * Drive claude-style's own opacity attribute rather than its colours.
           *
           * Its `background-color: color-mix(...)` rules are gated on
           * `[data-dsh-claude-background-opacity]`, and the value is read from
           * the matching CUSTOM PROPERTY, not from the attribute text:
           *
           *   background-color: color-mix(in srgb,
           *     var(--dsw-alias-bg-base) calc(var(--dsh-claude-background-opacity) * 100%),
           *     transparent)
           *
           * Its own projector writes that property in one pass --
           * `xe("--dsh-claude-background-opacity", String(attr / 100))` -- when
           * its settings are applied. It does not watch the attribute, so setting
           * the attribute alone flips the gate open with an undefined variable,
           * and `calc(undefined * 100%)` invalidates the declaration: nothing
           * paints. Both halves have to be written here, on `body.style`, which
           * is where its colour-mix reads them from.
           */
          if (claudeActive() && active) {
            document.body.setAttribute('data-dsh-claude-background-opacity', String(Math.round(claudeOpacityValue() * 100)))
          } else {
            document.body.removeAttribute('data-dsh-claude-background-opacity')
          }

          sheet.textContent = active ? buildCss() : ''

          // Wallpaper: resolve the active source once per paint.
          if (!active || settings.wallpaperKind === 'none') {
            wallpaper.removeAttribute('data-kind')
            wallpaper.style.removeProperty('--lg-preset')
            wallpaper.style.removeProperty('--lg-image')
          } else if (settings.wallpaperKind === 'preset') {
            const preset = WALLPAPERS.find((entry) => entry.id === settings.wallpaperValue)
            wallpaper.setAttribute('data-kind', 'preset')
            wallpaper.style.setProperty('--lg-preset', preset === undefined ? 'none' : preset.css)
            wallpaper.style.removeProperty('--lg-image')
          } else if (settings.wallpaperKind === 'image' && settings.wallpaperValue !== '') {
            wallpaper.setAttribute('data-kind', 'image')
            const key = settings.wallpaperValue
            void getImage(key).then((blob) => {
              if (!(blob instanceof Blob)) return
              if (objectUrl !== null) URL.revokeObjectURL(objectUrl)
              objectUrl = URL.createObjectURL(blob)
              wallpaper.style.setProperty('--lg-image', `url("${objectUrl}")`)
            })
          }

          // Refraction rims.
          if (active && settings.refraction > 0) {
            for (const node of document.querySelectorAll('[data-lg-surface]')) node.classList.add('lg-refract')
          } else {
            for (const node of document.querySelectorAll('.lg-refract')) node.classList.remove('lg-refract')
          }
        }

        /** Tag the surfaces that take a refraction rim. The harness exposes no
         * stable class names for the composer or bubbles, so they are found
         * structurally; an observer re-tags them as the conversation re-renders. */
        ctx.effect(() => {
          if (typeof MutationObserver !== 'function') return undefined
          const mark = () => {
            if (!glassActive() || settings.refraction <= 0) return
            const selector =
              '[class*="composer"], [class*="Composer"], [class*="bubble"], [class*="Bubble"], [role="dialog"]'
            for (const node of document.querySelectorAll(selector)) {
              if (!node.hasAttribute('data-lg-surface')) {
                node.setAttribute('data-lg-surface', '')
                node.classList.add('lg-refract')
              }
            }
          }
          mark()
          const observer = new MutationObserver(mark)
          observer.observe(document.body, { childList: true, subtree: true })
          return () => observer.disconnect()
        }, 'liquid glass: refraction surface tags')

        ctx.effect(() => {
          paint()
          return ctx.on('theme/change', () => paint())
        }, 'liquid glass: surface layers')

        /** Claude's palette lives on `body` attributes, not in the theme
         * registry, so a palette switch emits no `theme/change`: watch it. */
        ctx.effect(() => {
          if (typeof MutationObserver !== 'function') return undefined
          const observer = new MutationObserver(() => paint())
          observer.observe(document.body, {
            attributes: true,
            attributeFilter: [
              'data-dsh-claude-style',
              'data-dsh-claude-palette',
              'data-dsh-claude-palette-card',
              'data-ds-dark-theme',
            ],
          })
          return () => observer.disconnect()
        }, 'liquid glass: claude palette watch')

        // ── copy ───────────────────────────────────────────────────────────
        ctx.effect(() => ctx.locale.register(LOCALE_NS, { zh, en }), 'liquid glass: settings dictionaries')

        let translate
        try {
          translate = typeof ctx.locale.bind === 'function' ? ctx.locale.bind(LOCALE_NS) : undefined
        } catch (error) {
          console.error('liquid glass: locale bind failed; falling back to the dictionary', error)
          translate = undefined
        }
        const fallbackDict = () => {
          try {
            const lang = String(document.documentElement.lang || navigator.language || 'en').toLowerCase()
            return lang.startsWith('zh') ? zh : en
          } catch {
            return en
          }
        }
        /** Never throws: an unknown key falls back to itself. */
        const t = (key) => {
          try {
            const value = translate === undefined ? undefined : translate(key)
            if (typeof value === 'string' && value !== '') return value
          } catch (error) {
            console.error(`liquid glass: translation failed for "${key}"`, error)
          }
          const dict = fallbackDict()
          return dict[key] === undefined ? key : dict[key]
        }

        /**
         * Settings page styles.
         *
         * Typography and spacing follow the harness's own settings pages (see
         * `ModelsSection.module.css`): a 16/24 section title, 14/22 intro,
         * 13/20 row titles, 12/18 descriptions, `--dsw-alias-label-*` text, and
         * `--dsw-alias-settings-card-*` cards at `--dsw-radius-xl`. Matching
         * those tokens is what makes the page read as native rather than bolted
         * on, and it follows the theme (and Claude's palette) automatically.
         */
        rowSheet.textContent = `
.lg-section { display: flex; flex-direction: column; gap: 12px; max-width: 720px; color: var(--dsw-alias-label-primary); }
.lg-title { margin: 0; font-size: 16px; line-height: 24px; font-weight: 500; color: var(--dsw-alias-label-primary); }
.lg-intro { margin: 0; font-size: 14px; line-height: 22px; color: var(--dsw-alias-label-tertiary); }
.lg-notice { margin: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-state-warn-label); }
.lg-group { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
.lg-group-title { font-size: 12px; line-height: 18px; font-weight: 500; color: var(--dsw-alias-label-tertiary); }
.lg-card { border: 0.5px solid var(--dsw-alias-settings-card-stroke); background: var(--dsw-alias-settings-card-fill); border-radius: var(--dsw-radius-xl); padding: 4px 14px; display: flex; flex-direction: column; }
.lg-row { display: flex; align-items: center; justify-content: space-between; gap: 16px; padding: 12px 0; }
.lg-row + .lg-row { border-top: 0.5px solid var(--dsw-alias-border-l1, rgba(0,0,0,.08)); }
.lg-row-text { min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.lg-row-title { font-size: 13px; line-height: 20px; color: var(--dsw-alias-label-primary); }
.lg-row-desc { font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); }
.lg-control { flex: none; display: flex; align-items: center; gap: 10px; }
.lg-value { font-size: 12px; line-height: 18px; min-width: 44px; text-align: right; font-variant-numeric: tabular-nums; color: var(--dsw-alias-label-secondary); }
.lg-range { width: 160px; accent-color: var(--dsw-alias-brand-primary); }
.lg-switch { flex: none; position: relative; width: 36px; height: 20px; border-radius: 999px; border: 0; padding: 0; cursor: pointer; background: var(--dsw-alias-state-idle-primary, rgba(127,130,135,.4)); transition: background-color 120ms ease-out; }
.lg-switch[aria-checked='true'] { background: var(--dsw-alias-brand-primary); }
.lg-switch:disabled { cursor: not-allowed; opacity: .5; }
.lg-switch:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }
.lg-thumb { position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: var(--dsw-alias-label-primary-inverted, #fff); transition: transform 120ms ease-out; }
.lg-switch[aria-checked='true'] .lg-thumb { transform: translateX(16px); }
.lg-seg { display: inline-flex; border: 0.5px solid var(--dsw-alias-border-l1, rgba(0,0,0,.12)); border-radius: 999px; padding: 2px; gap: 2px; }
.lg-seg-btn { border: 0; background: transparent; font-size: 12px; line-height: 18px; padding: 4px 12px; border-radius: 999px; cursor: pointer; color: var(--dsw-alias-label-secondary); }
.lg-seg-btn[aria-pressed='true'] { background: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary-inverted, #fff); }
.lg-drop { border: 1px dashed var(--dsw-alias-border-l2, rgba(0,0,0,.18)); border-radius: var(--dsw-radius-xl); padding: 20px; text-align: center; font-size: 12px; line-height: 18px; color: var(--dsw-alias-label-tertiary); cursor: pointer; margin: 10px 0; }
.lg-drop[data-active='true'] { border-color: var(--dsw-alias-brand-primary); color: var(--dsw-alias-label-primary); }
.lg-thumbs { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 0; }
.lg-thumb-item { width: 72px; height: 48px; border-radius: 8px; overflow: hidden; border: 0.5px solid var(--dsw-alias-settings-card-stroke); cursor: pointer; background-size: cover; background-position: center; padding: 0; }
.lg-thumb-item[data-selected='true'] { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.lg-preset-grid { display: flex; flex-wrap: wrap; gap: 8px; padding: 10px 0; }
.lg-preset { width: 72px; height: 48px; border-radius: 8px; border: 0.5px solid var(--dsw-alias-settings-card-stroke); cursor: pointer; padding: 0; }
.lg-preset[data-selected='true'] { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
.lg-link { border: 0; background: transparent; padding: 0; font-size: 12px; line-height: 18px; color: var(--dsw-alias-brand-primary); cursor: pointer; }
@media (prefers-reduced-motion: reduce) { .lg-switch, .lg-thumb { transition: none; } }
`

        /**
         * The settings page.
         *
         * `settings.section` receives only `close` (`SettingsSectionOwnerProps`).
         * Everything else is captured in this closure: the slot owner passes no
         * other props, and a render that throws would make the slot system
         * abdicate the entry for the rest of the session.
         */
        function LiquidGlassSection() {
          const [state, setState] = React.useState({ ...settings })
          const [imageKeys, setImageKeys] = React.useState([])
          const [dropActive, setDropActive] = React.useState(false)
          const [notice, setNotice] = React.useState('')
          const fileInput = React.useRef(null)

          /** Commit one patch: state, storage, then repaint. */
          const commit = (patch) => {
            settings = { ...settings, ...patch }
            writeSettings(settings)
            setState({ ...settings })
            paint()
          }

          React.useEffect(() => {
            void listImages().then(setImageKeys)
          }, [])

          /** Import a dropped or chosen image and select it. */
          const importFile = async (file) => {
            if (file === undefined || file === null) return
            if (String(file.type || '').indexOf('image/') !== 0) {
              setNotice(t('uploadFail'))
              return
            }
            const key = await putImage(file)
            if (key === null) {
              setNotice(t('uploadFail'))
              return
            }
            setImageKeys(await listImages())
            commit({ wallpaperKind: 'image', wallpaperValue: key })
            setNotice(t('saved'))
          }

          const reduced = reducedTransparency()

          /** A label/description pair shared by every row shape. */
          const rowText = (titleKey, descKey) =>
            h(
              'div',
              { className: 'lg-row-text' },
              h('div', { className: 'lg-row-title' }, t(titleKey)),
              h('div', { className: 'lg-row-desc' }, t(descKey)),
            )

          const slider = (titleKey, descKey, field, min, max, step) =>
            h(
              'div',
              { className: 'lg-row' },
              rowText(titleKey, descKey),
              h(
                'div',
                { className: 'lg-control' },
                h('input', {
                  className: 'lg-range',
                  type: 'range',
                  min,
                  max,
                  step,
                  value: state[field],
                  'aria-label': t(titleKey),
                  onChange: (event) => commit({ [field]: Number(event.target.value) }),
                }),
                h('span', { className: 'lg-value' }, String(state[field])),
              ),
            )

          const toggle = (titleKey, descKey, field, disabled) =>
            h(
              'div',
              { className: 'lg-row' },
              rowText(titleKey, descKey),
              h(
                'button',
                {
                  type: 'button',
                  role: 'switch',
                  className: 'lg-switch',
                  'aria-checked': state[field] === true ? 'true' : 'false',
                  'aria-label': t(titleKey),
                  disabled: disabled === true,
                  onClick: () => commit({ [field]: state[field] !== true }),
                },
                h('span', { className: 'lg-thumb', 'aria-hidden': 'true' }),
              ),
            )

          const segment = (titleKey, descKey, field, options) =>
            h(
              'div',
              { className: 'lg-row' },
              rowText(titleKey, descKey),
              h(
                'div',
                { className: 'lg-seg', role: 'group', 'aria-label': t(titleKey) },
                ...options.map((option) =>
                  h(
                    'button',
                    {
                      key: option.value,
                      type: 'button',
                      className: 'lg-seg-btn',
                      'aria-pressed': state[field] === option.value ? 'true' : 'false',
                      onClick: () => commit({ [field]: option.value }),
                    },
                    t(option.labelKey),
                  ),
                ),
              ),
            )

          const presetGrid = h(
            'div',
            { className: 'lg-preset-grid' },
            ...WALLPAPERS.map((preset) =>
              h('button', {
                key: preset.id,
                type: 'button',
                className: 'lg-preset',
                title: preset.label,
                'aria-label': preset.label,
                'data-selected':
                  state.wallpaperKind === 'preset' && state.wallpaperValue === preset.id ? 'true' : 'false',
                style: { background: preset.css },
                onClick: () => commit({ wallpaperKind: 'preset', wallpaperValue: preset.id }),
              }),
            ),
          )

          const importedGrid =
            imageKeys.length === 0
              ? null
              : h(
                  'div',
                  { className: 'lg-thumbs' },
                  ...imageKeys.map((key) =>
                    h('button', {
                      key,
                      type: 'button',
                      className: 'lg-thumb-item',
                      'aria-label': key,
                      'data-selected':
                        state.wallpaperKind === 'image' && state.wallpaperValue === key ? 'true' : 'false',
                      ref: (node) => {
                        // Thumbnails render from the stored blob via an object URL.
                        if (node === null || node.dataset.hydrated === '1') return
                        node.dataset.hydrated = '1'
                        void getImage(key).then((blob) => {
                          if (!(blob instanceof Blob)) return
                          node.style.backgroundImage = `url("${URL.createObjectURL(blob)}")`
                        })
                      },
                      onClick: () => commit({ wallpaperKind: 'image', wallpaperValue: key }),
                    }),
                  ),
                )

          const dropZone = h(
            'div',
            {
              className: 'lg-drop',
              'data-active': dropActive ? 'true' : 'false',
              tabIndex: 0,
              role: 'button',
              onClick: () => {
                if (fileInput.current !== null) fileInput.current.click()
              },
              onKeyDown: (event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  if (fileInput.current !== null) fileInput.current.click()
                }
              },
              onDragOver: (event) => {
                event.preventDefault()
                setDropActive(true)
              },
              onDragLeave: () => setDropActive(false),
              onDrop: (event) => {
                event.preventDefault()
                setDropActive(false)
                const transfer = event.dataTransfer
                void importFile(transfer !== null && transfer.files !== undefined ? transfer.files[0] : null)
              },
            },
            dropActive ? t('dropActive') : t('dropHint'),
            h('input', {
              ref: fileInput,
              type: 'file',
              accept: 'image/*',
              style: { display: 'none' },
              onChange: (event) => {
                void importFile(event.target.files === null ? null : event.target.files[0])
                event.target.value = ''
              },
            }),
          )

          return h(
            'div',
            { className: 'lg-section' },
            h('h2', { className: 'lg-title' }, t('title')),
            h('p', { className: 'lg-intro' }, t('intro')),
            state.enabled && reduced ? h('p', { className: 'lg-notice' }, t('reducedNotice')) : null,

            h('div', { className: 'lg-card' }, toggle('masterTitle', 'masterDesc', 'enabled', false)),

            h(
              'div',
              { className: 'lg-group' },
              h('div', { className: 'lg-group-title' }, t('materialGroup')),
              h(
                'div',
                { className: 'lg-card' },
                slider('densityTitle', 'densityDesc', 'density', 0.2, 2, 0.05),
                slider('blurTitle', 'blurDesc', 'blur', 0, 60, 1),
                slider('saturationTitle', 'saturationDesc', 'saturation', 100, 200, 5),
                slider('brightnessTitle', 'brightnessDesc', 'brightness', 0.6, 1.4, 0.05),
                slider('refractionTitle', 'refractionDesc', 'refraction', 0, 1, 0.05),
              ),
            ),

            h(
              'div',
              { className: 'lg-group' },
              h('div', { className: 'lg-group-title' }, t('wallpaperGroup')),
              h(
                'div',
                { className: 'lg-card' },
                segment('wallpaperTitle', 'wallpaperDesc', 'wallpaperKind', [
                  { value: 'none', labelKey: 'wallpaperNone' },
                  { value: 'preset', labelKey: 'wallpaperPreset' },
                  { value: 'image', labelKey: 'wallpaperImage' },
                ]),
                state.wallpaperKind === 'preset' ? presetGrid : null,
                state.wallpaperKind === 'image' ? importedGrid : null,
                state.wallpaperKind === 'image' ? dropZone : null,
                state.wallpaperKind !== 'none'
                  ? slider('opacityTitle', 'opacityDesc', 'wallpaperOpacity', 0, 1, 0.05)
                  : null,
                state.wallpaperKind !== 'none'
                  ? h(
                      'div',
                      { className: 'lg-row' },
                      h('div', { className: 'lg-row-text' }, h('div', { className: 'lg-row-desc' }, notice)),
                      h(
                        'button',
                        {
                          type: 'button',
                          className: 'lg-link',
                          onClick: async () => {
                            if (state.wallpaperKind === 'image' && state.wallpaperValue !== '') {
                              await deleteImage(state.wallpaperValue)
                              setImageKeys(await listImages())
                            }
                            commit({ wallpaperKind: 'none', wallpaperValue: '' })
                          },
                        },
                        t('clearWallpaper'),
                      ),
                    )
                  : null,
              ),
            ),

            h(
              'div',
              { className: 'lg-group' },
              h('div', { className: 'lg-group-title' }, t('behaviorGroup')),
              h('div', { className: 'lg-card' }, toggle('reducedTitle', 'reducedDesc', 'respectReduced', false)),
            ),
          )
        }

        ctx.slots.inject('settings.section', () =>
          ctx.slots.register(
            {
              name: 'settings.section',
              id: 'liquid-glass',
              order: 60,
              label: () => t('nav'),
            },
            LiquidGlassSection,
          ),
        )
      },
    }
  },
})

