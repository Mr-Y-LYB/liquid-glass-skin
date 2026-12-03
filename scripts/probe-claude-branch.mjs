/**
 * Behavioural test for the generated stylesheet.
 *
 * Runs the real bundle against a stub host, calls `apply()`, then asserts what
 * the skin actually emits rather than that "the code did not throw".
 *
 * The claude branch is deliberately cooperative: it sets claude-style's own
 * `data-dsh-claude-background-opacity` attribute and contributes no surface
 * colours, so the palette, type, radii and layout stay entirely claude-style's.
 * These assertions pin that split.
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
  const props = new Map()
  return {
    tagName: String(tag || 'div').toUpperCase(),
    dataset: {},
    // Inline custom properties are how claude-style's colour-mix reads the
    // opacity, so the stub has to record them rather than discard the writes.
    style: {
      setProperty: (k, v) => props.set(String(k), String(v)),
      removeProperty: (k) => props.delete(String(k)),
      getPropertyValue: (k) => (props.has(String(k)) ? props.get(String(k)) : ''),
    },
    props,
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
 * Run the bundle once and return what it did: the stylesheet text plus the
 * attributes it left on `body`.
 */
function run({ settings = null, claude = false, dark = false } = {}) {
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

  const THEME_COLOURS = {
    '--dsw-alias-bg-base': 'rgb(255, 255, 255)',
    '--dsw-specific-sidebar-fill': 'rgb(250, 250, 250)',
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
  return {
    css: sheet ? sheet.textContent : '',
    body,
    opacity: body.getAttribute('data-dsh-claude-background-opacity'),
    opacityProperty: body.style.getPropertyValue('--dsh-claude-background-opacity'),
  }
}

// ── the cooperative branch ───────────────────────────────────────────────────
const claude = run({ claude: true })
const claudeCss = claude.css

check('sets claude-style\u2019s own opacity attribute', claude.opacity !== null, String(claude.opacity))
check('the attribute is a 0-100 value', claude.opacity !== null && Number(claude.opacity) >= 0 && Number(claude.opacity) <= 100, claude.opacity)

// The attribute opens claude-style's gate; the percentage comes from the custom
// property of the same name. Declaring it in OUR sheet rather than through
// `body.style` avoids the last-writer-wins race with the projector claude-style
// runs on every theme change.
check('declares the matching property in its own sheet', /--dsh-claude-background-opacity:\s*[\d.]+\s*!important/.test(claudeCss))
const declaredRatio = (() => {
  const m = /--dsh-claude-background-opacity:\s*([\d.]+)\s*!important/.exec(claudeCss)
  return m ? Number(m[1]) : null
})()
check('the property is a 0-1 ratio', declaredRatio !== null && declaredRatio > 0 && declaredRatio <= 1, String(declaredRatio))
check(
  'attribute and property agree',
  declaredRatio !== null && Math.abs(Number(claude.opacity) - declaredRatio * 100) <= 1,
  `${claude.opacity} vs ${declaredRatio}`,
)

// The whole point of the cooperative route: claude-style keeps every surface.
check('does not re-declare --dsh-claude-canvas', !claudeCss.includes('--dsh-claude-canvas'))
check('does not re-declare --dsh-claude-sidebar-canvas', !claudeCss.includes('--dsh-claude-sidebar-canvas'))
check('does not re-declare --dsh-claude-card', !claudeCss.includes('--dsh-claude-card'))
// claude-style's palette is never overwritten: its variables stay untouched and
// every colour we mix is read FROM one of its own tokens.
check('does not re-declare any --dsh-claude-* variable', !/--dsh-claude-(canvas|sidebar-canvas|card|table-head|inline-code-bg):/.test(claudeCss))

// It does claim the two window surfaces, because claude-style's own opacity
// branch needs every one of its conditions present and silently falls back to
// the opaque branch otherwise. The mix source is still its token.
check('paints the window from its own token', /background-color:\s*color-mix\(in srgb,\s*var\(--dsw-alias-bg-base\)/.test(claudeCss))
check('reaches #root as well as body', /#root\s*\{[^}]*color-mix/.test(claudeCss))
check('never hard-codes a colour for the window', !/background-color:\s*#[0-9a-f]{3,8}\s*!important/i.test(claudeCss))

// What the skin DOES contribute: the backdrop and the blur layer behind it.
check('provides the wallpaper layer', claudeCss.includes('#lg-wallpaper'))
check('provides the blur layer', claudeCss.includes('#lg-blur') && claudeCss.includes('blur('))
check('every rule that repaints the app is gated on its own attribute', (() => {
  // Strip comments, then check the selectors that could repaint the host. Our
  // own #lg-wallpaper / #lg-blur elements are exempt: they are created and
  // removed by this plugin, so they cannot outlive the switch.
  const stripped = claudeCss.replace(/\/\*[\s\S]*?\*\//g, '')
  const blocks = stripped.split('}').map((b) => b.split('{')[0].trim()).filter((s) => s !== '')
  return blocks.every(
    (sel) => sel.includes('data-dsh-glass') || sel.includes('@media') || sel.startsWith('#lg-'),
  )
})())
check('honours reduced transparency', claudeCss.includes('prefers-reduced-transparency'))

// ── density drives the attribute ─────────────────────────────────────────────
const denser = run({ claude: true, settings: { density: 2 } })
const clearer = run({ claude: true, settings: { density: 0.3 } })
check(
  'density moves the attribute',
  Number(denser.opacity) !== Number(clearer.opacity),
  `${clearer.opacity} -> ${denser.opacity}`,
)
check(
  'a lower density means more transparency',
  Number(denser.opacity) > Number(clearer.opacity),
  `${clearer.opacity} -> ${denser.opacity}`,
)

// ── the stock branch still owns its own palette ─────────────────────────────
const stock = run({})
const stockCss = stock.css

check('stock branch targets --dsw-alias-*', stockCss.includes('--dsw-alias-bg-base'))
check('stock branch wraps values in color-mix', /--dsw-alias-bg-base:\s*color-mix\(in srgb,\s*\S+\s*[\d.]+%,\s*transparent\)/.test(stockCss))
check('stock branch leaves the claude attribute alone', stock.opacity === null)
check('stock branch emits no claude variables', !stockCss.includes('--dsh-claude'))

const stockDense = run({ settings: { density: 2 } })
const opacityOf = (css) => {
  const m = /--dsw-alias-bg-base:\s*color-mix\(in srgb,\s*\S+\s*([\d.]+)%/.exec(css)
  return m ? Number(m[1]) : null
}
const base = opacityOf(stockCss)
const dense = opacityOf(stockDense.css)
check('stock density raises opacity when increased', base !== null && dense !== null && dense > base, `${base} -> ${dense}`)

// ── other settings ───────────────────────────────────────────────────────────
const blurCss = run({ claude: true, settings: { blur: 60, saturation: 200 } }).css
check('blur follows the setting', blurCss.includes('blur(60px)'))
check('saturation follows the setting', blurCss.includes('saturate(200%)'))

const off = run({ claude: true, settings: { enabled: false } })
check('disabling removes the stylesheet', off.css === '')
check('disabling clears the claude attribute', off.opacity === null)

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
