import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

/**
 * Reveal a file or open a directory in the OS file explorer.
 * On Windows, files are highlighted using `explorer.exe /select,<path>`.
 */
export function revealInExplorer(targetPath: string): Promise<{ ok: boolean; target: string; error?: string }> {
  const resolved = path.resolve(targetPath)
  if (!fs.existsSync(resolved)) {
    return Promise.resolve({ ok: false, target: resolved, error: `Path does not exist: ${resolved}` })
  }

  const stat = fs.statSync(resolved)
  const isFile = stat.isFile()

  return new Promise((resolve) => {
    try {
      let proc
      if (process.platform === 'win32') {
        if (isFile) {
          proc = spawn('explorer.exe', [`/select,${resolved}`], {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
          })
        } else {
          proc = spawn('explorer.exe', [resolved], {
            detached: true,
            stdio: 'ignore',
            windowsHide: false
          })
        }
      } else if (process.platform === 'darwin') {
        proc = spawn('open', isFile ? ['-R', resolved] : [resolved], {
          detached: true,
          stdio: 'ignore'
        })
      } else {
        const dir = isFile ? path.dirname(resolved) : resolved
        proc = spawn('xdg-open', [dir], {
          detached: true,
          stdio: 'ignore'
        })
      }
      proc.on('error', (err) => {
        resolve({ ok: false, target: resolved, error: err.message })
      })
      proc.unref()
      resolve({ ok: true, target: resolved })
    } catch (err) {
      resolve({ ok: false, target: resolved, error: (err as Error).message })
    }
  })
}
