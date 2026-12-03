/**
 * Behavioural test for the generated stylesheet.
 *
 * Runs the real bundle against a stub host, calls `apply()`, then asserts what
 * the skin actually emits rather than that "the code did not throw". This is
 * the check that was missing while the surface variables were being discarded
 * by claude-style's selector specificity: every assertion here would have
 * passed on a stylesheet that painted nothing.
 *
 * Not shipped with the plugin; a local test only.
 */
import fs from 'node:fs'
import path from 'node:path'
import vm from 'node:vm'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const source = fs.readFileSync(path.join(here, '..', 'lib', 'client.js'), 'utf8')

const results = []
const check = (label, pass, detail) => results.push({ label, pass, detail })

/** Build one detached-but-realistic element stub. */
function makeEl(tag) {
  const attrs = new Map()
  return {
    tagName: String(tag || 'div').toUpperCase(),
    dataset: {},
    style: { setProperty() {}, removeProperty() {}, getPropertyValue: () => '' },
    children: [],
    textContent: '',
    className: '',
    classList: { add() {}, remove() {} },
    appendChild(child) {
      this.children.push(child)
      return child
    },
    remove() {},
    setAttribute(name, value) {
      attrs.set(String(name), String(value))
    },
    hasAttribute(name) {
      return attrs.has(String(name))
    },
    getAttribute(name) {
      return attrs.has(String(name)) ? attrs.get(String(name)) : null
    },
    removeAttribute(name) {
      attrs.delete(String(name))
    },
    querySelectorAll: () => [],
    get attributes() {
      return [...attrs.entries()].map(([name, value]) => ({ name, value }))
    },
  }
}

/**
 * Run the bundle once with the given persisted settings and return the CSS it
 * generated. `claude` decides whether the body carries the claude-style
 * attributes, which is what selects the coexistence branch.
 */
function generate({ settings = null, claude = false, dark = false } = {}) {
  const body = makeEl('body')
  const head = makeEl('head')
  const documentElement = makeEl('html')

  if (claude) {
    body.setAttribute('data-dsh-claude-style', '')
    body.setAttribute('data-dsh-claude-palette', 'claude')
  }
  if (dark) body.setAttribute('data-ds-dark-theme', '')

  const styles = []
  const document = {
    head,
    body,
    documentElement,
    createElement(tag) {
      const el = makeEl(tag)
      if (String(tag).toLowerCase() === 'style') styles.push(el)
      return el
    },
    querySelectorAll: () => [],
    addEventListener() {},
  }

  const store = new Map()
  if (settings !== null) store.set('liquid-glass-skin:settings', JSON.stringify(settings))

  const window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
    },
    indexedDB: {
      open() {
        const request = {}
        setTimeout(() => {
          request.result = {
            objectStoreNames: { contains: () => true },
            createObjectStore() {},
            transaction() {
              return {
                objectStore: () => ({
                  put() {},
                  get() {
                    const r = {}
                    setTimeout(() => r.onsuccess && r.onsuccess(), 0)
                    return r
                  },
                  getAllKeys() {
                    const r = {}
                    setTimeout(() => {
                      r.result = []
                      r.onsuccess && r.onsuccess()
                    }, 0)
                    return r
                  },
                  delete() {},
                }),
                oncomplete: null,
                onerror: null,
              }
            },
          }
          request.onsuccess && request.onsuccess()
        }, 0)
        return request
      },
    },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
  }

  let captured = null
  window.__ModuleLoader__ = { load: (config) => { captured = config } }

  const ReactStub = {
    createElement: (type, props, ...children) => ({ type, props: props || {}, children }),
    useState: (initial) => [typeof initial === 'function' ? initial() : initial, () => {}],
    useRef: (initial) => ({ current: initial === undefined ? null : initial }),
    useEffect() {},
    useMemo: (fn) => fn(),
    useCallback: (fn) => fn(),
  }

  // The theme's own colours, served through a cloned probe: anything our sheet
  // wrote would come back as color-mix(), which the skin must refuse.
  const THEME_COLOURS = {
    '--dsh-claude-canvas': 'rgb(255, 255, 255)',
    '--dsh-claude-sidebar-canvas': 'rgb(250, 250, 250)',
    '--dsh-claude-card': 'rgb(255, 255, 255)',
  }

  const sandbox = {
    window,
    document,
    localStorage: window.localStorage,
    indexedDB: window.indexedDB,
    matchMedia: window.matchMedia,
    getComputedStyle: () => ({
      getPropertyValue: (name) => THEME_COLOURS[name] ?? '',
    }),
    MutationObserver: class {
      observe() {}
      disconnect() {}
    },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL() {} },
    Blob: class {},
    navigator: { language: 'zh-CN' },
    console,
    setTimeout,
    clearTimeout,
    Promise,
  }
  sandbox.globalThis = sandbox

  vm.createContext(sandbox)
  vm.runInContext(source, sandbox, { filename: 'client.js' })

  const plugin = captured.factory((id) => {
    if (id === 'react') return ReactStub
    throw new Error(`unexpected require: ${id}`)
  })

  const ctx = {
    get: (name) =>
      name === 'theme'
        ? {
            getTheme: () => ({
              preference: 'light',
              active: { id: 'light', colorScheme: dark ? 'dark' : 'light', tokens: {} },
              themes: [],
              revision: 1,
            }),
            overrideTokens: () => () => {},
          }
        : undefined,
    effect(fn) {
      const dispose = fn()
      return typeof dispose === 'function' ? dispose : () => {}
    },
    on: () => () => {},
    locale: {
      register: () => () => {},
      bind: () => () => undefined,
      subscribe: () => () => {},
    },
    slots: { inject(_n, fn) { fn() }, register() { return () => {} } },
  }

  plugin.apply(ctx)

  const sheet = styles.find((s) => s.dataset && s.dataset.pluginCss && s.dataset.pluginCss.includes('glass'))
  return sheet ? sheet.textContent : ''
}

