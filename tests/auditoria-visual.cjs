const playwright = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const engine = process.env.AUDIT_BROWSER || 'chromium';
if (!['chromium','firefox','webkit'].includes(engine)) throw Error('Engine inválida');
const out = process.env.AUDIT_OUT || 'audit-quimix';
const base = process.env.AUDIT_URL || 'http://127.0.0.1:8765/';
const allSimulators = [
 ['SIGAS','segundoano/gases',5], ['SISOL','segundoano/solucoes',4],
 ['SITQ','segundoano/termoquimica',6], ['SICQ','segundoano/cinetica',7],
 ['SIEQ','segundoano/equilibrio',9], ['SIEL','segundoano/eletroquimica',6],
 ['SIRAD','segundoano/radioatividade',6], ['SIPC','segundoano/coligativas',5],
 ['SIPT','terceiroano/petroleo',0], ['SIPL','terceiroano/polimeros',0],
 ['SIQA','terceiroano/ambiental',3], ['SIQB','terceiroano/bioquimica',3]
].map(([id,folder,expected])=>({id,route:folder+'/index.html',expected}));
const selected=(process.env.AUDIT_SIMULATOR||'SIGAS').toUpperCase();
const scope=allSimulators.filter(s=>selected==='ALL'||s.id===selected);
if(!scope.length)throw Error('Simulador inválido: '+selected);
const profiles=[
 {name:'desktop',viewport:{width:1440,height:900},deviceScaleFactor:1},
 {name:'mobile',viewport:{width:390,height:844},deviceScaleFactor:1,...(engine==='firefox'?{}:{isMobile:true}),hasTouch:true}
];
const captures=[], inventory=[], failures=[], recordings=[];
const videoEnabled=process.env.AUDIT_VIDEO==='1';
const profileFilter=process.env.AUDIT_PROFILE;
const modesSelector='.mode-tab[data-mode-tab], .mode-activate-btn';
const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,90)||'sem-nome';
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
function save(){
 fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({browser:engine,commit,scope,profiles:profiles.map(p=>p.name),inventory,captures,recordings,failures},null,2));
}
async function visible(loc){return await loc.count()>0 && await loc.first().isVisible();}
async function dismiss(page){
 // A primeira ativação mobile pode mostrar primeiro o resumo e depois o tour.
 // Usar os botões reais, sem remover elementos do DOM ou forçar cliques.
 const skip=page.locator('#coachPular');
 const modal=page.locator('#modeInfoOverlay.aberto #modeInfoClose');
 let quiet=0, dismissed=[];
 for(let i=0;i<32;i++){
  let changed=false;
  for(const [name,loc] of [['tour',skip],['resumo',modal]]){
   if(await visible(loc)){
    await loc.first().click({timeout:3500});
    dismissed.push(name);changed=true;
   }
  }
  if(changed)quiet=0;else quiet++;
  if(quiet>=7)break;
  await page.waitForTimeout(200);
 }
 if(await visible(skip)||await visible(modal))throw Error('Onboarding ainda aberto');
 return dismissed;
}
async function ready(page,route){
 const response=await page.goto(new URL(route,base).href,{waitUntil:'load',timeout:30000});
 if(response&&response.status()>=400)throw Error('HTTP '+response.status());
 await page.evaluate(()=>Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2500))])).catch(()=>{});
 await page.waitForTimeout(850);
 return await dismiss(page);
}
async function discover(page){
 return page.locator(modesSelector).evaluateAll(els=>els.map((el,i)=>({
  index:i,kind:el.matches('.mode-tab')?'tab':'button',
  key:el.dataset.modeTab||el.dataset.mode||el.dataset.modulo||el.closest('[data-mode-card]')?.dataset.modeCard||el.id||el.textContent.trim(),
  label:el.textContent.trim(),active:el.getAttribute('aria-pressed')==='true'||el.getAttribute('aria-selected')==='true'
 })));
}
async function openRail(page,side){
 const loc=page.locator('#rail-'+side+' .rail-btn--expand');
 if(await visible(loc)){await loc.first().click({timeout:3500});await page.waitForTimeout(250);return true}
 return false;
}
async function closeMobileDrawer(page){
 const backdrop=page.locator('#mobile-backdrop');
 if(!await visible(backdrop))return;
 // O fundo é o controle nativo de fechamento. Escolher ponto realmente
 // exposto, pois o centro pode estar coberto pela própria gaveta.
 const point=await backdrop.evaluate(el=>{
  const r=el.getBoundingClientRect();
  for(const y of [0.25,0.5,0.12,0.7,0.05])for(const x of [0.5,0.1,0.9,0.25,0.75]){
   const px=r.left+r.width*x,py=r.top+r.height*y;
   if(document.elementFromPoint(px,py)===el)return {x:px,y:py};
  }
  return null;
 });
 if(point)await page.touchscreen.tap(point.x,point.y);
 else await page.keyboard.press('Escape'); // alternativa nativa, não força DOM
 await backdrop.waitFor({state:'hidden',timeout:5000});
 await page.waitForTimeout(400);
}
async function drawer(page,side,open){
 const loc=page.locator(side==='left'?'#mobile-info-btn':'#mobile-menu-btn');
 if(!await visible(loc))return false;
 const current=await loc.first().getAttribute('aria-expanded')==='true';
 if(open&&!current){
  await closeMobileDrawer(page);
  await loc.first().tap({timeout:5000});
  await page.waitForTimeout(400);
 }else if(!open&&current)await closeMobileDrawer(page);
 const actual=await loc.first().getAttribute('aria-expanded')==='true';
 if(actual!==open)throw Error('Gaveta '+side+' não confirmou '+(open?'abertura':'fechamento'));
 return true;
}
async function modePanelReady(head){
 await head.page().waitForTimeout(450);
 if(await head.getAttribute('aria-expanded')!=='true')throw Error('Cabeçalho do modo não expandiu');
}
async function activate(page,mode,profile){
 // Mobile usa a aba nativa quando existir. SITQ usa o menu esquerdo.
 let matches=(await discover(page)).filter(x=>x.key===mode.key);
 if(matches.some(x=>x.active))return;
 for(const m of matches.filter(x=>x.kind==='tab')){
  const b=page.locator(modesSelector).nth(m.index);
  if(await visible(b)){await b.scrollIntoViewIfNeeded({timeout:3500});if(profile==='mobile')await b.tap({timeout:5000});else await b.click({timeout:5000});return}
 }
 if(profile==='mobile')await drawer(page,'left',true);else await openRail(page,'left');
 matches=(await discover(page)).filter(x=>x.key===mode.key);
 for(const m of matches.filter(x=>x.kind==='button')){
  const b=page.locator(modesSelector).nth(m.index);
  // Playwright isVisible() não detecta o recorte por max-height/overflow
  // de um acordeão fechado. Abrir o cabeçalho mesmo se o botão tem geometria.
  const head=b.locator('xpath=ancestor::section[1]').locator('.panel-header').first();
  if(await visible(head)&&await head.getAttribute('aria-expanded')!=='true'){
   await head.click({timeout:3500});
   await modePanelReady(head);
  }
  if(await visible(b)){
   await b.scrollIntoViewIfNeeded({timeout:3500});
   await b.click({trial:true,timeout:5000});
   if(profile==='mobile')await b.tap({timeout:5000});else await b.click({timeout:5000});
   return
  }
 }
 throw Error('Controle de ativação inacessível: '+mode.key);
}
async function quickAudit(page,profile,mode){
 const dock=page.locator('#quick-dock');
 if(profile==='desktop'){if(await dock.isVisible())throw Error('Doca rápida indevida no desktop');return {desktopHidden:true}}
 if(!await dock.isVisible())throw Error('Doca rápida não exibida no mobile');
 const range=dock.locator('.quick-cell:has(.quick-step)').first();
 const key=await range.getAttribute('data-quick-key');
 const before=await page.locator('#'+key).inputValue();
 const plus=range.locator('button').last(),minus=range.locator('button').first();
 const btn=await plus.isEnabled()?plus:minus;
 await btn.tap();const after=await page.locator('#'+key).inputValue();
 if(before===after)throw Error('Atalho não sincronizou '+key);
 const opposite=btn===plus?minus:plus;await opposite.tap();
 if(Number(await page.locator('#'+key).inputValue())!==Number(before))throw Error('Atalho não restaurou valor original');
 const h1=await page.locator('#sim-canvas').evaluate(e=>e.getBoundingClientRect().height);
 await page.locator('#quick-toggle').tap();
 await page.waitForTimeout(200);
 const h2=await page.locator('#sim-canvas').evaluate(e=>e.getBoundingClientRect().height);
 if(h2<h1+40||await page.locator('#quick-list').isVisible())throw Error('Recolhimento não liberou a bancada');
 await page.locator('#quick-toggle').tap();
 await page.locator('#quick-settings').tap();
 await page.waitForTimeout(350);
 if(await page.locator('#mobile-menu-btn').getAttribute('aria-expanded')!=='true')throw Error('Configuração não abriu bottom sheet');
 const cb=page.locator('#quick-config-list input:checked').first();
 const opt=await cb.getAttribute('data-quick-id');await cb.scrollIntoViewIfNeeded();await cb.tap();
 const saved=await page.evaluate(m=>JSON.parse(localStorage.getItem('quimix_sigas_quick_v1')||'{}')[m],mode);
 if(!Array.isArray(saved)||saved.includes(opt))throw Error('Preferência não persistiu');
 await page.locator('#quick-reset').scrollIntoViewIfNeeded();await page.locator('#quick-reset').tap();
 await closeMobileDrawer(page);
 return {mobileVisible:true,control:key,before,after,expandedHeight:h1,collapsedHeight:h2,settings:true,persistence:true};
}
async function transformAudit(page,profile){
 const checks=[],results=page.locator('#result-grid .data-row'),status=page.locator('#tr-program-status');
 for(const [tipo,ref,variable,dependent] of [['isotermica','t','v','Pressão calculada'],['isobarica','p','t','Volume calculado'],['isocorica','v','t','Pressão calculada']]){
  const btn=page.locator('#body-transf-tipo .seg-btn[data-value="'+tipo+'"]');await btn.scrollIntoViewIfNeeded();if(profile==='mobile')await btn.tap();else await btn.click();
  const fixed=page.locator('#tr-reference #tr-'+ref),active=page.locator('#tr-variable #tr-'+variable);
  if(!await fixed.isVisible()||!await active.isVisible())throw Error('Grandezas incompatíveis: '+tipo);
  if(await page.locator('#tr-variable .tr-control:not([hidden])').count()!==1||await page.locator('#tr-reference .tr-control:not([hidden])').count()!==1)throw Error('Controles duplicados: '+tipo);
  if(profile==='mobile'&&await page.locator('#quick-list [data-quick-key="tr-'+variable+'"]').count()!==1)throw Error('Atalho não acompanha transformação: '+tipo);
  const before=await results.allTextContents();if(!before[0].includes(dependent))throw Error('Resultado incorreto: '+tipo);
  await active.scrollIntoViewIfNeeded();const val=Number(await active.inputValue()),max=Number(await active.getAttribute('max')),min=Number(await active.getAttribute('min')),step=Number(await active.getAttribute('step'));
  const key=val+(4*step)<=max?'ArrowRight':'ArrowLeft',reverse=key==='ArrowRight'?'ArrowLeft':'ArrowRight';
  for(let i=0;i<4;i++)await active.press(key);
  const target=Number(await active.inputValue());let after,programmed=null;
  if(profile==='mobile'){
   const draft=await results.allTextContents();if(JSON.stringify(draft)!==JSON.stringify(before))throw Error('Resultado alterado antes de fechar: '+tipo);
   await page.locator('#tr-program-note').scrollIntoViewIfNeeded();
   await shot(page,'mecanicas','SIGAS',profile,'transform-'+tipo+'-preparacao',{tipo,initial:val,target});
   const closedAt=Date.now();await drawer(page,'right',false);
   await status.waitFor({state:'visible',timeout:1000});
   if(await status.getAttribute('data-phase')!=='waiting')throw Error('Contagem não iniciada');
   await shot(page,'mecanicas','SIGAS',profile,'transform-'+tipo+'-antecipacao',{tipo,initial:val,target});
   const remaining=1600-(Date.now()-closedAt);if(remaining>0)await page.waitForTimeout(remaining);
   const waiting=await results.allTextContents();if(JSON.stringify(waiting)!==JSON.stringify(before))throw Error('Início prematuro: '+tipo);
   await page.waitForFunction(()=>document.getElementById('tr-program-status').dataset.phase==='running',null,{timeout:5000});
   const elapsed=Date.now()-closedAt;if(elapsed<1950)throw Error('Atraso inferior a 2 segundos: '+elapsed);
   await page.waitForTimeout(600);
   const intermediate=await results.allTextContents();
   if(intermediate[0]===before[0]||intermediate[1]!==before[1])throw Error('Transição intermediária inválida: '+tipo);
   await shot(page,'mecanicas','SIGAS',profile,'transform-'+tipo+'-transicao',{tipo,elapsed,intermediate});
   await status.waitFor({state:'hidden',timeout:5000});
   after=await results.allTextContents();
   if(after[0]===intermediate[0])throw Error('Sem evolução após estado intermediário: '+tipo);
   await shot(page,'mecanicas','SIGAS',profile,'transform-'+tipo+'-final',{tipo,before,after});
   programmed={draft,waiting,elapsed,intermediate,target};
   await drawer(page,'right',true);
  }else after=await results.allTextContents();
  if(before[0]===after[0]||before[1]!==after[1])throw Error('Relação experimental não preservada: '+tipo);
  await page.locator('#hdr-transf-tipo').scrollIntoViewIfNeeded();
  await shot(page,'mecanicas','SIGAS',profile,'transform-'+tipo+'-sidebar',{mode:'transform',tipo,reference:ref,variable,dependent,before,after,programmed});
  // Resetar entre experiências, inclusive possíveis alvos pendentes.
  const reset=page.locator('#panel-transf-acoes [data-action="tr-reset"]');
  await reset.scrollIntoViewIfNeeded();if(profile==='mobile')await reset.tap();else await reset.click();
  checks.push({tipo,reference:ref,variable,dependent,before,after,programmed});
 }
 const btn=page.locator('#body-transf-tipo .seg-btn[data-value="isotermica"]');await btn.scrollIntoViewIfNeeded();if(profile==='mobile')await btn.tap();else await btn.click();
 return checks;
}
async function metrics(page){
 return page.evaluate(()=>({
  title:document.title,viewport:[innerWidth,innerHeight],
  document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],
  horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2,
  onboarding:!!document.querySelector('.coach-overlay')||!!document.querySelector('#modeInfoOverlay.aberto'),
  canvas:[...document.querySelectorAll('canvas')].map(c=>({width:c.width,height:c.height,visible:!!c.getClientRects().length})),
  controls:[...document.querySelectorAll('#sidebar-right button,#sidebar-right input,#sidebar-right select')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>({id:e.id||null,action:e.dataset.action||null,tag:e.tagName,type:e.type||null,label:e.getAttribute('aria-label')||e.textContent.trim().slice(0,100)||e.title||null,disabled:e.disabled}))
 }));
}
async function shot(page,category,id,profile,state,extra={}){
 const row={browser:engine,simulator:id,profile,state,category,...extra,metrics:await metrics(page)};
 if(category!=='diagnostico'&&row.metrics.onboarding)throw Error('Captura bloqueada por onboarding: '+state);
 const filename=path.join(out,category,id,profile,slug(state)+'.png');
 fs.mkdirSync(path.dirname(filename),{recursive:true});
 await page.screenshot({path:filename,animations:'disabled',timeout:15000});
 row.image=filename.replaceAll('\\','/');captures.push(row);save();
}
async function fail(page,id,profile,state,e){
 failures.push({simulator:id,profile,state,error:String(e)});
 try{await shot(page,'diagnostico',id,profile,state,{error:String(e)})}catch(err){failures.push({simulator:id,profile,state,error:'diagnóstico: '+String(err)})}
 save();
}

