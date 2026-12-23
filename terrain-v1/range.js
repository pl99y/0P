// One local lattice, with empty slots for cells the viewer has not requested.
const N=192;
export const tileAt=id=>Math.floor(id%N/64)+3*Math.floor(id/N/64);
const loaded=new Map();
export function loadTile(tile,coast=false){
 if(coast)tile=-1;
 if(!loaded.has(tile)){
   const path=tile===-1?'shore.bin':tile===4?'peak.bin':'peak-'+tile+'.bin';
   const request=fetch(new URL(path,import.meta.url)).then(async response=>{
     if(!response.ok)throw Error('HTTP '+response.status);
     const data=new DataView(await response.arrayBuffer());
     if(data.byteLength!==8192)throw Error('Invalid height tile');
     return Array.from({length:4096},(_,i)=>data.getInt16(i*2,true));
   }).catch(error=>{loaded.delete(tile);throw error});
   loaded.set(tile,request);
 }
 return loaded.get(tile);
}

// Decimate and interpolate on a single aligned lattice, including across tile edges.
export function mosaic(tiles,resolution){
 const stride=64/resolution, coarse=new Float64Array(N*N).fill(NaN), fine=new Array(N*N);
 for(const [tile,values] of tiles){
   const base=64*(tile%3)+64*N*Math.floor(tile/3);
   for(let i=0;i<4096;i++){
     const x=i%64,y=i>>6;
     const j=base+Math.floor(y/stride)*N*stride+Math.floor(x/stride)*stride;
     coarse[j]=(coarse[j]||0)+values[i]/(stride*stride);
   }
 }
 const value=(x,y)=>x<0||x>=N||y<0||y>=N?NaN:coarse[y*N+x];
 let floor=Infinity;
 for(const tile of tiles.keys()){
   const base=64*(tile%3)+64*N*Math.floor(tile/3);
   for(let i=0;i<4096;i++){
     const id=base+(i%64)+(i>>6)*N,x=id%N,y=Math.floor(id/N);
     const u=(x+.5)/stride-.5,v=(y+.5)/stride-.5;
     const a=Math.floor(u),b=Math.floor(v);
     let sum=0,weight=0;
     for(let dx=0;dx<2;dx++)for(let dy=0;dy<2;dy++){
       const m=value((a+dx)*stride,(b+dy)*stride);
       if(!Number.isFinite(m))continue;
       const t=(1-Math.abs(u-a-dx))*(1-Math.abs(v-b-dy));
       sum+=t*m;weight+=t;
     }
     fine[id]=Math.round(sum/weight);
     floor=Math.min(floor,fine[id]);
   }
 }
 return fine.map(base=>({base,meters:base}));
}
