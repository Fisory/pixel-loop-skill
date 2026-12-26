'use strict'

// Node.js 22+ only. FFmpeg is optional and is used solely for the H.264 copy.
const { spawnSync } = require('node:child_process')
const { crc32, deflateSync } = require('node:zlib')

function colorTable(palette) {
  if (!Array.isArray(palette) || palette.length < 1 || palette.length > 64 ||
      Array.from(palette).some(hex => typeof hex !== 'string' || !/^#[0-9a-f]{6}$/i.test(hex))) {
    throw new RangeError('Expected 1–64 #rrggbb colors')
  }
  return Buffer.from(palette.map(hex => hex.slice(1)).join(''), 'hex')
}

function pngPart(name, data) {
  const bytes = Buffer.alloc(data.length + 12)
  bytes.writeUInt32BE(data.length, 0)
  bytes.write(name, 4, 'ascii')
  bytes.set(data, 8)
  bytes.writeUInt32BE(crc32(bytes.subarray(4, -4)), bytes.length - 4)
  return bytes
}

// Preserve palette indices and the source ordering in the PNG.
function encodePNG(width, height, indices, palette, scale = 1) {
  const info = Buffer.alloc(13)
  info.writeUInt32BE(width * scale, 0)
  info.writeUInt32BE(height * scale, 4)
  info[8] = 8
  info[9] = 3
  const stride = width * scale + 1
  const rows = Buffer.alloc(stride * height * scale)
  for (let y = 0; y < height; y++) {
    const from = y * stride * scale
    let at = from + 1  // the zero filter byte is already in place
    for (let x = 0; x < width; x++) {
      const color = indices[y * width + x]
      for (let i = 0; i < scale; i++) rows[at++] = color
    }
    for (let i = 1; i < scale; i++) rows.copy(rows, from + i * stride, from, from + stride)
  }
  return Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), pngPart('IHDR', info),
    pngPart('sRGB', Buffer.from([0])), pngPart('PLTE', colorTable(palette)),
    pngPart('IDAT', deflateSync(rows, { level: 9 })), pngPart('IEND', Buffer.alloc(0))
  ])
}

// GIF LZW with 6-bit color symbols. Emit a clear code before the table overflows.
function gifBlocks(pixels, dictionary) {
  const CLEAR = 64, END = 65
  let next = 66, bits = 7, acc = 0, nbits = 0
  const bytes = []
  function emit(code) {
    acc |= code << nbits
    nbits += bits
    while (nbits >= 8) {
      bytes.push(acc & 255)
      acc >>>= 8
      nbits -= 8
    }
    // The decoder installs each new dictionary entry one symbol later.
    if (next === (1 << bits) && bits < 12) bits++
  }
  function reset() {
    emit(CLEAR)
    dictionary.fill(0)
    next = 66
    bits = 7
  }
  reset()
  let prefix = pixels[0]
  for (let i = 1; i < pixels.length; i++) {
    const ch = pixels[i]
    const key = prefix * 64 + ch
    if (dictionary[key]) prefix = dictionary[key]
    else {
      emit(prefix)
      if (next < 4096) dictionary[key] = next++
      else reset()
      prefix = ch
    }
  }
  emit(prefix)
  emit(END)
  if (nbits > 0) bytes.push(acc & 255)
  const source = Buffer.from(bytes)
  const result = Buffer.alloc(2 + source.length + Math.ceil(source.length / 255))
  let at = 0
  result[at++] = 6
  for (let i = 0; i < source.length; i += 255) {
    result[at++] = Math.min(source.length - i, 255)
    at += source.copy(result, at, i, i + 255)
  }
  return result // Buffer.alloc supplied the trailing zero-length sub-block
}

