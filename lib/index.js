/**
 * Liquid Glass skin — host half.
 *
 * The skin is entirely a client-side concern: it reads the live theme from the
 * browser's theme registry, wraps each surface colour in `color-mix(...)`
 * transparency, and injects its own stylesheet. Nothing needs to run on the
 * Host, so this module only declares an empty plugin body — the DSH bundle
 * loader still requires `lib/index.js` to exist and to export a valid apply
 * shape for the row registered by `cordis.patch.yml`.
 */

/** Requirements: none. The client half declares its own service dependencies. */
export const inject = []

/**
 * No host-side work.
 *
 * Deliberately empty rather than absent: a bundle row whose module does not
 * export `apply` is rejected at load time, which would also take the client
 * half down with it.
 */
export function apply() {}
