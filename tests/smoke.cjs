'use strict'

// node tests/smoke.cjs [--video]   (the optional mode needs ffmpeg + ffprobe)
const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { inflateSync } = require('node:zlib')
const { spawnSync } = require('node:child_process')

const cli = path.resolve(__dirname, '../scripts/render.cjs')
const tmp = fs.mkdtempSync(path.join(__dirname, '.smoke-'))
const scene = path.join(tmp, 'tiny.cjs')
const video = process.argv.includes('--video')
const source = `
  const buf = Buffer.alloc(9 * 5)
  module.exports = {
    width: 9, height: 5, fps: 12, frames: 12,
    palette: ['#000000', '#ff0000', '#0000ff'],
    render(i) {
      buf.fill(0)
      buf[(i % 12) * 3] = 1
      buf[44] = 2
      return buf
    }
  }
`
function invoke(...args) {
  return spawnSync(process.execPath, [cli, scene, '--out', tmp, ...args],
    { windowsHide: true, encoding: 'utf8' })
}

function expectError(message, ...args) {
  const result = invoke(...args)
  assert.equal(result.status, 1)
  assert.match(result.stderr, message)
}

function checkPNG(bytes) {
  assert.equal(bytes.readUInt32BE(16), 9)
  assert.equal(bytes.readUInt32BE(20), 5)
  assert.equal(bytes[25], 3)
  const offset = bytes.indexOf('IDAT')
  const data = inflateSync(bytes.subarray(offset + 4, offset + 4 + bytes.readUInt32BE(offset - 4)))
  const expected = Buffer.alloc(50) // Five 9-byte rows, each preceded by one filter byte.
  expected[1] = 1
  expected[49] = 2
  assert.deepEqual(data, expected)
}

function checkGIF(bytes) {
  assert.equal(bytes.subarray(0, 6).toString(), 'GIF89a')
  assert.equal(bytes.readUInt16LE(6), 27)
  assert.equal(bytes.readUInt16LE(8), 15)
  assert.equal(bytes.subarray(13, 22).toString('hex'), '000000ff00000000ff')
  let pos = 13 + 64 * 3
  assert.equal(bytes.subarray(pos, pos + 19).toString('hex'), '21ff0b4e45545343415045322e300301000000')
  pos += 19
  let elapsed = 0
  for (let i = 0; i < 12; i++) {
    assert.equal(bytes.readUInt16BE(pos), 0x21f9)
    elapsed += bytes.readUInt16LE(pos + 4)
    assert.equal(elapsed, Math.round((i + 1) * 100 / 12))
    assert.equal(bytes[pos + 8], 0x2c)
    pos += 19
    while (bytes[pos]) pos += bytes[pos] + 1
    pos++
  }
  assert.equal(bytes[pos], 0x3b)
}

function run(program, args) {
  const result = spawnSync(program, args, { windowsHide: true })
  if (result.error) throw result.error
  assert.equal(result.status, 0, result.stderr.toString())
  return result.stdout
}

function checkVideo() {
  const stream = JSON.parse(run('ffprobe', [
    '-v', 'error', '-show_streams', '-of', 'json', path.join(tmp, 'tiny.mp4')
  ])).streams[0]
  assert.equal(stream.codec_name, 'h264')
  assert.equal(stream.width, 72)
  assert.equal(stream.height, 40)
  assert.equal(+stream.nb_frames, 12)
  assert.equal(+stream.duration, 1)
  const decoded = run('ffmpeg', [
    '-v', 'error', '-i', path.join(tmp, 'tiny.gif'), '-fps_mode', 'passthrough',
    '-f', 'rawvideo', '-pix_fmt', 'rgb24', 'pipe:1'
  ])
  const expected = Buffer.alloc(12 * 27 * 15 * 3)
  for (let i = 0; i < 12; i++) {
    for (let y = 0; y < 15; y++) for (let x = 0; x < 27; x++) {
      const index = Math.floor(y / 3) * 9 + Math.floor(x / 3)
      const at = ((15 * i + y) * 27 + x) * 3
      if (index === 3 * i) expected[at] = 255
      if (index === 44) expected[at + 2] = 255
    }
  }
  assert.deepEqual(decoded, expected)
}

try {
  fs.writeFileSync(scene, source)
  expectError(/positive integer/, '--scale', '0')
  expectError(/must both be even/, '--video-scale', '3')
  const first = invoke()
  assert.equal(first.status, 0, first.stderr)
  const png = fs.readFileSync(path.join(tmp, 'tiny.png'))
  const gif = fs.readFileSync(path.join(tmp, 'tiny.gif'))
  checkPNG(png)
  checkGIF(gif)
  expectError(/exists/)
  for (const [badScene, message] of [
    [source.replace('i % 12', 'i % 13'), /Loop mismatch/],
    [source.replace('buf.fill(0)', 'buf.fill(3)'), /Palette index/],
    [source.replace('#000000', 'blue'), /rrggbb/],
    [source.replace('return buf', 'if (i === 0) this.palette = this.palette.slice().reverse()\nreturn buf'), /Palette changed at frame 0/],
    [source.replace('return buf', 'if (i === 5) this.palette[1] = "#12abcd"\nreturn buf'), /Palette changed at frame 5/],
    [source.replace('return buf', 'if (i === 12) this.palette.push("#ffffff")\nreturn buf'), /Palette changed at frame 12/],
    [source.replace('9 * 5', '8 * 5'), /Uint8Array/]
  ]) {
    fs.writeFileSync(scene, badScene)
    expectError(message, '--force')
  }
  assert.deepEqual(fs.readFileSync(path.join(tmp, 'tiny.gif')), gif)
  fs.writeFileSync(scene, source)
  const retry = invoke('--force', '--scale', '3', ...(video ? ['--video-scale', '8'] : []))
  assert.equal(retry.status, 0, retry.stderr)
  assert.deepEqual(fs.readFileSync(path.join(tmp, 'tiny.gif')), gif)
  if (video) checkVideo()
  console.log('Passed PNG, GIF, frame validation, loop and overwrite tests' +
    (video ? ', GIF RGB round trip and MP4 checks.' : '.'))
} finally {
  for (const ext of ['cjs', 'png', 'gif', 'mp4']) {
    fs.rmSync(path.join(tmp, 'tiny.' + ext), { force: true })
  }
  fs.rmdirSync(tmp)
}
