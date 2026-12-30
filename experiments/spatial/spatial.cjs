'use strict';
// Pure spatial geometry / navigation. No model, DOM, storage or external I/O.
const BOUNDS=Object.freeze({minX:-24,maxX:24,minZ:-20,maxZ:20});
const LOCATIONS=Object.freeze([
 Object.freeze({id:'home',label:'Home',x:-13,z:-10,w:8,d:7,h:5,color:[0.72,0.58,0.39],entryX:-13,entryZ:-5.7}),
 Object.freeze({id:'library',label:'Library',x:13,z:-10,w:9,d:7,h:6,color:[0.48,0.66,0.75],entryX:13,entryZ:-5.7}),
 Object.freeze({id:'job',label:'Job center',x:-13,z:10,w:9,d:7,h:7,color:[0.66,0.68,0.58],entryX:-13,entryZ:5.7}),
 Object.freeze({id:'community',label:'Community hall',x:13,z:10,w:9,d:7,h:5.5,color:[0.75,0.48,0.37],entryX:13,entryZ:5.7})
]);
const ACTION_LOCATION=Object.freeze({rest:'home',study:'library',apply:'job',work:'job',commit:'community',fulfill:'community',meet:'community',community:'community'});
const RADIUS=0.42;
function finite(n){return typeof n==='number'&&Number.isFinite(n)}
function blocked(x,z){
 if(!finite(x)||!finite(z)||x<BOUNDS.minX+RADIUS||x>BOUNDS.maxX-RADIUS||z<BOUNDS.minZ+RADIUS||z>BOUNDS.maxZ-RADIUS)return true;
 return LOCATIONS.some(b=>Math.abs(x-b.x)<b.w/2+RADIUS&&Math.abs(z-b.z)<b.d/2+RADIUS);
}
function movePose(p,forward,side,dt){
 if(!p||!finite(p.x)||!finite(p.z)||!finite(p.yaw)||blocked(p.x,p.z)||![forward,side,dt].every(finite))throw Error('invalid_pose');
 const seconds=Math.max(0,Math.min(.05,dt)),len=Math.hypot(forward,side)||1;
 const speed=5.2,dx=(Math.sin(p.yaw)*forward+Math.cos(p.yaw)*side)/Math.max(1,len)*speed*seconds,dz=(-Math.cos(p.yaw)*forward+Math.sin(p.yaw)*side)/Math.max(1,len)*speed*seconds;
 let x=p.x,z=p.z;if(!blocked(x+dx,z))x+=dx;if(!blocked(x,z+dz))z+=dz;
 return {x,z,yaw:p.yaw};
}
function nearest(p){
 let result=null;for(const l of LOCATIONS){const distance=Math.hypot(p.x-l.entryX,p.z-l.entryZ);if(!result||distance<result.distance)result={id:l.id,label:l.label,distance}}
 return result;
}
function canReplay(p,action){const n=nearest(p);return Boolean(n&&n.id===ACTION_LOCATION[action]&&n.distance<=2.5)}
const spawn=()=>({x:0,z:0,yaw:0});
// Unit cube: 6 faces, triangle list positions + normals. Dimensions scaled per object.
function cubeMesh(){
 const out=[];const face=(n,a,b,c,d)=>{for(const v of [a,b,c,a,c,d])out.push(...v,...n)};
 face([0,0,1],[-.5,-.5,.5],[.5,-.5,.5],[.5,.5,.5],[-.5,.5,.5]);
 face([0,0,-1],[.5,-.5,-.5],[-.5,-.5,-.5],[-.5,.5,-.5],[.5,.5,-.5]);
 face([1,0,0],[.5,-.5,.5],[.5,-.5,-.5],[.5,.5,-.5],[.5,.5,.5]);
 face([-1,0,0],[-.5,-.5,-.5],[-.5,-.5,.5],[-.5,.5,.5],[-.5,.5,-.5]);
 face([0,1,0],[-.5,.5,.5],[.5,.5,.5],[.5,.5,-.5],[-.5,.5,-.5]);
 face([0,-1,0],[-.5,-.5,-.5],[.5,-.5,-.5],[.5,-.5,.5],[-.5,-.5,.5]);
 return new Float32Array(out);
}
function perspective(fov,aspect,near,far){
 const f=1/Math.tan(fov/2),nf=1/(near-far);return new Float32Array([f/aspect,0,0,0,0,f,0,0,0,0,(far+near)*nf,-1,0,0,2*far*near*nf,0]);
}
function view(p,height=1.75,pitch=0){
 const eye=[p.x,height,p.z],f=[Math.sin(p.yaw)*Math.cos(pitch),Math.sin(pitch),-Math.cos(p.yaw)*Math.cos(pitch)];
 const right=[Math.cos(p.yaw),0,Math.sin(p.yaw)],up=[-Math.sin(p.yaw)*Math.sin(pitch),Math.cos(pitch),Math.cos(p.yaw)*Math.sin(pitch)];
 const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
 return new Float32Array([right[0],up[0],-f[0],0,right[1],up[1],-f[1],0,right[2],up[2],-f[2],0,-dot(right,eye),-dot(up,eye),dot(f,eye),1]);
}
function scene(){
 const objects=[];const box=(x,y,z,w,h,d,color)=>objects.push({pos:[x,y,z],scale:[w,h,d],color});
 const grass=[.34,.47,.35],road=[.26,.31,.31],walk=[.65,.63,.55],roof=[.23,.29,.29],glass=[.23,.43,.50],trim=[.9,.82,.63];
 box(0,-.17,0,48,.3,40,grass);box(0,.01,0,8,.12,40,road);box(0,.02,0,48,.12,8,road);
 for(const x of [-5,5])box(x,.08,0,1.8,.13,40,walk);
 for(const z of [-5,5])box(0,.08,z,48,.13,1.8,walk);
 for(let z=-18;z<=18;z+=3)if(Math.abs(z)>5)box(0,.092,z,.1,.015,1.2,trim);
 for(let x=-22;x<=22;x+=3)if(Math.abs(x)>5)box(x,.1,0,1.2,.015,.1,trim);
 for(const b of LOCATIONS){
  box(b.x,b.h/2,b.z,b.w,b.h,b.d,b.color);box(b.x,b.h+.2,b.z,b.w+.6,.4,b.d+.6,roof);
  const sign=b.z<0?1:-1,front=b.z+sign*(b.d/2+.03);
  box(b.x,.9,front,1.35,1.8,.10,[.21,.24,.20]);
  box(b.x,2.25,front,2.6,.55,.14,trim);
  for(let i=-2;i<=2;i++){if(i!==0)box(b.x+i*1.45,2.15,front,1.05,1.05,.13,glass)}
  if(b.h>5)for(let i=-2;i<=2;i++)box(b.x+i*1.45,4.15,front,1.05,1.05,.13,glass);
  // Front path connects entrance to public street, unobstructed and flush with sidewalks.
  box(b.entryX,.095,(b.entryZ+Math.sign(b.z)*5)/2,2.2,.14,Math.abs(b.entryZ-Math.sign(b.z)*5)+1,walk);
  box(b.entryX,.13,b.entryZ,2.1,.06,2.1,[.90,.78,.39]);
 }
 // Decorative small trees outside navigation corridors; visual-only, no implied obstacles.
 for(const x of [-22,22])for(const z of [-15,-7,7,15]){box(x,1,z,.45,2,.45,[.42,.28,.13]);box(x,2.45,z,1.7,2,1.7,[.23,.42,.25])}
 return objects;
}
if(typeof module!=='undefined')module.exports={BOUNDS,LOCATIONS,ACTION_LOCATION,blocked,movePose,nearest,canReplay,spawn,cubeMesh,perspective,view,scene};
