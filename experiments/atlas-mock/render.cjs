'use strict';
const zlib=require('node:zlib');
const crypto=require('node:crypto');
const fs=require('node:fs');
const path=require('node:path');
const W=960,H=720,FX=650,FY=650,CX=W/2,CY=H/2;
const camera=Object.freeze({extrinsics:Object.freeze({position:Object.freeze([0,1.75,3]),quaternion:Object.freeze([0,0,0,1]),coordinateSystem:'rub'}),intrinsics:Object.freeze({fx:FX,fy:FY,cx:CX,cy:CY,width:W,height:H})});
const boxes=[
 {min:[-24,-.3,-24],max:[24,0,24],color:[115,135,100]},
 {min:[-4,0,-24],max:[4,.06,24],color:[77,87,89]},
 {min:[-5,.06,-24],max:[-4,.12,24],color:[180,175,155]},
 {min:[4,.06,-24],max:[5,.12,24],color:[180,175,155]},
 {min:[-12,.12,-15],max:[-6,5,-7],color:[181,143,94]},
 {min:[6,.12,-15],max:[13,6,-7],color:[122,163,182]},
 {min:[-13,5,-16],max:[-5,5.5,-6],color:[58,73,69]},
 {min:[5,6,-16],max:[14,6.5,-6],color:[58,73,69]},
 {min:[-10,.13,-7],max:[-8,2,-6.96],color:[63,65,55]},
 {min:[8,.13,-7],max:[10,2.2,-6.96],color:[63,65,55]},
 {min:[-10,2.5,-7],max:[-7,3.6,-6.94],color:[76,126,145]},
 {min:[7,3,-7],max:[11,4.2,-6.94],color:[76,126,145]},
 {min:[-4,.12,-23],max:[4,.14,-22.8],color:[200,183,120]}
];
function intersect(origin,dir,b){
 let near=-Infinity,far=Infinity,axis=0;
 for(let j=0;j<3;j++){
  if(Math.abs(dir[j])<1e-12){if(origin[j]<b.min[j]||origin[j]>b.max[j])return null;continue}
  const a=(b.min[j]-origin[j])/dir[j],c=(b.max[j]-origin[j])/dir[j],lo=Math.min(a,c),hi=Math.max(a,c);
  if(lo>near){near=lo;axis=j}far=Math.min(far,hi);if(near>far)return null
 }
 if(near<=0||!Number.isFinite(near))return null;
 // Ray direction z=-1, so ray parameter is planar optical-axis depth.
 return {depth:near,axis};
}
function crc32(data){let crc=0xffffffff;for(const b of data){crc^=b;for(let j=0;j<8;j++)crc=(crc>>>1)^((crc&1)?0xedb88320:0)}return (crc^0xffffffff)>>>0}
function chunk(type,data){const t=Buffer.from(type),len=Buffer.alloc(4),crc=Buffer.alloc(4);len.writeUInt32BE(data.length);crc.writeUInt32BE(crc32(Buffer.concat([t,data])));return Buffer.concat([len,t,data,crc])}
function png(buffer,width,height,bitDepth,colorType,bytesPerPixel){const stride=width*bytesPerPixel,scan=Buffer.alloc((stride+1)*height);for(let y=0;y<height;y++)buffer.copy(scan,y*(stride+1)+1,y*stride,(y+1)*stride);const header=Buffer.alloc(13);header.writeUInt32BE(width);header.writeUInt32BE(height,4);header[8]=bitDepth;header[9]=colorType;return Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',zlib.deflateSync(scan,{level:9})),chunk('IEND',Buffer.alloc(0))])}
function encodeDepth(z,zMin,zMax){if(!Number.isFinite(z)||z<=0)return 0;if(zMax===zMin)return 65535;return Math.max(1,Math.min(65535,Math.round(65535*(1-Math.log(z/zMin)/Math.log(zMax/zMin)))))}
function decodeDepth(p,zMin,zMax){return p===0?0:zMin*Math.pow(zMax/zMin,1-p/65535)}
function render(){
 const rgb=Buffer.alloc(W*H*3),depths=new Float32Array(W*H);let zMin=Infinity,zMax=0,valid=0;
 const origin=camera.extrinsics.position;
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const dir=[(x+.5-CX)/FX,-(y+.5-CY)/FY,-1];let hit=null,obj;
  for(const b of boxes){const t=intersect(origin,dir,b);if(t&&(!hit||t.depth<hit.depth)){hit=t;obj=b}}
  const idx=y*W+x;let color=[166,196,208];
  if(hit){depths[idx]=hit.depth;zMin=Math.min(zMin,depths[idx]);zMax=Math.max(zMax,depths[idx]);valid++;const shade=[.8,1,.9][hit.axis];color=obj.color.map(v=>Math.round(v*shade))}
  for(let c=0;c<3;c++)rgb[idx*3+c]=color[c];
 }
 const depth=Buffer.alloc(W*H*2);for(let i=0;i<depths.length;i++)depth.writeUInt16BE(encodeDepth(depths[i],zMin,zMax),i*2);
 const rgbPng=png(rgb,W,H,8,2,3),depthPng=png(depth,W,H,16,0,2);
 const sha=x=>crypto.createHash('sha256').update(x).digest('hex');
 return {rgbPng,depthPng,manifest:{schema:'synthetic-rgbd-v1',fictional:true,camera,zMin,zMax,validPixels:valid,noSurfacePixels:W*H-valid,rgbSha256:sha(rgbPng),depthSha256:sha(depthPng),rgbBytes:rgbPng.length,depthBytes:depthPng.length}};
}
if(require.main===module){const r=render(),p=path.join(__dirname,'assets');fs.mkdirSync(p,{recursive:true});fs.writeFileSync(path.join(p,'rgb.png'),r.rgbPng);fs.writeFileSync(path.join(p,'log-depth.png'),r.depthPng);fs.writeFileSync(path.join(p,'manifest.json'),JSON.stringify(r.manifest,null,2)+'\n')}
module.exports={render,encodeDepth,decodeDepth,intersect,camera};
