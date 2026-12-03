/**
 * Liquid Glass skin — host half.
 *
 * The skin is a browser-side concern: it reads the live theme from the theme
 * registry, wraps each surface colour in `color-mix(...)` transparency, and
 * injects its own stylesheet. Nothing needs to run on the Host.
 *
 * The module still has to carry the two members the loader keys a bundle row
 * by — `name` and `apply` — because `cordis.patch.yml` addresses this package
 * by name: a row whose module exports neither is rejected at load time, and
 * the rejection takes the client half down with it (the client row never
 * reaches the module graph, so no error the browser can show).
 */

/** Stable Cordis plugin name; must match the row id's `name` in cordis.patch.yml. */
export const name = 'dsh-liquid-glass-skin'

/** Requirements: none. The client half declares its own service dependencies. */
export const inject = []

/**
 * No host-side work.
 *
 * Deliberately an empty function rather than absent: a bundle row whose module
 * does not export `apply` fails composition, which is what would silently
 * withhold the settings section.
 */
export function apply() {}
