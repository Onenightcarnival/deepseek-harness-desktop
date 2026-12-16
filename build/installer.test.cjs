'use strict'

const fs = require('node:fs')
const path = require('node:path')
const os = require('node:os')
const { createHash } = require('node:crypto')
const assert = require('node:assert/strict')
const test = require('node:test')
const { createInstaller, releaseInfo, verify, transfer } = require('./reference/installer.js')
const { inspectDesktop } = require('./reference/desktop.js')

const bytes = Buffer.from('MZ-NullsoftInst-Desktop-test-fixture')
const version = '0.3.0-rc.2'
const url = 'https://download.deepseek.com/dsh-desk/bin/win-x64/stable/deepseek-harness-' + version + '-win-x64.exe'
const sha512 = createHash('sha512').update(bytes).digest('base64')
const release = { version, files: [{ url, size: bytes.length, sha512 }] }
const signed = { valid: true, version, signer: 'Hangzhou DeepSeek Artificial Intelligence Co., Ltd.', product: 'DeepSeek Harness' }

function fixture(t) {
  const userData = fs.mkdtempSync(path.join(os.tmpdir(), 'launcher-install-'))
  t.after(() => fs.rmSync(userData, { recursive: true, force: true }))
  const events = []
  const env = {
    userData, inspect: async () => signed, notify: s => events.push(s),
    fetch: async uri => uri === url ? new Response(bytes) : Response.json(release),
  }
  const local = path.join(userData, 'local.exe')
  fs.writeFileSync(local, bytes)
  return { env, events, local, setup: path.join(userData, 'desktop-installers', 'DeepSeek-Harness-Setup.exe') }
}

test('仅接受官方 Windows x64 清单，拒绝不匹配的来源、版本、长度或摘要', () => {
  assert.equal(releaseInfo(release).url, url)
  for (const change of [{ url: 'https://example.net/setup.exe' }, { url: url + '?x=1' }, { size: -1 }, { sha512: 'short' }]) {
    assert.throws(() => releaseInfo({ version, files: [{ ...release.files[0], ...change }] }), /badRelease/)
  }
  assert.throws(() => releaseInfo({ version: '../bad', files: [] }), /badRelease/)
})

test('验证签名、主体、产品与版本，拒绝客户端主程序', async (t) => {
  const f = fixture(t)
  for (const change of [{ valid: false }, { signer: 'Other' }, { product: 'Other' }, { version: '9.0.0' }]) {
    await assert.rejects(verify(f.local, releaseInfo(release), async () => ({ ...signed, ...change })), /badSignature|wrongInstaller/)
  }
  fs.writeFileSync(f.local, 'MZ')
  await assert.rejects(verify(f.local, { size: 2 }, f.env.inspect), /wrongInstaller/)
})

test('下载后等待用户安装，安装前再次验证并在篡改时阻止执行', async (t) => {
  const f = fixture(t)
  const job = createInstaller(f.env)
  job.begin('download')
  assert.throws(() => job.begin('check'), /busy/)
  await job.wait()
  assert.equal(job.snapshot().phase, 'ready')
  assert.deepEqual(fs.readFileSync(f.setup), bytes)
  assert.ok(!f.events.some(s => s.phase === 'installing'))
  const retry = createInstaller(f.env)
  assert.equal(retry.snapshot().phase, 'cached')
  fs.writeFileSync(f.setup, Buffer.alloc(bytes.length))
  await assert.rejects(retry.install(null, assert.fail, assert.fail), /digestMismatch/)
  assert.equal(retry.snapshot().phase, 'failed')
  assert.equal(fs.existsSync(f.setup), false)
})

test('离线安装不联网，安装失败可重试，保留所选原件', async (t) => {
  const f = fixture(t)
  const job = createInstaller({ ...f.env, fetch: assert.fail })
  job.begin('local', null, f.local)
  await job.wait()
  assert.equal(job.snapshot().phase, 'ready')
  const prepare = async () => {}
  await assert.rejects(job.install(null, prepare, async () => { throw new Error('installerFailed') }), /installerFailed/)
  assert.equal(job.snapshot().phase, 'ready')
  await job.install(null, prepare, async file => assert.equal(file, f.setup))
  assert.equal(job.snapshot().phase, 'finished')
  assert.deepEqual(fs.readFileSync(f.local), bytes)
})