// Use an unused index in the changed area for transparency. If every index
// is needed, store that rectangle opaque so a 65th color is never necessary.
function frameRect(width, height, frame, prev, scale) {
  let left = 0, top = 0, right = width - 1, bottom = height - 1, transparent = -1
  if (prev) {
    left = width
    top = height
    right = bottom = -1
    const used = new Uint8Array(64)
    for (let i = 0; i < frame.length; i++) {
      if (frame[i] === prev[i]) continue
      const x = i % width, y = Math.floor(i / width)
      used[frame[i]] = 1
      left = Math.min(left, x)
      right = Math.max(right, x)
      top = Math.min(top, y)
      bottom = Math.max(bottom, y)
    }
    if (right < 0) left = top = right = bottom = 0
    transparent = used.indexOf(0)
  }
  const w = (right - left + 1) * scale, h = (bottom - top + 1) * scale
  const pixels = new Uint8Array(w * h)
  let at = 0
  for (let y = top; y <= bottom; y++) {
    const start = at
    for (let x = left; x <= right; x++) {
      const i = y * width + x
      const color = transparent >= 0 && prev[i] === frame[i] ? transparent : frame[i]
      for (let j = 0; j < scale; j++) pixels[at++] = color
    }
    for (let j = 1; j < scale; j++, at += w) pixels.copyWithin(at, start, start + w)
  }
  return { left: left * scale, top: top * scale, w, h, transparent, pixels }
}

function encodeGIF(width, height, frames, palette, scale, fps) {
  const header = Buffer.alloc(13 + 64 * 3)
  header.write('GIF89a')
  header.writeUInt16LE(width * scale, 6)
  header.writeUInt16LE(height * scale, 8)
  header[10] = 0xf5
  header.set(colorTable(palette), 13)
  const chunks = [header, Buffer.from('21ff0b4e45545343415045322e300301000000', 'hex')]
  const dictionary = new Uint16Array(4096 * 64)
  for (let i = 0; i < frames.length; i++) {
    const { left, top, w, h, transparent, pixels } =
      frameRect(width, height, frames[i], frames[i - 1], scale)
    // Disposal method 1 keeps the previous image under transparent pixels.
    const desc = Buffer.from([0x21, 0xf9, 4, 4, 8, 0, 0, 0, 0x2c, 0, 0, 0, 0, 0, 0, 0, 0, 0])
    // Round timestamps, not intervals, to avoid accumulating timing drift.
    desc[4] = Math.round(100 * (i + 1) / fps) - Math.round(100 * i / fps)
    if (transparent >= 0) {
      desc[3] |= 1
      desc[6] = transparent
    }
    desc.writeUInt16LE(left, 9)
    desc.writeUInt16LE(top, 11)
    desc.writeUInt16LE(w, 13)
    desc.writeUInt16LE(h, 15)
    chunks.push(desc, gifBlocks(pixels, dictionary))
  }
  return Buffer.concat([...chunks, Buffer.from([0x3b])])
}

function encodeMP4(width, height, frames, palette, filename, factor, fps) {
  const table = colorTable(palette)
  const input = Buffer.alloc(width * height * frames.length * 3)
  let at = 0
  for (const frame of frames) {
    for (const color of frame) {
      input[at++] = table[color * 3]
      input[at++] = table[color * 3 + 1]
      input[at++] = table[color * 3 + 2]
    }
  }
  // Enlarge RGB before the color conversion to keep chroma on the pixel grid.
  const run = spawnSync('ffmpeg', [
    '-hide_banner', '-loglevel', 'error', '-n',
    '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', width + 'x' + height,
    '-framerate', String(fps), '-i', 'pipe:0', '-an',
    '-vf', 'scale=iw*'+factor+':ih*'+factor+':flags=neighbor,format=rgb24,scale=iw:ih:flags=neighbor+full_chroma_inp:out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-c:v', 'libx264', '-crf', '10', '-preset', 'medium', '-tune', 'animation',
    '-movflags', '+faststart', filename
  ], { input, windowsHide: true })
  if (run.error?.code === 'ENOENT') {
    throw new Error('Install FFmpeg with libx264 or omit --video-scale')
  }
  if (run.error) throw run.error
  if (run.status) throw new Error(run.stderr.toString())
}

module.exports = { colorTable, encodePNG, encodeGIF, encodeMP4 }
