'use strict'

const { session, safeStorage } = require('electron')
const { isIP } = require('node:net')
const { createForwarder } = require('../proxy-forward.js')

/** 代理密码仅由当前 Windows 账户解密。 */
function decode(raw) {
  const { secret, ...config } = raw || { mode: 'none' }
  if (secret) config.password = safeStorage.decryptString(Buffer.from(secret, 'base64'))
  return config
}

function encode(config) {
  const { password, ...rest } = config
  if (password) rest.secret = safeStorage.encryptString(password).toString('base64')
  return rest
}

function normalize(input) {
  const { mode } = input
  if (mode === 'none' || mode === 'system') return { mode }
  const host = String(input.host || '').trim()
  const port = Number(input.port)
  if (mode !== 'manual' || !host || (!isIP(host) && !/^[a-z0-9.-]+$/i.test(host)) ||
    !Number.isInteger(port) || port < 1 || port > 65535) throw new Error('invalidProxy')
  const login = String(input.login || '').trim()
  return { mode, host, port, bypass: String(input.bypass || ''), auth: !!login, login, password: login ? String(input.password || '') : '' }
}

async function resolveSystem(url) {
  const rules = await session.fromPartition('system-probe').resolveProxy(url)
  const match = /^PROXY\s+([^;\s:]+):(\d+)/i.exec(rules)
  return match ? { host: match[1], port: Number(match[2]) } : null
}

/** 每次启动使用独立的回环端口，窗口隐藏时转发继续。 */
async function connect(getConfig) {
  const forwarder = await createForwarder({ getConfig, resolveSystem })
  if (!forwarder.port) throw new Error('proxyUnavailable')
  return forwarder
}

async function configure(mode, port) {
  const target = session.defaultSession
  await target.setProxy(mode === 'none' ? { mode: 'direct' } : {
    mode: 'fixed_servers', proxyRules: 'http://127.0.0.1:' + port,
  })
  await target.closeAllConnections()
}

module.exports = { decode, encode, normalize, connect, configure }
