// Monotone cubic Hermite spline (Fritsch-Carlson) for smooth waves without overshoot.

function tangentsFor(pts){
  const n=pts.length
  const dx=[],dy=[],m=[]
  for(let i=0;i<n-1;i++){
    const step=pts[i+1][0]-pts[i][0]
    dx.push(step)
    dy.push(pts[i+1][1]-pts[i][1])
    m.push(step===0?0:dy[i]/step)
  }
  const t=new Array(n).fill(0)
  if(n<2)return {dx,t}
  t[0]=m[0]
  t[n-1]=m[n-2]
  for(let i=1;i<n-1;i++){
    if(m[i-1]*m[i]<=0){
      t[i]=0
    }else{
      const w1=2*dx[i]+dx[i-1],w2=dx[i]+2*dx[i-1]
      t[i]=(w1+w2)/(w1/m[i-1]+w2/m[i])
    }
  }
  return {dx,t}
}

export function smoothPath(pts){
  const n=pts.length
  if(n===0)return ""
  if(n===1)return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  if(n===2)return `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)} L ${pts[1][0].toFixed(1)} ${pts[1][1].toFixed(1)}`
  const {dx,t}=tangentsFor(pts)
  let d=`M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for(let i=0;i<n-1;i++){
    const h=dx[i]/3
    const c1x=pts[i][0]+h,c1y=pts[i][1]+t[i]*h
    const c2x=pts[i+1][0]-h,c2y=pts[i+1][1]-t[i+1]*h
    d+=` C ${c1x.toFixed(1)} ${c1y.toFixed(1)}, ${c2x.toFixed(1)} ${c2y.toFixed(1)}, ${pts[i+1][0].toFixed(1)} ${pts[i+1][1].toFixed(1)}`
  }
  return d
}

// Evaluate exact Y on the same monotone cubic Hermite spline at targetX.
export function evalSmoothY(pts,targetX){
  const n=pts.length
  if(n===0)return 0
  if(n===1||targetX<=pts[0][0])return pts[0][1]
  if(targetX>=pts[n-1][0])return pts[n-1][1]
  let i=0
  while(i<n-2&&pts[i+1][0]<targetX)i++
  const x0=pts[i][0],x1=pts[i+1][0]
  const y0=pts[i][1],y1=pts[i+1][1]
  const h=x1-x0
  if(h===0)return y0
  if(n===2)return y0+(y1-y0)*(targetX-x0)/h
  const {t}=tangentsFor(pts)
  const u=(targetX-x0)/h
  const u2=u*u,u3=u2*u
  const h00=2*u3-3*u2+1
  const h10=u3-2*u2+u
  const h01=-2*u3+3*u2
  const h11=u3-u2
  return h00*y0+h10*h*t[i]+h01*y1+h11*h*t[i+1]
}
