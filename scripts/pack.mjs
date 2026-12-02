/**
 * Minimal npm-compatible tarball builder.
 *
 * The submission needs a real `.tgz` on a GitHub Release, and this machine has
 * no `npm pack`. A package tarball is just a gzipped tar whose entries live
 * under `package/`, with each file's mode and size recorded in a 512-byte
 * header. That is small enough to write directly rather than pull a dependency
 * in for it.
 *
 * Not shipped in the published package; a build-time helper only.
 */
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { join, relative, sep } from 'node:path'

/** Files the published package carries, mirroring `files` in package.json. */
const INCLUDE = ['package.json', 'cordis.patch.yml', 'README.md', 'LICENSE', 'lib']

/** Modes npm uses for ordinary files and directories. */
const FILE_MODE = 0o644
const DIR_MODE = 0o755

/**
 * Write one tar header block.
 * @param {string} name - entry path inside the archive, `package/`-prefixed.
 * @param {number} size - byte length for a file, 0 for a directory.
 * @param {number} mode - permission bits.
 * @param {number} mtime - seconds since the epoch.
 * @param {'0'|'5'} type - `0` regular file, `5` directory.
 * @returns {Buffer} exactly 512 bytes.
 */
function header(name, size, mode, mtime, type) {
  const block = Buffer.alloc(512, 0)
  // The `ustar` name field is 100 bytes; longer paths go in the prefix field.
  let prefix = ''
  let base = name
  if (Buffer.byteLength(name) > 100) {
    const parts = name.split('/')
    while (parts.length > 1 && Buffer.byteLength(parts.slice(0, -1).join('/')) > 155) parts.shift()
    prefix = parts.slice(0, -1).join('/')
    base = parts.slice(-1)[0]
  }
  block.write(base, 0, 100, 'utf8')
  block.write(mode.toString(8).padStart(7, '0') + '\0', 100, 8, 'utf8')
  block.write('0000000\0', 108, 8, 'utf8') // uid
  block.write('0000000\0', 116, 8, 'utf8') // gid
  block.write(size.toString(8).padStart(11, '0') + '\0', 124, 12, 'utf8')
  block.write(mtime.toString(8).padStart(11, '0') + '\0', 136, 12, 'utf8')
  block.write('        ', 148, 8, 'utf8') // checksum placeholder: spaces
  block.write(type, 156, 1, 'utf8')
  block.write('ustar\0', 257, 6, 'utf8')
  block.write('00', 263, 2, 'utf8') // version
  block.write('root', 265, 32, 'utf8')
  block.write('root', 297, 32, 'utf8')
  if (prefix !== '') block.write(prefix, 345, 155, 'utf8')

  // The checksum is the unsigned sum of all header bytes with the field blanked.
  let sum = 0
  for (const byte of block) sum += byte
  block.write(sum.toString(8).padStart(6, '0') + '\0 ', 148, 8, 'utf8')
  return block
}

/** Collect every file under one root, as `package/…`-relative paths. */
function collect(root, entry) {
  const target = join(root, entry)
  const stat = statSync(target)
  if (!stat.isDirectory()) return [{ abs: target, rel: `package/${entry}` }]
  const out = []
  for (const child of readdirSync(target).sort()) {
    out.push(...collect(root, entry === '' ? child : `${entry}/${child}`))
  }
  return out
}

/** Build the tarball bytes for one package directory. */
export function pack(root) {
  const files = INCLUDE.flatMap((entry) => {
    try {
      return collect(root, entry)
    } catch {
      return []
    }
  })

  const mtime = 0 // fixed: a reproducible archive rather than a clock stamp
  const chunks = []
  // npm always leads with the `package/` directory entry.
  chunks.push(header('package/', 0, DIR_MODE, mtime, '5'))

  for (const file of files) {
    const data = readFileSync(file.abs)
    chunks.push(header(file.rel, data.length, FILE_MODE, mtime, '0'))
    chunks.push(data)
    // Every entry is padded to a 512-byte boundary.
    const pad = (512 - (data.length % 512)) % 512
    if (pad > 0) chunks.push(Buffer.alloc(pad, 0))
  }
  // The archive ends with two zero blocks.
  chunks.push(Buffer.alloc(1024, 0))
  return gzipSync(Buffer.concat(chunks), { level: 9 })
}

// ── CLI ──────────────────────────────────────────────────────────────────────
if (process.argv[1] && process.argv[1].endsWith('pack.mjs')) {
  const root = process.argv[2] ?? process.cwd()
  const out = process.argv[3]
  if (out === undefined) {
    console.error('usage: node scripts/pack.mjs <package-dir> <output.tgz>')
    process.exit(2)
  }
  const tgz = pack(root)
  writeFileSync(out, tgz)
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  console.log(`packed ${pkg.name}@${pkg.version}`)
  console.log(`  -> ${out}`)
  console.log(`  bytes    : ${tgz.length}`)
  console.log(`  sha256   : ${createHash('sha256').update(tgz).digest('hex')}`)
  console.log(`  shasum   : ${createHash('sha1').update(tgz).digest('hex')}`)
}
