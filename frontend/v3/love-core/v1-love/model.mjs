const wrap=x=>(x%360+360)%360
const delta=(x,y)=>wrap(x-y+180)-180
const distance=(x,y)=>Math.abs(delta(x,y))
export function position(data,t,j){
 const i=Math.floor(t),u=t-i,b=data[i*12+j]
 // Sidereal time advances slightly more than 180° over two knots.
 const at=n=>j===10?90*n+delta(data[(i+n)*12+j],b+90*n):delta(data[(i+n)*12+j],b)
 const a=at(-1),c=at(1),d=at(2)
 return wrap(b+u*((c-a)+u*((2*a+4*c-d)+u*(d-a-3*c)))/2)
}
export function error(x,[l,h],angle){
 const mid=(l+h)/2,half=(h-l)/2
 const low=distance(x,mid)<=half?0:Math.min(distance(x,l),distance(x,h))
 const high=distance(x+180,mid)<=half?180:Math.max(distance(x,l),distance(x,h))
 return Math.max(Math.abs(low-angle),Math.abs(high-angle))
}