const actionAllow=new Set(('cla-status liberar kin-mb mix-status dissolver aplicar toggle-lente toggle-zoom-curvas sup-play cur-play ord-play ene-status arr-medir mec-play add-n2o4 add-no2 aquecer resfriar comprimir expandir qk-status esc-status calc-status gotejar kps-saturar tamp-acido tamp-base hid-status pilha-status mergulhar toggle-fonte toggle-fonte-aq depositar emitir mv-sortear disparar sod-conferir ser-avancar raoult-add-a raoult-add-b osmose-run henry-abrir bio-next pep-inverter enz-status gee-next chuva-status oz-status').split(' '));
const idAllow=new Set('btn-calor-run btn-curva-run btn-perfil-cat btn-perfil-run btn-hess-check btn-lig-inverter gibbs-25'.split(' '));
function wire(page,logs){
 page.on('pageerror',e=>logs.push({type:'pageerror',message:String(e)}));
 page.on('console',m=>{if(m.type()==='error')logs.push({type:'console',message:m.text()})});
 page.on('requestfailed',r=>logs.push({type:'requestfailed',url:r.url(),message:r.failure()?.errorText}));
 page.on('response',r=>{if(r.status()>=400)logs.push({type:'http',url:r.url(),status:r.status()})});
}
async function sample(page,profile,simulator,mode){
 const actions=[];
 const area=page.locator('#sidebar-right');
 const report=async (type,control,fn)=>{
  try{const result=await fn();actions.push({type,control,status:'executed',...result});await page.waitForTimeout(1100);}
  catch(e){actions.push({type,control,status:'failed',error:String(e)});}
 };
 if(!await visible(area))return {actions,reason:'Painel de controles indisponível'};
 // Abrir painéis recolhidos visíveis sem tocar em ações de resposta/reinício.
 const headers=area.locator('.panel-header');
 for(let i=0;i<Math.min(await headers.count(),12);i++){
  const h=headers.nth(i);
  if(await visible(h)&&await h.getAttribute('aria-expanded')==='false'){
   await h.click({timeout:2500}).catch(()=>{});
   await page.waitForTimeout(150);
  }
 }
 const preferred=simulator==='SIGAS'?({transform:['tr-v','tr-t'],clapeyron:['cla-v','cla-t'],graham:['graham-t'],cinetica:['kin-t','kin-v'],mistura:['mix-na','mix-nb']}[mode]||[]):[];
 const ranges=preferred.length?area.locator(preferred.map(id=>'#'+id+':enabled').join(',')):area.locator('input[type="range"]:enabled');
 let changed=0;
 for(let i=0;i<await ranges.count()&&changed<2;i++){
  const r=ranges.nth(i);if(!await visible(r))continue;changed++;
  const control=await r.getAttribute('id')||'range-'+i;
  await report('range',control,async()=>{
   const before=await r.inputValue();
   const box=await r.boundingBox();if(!box)throw Error('Controle sem geometria');
   const min=Number(await r.getAttribute('min')??0),max=Number(await r.getAttribute('max')??100);
   const fraction=Number(before)>(min+max)/2?0.28:0.72;
   const position={x:Math.max(2,Math.min(box.width-2,box.width*fraction)),y:box.height/2};
   if(profile==='mobile')await r.tap({position,timeout:3000});else await r.click({position,timeout:3000});
   const after=await r.inputValue();if(after===before)throw Error('Valor não mudou');
   return {before,after};
  });
 }
 const selects=area.locator('select:enabled:not(#gas-visual-style)');
 for(let i=0;i<await selects.count();i++){
  const s=selects.nth(i);if(!await visible(s))continue;
  const option=await s.evaluate(e=>[...e.options].find(o=>!o.disabled&&o.value!==e.value)?.value);
  if(option===undefined)continue;
  await report('select',await s.getAttribute('id')||'select-'+i,async()=>{const before=await s.inputValue();await s.selectOption(option,{timeout:3000});return {before,after:await s.inputValue()}});break;
 }
 const buttons=area.locator('button[data-action],button[id]');
 let clicked=0;
 for(let i=0;i<await buttons.count()&&clicked<2;i++){
  const b=buttons.nth(i), action=await b.getAttribute('data-action'), id=await b.getAttribute('id');
  if(!actionAllow.has(action)&&!idAllow.has(id))continue;
  if(!await visible(b)||!await b.isEnabled())continue;
  clicked++;
  await report('action',action||id,async()=>{const label=(await b.innerText()).trim();if(profile==='mobile')await b.tap({timeout:3000});else await b.click({timeout:3000});return {label}});
  await dismiss(page);
 }
 return {actions,reason:actions.length?'Amostra de controles, sem validação química':'Nenhum controle da amostra estava disponível'};
}
async function saveVideo(page,video,start,sim,profile,label,valid){
 if(!video)return;
 const raw=path.join(out,'raw-video',sim,profile,label+'.webm');
 fs.mkdirSync(path.dirname(raw),{recursive:true});
 await page.close();
 await video.saveAs(raw);
 await video.delete().catch(()=>{});
 if(!valid||start===null){
  const dst=path.join(out,'video-diagnostico',sim,profile,label+'.webm');
  fs.mkdirSync(path.dirname(dst),{recursive:true});fs.renameSync(raw,dst);return;
 }
 const dst=path.join(out,'videos',sim,profile,label+'.mp4');
 fs.mkdirSync(path.dirname(dst),{recursive:true});
 try{
  execFileSync('ffmpeg',['-hide_banner','-loglevel','error','-y','-ss',Math.max(0,start).toFixed(2),'-i',raw,'-an','-vf','pad=ceil(iw/2)*2:ceil(ih/2)*2','-c:v','libx264','-preset','veryfast','-crf','23','-pix_fmt','yuv420p','-movflags','+faststart',dst],{timeout:90000,stdio:'pipe'});
  if(fs.statSync(dst).size<1024)throw Error('Vídeo vazio');
  fs.unlinkSync(raw);return dst.replaceAll('\\','/');
 }catch(e){
  const diag=path.join(out,'video-diagnostico',sim,profile,label+'.webm');
  fs.mkdirSync(path.dirname(diag),{recursive:true});fs.renameSync(raw,diag);if(fs.existsSync(dst))fs.unlinkSync(dst);throw e;
 }
}

