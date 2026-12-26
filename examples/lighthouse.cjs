'use strict'

// Last light at Gull Point. Everything, including the palette, lives here.
const width=240, height=135, fps=12, frames=60
const palette=[
  '141533','1c1a41','282251','393061','504077','77588c','a37199','d48da6', // 0 cliffs
  '202d66','323e83','494c99','6254a0','815ca5','a264a1','c86e99','e27c8a', // 8 sky
  'f89082','ffaa76','ffbf78','ffd486','ffe89c','fff7cd','ffffef','ffe6c2', // 16 sun
  '272658','303779','394992','4559a4','5268b0','7673ba','ac78b0','e08aae', // 24 sea
  '145283','1c77a0','4096b3','70c1cf','afe3dc','ecdae5','afa6d6','8a84bf', // 32 surf
  '532449','8b304e','c73b4e','ef5251','ff8562','ffb696','ebcfca','a992bd', // 40 paint
  '223144','244146','296059','54815e','8da160','ccb85c','fdd065','ff9760', // 48 scrub
  'ae7cb8','c68ab0','e098aa','eea398','f8b69c','ffca97','ffdb9b','ffe9b2'  // 56 beacon
].map(c=>'#'+c)

function render(i){
  const {floor,round,sin,cos,sqrt,abs,max,min,exp}=Math
  const tau=2*Math.PI, t=tau*((i%frames+frames)%frames)/frames
  const data=new Uint8Array(width*height)
  const clamp=(x,lo,hi)=>max(lo,min(x,hi))
  // The same seed for each pose makes random access deterministic.
  let seed=7441
  function rand(){seed=(Math.imul(1664525,seed)+1013904223)>>>0;return seed/4294967296}
  function dot(x,y,c){
    x=round(x);y=round(y)
    if(x>=0&&y>=0&&x<width&&y<height)data[y*width+x]=c
  }
  function rect(x,y,w,h,c){
    let l=max(0,round(x)),r=min(width,round(x+w))
    if(l<r)for(let j=max(0,round(y));j<min(height,round(y+h));j++)data.fill(c,width*j+l,width*j+r)
  }
  function line(a,b,x,y,c){
    const n=max(1,abs(x-a),abs(y-b))
    for(let j=0;j<=n;j++)dot(a+(x-a)*j/n,b+(y-b)*j/n,c)
  }
  function oval(x,y,w,h,c){
    for(let j=-h;j<=h;j++){
      let dx=round(w*sqrt(1-(j/h)**2))
      rect(x-dx,y+j,dx*2+1,1,c)
    }
  }
  function poly(c,...p){
    const ys=p.filter((_,k)=>k%2)
    for(let y=min(...ys);y<max(...ys);y++){
      let hit=[]
      for(let j=0,k=p.length-2;j<p.length;k=j,j+=2){
        if((p[j+1]>y)!==(p[k+1]>y))
          hit.push(p[j]+(p[k]-p[j])*(y-p[j+1])/(p[k+1]-p[j+1]))
      }
      hit.sort((a,b)=>a-b)
      for(let q=0;q<hit.length;q+=2)rect(hit[q],y,hit[q+1]-hit[q],1,c)
    }
  }
  const horizon=82, sun=67
  // Stipple only at the boundaries between flat bands of colour.
  for(let y=0;y<horizon;y++)for(let x=0;x<width;x++){
    let s=8.05+.101*y+3.4*exp(-(((x-sun)/60)**2+((y-74)/31)**2))
    let d=((x+y)%2-.5)*.22+((x&1)-.5)*.084
    dot(x,y,clamp(round(s+d),8,20))
  }
  for(let j=0;j<67;j++){
    const x=rand()*width,y=rand()*40,a=sin(t*2+j*8)
    dot(x,y,a>.72?37:a>0?38:29)
    if(j%9===0&&a>.69){
      line(round(x)-1,round(y),round(x)+1,round(y),38)
      line(round(x),round(y)-1,round(x),round(y)+1,38)
      dot(x,y,22)
    }
  }
  // Flat-bottomed clouds with sunlit wisps under the shaded tops.
  function cloud(x,y,w,h,k){
    x+=round(sin(t+k)*2)
    const colors=k===0?[10,12,14,16]:k===1?[12,13,15,17]:[14,15,17,19]
    for(let j=0;j<w;j++){
      let u=j/w
      let bottom=round(y+sin(j*.15)*.6)
      let high=round(h*(1-.2*cos(j*.18)+.1*sin(.38*j)+.11*rand())*sin(u*Math.PI)**.45*(.72+.31*cos(u*8+1)))
      for(let b=0;b<high;b++){
        let q=b/high
        dot(x+j,bottom-b,colors[b===0?3:q<.27?2:q<.66?1:0])
      }
    }
    for(let j=0;j<12;j++){
      let a=rand(),b=rand()
      rect(x+w*(a*1.3-.15),y+2+b*3,rand()*w*.19+1,1,colors[j%3+1])
    }
  }
  cloud(-25,29,90,16,0);cloud(146,25,47,4,0);cloud(182,38,98,22,0)
  cloud(-30,54,81,15,1);cloud(94,50,59,8,1);cloud(36,42,37,3,1)
  cloud(119,63,60,7,2);cloud(210,61,44,8,2)
  rect(21,63,30,1,18);rect(42,60,13,1,18)
  oval(sun,73,14,14,20);oval(sun,73,13,13,21)
  rect(72,68,30,1,19);rect(32,74,27,1,18)
  rect(41,78,36,1,19);rect(61,80,27,1,20)
  // The distant shore recedes towards the sun.
  poly(14,0,59,7,65,18,64,31,74,37,73,51,82,0,83)
  poly(12,0,66,10,69,18,74,25,74,33,79,44,82,0,82)
  poly(11,0,72,8,76,14,76,29,82,0,83)
  poly(14,86,82,102,77,110,78,126,69,135,72,149,65,156,83)
  poly(12,100,82,115,78,121,78,129,75,143,76,155,70,165,82)
  rect(0,82,240,53,26)
  for(let y=82;y<135;y++){
    let v=(y-82)/53
    rect(0,y,width,1,round(29-v*4))
    const drift=3*sin(.86*y+t)+2*sin(.33*y-2*t)
    const spread=28+v*29+sin(y*15)*4
    rect(sun+drift-spread,y,2*spread,1,round(30-3*v))
    rect(sun+drift-spread*.59,y,spread*1.18,1,v<.6?31:30)
    for(let j=0;j<26;j++){
      let x=rand()*236+5*sin(t*2+j+y*.46)
      let w=round((2+rand()*7)*(.6+v))
      let dist=abs(x-sun)/spread
      let color=dist<.55?30:dist<1.25?29:27
      rect(x,y,w,1,color+(j%3===0?1:-1)-round(v*3))
    }
    let offset=sin(t*2+2.37*y)+sin(t-y*.93)
    let r=round(11+v*7+offset*(4+v*6))
    if(r>0){
      rect(sun+drift-r,y,2*r,1,v<.55?16:15)
      if(offset>-.87)rect(sun+drift-r*.68,y,r*1.35,1,v<.32?19:17)
      if(offset>.02)rect(sun+drift-r*.32,y,.62*r,1,v<.42?21:19)
    }
  }
  for(let j=0;j<130;j++){
    let x=sun+rand()*82-41,y=83+rand()*51
    let a=sin(3*t+j*16)
    if(a>0)rect(x+sin(t+j)*2,y,1+round(a*4),1,a>.79?21:17)
  }
  // Wave crests gather below the headland.
  for(let j=0;j<8;j++){
    const x=115+round(3*cos(t+j))-j*5,y=102+4*j
    for(let k=0;k<30;k++){
      const a=sin(2*t+.36*k+j)
      const dy=round(1.5*sin(k*.2+t+j))
      if(a>.23||k<9)rect(x+k,y+dy,1,1,k<9?33:34)
      if(a>.45)rect(x+k,y+dy-1,1,1,a>.87?36:35)
    }
  }
  // Tidal shelves and angular rock faces.
  poly(2,91,127,114,110,121,110,128,98,139,81,158,76,197,74,240,68,240,135,83,135)
  poly(3,101,126,119,109,127,111,127,102,139,84,163,81,159,95,151,106,134,111,119,129)
  poly(5,112,115,125,106,139,84,151,82,138,96,136,103,127,114)
  poly(6,123,106,132,95,136,91,126,106)
  poly(4,148,116,155,97,163,89,168,86,178,87,170,98,166,100,158,115)
  poly(1,147,120,171,102,170,114,188,92,202,86,222,97,240,94,240,136,133,136)
  poly(3,185,105,196,89,215,82,206,96,200,98,196,103)
  poly(4,103,118,118,116,126,122,149,115,156,121,120,131,104,132)
  poly(2,89,132,108,122,125,124,140,116,145,126,182,121,206,136,87,136)
  poly(1,112,136,117,127,128,128,151,121,167,125,202,136)
  poly(3,0,132,18,127,35,135,0,135)
  // Break the rock planes into ledges and fractured slabs.
  poly(5,145,107,157,92,163,90,158,96,157,101,153,104)
  poly(4,116,113,124,111,131,101,141,96,135,103,134,109,119,115)
  poly(2,135,112,145,101,145,106,155,100,147,112)
  poly(4,153,114,167,100,162,110,155,115)
  poly(4,175,102,184,89,194,90,186,96,183,103)
  poly(3,178,116,190,103,187,114)
  poly(5,122,120,131,113,137,113,129,116,128,119)
  poly(4,102,123,114,117,111,121)
  for(let j=0;j<165;j++){
    let x=round(96+rand()*130),y=round(90+rand()*44)
    let ink=data[y*width+x],u=rand()
    if(ink===0||ink>5)continue
    if(data[y*width+x-2]===ink)line(x,y,x-round(u*3),y+round(u*2),ink<=2?ink+1:ink-1)
  }
  for(let j=0;j<80;j++){
    let x=round(86+rand()*45),y=round(108+rand()*26)
    let w=2+rand()*6,ink=rand()<.5?35:34
    if(data[y*width+x]>=24)rect(x+sin(t+j)*2,y,w,1,ink)
  }
  poly(50,132,90,141,78,172,74,215,76,240,69,240,87,224,93,198,86,174,90,157,84,145,89)
  poly(52,136,85,143,78,172,75,196,77,209,78,181,81,165,80,150,83)
  // Warm ridge along the grass, with a path to the cottage.
  poly(51,182,77,213,74,229,70,240,68,240,81,209,83)
  poly(53,191,78,208,78,226,82,220,83,199,80)
  poly(52,209,78,221,74,240,69,240,74,227,74)
  for(let j=0;j<40;j++){
    let x=round(206+rand()*33),y=round(77-(x-206)*.22+rand()*4)
    rect(x,y,1+rand()*3,1,j%3?50:52)
  }
  // Lighthouse and covered walkway.
  rect(198,54,3,8,1);rect(197,54,5,1,2);rect(198,55,1,4,45)
  rect(178,65,28,14,47)
  poly(41,174,66,181,58,200,58,209,67)
  line(177,63,181,58,44);rect(181,58,16,1,43)
  poly(46,174,66,182,59,189,66,189,78,174,78)
  rect(188,67,18,2,5)
  for(let x of [191,199]){
    rect(x,70,4,6,2);rect(x+1,71,2,3,19)
  }
  for(let y=34;y<=78;y++){
    let r=round(5+(y-34)*.145)
    let stripe=(y>=42&&y<50)||(y>=60&&y<69)
    let [a,b,c,d,e]=stripe?[45,43,42,41,40]:[21,23,46,47,5]
    rect(172-r,y,2*r+1,1,1)
    rect(172-r,y,2*r,1,e)
    rect(172-r,y,1.62*r,1,d)
    rect(172-r,y,1.23*r,1,c)
    rect(172-r,y,.81*r,1,b)
    rect(172-r,y,.28*r,1,a)
  }
  rect(160,77,24,3,3)
  rect(160,77,10,1,45)
  for(let y of [38,52,64,73]){
    rect(170,y,3,4,3);rect(170,y,2,3,0);dot(170,y+1,18)
  }
  rect(166,21,13,10,0)
  rect(168,23,9,7,17)
  rect(169,23,7,6,19)
  rect(170,23,5,5,21)
  rect(172,10,1,8,1)
  dot(172,9,44)
  poly(1,163,22,172,14,182,22)
  poly(42,164,21,172,15,177,21)
  line(166,20,172,15,44)
  rect(163,21,19,1,1)
  rect(162,31,21,3,1)
  rect(162,31,10,1,43)
  rect(164,34,17,1,3)
  for(let x=162;x<184;x+=4)rect(x,28,1,4,1)
  rect(162,28,21,1,1)
  // Keep the beam on a separate colour ramp so the sky stays legible.
  const beam=(1+cos(t))*.5
  for(let x=0;x<171;x++){
    let d=171-x
    let h=d*(.025+.105*beam)
    let centre=26+d*(-.083+.062*sin(t))
    for(let y=max(0,round(centre-h));y<=centre+h;y++){
      let strength=beam*(1-d/148)*(1-.45*abs(centre-y)/(h+1))
      let idx=y*width+x
      let c=data[idx]
      if(c<8||c>16||strength<=0)continue
      let weave=((x+y)%2-.5)*.29
      let light=12+strength*8+(c-11)*.6+weave
      data[idx]=strength<.23+weave*.55?c+round(strength*10):clamp(56+round(light-13),56,63)
    }
  }
  oval(172,26,round(2+beam*3),round(2+beam),20)
  oval(172,26,2,2,22)
  if(beam>.6){
    line(166,26,180,26,21);line(172,22,172,30,21)
  }
  // Railing and wildflowers on the headland.
  for(let x=136;x<=160;x+=6)line(x,78-round((x-136)*.12),x,83-round((x-136)*.12),1)
  line(136,78,160,75,1)
  line(136,77,160,74,19)
  for(let j=0;j<160;j++){
    let x=round(132+rand()*108),y=round(81+sin(.13*x)*2+rand()*6)
    if(x<149||x>158&&x<164||x>182)rect(x,y,rand()*5+1,1,rand()<.55?51:48)
  }
  for(let j=0;j<80;j++){
    let x=159+rand()*85, y=135-(x-150)*.4+rand()*14
    oval(x,y,round(3+rand()*9),round(3+rand()*6),j<40?49:0)
    if(j%3===0)rect(x,y-6,4,1,51)
  }
  // Sea pinks and wild oats growing above the foreground rocks.
  for(let j=0;j<96;j++){
    const x=round(143+rand()*99), y=round(136-(x-141)*.40+rand()*15)
    const h=round(4+rand()*11)
    const dx=round(rand()*5-4+1.4*sin(t+x*.13))
    const c=j%3?0:48
    line(x,y,x+dx,y-h,c)
    if(j%2){
      line(x,y-3,x-4,y-6,c)
      line(x-2,y-4,x-5,y-6,1)
    }
    if(j%3===1){
      line(x+dx,y-h,x+dx-1,y-h-3,j%2?51:49)
      dot(x+dx-1,y-h-3,j%4?53:54)
    }else if(j%4===0){
      rect(x+dx-1,y-h-1,4,2,41)
      rect(x+dx-1,y-h-2,2,2,43)
      dot(x+dx+1,y-h-1,55)
    }
  }
  for(let j=0;j<39;j++){
    let x=round(rand()*48),y=round(129+.25*x+rand()*9)
    let d=round(3*sin(x*3)+sin(t+x*.1))
    line(x,y,x+d,y-8,0)
    line(x,y-4,x-5,y-7,0)
    if(j%3===0)rect(x+d-1,y-9,3,2,50)
  }
  poly(0,0,129,13,124,27,129,40,136,0,136)
  // Coastal swallows.
  for(let j=0;j<5;j++){
    let u=j*.9+t
    let x=round(88+12*j+5*cos(u)),y=round(39+5*sin(4*j)+3*sin(u))
    let flap=round(1.8*sin(3*t+j))
    line(x-3,y-flap,x,y,1);line(x,y,x+3,y-flap-1,1);dot(x,y+1,1)
    dot(x+2,y-flap-1,1);dot(x-2,y-flap,1)
  }
  return data
}

module.exports={width,height,fps,frames,palette,render}
