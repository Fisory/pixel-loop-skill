# Drawing on an indexed grid

The renderer expects a trusted CommonJS scene module with positive integer width, height and frames, an integer fps from 1 to 50, a fixed palette of 1–64 hex strings, and a synchronous render(i) returning a Uint8Array of width × height colour indices in row-major order. The renderer snapshots that array, so a scene can reuse its buffer.

## Small working example

Save as a .cjs file next to pixels.cjs and codecs.cjs. The helper has no package dependencies.

```js
const {surface}=require('./pixels.cjs')
const width=96, height=54, fps=12, frames=60
const palette=['#151d39','#394370','#779ecb','#ffbb90','#fff3c7']
const p=surface(width,height,palette)
function render(i){
  const t=p.mod(i,frames)/frames*2*Math.PI
  p.px.fill(1)
  p.ellipse(62,25,9,9,3)
  p.P(0,'0 24 20 17 42 31 55 33 81 24 96 25 96 54 0 54')
  p.rect(0,34,width,20,1)
  for(let j=0;j<10;j++){
    const x=62+Math.sin(2*t-j*.8)*3
    p.rect(x-7+j/2,35+j*2,14-j,1,j%3?3:4)
    p.rect(14+18*p.hash(j,1)+2*Math.sin(t+j),34+j*2,6,1,2)
  }
  return p.px
}
module.exports={width,height,fps,frames,palette,render}
```

## Coordinate systems

- Native pixel methods take a colour index last. Use dot(x,y,c), line(x0,y0,x1,y1,c), span(y,left,right,c) with inclusive integer endpoints, rect(x,y,w,h,c), ellipse(cx,cy,rx,ry,c), poly(flatXY,c) and stroke(flatXY,c). A paint callback (x,y,oldIndex) can return the new ink at each pixel.
- For measured outlines, pass the number of source units per output pixel as the fourth argument to surface. P(ink,path,optionalEdge) fills a closed path. L(ink,...paths) draws one-pixel outlines. Paths use absolute x y pairs plus Q cx cy x y or C ax ay bx by x y. Paths are measured from the corner, so a pixel centre is at (x+0.5, y+0.5) times the scale. mapped((x,y)=>[u,v],paint) temporarily changes path coordinates inside the paint callback.
- mix(a,b,t) finds a nearby palette entry for a blend. tint(ink,t) returns a paint callback. Dither a ramp using ramp(indices,position,x,y,strength), where position runs from zero to the final stop index. For repeatable textures use hash(x,y), noise(x,y) or a fresh rng(seed) for each pass.

## Render budgets

Keep all unscaled frames together at or below 64 Mi pixels and any enlarged frame at or below 16 Mi pixels. GIF timings round cumulative timestamps to hundredths of a second. MP4 uses H.264 with chroma subsampling. Preserve the PNG and GIF when exact colours matter.