test('暂停后重建下载任务，按原始偏移量续传并校验合并结果', async (t) => {
  const f = fixture(t)
  const split = 18
  const offsets = []
  f.env.fetch = async (uri, options) => {
    if (uri !== url) return Response.json(release)
    offsets.push(options.headers.Range)
    if (!options.headers.Range) {
      return new Response(new ReadableStream({
        start(controller) { controller.enqueue(bytes.subarray(0, split)) },
      }))
    }
    return new Response(bytes.subarray(split), {
      status: 206, headers: { 'content-range': 'bytes ' + split + '-' + (bytes.length - 1) + '/' + bytes.length },
    })
  }
  const job = createInstaller(f.env)
  job.begin('download')
  const part = path.join(job.root(), 'download.part')
  for (let i = 0; i < 100 && fs.statSync(part, { throwIfNoEntry: false })?.size !== split; i++) {
    await new Promise(resolve => setTimeout(resolve, 10))
  }
  await job.interrupt('pause')
  assert.equal(job.snapshot().phase, 'paused')
  const resumed = createInstaller(f.env)
  assert.equal(resumed.snapshot().received, split)
  resumed.begin('resume')
  await resumed.wait()
  assert.equal(resumed.snapshot().phase, 'ready')
  assert.deepEqual(offsets, [undefined, 'bytes=18-'])
  assert.deepEqual(fs.readFileSync(f.setup), bytes)
  await resumed.interrupt('cancel')
  assert.deepEqual(fs.readdirSync(job.root()), [])
})

test('服务器忽略 Range 时从头覆盖，拒绝错误分段', async (t) => {
  const f = fixture(t)
  const data = releaseInfo(release)
  fs.writeFileSync(f.local, bytes.subarray(0, 6))
  const wrong = async () => new Response(bytes, { status: 206, headers: { 'content-range': 'bytes 0-2/3' } })
  await assert.rejects(transfer(wrong, data, f.local, new AbortController(), () => {}), /invalidRange/)
  await transfer(f.env.fetch, data, f.local, new AbortController(), () => {})
  assert.deepEqual(fs.readFileSync(f.local), bytes)
})

test('断网、摘要错误及降级均不会运行安装器', async (t) => {
  const f = fixture(t)
  const job = createInstaller(f.env)
  job.begin('check', '1.0.0')
  await job.wait()
  assert.equal(job.snapshot().error, 'olderVersion')
  job.begin('local', '1.0.0', f.local)
  await job.wait()
  assert.equal(job.snapshot().error, 'olderVersion')
  const wrong = createInstaller({
    ...f.env, fetch: async uri => uri === url ? new Response(Buffer.alloc(bytes.length)) : Response.json(release),
  })
  wrong.begin('download')
  await wrong.wait()
  assert.equal(wrong.snapshot().error, 'digestMismatch')
  const offline = createInstaller({ ...f.env, fetch: async () => { throw new Error('offline') } })
  offline.begin('download')
  await offline.wait()
  assert.equal(offline.snapshot().error, 'downloadFailed')
})

test('Windows 升级可以替换已检测的 ASAR，同一路径读取新版本', (t) => {
  const { env } = fixture(t)
  const root = env.userData
  const exe = path.join(root, 'DeepSeek Harness.exe')
  const cli = path.join(root, 'resources/runtime/cli/bin/dsh.cmd')
  const archive = path.join(root, 'resources/app.asar')
  fs.mkdirSync(path.dirname(cli), { recursive: true })
  fs.writeFileSync(exe, '')
  fs.writeFileSync(cli, '')
  const archiveBytes = (v) => {
    const json = Buffer.from(JSON.stringify({ name: '@deepseek-ai/dsh-desktop', version: v }))
    const files = { 'package.json': { size: json.length, offset: '0' } }
    let parent = files
    for (const key of ['dsh', 'node_modules', '@deepseek-ai', 'dsh-desktop-host', 'lib']) {
      parent[key] = { files: {} }
      parent = parent[key].files
    }
    parent['cli.js'] = { size: 1, offset: String(json.length) }
    const index = Buffer.from(JSON.stringify({ files }))
    const header = Buffer.alloc(16)
    header.writeUInt32LE(4)
    header.writeUInt32LE(8 + index.length, 4)
    header.writeUInt32LE(4 + index.length, 8)
    header.writeUInt32LE(index.length, 12)
    return Buffer.concat([header, index, json, Buffer.from('1')])
  }
  fs.writeFileSync(archive, archiveBytes(version))
  assert.equal(inspectDesktop(exe).version, version)
  fs.renameSync(archive, archive + '.old')
  fs.writeFileSync(archive, archiveBytes('0.3.0'))
  assert.equal(inspectDesktop(exe).version, '0.3.0')
  fs.writeFileSync(archive, Buffer.alloc(16, 255))
  assert.equal(inspectDesktop(exe), null)
})

test('下载取消后移除断点，安装器异常退出可以再次打开', async (t) => {
  const f = fixture(t)
  f.env.fetch = async uri => uri === url ? new Response(new ReadableStream({
    start(controller) { controller.enqueue(bytes.subarray(0, 9)) },
  })) : Response.json(release)
  const job = createInstaller(f.env)
  job.begin('download')
  for (let i = 0; i < 100 && job.snapshot().phase !== 'downloading'; i++) await new Promise(resolve => setTimeout(resolve, 5))
  await job.interrupt('cancel')
  assert.equal(job.snapshot().phase, 'idle')
  assert.deepEqual(fs.readdirSync(job.root()), [])
  job.begin('local', null, f.local)
  await job.wait()
  await assert.rejects(job.install(null, async () => {}, async () => { throw new Error('installMissing') }), /installMissing/)
  assert.equal(job.snapshot().phase, 'ready')
})
