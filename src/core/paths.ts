import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

/**
 * Resolve the JustAsk project root reliably whether running via tsx (src/core)
 * or compiled JS (dist/server/core).
 */
export function getProjectRoot(): string {
  if (process.env.JUSTASK_HOME) {
    return path.resolve(process.env.JUSTASK_HOME)
  }
  let dir = __dirname
  for (let i = 0; i < 6; i++) {
    const pkgPath = path.join(dir, 'package.json')
    if (fs.existsSync(pkgPath)) {
      try {
        const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { name?: string }
        if (pkg.name === 'justask') return dir
      } catch {
        // continue walking
      }
    }
    const parent = path.dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  return process.cwd()
}

export function getDataDir(): string {
  if (process.env.JUSTASK_DATA_DIR) {
    return path.resolve(process.env.JUSTASK_DATA_DIR)
  }
  return path.join(getProjectRoot(), 'data', 'workspaces')
}

export function getConfigDir(): string {
  return path.join(getProjectRoot(), 'config')
}
