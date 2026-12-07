import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp, readFile, writeFile, rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {receiverCommand, execute, retryConnection} from './send-image.mjs'

test('sender streams only bytes after the acknowledged offset', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-sender-test-'))
  try {
    const path = join(dir, 'archive')
    await writeFile(path, 'abcdef')
    const result = await execute(process.execPath, ['-e', "process.stdin.pipe(process.stdout)"], {capture: true, inputFile: {path, size: 6, offset: 3}})
    assert.equal(result.code, 0)
    assert.equal(result.stdout, 'def')
  } finally { await rm(dir, {recursive: true, force: true}) }
})

test('receiver commands reject invalid offsets and retry only transport failures', async () => {
  const release = {imageId: 'sha256:' + 'a'.repeat(64), image: 'video-studio:sha256-' + 'a'.repeat(64), archiveSha256: 'b'.repeat(64)}
  assert.match(receiverCommand('receive', 'b'.repeat(32), release, 100, 30), /180m.*'100' '30'$/)
  assert.throws(() => receiverCommand('receive', 'b'.repeat(32), release, 100, 101))
  let calls = 0
  await retryConnection(async () => ({code: ++calls < 3 ? 255 : 0}), 'test', {sleep: async () => {}})
  assert.equal(calls, 3)
  await assert.rejects(retryConnection(async () => ({code: 64}), 'test', {sleep: async () => {}}))
})

test('receiver retains incomplete bytes, resumes, verifies and rejects metadata conflicts', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'studio-receiver-test-'))
  try {
    const normalized = dir.replaceAll('\\', '/')
    const script = (await readFile(new URL('./receive-release.sh', import.meta.url), 'utf8')).replace('DIR=/opt/projects/$APP', `DIR='${normalized}'`)
    const scriptPath = join(dir, 'receiver.sh')
    await writeFile(scriptPath, script.replaceAll('\r\n', '\n'))
    const data = Buffer.from('an archive split over two connections')
    const sha = createHash('sha256').update(data).digest('hex')
    const transfer = sha.slice(0, 32)
    const imageId = 'sha256:' + 'a'.repeat(64)
    const image = 'video-studio:sha256-' + 'a'.repeat(64)
    const bash = process.platform === 'win32' ? 'C:/Program Files/Git/bin/bash.exe' : 'bash'
    // Git Bash lacks flock. Linux CI uses the real utility; local tests cover sequential protocol behavior.
    const prefix = 'docker() { return 1; }; export -f docker; ' + (process.platform === 'win32' ? 'flock() { return 0; }; export -f flock; ' : '')
    const run = (mode, offset = 0, input = '', checksum = sha) => spawnSync(bash, ['-c', prefix + 'bash "$@"', 'receiver-test', scriptPath.replaceAll('\\', '/'), mode, transfer, image, imageId, checksum, String(data.length), String(offset)], {input, encoding: 'utf8', env: {...process.env, MSYS_NO_PATHCONV: '1'}})
    assert.equal(run('offset').stdout.trim(), '0')
    assert.equal(run('receive', 0, data.subarray(0, 9)).status, 75)
    assert.equal(run('offset').stdout.trim(), '9')
    assert.equal(run('receive', 0, data.subarray(9)).status, 75)
    assert.equal(run('offset', 0, '', 'b'.repeat(64)).status, 64)
    assert.equal(run('receive', 9, data.subarray(9)).status, 0)
    assert.equal(run('status').stdout.trim(), 'received')
    assert.deepEqual(await readFile(join(dir, 'deploy/releases/.incoming-' + transfer, 'image.tar.gz')), data)
    // A complete but corrupt upload must reset, allowing the next attempt to start clean.
    await rm(join(dir, 'deploy/releases/.incoming-' + transfer), {recursive: true})
    assert.equal(run('receive', 0, Buffer.alloc(data.length, 120)).status, 65)
    assert.equal(run('offset').stdout.trim(), '0')
    assert.equal(run('receive', 0, data).status, 0)
  } finally { await rm(dir, {recursive: true, force: true}) }
})