(async()=>{
 const browser=await playwright[engine].launch({headless:true});
 try{
  for(const sim of scope){
   for(const profile of profiles.filter(p=>!profileFilter||p.name===profileFilter)){
    const {name,...options}=profile;
    const context=await browser.newContext({...options,...(engine==='chromium'?{serviceWorkers:'block'}:{}),...(videoEnabled?{recordVideo:{dir:path.join(out,'tmp-video'),size:name==='desktop'?{width:1440,height:900}:{width:390,height:844}}}:{})});
    const page=await context.newPage(),logs=[];
    wire(page,logs);
    try{
     const dismissed=await ready(page,sim.route);
     const modes=[...new Map((await discover(page)).map(m=>[m.key,m])).values()];
     inventory.push({simulator:sim.id,profile:name,expected:sim.expected,modes:modes.map(({key,label})=>({key,label})),dismissed,classification:sim.expected===0?'construcao':'mecanicas'});
     if(modes.length!==sim.expected)failures.push({simulator:sim.id,profile:name,state:'inventario',error:'Esperados '+sim.expected+' modos; identificados '+modes.length});
     await shot(page,sim.expected===0?'construcao':'referencia',sim.id,name,'00-inicial',{dismissed,route:sim.route});
     for(let i=0;i<modes.length;i++){
      const mode=modes[i], label=String(i+1).padStart(2,'0')+'-'+slug(mode.key);
      if(process.env.AUDIT_MODE&&mode.key!==process.env.AUDIT_MODE)continue;
      const startedAt=Date.now();
      const modePage=videoEnabled?await context.newPage():page;
      const video=videoEnabled?modePage.video():null;
      if(videoEnabled)wire(modePage,logs);
      let startVideo=null,valid=false,trial=null;
      try{
       await ready(modePage,sim.route);
       await activate(modePage,mode,name);
       await modePage.waitForTimeout(450);
       const dismissedAfter=await dismiss(modePage);
       await modePage.waitForTimeout(2200);
       await dismiss(modePage);
       if(!(await discover(modePage)).some(m=>m.key===mode.key&&m.active))throw Error('Modo não confirmou estado ativo: '+mode.key);
       if(name==='mobile'){await drawer(modePage,'left',false);await drawer(modePage,'right',false);}
       const quick=sim.id==='SIGAS'?await quickAudit(modePage,name,mode.key):null;
       await shot(modePage,'mecanicas',sim.id,name,label+'-bancada',{mode:mode.key,label:mode.label,dismissed:dismissedAfter,quick});
       startVideo=(Date.now()-startedAt)/1000;
       if(videoEnabled)await modePage.waitForTimeout(2000);
       const opened=name==='mobile'?await drawer(modePage,'right',true):await openRail(modePage,'right');
       if(opened||await visible(modePage.locator('#sidebar-right')))await shot(modePage,'mecanicas',sim.id,name,label+'-controles',{mode:mode.key,label:mode.label});
       if(videoEnabled){
        const transformChecks=sim.id==='SIGAS'&&mode.key==='transform'?await transformAudit(modePage,name):null;
        trial=await sample(modePage,name,sim.id,mode.key);
        if(transformChecks)trial.transformChecks=transformChecks;
        if(!trial.actions.some(a=>a.status==='executed'))failures.push({simulator:sim.id,profile:name,state:label+'-interacao',error:'Nenhuma ação da amostra executada; requer análise manual'});
        for(const act of trial.actions.filter(a=>a.status==='failed'))failures.push({simulator:sim.id,profile:name,state:label+'-interacao',control:act.control,error:act.error});
        await shot(modePage,'mecanicas',sim.id,name,label+'-apos-interacao',{mode:mode.key,trial});
        if(name==='mobile')await drawer(modePage,'right',false);
        await modePage.waitForTimeout(3500);
        await shot(modePage,'mecanicas',sim.id,name,label+'-resultado',{mode:mode.key,trial});
       }
       valid=true;
      }catch(e){await fail(modePage,sim.id,name,label,e)}
      finally{
       if(video){
        try{
         const file=await saveVideo(modePage,video,startVideo,sim.id,name,label,valid);
         recordings.push({simulator:sim.id,profile:name,mode:mode.key,label:mode.label,file:file||null,valid:!!file,trial});
        }catch(e){failures.push({simulator:sim.id,profile:name,state:label+'-video',error:String(e)})}
        save();
       }
      }
     }
    }catch(e){await fail(page,sim.id,name,'navegacao',e)}
    finally{
     const row=inventory.find(x=>x.simulator===sim.id&&x.profile===name);
     if(row)row.logs=logs;
     if(logs.some(l=>l.type==='pageerror'))failures.push({simulator:sim.id,profile:name,state:'javascript',error:'Exceção JS registrada'});
     const unusedVideo=videoEnabled?page.video():null;
     await context.close();if(unusedVideo)await unusedVideo.delete().catch(()=>{});save();
    }
   }
  }
 }finally{await browser.close();save()}
 console.log(JSON.stringify({engine,simulators:scope.length,inventory:inventory.length,videos:recordings.filter(r=>r.valid).length,mechanics:captures.filter(c=>c.category==='mecanicas').length,construction:captures.filter(c=>c.category==='construcao').length,reference:captures.filter(c=>c.category==='referencia').length,failures:failures.length}));
 if(failures.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