/** Read the opacity percentage the skin emitted for one custom property. */
function alphaOf(css, token) {
  for (const line of css.split('\n')) {
    if (!line.includes(`${token}:`)) continue
    const match = /color-mix\(in srgb,.*?([\d.]+)%, transparent\)/.exec(line)
    if (match) return Number(match[1])
  }
  return null
}

// ── the coexistence branch ───────────────────────────────────────────────────
const claudeCss = generate({ claude: true })

check('claude branch re-declares the surface variables', claudeCss.includes('--dsh-claude-canvas'))
check('claude branch leaves --dsw-alias-* alone', !claudeCss.includes('--dsw-alias-bg-base'))
check('values are marked !important', claudeCss.includes('!important'))

// Specificity is what broke coexistence: a b=4 selector loses to claude-style's
// b=6 one, so the declarations were discarded. The emitted selector must carry
// the palette attribute that gives it equal-or-higher weight.
check('selector carries the palette attribute', claudeCss.includes('[data-dsh-claude-palette]'))
check('selector is scoped under html[data-dsh-glass]', claudeCss.includes('html[data-dsh-glass] body[data-dsh-claude-style]'))

// Colour integrity: the source must survive as a real colour, wrapped once.
const canvasAlpha = alphaOf(claudeCss, '--dsh-claude-canvas')
check('reads the theme colour rather than a fallback', claudeCss.includes('rgb(255, 255, 255)'))
// Every declaration that names a var must wrap exactly once: nesting a second
// color-mix() would compound the transparency on each repaint.
const nested = /color-mix\(in srgb,[^)]*color-mix\(/i.test(claudeCss)
check('never nests one color-mix() inside another', !nested)

// ── the stock branch ─────────────────────────────────────────────────────────
const stockCss = generate({})

check('stock branch targets --dsw-alias-*', stockCss.includes('--dsw-alias-bg-base'))
check('stock branch does not touch claude variables', !stockCss.includes('--dsh-claude-canvas'))
check('stock branch has no palette attribute requirement', !stockCss.includes('[data-dsh-claude-palette]'))

// ── settings actually move the output ────────────────────────────────────────
const baseline = alphaOf(claudeCss, '--dsh-claude-canvas')
const denser = alphaOf(generate({ claude: true, settings: { density: 2 } }), '--dsh-claude-canvas')
const clearer = alphaOf(generate({ claude: true, settings: { density: 0.3 } }), '--dsh-claude-canvas')

check('density raises opacity when increased', denser !== null && baseline !== null && denser > baseline, `${baseline} -> ${denser}`)
check('density lowers opacity when decreased', clearer !== null && baseline !== null && clearer < baseline, `${baseline} -> ${clearer}`)

const blurCss = generate({ claude: true, settings: { blur: 60, saturation: 200 } })
check('blur follows the setting', blurCss.includes('blur(60px)'))
check('saturation follows the setting', blurCss.includes('saturate(200%)'))

const disabledCss = generate({ claude: true, settings: { enabled: false } })
check('disabling removes every surface declaration', !disabledCss.includes('--dsh-claude-canvas') && !disabledCss.includes('--dsw-alias-bg-base'))
check('disabling removes the sidebar override too', !disabledCss.includes('--dsw-specific-sidebar-fill'))

// The sidebar is not painted from --dsh-claude-*: the host puts an INLINE
// --dsw-specific-sidebar-fill on a span, so re-declaring the palette variables
// leaves it opaque. These assertions pin the two rules that actually fix it.
check('sidebar span is forced transparent', /span\[style\*="--dsw-specific-sidebar-fill"\][\s\S]{0,160}background-color: transparent !important/.test(claudeCss))
check('sidebar fill token is re-declared', claudeCss.includes('--dsw-specific-sidebar-fill: color-mix'))

const sidebarAlpha = (css) => {
  const match = /--dsw-specific-sidebar-fill:\s*color-mix\(in srgb, var\(--dsh-claude-sidebar-canvas\) ([\d.]+)%/.exec(css)
  return match ? Number(match[1]) : null
}
const sbBase = sidebarAlpha(claudeCss)
const sbDense = sidebarAlpha(generate({ claude: true, settings: { density: 2 } }))
check('sidebar opacity follows density', sbBase !== null && sbDense !== null && sbDense > sbBase, `${sbBase} -> ${sbDense}`)
check('sidebar override is scoped to the claude branch', !stockCss.includes('span[style*="--dsw-specific-sidebar-fill"]'))

const darkCss = generate({ claude: true, dark: true })
check('dark palette is declared separately', darkCss.includes('[data-ds-dark-theme]'))

// ── report ───────────────────────────────────────────────────────────────────
let failed = 0
for (const item of results) {
  if (item.pass) console.log(`  PASS  ${item.label}`)
  else {
    failed += 1
    console.log(`  FAIL  ${item.label}${item.detail ? ` → ${item.detail}` : ''}`)
  }
}
console.log(`\n${results.length - failed}/${results.length} passed`)
process.exit(failed === 0 ? 0 : 1)
