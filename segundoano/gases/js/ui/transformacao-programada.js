/* Transformações programadas: preparação no bottom sheet, espera e transição.
   Somente a variável experimental é adiada. As referências definem o estado
   inicial; o motor mantém PV=nRT em cada quadro. Não é um modelo de tempo
   físico real: a duração da transição é didática. */
'use strict';
SIGAS.ProgrammedTransform=class ProgrammedTransform {
 constructor(app){
  this.app=app;this.sheet=document.getElementById('sidebar-right');this.media=matchMedia('(max-width: 1100px)');
  this.status=document.getElementById('tr-program-status');this.note=document.getElementById('tr-program-note');
  this.state=null;this.lastUI=0;this.lastText='';this.lastOpen=this.isOpen();
  new MutationObserver(()=>this.sheetChanged()).observe(this.sheet,{attributes:true,attributeFilter:['class']});
  this.media.addEventListener('change',()=>{if(!this.media.matches)this.cancel(true)});
 }
 isTransform(){return this.app.mode?.id==='transform'}
 isOpen(){return this.media.matches&&this.sheet.classList.contains('mobile-open')}
 key(){return this.app.mech.tr.tipo==='isotermica'?'trV':'trT'}
 read(k){return this.app.mech.tr[k.slice(2)]}
 sync(k,v){this.app.syncSlider('tr-'+k.slice(2).toLowerCase(),v)}
 value(k,v){const el=document.getElementById('tr-'+k.slice(2).toLowerCase());return this.app.fmtOut(el,v)}
 setStatus(text,phase){
  if(text!==this.lastText){this.lastText=text;this.status.textContent=text}
  this.status.hidden=!text;this.status.dataset.phase=phase||'';
  this.app.canvas.closest('.canvas-wrap').classList.toggle('tr-program-active',!!text);
 }
 render(now=performance.now()){
  const s=this.state;
  this.note.hidden=!this.media.matches||!this.isTransform();
  if(!s){
   this.note.textContent='Defina o valor final e feche os controles. A transformação começa 2 segundos depois.';
   this.setStatus('');return;
  }
  const target=this.value(s.key,s.to),current=this.value(s.key,this.read(s.key));
  if(s.phase==='draft'){
   this.note.textContent='Valor final: '+target+' · Estado atual: '+current+'. Feche os controles para iniciar.';
   this.setStatus('','draft');
  }else if(s.phase==='waiting'){
   this.note.textContent='Valor final programado: '+target+'.';
   this.setStatus('Início em '+Math.max(1,Math.ceil((s.at-now)/1000))+' s · Alvo: '+target,'waiting');
  }else{
   this.note.textContent='Transformação em andamento · Alvo: '+target;
   this.setStatus('Transformação · '+current+' → '+target,'running');
  }
 }
 intercept(k,v){
  if(!this.isTransform()||!this.media.matches)return false;
  if(k==='trtipo'){this.cancel(false);return false}
  if(!/^tr[NTVP]$/.test(k))return false;
  if(k!==this.key()){
   // Referências mudam apenas o preparo. Se já havia uma trajetória em
   // andamento, interrompê-la antes de redefinir o estado inicial.
   if(this.state&&this.state.phase!=='draft')this.cancel(false);
   return false;
  }
  if(!this.isOpen()){
   // Atalhos móveis continuam imediatos; substituir uma trajetória pendente.
   if(this.state){this.cancel(false);this.sync(k,v)}return false;
  }
  const current=this.read(k);
  if(Math.abs(current-v)<1e-9){this.cancel(false);return true}
  this.state={phase:'draft',key:k,to:v,from:current,tipo:this.app.mech.tr.tipo};
  this.render();return true;
 }
 sheetChanged(){
  const open=this.isOpen();if(open===this.lastOpen)return;this.lastOpen=open;
  const s=this.state;if(!s||!this.isTransform())return;
  if(open){
   if(s.phase!=='draft'){s.phase='draft';s.from=this.read(s.key);this.sync(s.key,s.to);this.render();this.app.refresh()}
   return;
  }
  if(s.phase!=='draft')return;
  s.from=this.read(s.key);
  // A animação CSS de fechamento leva .25 s. A espera inicia depois dela.
  const reduced=SIGAS.isReduced()||matchMedia('(prefers-reduced-motion: reduce)').matches;
  s.at=performance.now()+2000+(reduced?0:250);s.phase='waiting';this.lastUI=0;
  SIGAS.announce('Transformação programada. Início em dois segundos após fechar os controles.');
  this.render();
 }
 cancel(refresh=false){
  const s=this.state;if(!s){this.render();return}
  this.state=null;this.sync(s.key,this.read(s.key));this.render();
  if(refresh)this.app.refresh();
 }
 tick(now){
  const s=this.state;if(!s)return;
  if(!this.isTransform()||!this.media.matches||s.tipo!==this.app.mech.tr.tipo){this.cancel(false);return}
  if(s.phase==='draft')return;
  if(s.phase==='waiting'){
   if(now<s.at){this.render(now);return}
   s.phase='running';s.start=now;
   s.duration=SIGAS.isReduced()||matchMedia('(prefers-reduced-motion: reduce)').matches?0:1600;
   SIGAS.announce('Transformação iniciada.');
  }
  const f=s.duration?Math.min(1,(now-s.start)/s.duration):1;
  // Interpolação monotônica da grandeza independente. As dependentes são
  // recalculadas pela equação de estado original, não interpoladas à parte.
  const ease=f*f*(3-2*f),v=f===1?s.to:s.from+(s.to-s.from)*ease;
  this.app.mech.setParam(s.key,v);
  if(f===1){
   this.state=null;this.sync(s.key,s.to);this.render();this.app.refresh();
   SIGAS.announce('Transformação concluída. Valor final: '+this.value(s.key,s.to)+'.');return;
  }
  if(now-this.lastUI>=120){this.lastUI=now;this.render(now);this.app.refresh()}
 }
};
