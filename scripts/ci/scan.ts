// Vulnerability (OSV) and secret (gitleaks) scan, for CI and for running by hand:
//   bun scripts/ci/scan.ts
// Tool versions, download URLs and SHA-256 sums come only from toolchain.json. A download whose
// hash differs is deleted and never run. Exit code 1 on any finding or failure.
import { createHash } from 'node:crypto'
import { chmodSync, existsSync, mkdirSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'

const ROOT = resolve(import.meta.dir, '..', '..')
const toolchain = await Bun.file(join(ROOT, 'toolchain.json')).json()
const PLATFORM = `${process.platform}-${process.arch}` // linux-x64 on CI, win32-x64 on the owner's PC
const BIN = join(process.env.RUNNER_TEMP ?? tmpdir(), 'scan-tools')
mkdirSync(BIN, { recursive: true })

const sha256 = async (file: string) => createHash('sha256').update(new Uint8Array(await Bun.file(file).arrayBuffer())).digest('hex')

function run(cmd: string[]): number {
  console.log(`$ ${cmd.join(' ')}`)
  return Bun.spawnSync(cmd, { cwd: ROOT, stdout: 'inherit', stderr: 'inherit' }).exitCode ?? 1
}

// Downloads (or reuses) the pinned asset, verifies its hash every time, unpacks archives, and
// returns the executable's path.
async function tool(name: string): Promise<string> {
  const spec = toolchain.scanners?.[name]
  const asset = spec?.assets?.[PLATFORM]
  if (!asset) throw new Error(`${name}: no asset for ${PLATFORM} in toolchain.json`)
  const url: string = asset.url.replaceAll('{version}', spec.version)
  const file = join(BIN, url.split('/').pop()!)
  for (let attempt = 0; ; attempt++) {
    if (!existsSync(file)) {
      const res = await fetch(url)
      if (!res.ok) throw new Error(`${name}: download failed (${res.status}) ${url}`)
      await Bun.write(file, res)
    }
    const got = await sha256(file)
    if (got === asset.sha256) break
    rmSync(file) // never keep or run a file that doesn't match the pin
    if (attempt === 1) throw new Error(`${name}: sha256 mismatch for ${url} (got ${got})`)
  }
  if (!/\.(tar\.gz|zip)$/.test(file)) {
    if (process.platform !== 'win32') chmodSync(file, 0o755)
    return file
  }
  const dir = join(BIN, `${name}-${spec.version}`)
  mkdirSync(dir, { recursive: true })
  // Windows' own bsdtar reads zip as well; never a tar found first on PATH (e.g. Git's GNU tar).
  const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar'
  if (run([tar, '-xf', file, '-C', dir]) !== 0) throw new Error(`${name}: unpack failed`)
  const exe = join(dir, process.platform === 'win32' ? `${name}.exe` : name)
  if (!existsSync(exe)) throw new Error(`${name}: ${exe} not found after unpacking`)
  if (process.platform !== 'win32') chmodSync(exe, 0o755)
  return exe
}

const failures: string[] = []

// 1. Known vulnerabilities in every pinned lockfile listed in toolchain.json.
try {
  const osv = await tool('osv-scanner')
  const args = (toolchain.lockfiles as { path: string; type: string }[])
    .flatMap(l => ['--lockfile', `${l.type}:${join(ROOT, l.path)}`])
  // --no-resolve: every lockfile here is already a complete freeze. Without it osv-scanner
  // resolves "transitive" deps of the requirements file through deps.dev and invents versions
  // that are not installed (it reported pip 9.0.3, which no lock or venv contains).
  // 0 = clean, 1 = vulnerabilities found, anything else = the scan itself failed.
  const code = run([osv, 'scan', 'source', '--no-resolve', ...args])
  if (code !== 0) failures.push(code === 1 ? 'osv-scanner: vulnerabilities found' : `osv-scanner: error (exit ${code})`)
} catch (e) { failures.push((e as Error).message) }

// 2. Secrets anywhere in the git history (not only the current files). --redact keeps any hit
// out of the CI log; .gitleaks.toml at the repo root holds the reviewed exceptions.
try {
  const gitleaks = await tool('gitleaks')
  const code = run([gitleaks, 'git', '--redact', '--no-banner', '--exit-code', '1', ROOT])
  if (code !== 0) failures.push(code === 1 ? 'gitleaks: possible secret in history' : `gitleaks: error (exit ${code})`)
} catch (e) { failures.push((e as Error).message) }

if (failures.length) {
  console.error(`\nscan FAILED:\n- ${failures.join('\n- ')}`)
  process.exit(1)
}
console.log('\nscan passed: no known vulnerabilities, no secrets in history')
