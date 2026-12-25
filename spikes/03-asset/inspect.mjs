// Uso: node inspect.mjs <arquivo.gltf>  -> hierarquia, triângulos, bbox em metros
import fs from 'node:fs';
const g=JSON.parse(fs.readFileSync(process.argv[2]));
const I=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1];
const mul=(a,b)=>{const o=Array(16).fill(0);for(let c=0;c<4;c++)for(let r=0;r<4;r++)for(let k=0;k<4;k++)o[c*4+r]+=a[k*4+r]*b[c*4+k];return o};
const loc=n=>{if(n.matrix)return n.matrix;const[t,q,s]=[n.translation||[0,0,0],n.rotation||[0,0,0,1],n.scale||[1,1,1]];const[x,y,z,w]=q;
return[(1-2*(y*y+z*z))*s[0],2*(x*y+z*w)*s[0],2*(x*z-y*w)*s[0],0,2*(x*y-z*w)*s[1],(1-2*(x*x+z*z))*s[1],2*(y*z+x*w)*s[1],0,2*(x*z+y*w)*s[2],2*(y*z-x*w)*s[2],(1-2*(x*x+y*y))*s[2],0,...t,1]};
let tot=0,G=[[1e9,1e9,1e9],[-1e9,-1e9,-1e9]];
const walk=(i,p,d)=>{const n=g.nodes[i],m=mul(p,loc(n));let tri=0,b=[[1e9,1e9,1e9],[-1e9,-1e9,-1e9]],mats=[];
 if(n.mesh!=null)for(const pr of g.meshes[n.mesh].primitives){tri+=(pr.indices!=null?g.accessors[pr.indices].count:g.accessors[pr.attributes.POSITION].count)/3;mats.push(g.materials[pr.material]?.name);
  const a=g.accessors[pr.attributes.POSITION];for(let k=0;k<8;k++){const v=[0,1,2].map(j=>(k>>j&1?a.max:a.min)[j]);for(let r=0;r<3;r++){const w=m[r]*v[0]+m[4+r]*v[1]+m[8+r]*v[2]+m[12+r];b[0][r]=Math.min(b[0][r],w);b[1][r]=Math.max(b[1][r],w);G[0][r]=Math.min(G[0][r],w);G[1][r]=Math.max(G[1][r],w)}}}
 tot+=tri;const f=v=>v.map(x=>x.toFixed(2)).join(',');
 console.log(' '.repeat(d*2)+(n.name||i),'| pos',f(m.slice(12,15)),'| tri',tri,tri?`| bbox ${f(b[0])} .. ${f(b[1])}`:'','|',[...new Set(mats)].join(';'));
 (n.children||[]).forEach(c=>walk(c,m,d+1))};
g.scenes[g.scene||0].nodes.forEach(i=>walk(i,I,0));
console.log('TOTAL tri',tot,'nodes',g.nodes.length,'meshes',g.meshes.length,'materials',g.materials.length,'animations',(g.animations||[]).length);
console.log('BBOX',G.map(v=>v.map(x=>+x.toFixed(3))),'dims',G[1].map((x,i)=>+(x-G[0][i]).toFixed(3)));
