'use strict'
// Integer drawing tools. A paint value can also be a callback (x, y, oldIndex) => newIndex.
const {floor,ceil,round,sqrt,abs,min,max,hypot}=Math
const {colorTable}=require('./codecs.cjs')
function surface(W,H,palette,S=1){
  if(![W,H].every(v=>Number.isInteger(v)&&v>0)||!(Number.isFinite(S)&&S>0))throw Error('Invalid surface size or path scale')
  colorTable(palette)
  const rgb=palette.map(c=>[1,3,5].map(i=>parseInt(c.slice(i,i+2),16)))
  const px=new Uint8Array(W*H)
  const clamp=(t,a=0,b=1)=>min(b,max(a,t))
  const ease=t=>clamp(t)*clamp(t)*(3-2*clamp(t))
  const mod=(x,p)=>(x%p+p)%p
  function rng(n){return ()=>{n=Math.imul(n,1664525)+1013904223|0;return (n>>>0)/4294967296}}
  function hash(x,y){let a=Math.imul(x,19349663)^Math.imul(y,73856093);a=Math.imul(a^(a>>>13),0x5bd1e995);return ((a^(a>>>15))>>>0)/4294967296}
  function noise(x,y){
    let i=floor(x),j=floor(y),u=ease(x-i),v=ease(y-j)
    return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v
  }
  const bayer=[0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5]
  function dither(x,y){return (bayer[(x&3)+((y&3)<<2)]-7.5)/16}
  function ramp(stops,t,x,y,d=.35){return stops[clamp(round(t+d*dither(x,y)),0,stops.length-1)]}
  function dot(x,y,c){
    x=round(x); y=round(y)
    if(x<0||y<0||x>=W||y>=H)return
    px[y*W+x]=typeof c==='function'?c(x,y,px[y*W+x]):c
  }
  function read(x,y){return px[clamp(round(y),0,H-1)*W+clamp(round(x),0,W-1)]}
  function span(y,a,b,c){
    if(y<0||y>=H)return
    a=max(0,a); b=min(W-1,b)
    if(a>b)return
    if(typeof c==='number')px.fill(c,y*W+a,y*W+b+1)
    else for(let i=a;i<=b;i++)dot(i,y,c)
  }
  function rect(x,y,w,h,c){for(let j=round(y);j<round(y+h);j++)span(j,round(x),round(x+w)-1,c)}
  function ellipse(x,y,rx,ry,c){
    for(let j=ceil(y-ry);j<=floor(y+ry);j++){
      let dx=rx*sqrt(max(0,1-((j-y)/ry)**2))
      span(j,ceil(x-dx),floor(x+dx),c)
    }
  }
  function line(x0,y0,x1,y1,c){
    let dx=round(x1)-round(x0),dy=round(y1)-round(y0),n=max(1,abs(dx),abs(dy))
    x0=round(x0);y0=round(y0)
    for(let k=0;k<=n;k++)dot(x0+dx*k/n,y0+dy*k/n,c)
  }
  function poly(pts,c){
    let top=H,bot=0
    for(let k=1;k<pts.length;k+=2){top=min(top,pts[k]);bot=max(bot,pts[k])}
    for(let y=max(0,ceil(top));y<=min(H-1,floor(bot));y++){
      let X=[]
      for(let i=0,j=pts.length-2;i<pts.length;j=i,i+=2){
        let a=pts[i+1],b=pts[j+1]
        if((a<=y&&y<b)||(b<=y&&y<a))X.push(pts[i]+(pts[j]-pts[i])*(y-a)/(b-a))
      }
      X.sort((a,b)=>a-b)
      for(let i=0;i<X.length;i+=2)span(y,ceil(X[i]),ceil(X[i+1])-1,c)
    }
  }
  function stroke(pts,c){
    for(let i=2;i<pts.length;i+=2)line(pts[i-2],pts[i-1],pts[i],pts[i+1],c)
  }
  // Paths use absolute straight segments, quadratic (Q) and cubic (C) splines.
  const outlines=new Map()
  function pathData(s){
    if(outlines.has(s))return outlines.get(s)
    let m=s.match(/-?[0-9.]+|[QC]/g), a=[]
    if(!m || /[^0-9. QC,\s-]/.test(s))throw Error("Expected absolute pairs and Q or C commands")
    for(let i=0;i<m.length;){
      let t=m[i++]
      if(t==='Q'||t==='C'){
        let x=a.at(-2),y=a.at(-1),u=+m[i++],v=+m[i++],b=+m[i++],d=+m[i++],e=t==='Q'?b:+m[i++],f=t==='Q'?d:+m[i++]
        if(t==='Q'){u=(x+2*u)/3;v=(y+2*v)/3;b=(e+2*b)/3;d=(f+2*d)/3}
        if(![x,y,u,v,b,d,e,f].every(Number.isFinite))throw Error("Invalid curve coordinates")
        let n=ceil((hypot(u-x,v-y)+hypot(u-b,v-d)+hypot(e-b,f-d))/(1.5*S))+1
        for(let j=1;j<=n;j++){let p=j/n,q=1-p
          a.push(x*q*q*q+3*u*q*q*p+3*b*p*p*q+e*p*p*p,y*q*q*q+3*v*q*q*p+3*d*p*p*q+f*p*p*p)
        }
      }else a.push(+t,+m[i++])
    }
    if(!a.every(Number.isFinite))throw Error("Invalid coordinates")
    if(outlines.size<3500)outlines.set(s,a)
    return a
  }
  let transform=null
  function project(s){
    const a=pathData(s), b=[]
    for(let i=0;i<a.length;i+=2){
      let [x,y]=transform?transform(a[i],a[i+1]):[a[i],a[i+1]]
      b.push(x/S-.5,y/S-.5)
    }
    return b
  }
  function P(c,s,edge){let pts=project(s);poly(pts,c);if(edge!=null)stroke([...pts,...pts.slice(0,2)],edge)}
  function L(c,...ss){for(let s of ss)stroke(project(s),c)}
  function patch(c,...ss){for(let s of ss)P(c,s)}
  const blends=new Map()
  function mix(a,b,t){
    if(t<=.005||a===b)return a
    if(t>=.995)return b
    // Interpolation and its cache key must agree for any frame order.
    t=round(t*64)/64
    if(t===0)return a
    if(t===1)return b
    let h=(a<<12)+(b<<6)+round(t*64)
    if(blends.has(h))return blends.get(h)
    let best=Infinity,id=0
    for(let i=0;i<palette.length;i++){
      let diff=0
      for(let j=0;j<3;j++)diff+=(j===1?1.5:1)*(rgb[i][j]-rgb[a][j]*(1-t)-rgb[b][j]*t)**2
      if(diff<best){best=diff;id=i}
    }
    blends.set(h,id)
    return id
  }
  const tint=(c,t)=>(x,y,a)=>mix(a,c,t)
  // The optional mapping applies to P, L and patch paths, in source units.
  function mapped(fn,paint){
    const prev=transform
    try { transform=fn;paint() } finally { transform=prev }
  }
  return {px,dot,read,span,rect,ellipse,line,poly,stroke,P,L,patch,mapped,mix,tint,ramp,dither,rng,hash,noise,clamp,ease,mod}
}
module.exports={surface}
