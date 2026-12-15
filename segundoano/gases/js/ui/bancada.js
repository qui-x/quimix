/* SIGAS — bancada central responsiva, versão experimental.
   A camada de desenho consome os estados atuais. Não cria novas leis físicas
   nem altera os algoritmos dos motores. Os recipientes continuam definindo
   a caixa espacial usada por KinEngine/MixEngine. */
'use strict';
(() => {
 const S=SIGAS, C=(v,f)=>S.cssVar(v,f), fmt=(v,n=1)=>S.fmt(v,n);
 const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
 const box=(x,y,w,h)=>({x,y,w:Math.max(1,w),h:Math.max(1,h)});
 const fg=()=>C('--text-primary','#17263b'),muted=()=>C('--text-secondary','#64748b'),border=()=>C('--border','#94a3b8'),glass=()=>C('--glass','#64748b'),panel=()=>C('--bg-hover','#e2e8f0'),accent=()=>C('--accent-main','#6366f1');
 function label(ctx,t,x,y,o={}){S.kLabel(ctx,String(t),x,y,{size:12,color:fg(),...o})}
 function rect(ctx,b,fill,stroke,r=8){ctx.save();S.kRound(ctx,b.x,b.y,b.w,b.h,Math.min(r,b.w/2,b.h/2));if(fill){ctx.fillStyle=fill;ctx.fill()}if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1.4;ctx.stroke()}ctx.restore()}
 function line(ctx,x,y,X,Y,col=border(),w=1.5){ctx.save();ctx.strokeStyle=col;ctx.lineWidth=w;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(X,Y);ctx.stroke();ctx.restore()}
 function section(ctx,b,title,sub){rect(ctx,b,null,border(),12);label(ctx,title,b.x+12,b.y+19,{align:'left',bold:true,size:13,maxW:b.w-24});if(sub)label(ctx,sub,b.x+12,b.y+35,{align:'left',color:muted(),size:10,maxW:b.w-24})}
 function inside(b){return box(b.x+12,b.y+48,b.w-24,b.h-60)}
 function layout(W,H,wideRatio=.62){
  const pad=clamp(W*.035,10,30), top=40, bottom=48, gap=12, w=W-2*pad,h=Math.max(1,H-top-bottom), narrow=W<620;
  if(narrow){const a=Math.max(1,(h-gap)*.52);return {narrow,a:box(pad,top,w,a),b:box(pad,top+a+gap,w,h-a-gap)}}
  const a=(w-gap)*wideRatio;return {narrow,a:box(pad,top,a,h),b:box(pad+a+gap,top,w-a-gap,h)}
 }
 function header(ctx,W,title,subtitle){label(ctx,title,W/2,12,{size:15,bold:true,maxW:W-24});label(ctx,subtitle,W/2,29,{size:10,color:muted(),maxW:W-24})}
 function footer(ctx,W,H,t){label(ctx,t,W/2,H-26,{size:10,color:muted(),maxW:W-24})}
 function metric(ctx,b,name,val){rect(ctx,b,panel(),border(),7);label(ctx,name,b.x+8,b.y+b.h*.28,{align:'left',size:10,color:muted(),maxW:b.w-16});label(ctx,val,b.x+8,b.y+b.h*.69,{align:'left',size:clamp(b.w*.12,12,21),bold:true,maxW:b.w-16})}
 function metrics(ctx,b,items,cols=2){const g=7,rows=Math.ceil(items.length/cols),w=(b.w-g*(cols-1))/cols,h=(b.h-g*(rows-1))/rows;items.forEach(([k,v],i)=>metric(ctx,box(b.x+(i%cols)*(w+g),b.y+Math.floor(i/cols)*(h+g),w,h),k,v))}
 function tank(ctx,b,T){rect(ctx,b,S.toRgba(S.hex6(C('--accent-cyan','#38bdf8')),.055),glass(),10);line(ctx,b.x+5,b.y+11,b.x+5,b.y+b.h-11,C('--glass','#64748b'),1);line(ctx,b.x+b.w-5,b.y+11,b.x+b.w-5,b.y+b.h-11,C('--glass','#64748b'),1);line(ctx,b.x-5,b.y+b.h+4,b.x+b.w+5,b.y+b.h+4,glass(),3);return box(b.x+7,b.y+7,b.w-14,b.h-14)}
 function particleField(ctx,eng,b,gas,r,time,velocity=false){ctx.save();S.GasVisual.clip(ctx,b);eng.parts.forEach((p,i)=>{const col=velocity?S.speedColor(clamp(Math.hypot(p.vx,p.vy)/(Math.max(1,eng.sigmaT)*3.4),0,1)):gas.cor;S.GasVisual.draw(ctx,p,gas.id,r,time,i,col,{velocity,visualScale:S.GasVisual.adaptiveScale(b,eng.parts.length)})});ctx.restore()}
 function scalePressure(v){const n=Math.max(1,Number.isFinite(v)?v:1)*1.12,p=Math.pow(10,Math.floor(Math.log10(n)));return ([1,2,2.5,5,10].find(k=>k*p>=n)||10)*p}
 function pressure(ctx,m,b,P,ideal,cor){const r=Math.max(12,Math.min(b.w*.30,b.h*.30,94)),cx=b.x+b.w/2,cy=b.y+b.h*.46,scale=scalePressure(Math.max(P,ideal??P));line(ctx,cx,cy+r,cx,b.y+b.h-8,glass(),3);ctx.save();ctx.beginPath();ctx.arc(cx,cy,r+5,0,Math.PI*2);ctx.fillStyle=panel();ctx.fill();ctx.strokeStyle=glass();ctx.lineWidth=2;ctx.stroke();ctx.restore();if(ideal===null)m._gauge(ctx,cx,cy,r,P,scale,cor);else m._gauge2(ctx,cx,cy,r,P,ideal,scale,cor);label(ctx,fmt(P,2)+' atm',cx,cy+r+19,{size:13,bold:true,maxW:b.w-8})}
 function transform(m,ctx,W,H,app){
  const c=m._trCalc(),T=m.tr,L=layout(W,H,.61),a=inside(L.a),b=inside(L.b);
  header(ctx,W,'Transformações gasosas',m.D.TRANSFORMACOES[T.tipo]?.nome||T.tipo);
  section(ctx,L.a,'Cilindro e pistão','N₂ · gás ideal de referência');section(ctx,L.b,'Instrumentos','Pressão calculada e condições do sistema');
  const cw=Math.min(a.w*.60,a.h*.83),ch=a.h*.80,cx=a.x+a.w*.51,top=a.y+a.h*.13;
  m._cylinder(ctx,cx,top,cw,ch,c.V,50,c.T,app,accent());
  S.kThermo(ctx,a.x+a.w*.10,top+4,ch*.76,c.T-273,-273,327,{escala:false,casas:0,rotulo:false});
  label(ctx,fmt(c.V)+' L',cx,Math.min(a.y+a.h-6,top+ch+13),{bold:true,size:12});
  const gh=b.h*.46;pressure(ctx,m,box(b.x,b.y,b.w,gh),c.P,null,C('--accent-amber','#d97706'));
  metrics(ctx,box(b.x,b.y+gh+10,b.w,b.h-gh-10),[['Temperatura',fmt(c.T,0)+' K'],['Volume',fmt(c.V)+' L'],['Matéria',fmt(c.n,2)+' mol'],['Pressão',fmt(c.P,2)+' atm']]);
  footer(ctx,W,H,'PV = nRT · ajuste as condições nos controles');
 }
 function clapeyron(m,ctx,W,H,app){
  const Cc=m.cl,c=m._claCalc(),g=Cc.gas,L=layout(W,H,.61),a=inside(L.a),b=inside(L.b);
  header(ctx,W,'Equação de Clapeyron','PV = nRT');section(ctx,L.a,'Câmara de gás',g.f+' · '+g.nome);section(ctx,L.b,'Leituras experimentais','Modelo de gás ideal');
  const cw=a.w*.83,ch=a.h*.78,top=a.y+a.h*.10,cx=a.x+a.w/2,gasH=clamp(Cc.V/50,.15,1)*ch;
  const chamber=box(cx-cw/2,top+ch-gasH,cw,gasH),b2=tank(ctx,chamber,Cc.T);
  const e=Cc.eng,r=clamp(2.6+Math.sqrt(g.M)*.16,3,4.6);e.config({T:Cc.T,M:g.M,r});e.setBox(b2);e.setN(clamp(Math.round(Cc.n*24),5,80));particleField(ctx,e,b2,g,r,app.time);
  label(ctx,fmt(Cc.V)+' L',cx,top+ch+19,{bold:true});const gh=b.h*.43;pressure(ctx,m,box(b.x,b.y,b.w,gh),c.P,null,g.cor);
  metrics(ctx,box(b.x,b.y+gh+10,b.w,b.h-gh-10),[['Temperatura',fmt(Cc.T,0)+' K'],['Matéria',fmt(Cc.n,2)+' mol'],['Densidade',fmt(c.d,2)+' g/L'],['Massa',fmt(c.massa,2)+' g']]);
  footer(ctx,W,H,'Escolha uma das 19 espécies para comparar as propriedades');
 }
 function graham(m,ctx,W,H,app){
  const G=m.gr,p=clamp(W*.035,10,30),main=box(p,40,W-2*p,Math.max(1,H-88)),a=inside(main);
  header(ctx,W,'Difusão de Graham','vₐ / vᵦ = √(Mᵦ / Mₐ)');section(ctx,main,'Tubo experimental','Duas espécies · duas frentes de difusão');
  const sx=a.x+a.w*.09,tw=a.w*.82,ty=a.y+a.h*.36,th=clamp(a.h*.20,44,110),xa=sx+G.fa*tw,xb=sx+(1-G.fb)*tw;
  const reservoirs=[[G.a,sx],[G.b,sx+tw]];
  reservoirs.forEach(([g,x],i)=>{const rr=clamp(a.w*.07,16,38),yy=ty-rr-20;rect(ctx,box(x-rr,yy-rr,rr*2,rr*2),panel(),glass(),rr*.3);S.GasVisual.draw(ctx,{x,y:yy},g.id,9,0,0,g.cor);label(ctx,g.f,x,yy-rr-9,{bold:true,size:13});line(ctx,x,yy+rr,x,ty,glass(),3);rect(ctx,box(x-7,ty-15,14,10),g.cor,glass(),2)});
  rect(ctx,box(sx,ty,tw,th),panel(),glass(),th/2);
  ctx.save();S.GasVisual.clip(ctx,box(sx+2,ty+2,tw-4,th-4));ctx.globalAlpha=.13;ctx.fillStyle=G.a.cor;ctx.fillRect(sx,ty,Math.max(0,xa-sx),th);ctx.fillStyle=G.b.cor;ctx.fillRect(xb,ty,Math.max(0,sx+tw-xb),th);ctx.globalAlpha=1;
  if(G.run||G.done)G.seed.forEach((sd,i)=>{const jitter=S.isReduced()?0:Math.sin(app.time*sd.sp+sd.ph)*3,py=ty+8+sd.y*(th-16),ax=sx+sd.s*(xa-sx)+jitter,bx=xb+sd.s*(sx+tw-xb)+jitter;if(ax>=sx&&ax<=xa)S.GasVisual.draw(ctx,{x:ax,y:py},G.a.id,3.4,app.time,i,G.a.cor);if(bx>=xb&&bx<=sx+tw)S.GasVisual.draw(ctx,{x:bx,y:py},G.b.id,3.4,app.time,i+37,G.b.cor)});ctx.restore();
  const ry=ty+th+18;line(ctx,sx,ry,sx+tw,ry,glass());for(let i=0;i<=10;i++){const x=sx+i*tw/10;line(ctx,x,ry,x,ry+(i%5===0?8:4),glass());if(i%5===0)label(ctx,i*10+'%',x,ry+17,{size:10,color:muted()})}
  if(G.done){const x=sx+m._grMeet()*tw,isRing=[G.a.id,G.b.id].sort().join(':')==='hcl:nh3';line(ctx,x,ty-5,x,ty+th+5,isRing?'#ffffff':accent(),4);label(ctx,isRing?'Encontro · NH₄Cl (esquemático)':'Encontro das frentes',a.x+a.w/2,ry+34,{size:11,bold:true,maxW:a.w})}
  const my=ry+47,mh=Math.max(1,a.y+a.h-my);metrics(ctx,box(a.x,my,a.w,mh),[['Razão vₐ/vᵦ',fmt(Math.sqrt(G.b.M/G.a.M),2)],['Tempo',fmt(G.ta,2)+' s'],['Distância A',fmt(G.fa*100,1)+'%'],['Distância B',fmt(G.fb*100,1)+'%']],W<620?2:4);
  footer(ctx,W,H,G.run?'Difusão em andamento':G.done?'Frentes encontradas · modelo de Graham':'Selecione os gases e libere pelos controles');
 }
 function histogram(ctx,e,g,b){
  const {counts,binWidth,vmax}=e.histo(22),sigma=Math.max(.001,e.sigmaT),N=e.parts.length;
  const expected=v=>N*binWidth*v/(sigma*sigma)*Math.exp(-v*v/(2*sigma*sigma));
  const max=Math.max(1,...counts,expected(sigma))*1.12;
  const x=b.x+25,y=b.y+8,w=Math.max(1,b.w-35),h=Math.max(1,b.h-35),px=v=>x+v/Math.max(1,vmax)*w,py=v=>y+h-clamp(v/max,0,1)*h;
  line(ctx,x,y,x,y+h,glass());line(ctx,x,y+h,x+w,y+h,glass());ctx.save();S.GasVisual.clip(ctx,box(x,y,w,h));ctx.fillStyle=g.cor;ctx.globalAlpha=.73;counts.forEach((v,i)=>ctx.fillRect(px(i*binWidth)+1,py(v),Math.max(1,px(binWidth)-px(0)-2),y+h-py(v)));ctx.globalAlpha=1;ctx.strokeStyle=C('--accent-ok','#16a34a');ctx.lineWidth=2;ctx.beginPath();for(let i=0;i<=60;i++){const v=vmax*i/60;if(i===0)ctx.moveTo(px(v),py(expected(v)));else ctx.lineTo(px(v),py(expected(v)))}ctx.stroke();ctx.restore();label(ctx,'0',x,y+h+12,{size:9,color:muted()});label(ctx,fmt(vmax,0),x+w,y+h+12,{size:9,color:muted()});label(ctx,'Rapidez · escala 2D do motor',x+w/2,y+h+23,{size:10,color:muted(),maxW:w});
 }
 function kinetic(m,ctx,W,H,app){
  const K=m.kin,g=K.gas,e=K.eng,L=layout(W,H,.63),a=inside(L.a),b=inside(L.b);
  header(ctx,W,'Teoria cinética dos gases','Movimento molecular e distribuição de rapidez');
  section(ctx,L.a,'Câmara de partículas',g.f+' · '+g.nome);section(ctx,L.b,'Distribuição e pressão','Modelo ideal × estimativa por colisões');
  const frame=box(a.x,a.y+7,a.w,a.h*.84),w=frame.w*clamp(K.V/50,.2,1),live=box(frame.x,frame.y,w,frame.h),bb=tank(ctx,live,K.T);rect(ctx,frame,null,glass(),8);rect(ctx,box(frame.x+w-4,frame.y-3,8,frame.h+6),panel(),glass(),3);
  e.config({T:K.T,M:g.M,r:K.r});e.setBox(bb);e.setN(Math.round(K.N));e.collisions=K.collisions;particleField(ctx,e,bb,g,K.r,app.time,K.colorMode==='vel');
  label(ctx,fmt(K.V)+' L · '+K.N+' partículas · '+fmt(K.T,0)+' K',a.x+a.w/2,a.y+a.h-8,{size:11,bold:true,maxW:a.w});
  const ideal=K.N/m.D.PART_PER_MOL*m.D.R*K.T/K.V,measured=e.pressureFrac*ideal;
  const mh=K.histOn?Math.min(72,b.h*.31):b.h*.31;
  metrics(ctx,box(b.x,b.y,b.w,mh),[['P medida',fmt(measured,2)+' atm'],['P ideal',fmt(ideal,2)+' atm']]);
  if(K.histOn)histogram(ctx,e,g,box(b.x,b.y+mh+9,b.w,b.h-mh-9));else pressure(ctx,m,box(b.x,b.y+mh+8,b.w,b.h-mh-8),measured,ideal,g.cor);
  footer(ctx,W,H,'Pressão medida por impulso nas paredes · visual molecular ilustrativo');
 }
 function mixture(m,ctx,W,H,app){
  const X=m.mix,L=layout(W,H,.60),a=inside(L.a),b=inside(L.b);m._mixSync();const c=m._mixCalc();
  header(ctx,W,'Mistura de gases',X.view==='dalton'?'Lei de Dalton · pressões parciais':'Lei de Amagat · volumes parciais');
  section(ctx,L.a,'Câmara de mistura','Espécies compartilham todo o recipiente');section(ctx,L.b,X.view==='dalton'?'Pressões parciais':'Volumes parciais',X.view==='dalton'?'Estimativas medidas e valores ideais':'Volumes hipotéticos à mesma pressão');
  const chamber=box(a.x,a.y+6,a.w,a.h*.79),bb=tank(ctx,chamber,X.T);X.eng.setBox(bb);
  ctx.save();S.GasVisual.clip(ctx,bb);X.eng.parts.forEach((p,i)=>{const sp=X.eng.specs[p.sp];if(!sp)return;S.GasVisual.draw(ctx,p,sp.id,clamp(2.2+Math.sqrt(sp.M)*.17,2.4,5.4),app.time,i,sp.cor,{visualScale:S.GasVisual.adaptiveScale(bb,X.eng.parts.length)})});ctx.restore();
  label(ctx,fmt(c.nTot,2)+' mol · '+fmt(X.V)+' L · '+fmt(X.T,0)+' K',a.x+a.w/2,a.y+a.h-8,{size:11,bold:true,maxW:a.w});
  if(!c.itens.length){label(ctx,'Adicione gases nos controles',b.x+b.w/2,b.y+b.h/2,{maxW:b.w});return}
  const dalton=X.view==='dalton',total=dalton?c.somaMed:X.V,scale=dalton?scalePressure(Math.max(c.Ptot,c.somaMed,c.PtotMed)):Math.max(1e-9,X.V),bar=box(b.x,b.y+8,b.w,Math.min(30,b.h*.16));
  rect(ctx,bar,panel(),border(),5);ctx.save();S.GasVisual.clip(ctx,bar);let acc=0;c.itens.forEach(it=>{const val=dalton?it.PiMed:it.Vi,w=Math.max(0,val/scale*bar.w);ctx.fillStyle=it.g.cor;ctx.fillRect(bar.x+acc,bar.y,w,bar.h);if(w>32)label(ctx,it.g.f,bar.x+acc+w/2,bar.y+bar.h/2,{size:11,bold:true,color:S.getContrastColor(it.g.cor),maxW:w-4});acc+=w});ctx.restore();
  label(ctx,'0',bar.x,bar.y+bar.h+12,{size:9,align:'left',color:muted()});label(ctx,fmt(scale,1)+(dalton?' atm':' L'),bar.x+bar.w,bar.y+bar.h+12,{size:9,align:'right',color:muted()});
  const top=bar.y+bar.h+26,remain=b.y+b.h-top,summary=Math.min(56,remain*.30),rowH=Math.max(1,(remain-summary-6)/c.itens.length);
  c.itens.forEach((it,i)=>{const y=top+i*rowH;S.GasVisual.draw(ctx,{x:b.x+12,y:y+rowH*.43},it.g.id,4.5,0,0,it.g.cor);label(ctx,it.g.f+' · x = '+fmt(it.x,3),b.x+27,y+rowH*.28,{align:'left',size:11,bold:true,maxW:b.w-27});label(ctx,dalton?'Med. '+fmt(it.PiMed,2)+' / ideal '+fmt(it.Pi,2)+' atm':'Vᵢ = '+fmt(it.Vi,2)+' L',b.x+27,y+rowH*.70,{align:'left',size:10,color:muted(),maxW:b.w-27});line(ctx,b.x,y+rowH-1,b.x+b.w,y+rowH-1,border(),.7)});
  const sy=top+c.itens.length*rowH+6;metrics(ctx,box(b.x,sy,b.w,summary),dalton?[['ΣPᵢ medida',fmt(total,2)+' atm'],['P ideal',fmt(c.Ptot,2)+' atm']]:[['Volume total',fmt(total,2)+' L'],['Σxᵢ',fmt(c.itens.reduce((s,i)=>s+i.x,0),3)]]);
  footer(ctx,W,H,dalton?'Pressões medidas: estimativa do motor 2D · comparar com PV = nRT':'Vᵢ é hipotético: cada gás ocupa toda a câmara');
 }
 S.Bench={draw(m,ctx,W,H,app){const fn={transform,clapeyron,graham,cinetica:kinetic,mistura:mixture}[m.mode];if(!fn)return;ctx.save();S.GasVisual.clip(ctx,box(0,0,W,H));fn(m,ctx,W,H,app);ctx.restore()},layout,scalePressure};
})();
