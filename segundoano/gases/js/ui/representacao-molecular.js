/* SIGAS — renderizador molecular experimental 2.5D.
   Geometrias esquemáticas projetadas; não mudam raio de colisão, massas ou energia.
   Paleta de elementos alinhada ao SIFI. Sprites Canvas cacheados por espécie/estilo. */
'use strict';
(() => {
 const palette={H:'#dbeafe',C:'#6b7280',N:'#6366f1',O:'#ef4444',F:'#22c55e',S:'#eab308',Cl:'#16a34a',He:'#7dd3fc',Ne:'#7dd3fc',Ar:'#7dd3fc',Kr:'#7dd3fc',Xe:'#7dd3fc'};
 const mono=e=>[[e,0,0,0,1]];
 const di=(a,b)=>[[a,-.58,0,0,a==='H'?.52:.79],[b,.58,0,0,b==='H'?.52:.79]];
 const linear=(a,b,c)=>[[a,-1.1,0,0,.69],[b,0,0,0,.74],[c,1.1,0,0,.69]];
 const bent=(a,b,c,ang)=>{const q=ang*Math.PI/360;return [[a,-Math.sin(q),Math.cos(q),0,a==='H'?.48:.67],[b,0,0,0,.78],[c,Math.sin(q),Math.cos(q),0,c==='H'?.48:.67]]};
 const geometry={
  h2:di('H','H'),he:mono('He'),ch4:[['H',-.77,-.63,-.45,.46],['H',.79,-.4,-.5,.46],['C',0,0,0,.78],['H',-.73,.53,.3,.48],['H',.60,.74,.65,.48]],
  nh3:[['H',-.75,-.48,-.45,.46],['N',0,0,0,.8],['H',-.63,.63,.2,.48],['H',.78,.62,.55,.48]],
  ne:mono('Ne'),n2:di('N','N'),co:di('C','O'),o2:di('O','O'),h2s:bent('H','S','H',92),hcl:di('H','Cl'),ar:mono('Ar'),co2:linear('O','C','O'),n2o:linear('N','N','O'),o3:bent('O','O','O',117),so2:bent('O','S','O',119),cl2:di('Cl','Cl'),kr:mono('Kr'),xe:mono('Xe'),
  sf6:[['F',-.50,-.32,-.8,.47],['F',0,-1.10,0,.53],['F',-1.10,0,0,.53],['S',0,0,0,.85],['F',1.10,0,0,.53],['F',0,1.10,0,.53],['F',.50,.32,.8,.49]]
 };
 const cache=new Map(),SIZE=96;
 const shade=(hex,k)=>{let s=hex.slice(1),v=[0,2,4].map(i=>parseInt(s.slice(i,i+2),16));return 'rgb('+v.map(x=>Math.round(k>=0?x+(255-x)*k:x*(1+k))).join(',')+')'};
 function style(){return document.body.classList.contains('high-contrast')?'contrast':(document.getElementById('gas-visual-style')?.value||'molecular')}
 function sprite(id,kind){
  const key=id+':'+kind;if(cache.has(key))return cache.get(key);
  const atoms=geometry[id];if(!atoms)return null;
  const c=document.createElement('canvas');c.width=c.height=SIZE;const ctx=c.getContext('2d');
  const extent=Math.max(...atoms.map(a=>Math.hypot(a[1],a[2])+a[4]));const k=41/extent;
  ctx.translate(SIZE/2,SIZE/2);ctx.scale(k,k);
  const gas=window.SIM_DATA.GASES.find(g=>g.id===id);
  // Linhas de conexão esquemáticas, não indicam ordem da ligação.
  if(atoms.length>1){ctx.strokeStyle=kind==='contrast'?'#ffffff':'#94a3b8';ctx.lineWidth=.16;ctx.lineCap='round';
   const center=atoms.length===2?atoms[0]:atoms.reduce((a,b)=>Math.hypot(a[1],a[2])<Math.hypot(b[1],b[2])?a:b);
   for(const a of atoms){if(a===center)continue;ctx.beginPath();ctx.moveTo(center[1],center[2]);ctx.lineTo(a[1],a[2]);ctx.stroke()}}
  for(const [e,x,y,z,r] of [...atoms].sort((a,b)=>a[3]-b[3])){
   const col=palette[e];ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
   if(kind==='molecular'){const grad=ctx.createRadialGradient(x-r*.32,y-r*.36,r*.03,x,y,r);grad.addColorStop(0,shade(col,.76));grad.addColorStop(.42,col);grad.addColorStop(1,shade(col,-.58));ctx.fillStyle=grad}
   else ctx.fillStyle=kind==='contrast'?'#111827':col;
   ctx.fill();ctx.strokeStyle=kind==='contrast'?'#ffffff':shade(col,-.3);ctx.lineWidth=kind==='contrast'?.10:.035;ctx.stroke();
   if(kind==='contrast'){ctx.fillStyle='#fff';ctx.font='bold '+r*.95+'px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(e,x,y)}
  }
  // Código de espécie também nos gases monoatômicos no modo detalhado.
  if(atoms.length===1){ctx.fillStyle=kind==='contrast'?'#fff':'#10263b';ctx.font='bold .62px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(gas?.f||atoms[0][0],0,0)}
  cache.set(key,c);return c;
 }
 function draw(ctx,p,id,r,time,index,color,opts={}){
  const kind=style(),gas=window.SIM_DATA.GASES.find(g=>g.id===id),fill=color||gas?.cor||'#94a3b8';
  if(kind==='circle'||!geometry[id]){ctx.fillStyle=fill;ctx.beginPath();ctx.arc(p.x,p.y,r,0,2*Math.PI);ctx.fill();return}
  // Ângulo ilustrativo independente da velocidade translacional e da física.
  const phase=index*2.399963,angle=phase+(SIGAS.isReduced()?0:time*(.7+(index%7)*.13));
  const vr=Math.max(5.5,Math.min(15,r*1.6*(opts.visualScale||1)));
  ctx.save();ctx.translate(p.x,p.y);
  if(opts.velocity){ctx.strokeStyle=fill;ctx.lineWidth=1.4;ctx.beginPath();ctx.arc(0,0,vr+1,0,Math.PI*2);ctx.stroke()}
  ctx.rotate(angle);const img=sprite(id,kind);ctx.drawImage(img,-vr,-vr,2*vr,2*vr);ctx.restore();
 }
 function clip(ctx,b){ctx.beginPath();ctx.rect(b.x,b.y,Math.max(0,b.w),Math.max(0,b.h));ctx.clip()}
 function adaptiveScale(b,n){return Math.max(1,Math.min(1.75,Math.sqrt(Math.max(1,b.w*b.h)/Math.max(1,n))/26))}
 SIGAS.GasVisual={draw,clip,geometry,style,adaptiveScale};
})();
