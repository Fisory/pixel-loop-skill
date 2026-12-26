#!/usr/bin/env node
'use strict'
const {resolve} = require('node:path')
const {writeFileSync} = require('node:fs')
const assert = require('node:assert/strict')
const {encodePNG, colorTable} = require('./codecs.cjs')

function review(source, target){
  const scene=require(resolve(source))
  const {width:w,height:h,frames:n,palette}=scene
  colorTable(palette)
  assert([w,h,n].every(v=>Number.isSafeInteger(v)&&v>0),'Invalid dimensions or frame count')
  assert(w*h*n<=64*1024*1024 && w*h*8<=16*1024*1024,'Review at a smaller resolution')
  const reference=palette.slice()
  function get(i){
    const pixels=scene.render(i)
    assert(pixels instanceof Uint8Array && pixels.length===w*h,'Invalid frame '+i)
    assert(!pixels.some(k=>k>=reference.length),'Invalid ink at frame '+i)
    assert.deepEqual(scene.palette,reference,'Palette changed at frame '+i)
    return Buffer.from(pixels)
  }
  const frames=Array.from({length:n},(_,i)=>get(i))
  assert(get(n).equals(frames[0]),'The period does not return to the initial frame')
  const changes=[]
  for(let i=n-1;i>=0;i--){
    assert(get(i).equals(frames[i]),'Playback-order dependent pixels at frame '+i)
    const prev=frames[(i+n-1)%n]
    changes[i]=frames[i].reduce((sum,c,j)=>sum+(c!==prev[j]),0)
  }
  const sorted=[...changes].sort((a,b)=>a-b)
  const median=sorted[Math.floor(n/2)]
  console.log('Changed pixels per step', {min:sorted[0],median,max:sorted.at(-1),wrap:changes[0]})
  if(sorted.at(-1)===0) console.warn('No pixels moved')
  if(changes[0]>3*median) console.warn('Inspect the wrap for a possible jump')
  if(changes[0]===0 && median) console.warn('Repeated first/last image. Check for an unintended pause')
  // Read left to right. The step from the bottom row back to the top is the seam.
  const sample=[0,1,Math.floor(n/6),Math.floor(n/3),Math.floor(n/2),Math.floor(n*2/3),n-2,n-1].map(i=>(i+n)%n)
  const sheet=new Uint8Array(w*h*8)
  sample.forEach((i,j)=>{
    const start=(j%4)*w+Math.floor(j/4)*w*h*4
    for(let y=0;y<h;y++)sheet.set(frames[i].subarray(y*w,(y+1)*w),start+y*w*4)
  })
  writeFileSync(target,encodePNG(w*4,h*2,sheet,reference),{flag:'wx'})
  console.log('Frame indices',sample.join(', '),'in',target)
}
try{
  if(!process.argv[2]||!process.argv[3])throw Error('Usage: node scripts/review.cjs SCENE.cjs NEW_SHEET.png')
  review(process.argv[2],process.argv[3])
}catch(e){console.error(e.message);process.exitCode=1}
