import { exec } from 'node:child_process'
import { createServer } from 'node:net'
import path from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { readSettings } from '../dist/server/core/config.js'
import { getDataDir, getProjectRoot } from '../dist/server/core/paths.js'

const port = Number(process.env.JUSTASK_PORT ?? readSettings().serverPort)
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('请检查 JUSTASK_PORT 或 config/settings.json 中的 serverPort')
}

// 端口为 0 时，先取得系统分配的端口，保证浏览器与服务使用同一地址。
async function freePort() {
  const probe = createServer()
  await new Promise((resolve, reject) => {
    probe.once('error', reject)
    probe.listen(0, '127.0.0.1', resolve)
  })
  const assigned = probe.address().port
  await new Promise(resolve => probe.close(resolve))
  return assigned
}

const listenPort = port || await freePort()
const url = 'http://127.0.0.1:' + listenPort

async function ready() {
  const options = { redirect: 'error', signal: AbortSignal.timeout(3000) }
  const response = await fetch(url + '/api/health', options).catch(error => {
    if (error.cause?.code === 'ECONNREFUSED') return null
    throw new Error(url + ' 无法正常响应，请检查端口占用。', { cause: error })
  })
  if (!response) return false
  const info = await response.json().catch(() => null)
  if (!info?.ok || info.name !== 'JustAsk' || typeof info.projectRoot !== 'string' ||
      typeof info.dataDir !== 'string' || path.relative(getProjectRoot(), info.projectRoot) ||
      path.relative(getDataDir(), info.dataDir)) {
    throw new Error(url + ' 已被其他服务或另一份数据目录占用，请检查 JUSTASK_PORT。')
  }
  const home = await fetch(url, options)
  if (!home.ok || !(await home.text()).includes('<title>JustAsk')) {
    throw new Error('网页不可用，请检查项目目录并运行 npm run build。')
  }
  return true
}

if (await ready()) {
  console.log('[JustAsk] 服务已在运行，复用 ' + url)
} else {
  process.env.JUSTASK_PORT = String(listenPort)
  // 与服务共用一个进程，关闭启动窗口即可停止本次启动的服务。
  await import('../dist/server/server/index.js')
  const deadline = Date.now() + 30000
  while (!(await ready())) {
    if (Date.now() > deadline) throw new Error('等待服务启动超时。')
    await wait(200)
  }
  console.log('[JustAsk] 关闭此窗口可停止服务。')
}

console.log('[JustAsk] ' + url)
if (process.env.JUSTASK_NO_OPEN !== '1') {
  exec('start "" "' + url + '"', { windowsHide: true }, error => {
    if (error) console.warn('无法打开默认浏览器，请手动访问 ' + url)
  })
}
