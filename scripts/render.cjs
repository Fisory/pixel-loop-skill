#!/usr/bin/env node
'use strict'

// A scene is an executable CommonJS module. Run only trusted source files.
const fs = require('node:fs')
const path = require('node:path')
const { colorTable, encodePNG, encodeGIF, encodeMP4 } = require('./codecs.cjs')

const help = `Usage: node scripts/render.cjs SCENE.cjs [options]

  --out DIR        Output folder (default: out)
  --scale N        Integer GIF magnification (default: 3)
  --video-scale N  Also encode H.264 MP4 at this scale with FFmpeg
  --force          Replace matching outputs
  --help           Print this message

SCENE.cjs exports {width, height, frames, fps, palette, render}.
render(i) returns width*height palette indices as a Uint8Array.
The PNG is the first frame at native size. Only run trusted scenes.`

function integer(value, label) {
  if (!Number.isSafeInteger(value) || value < 1) throw new Error(label + ' must be a positive integer')
  return value
}

function options([file, ...args]) {
  if (!file || file.startsWith('-') || path.extname(file) !== '.cjs') {
    throw new Error('Supply a .cjs scene first. See --help.')
  }
  const opt = { file: path.resolve(file), out: 'out', scale: 3, video: 0, force: false }
  while (args.length) {
    const key = args.shift()
    if (key === '--force') {
      opt.force = true
      continue
    }
    if (!['--out', '--scale', '--video-scale'].includes(key)) throw new Error('Unknown option ' + key)
    const value = args.shift()
    if (!value || value.startsWith('--')) throw new Error('Missing value for ' + key)
    if (key === '--out') opt.out = value
    else opt[key === '--scale' ? 'scale' : 'video'] = integer(Number(value), key)
  }
  return opt
}

function collect(scene, scale, video) {
  const { width, height, fps, frames, render } = scene
  integer(width, 'width')
  integer(height, 'height')
  integer(frames, 'frames')
  if (integer(fps, 'fps') > 50) throw new Error('Use 1–50 fps for GIF delays of at least 20 ms')
  if (Math.max(width, height) * scale > 65535) throw new Error('GIF dimensions exceed 65535')
  if (video && ((width * video) % 2 || (height * video) % 2)) {
    throw new Error('MP4 width and height must both be even. Choose an even --video-scale.')
  }
  // Frames stay in memory until export. Bound accidental oversized allocations.
  if (width * height * frames > 64 * 1024 * 1024 ||
      width * height * Math.max(scale, video) ** 2 > 16 * 1024 * 1024) {
    throw new Error('Reduce the frame count, dimensions or magnification to fit the in-memory renderer')
  }
  const original = scene.palette
  colorTable(original)
  const palette = original.slice()
  if (typeof render !== 'function') throw new Error('The scene must export render(i)')
  const images = []
  for (let i = 0; i <= frames; i++) {
    const pixels = render.call(scene, i)
    // A single global palette is used for every frame, including the loop check.
    const current = scene.palette
    if (!Array.isArray(current) || current.length !== palette.length ||
        palette.some((hex, index) => current[index] !== hex)) {
      throw new Error(`Palette changed at frame ${i}. Keep the same palette and animate pixel indices.`)
    }
    if (!(pixels instanceof Uint8Array) || pixels.length !== width * height) {
      throw new Error(`Frame ${i} must return Uint8Array(${width * height})`)
    }
    const bad = pixels.findIndex(p => p >= palette.length)
    if (bad !== -1) throw new Error(`Palette index ${pixels[bad]} out of range at frame ${i}, pixel ${bad}`)
    // Snapshot even if render() reuses a Node Buffer or Uint8Array.
    const copy = Buffer.from(pixels)
    if (i < frames) images.push(copy)
    else if (!images[0].equals(copy)) throw new Error(`Loop mismatch: render(${i}) differs from render(0)`)
  }
  return { width, height, fps, palette, images }
}

function run(opt) {
  const stem = path.basename(opt.file, '.cjs')
  const out = path.resolve(opt.out)
  const names = (opt.video ? ['png', 'gif', 'mp4'] : ['png', 'gif']).map(ext => stem + '.' + ext)
  for (const name of names) {
    const dest = path.join(out, name)
    const stat = fs.lstatSync(dest, { throwIfNoEntry: false })
    if (stat && !stat.isFile()) throw new Error('Refusing to replace non-file ' + dest)
    if (stat && !opt.force) throw new Error(dest + ' exists. Choose another --out or add --force.')
  }

  const scene = require(opt.file)
  const { width, height, fps, palette, images } = collect(scene, opt.scale, opt.video)
  fs.mkdirSync(out, { recursive: true })
  // Stage the entire set first. A failed encoder leaves previous files intact.
  const stage = fs.mkdtempSync(path.join(out, '.pixel-loop-'))
  const files = names.map(name => path.join(stage, name))
  try {
    fs.writeFileSync(files[0], encodePNG(width, height, images[0], palette))
    fs.writeFileSync(files[1], encodeGIF(width, height, images, palette, opt.scale, fps))
    if (opt.video) encodeMP4(width, height, images, palette, files[2], opt.video, fps)
    for (let i = 0; i < files.length; i++) {
      const dest = path.join(out, names[i])
      if (opt.force) fs.renameSync(files[i], dest)
      else fs.copyFileSync(files[i], dest, fs.constants.COPYFILE_EXCL)
      console.log(dest)
    }
  } finally {
    for (const file of files) fs.rmSync(file, { force: true })
    fs.rmdirSync(stage)
  }
  console.log(`${width}×${height} · ${images.length} frames · ${fps} fps · ${palette.length} colors`)
}

if (require.main === module) {
  const args = process.argv.slice(2)
  if (args.includes('--help') || args.includes('-h')) console.log(help)
  else {
    try {
      run(options(args))
    } catch (error) {
      console.error('render: ' + error.message)
      process.exitCode = 1
    }
  }
}
