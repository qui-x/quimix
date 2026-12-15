const playwright = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const engine = process.env.AUDIT_BROWSER || 'chromium';
if (!['chromium','firefox','webkit'].includes(engine)) throw Error('Engine inválida');
const out = process.env.AUDIT_OUT || 'audit-quimix';
const base = process.env.AUDIT_URL || 'http://127.0.0.1:8765/';
const scope = [
 ['SIGAS','segundoano/gases',5], ['SISOL','segundoano/solucoes',4],
 ['SITQ','segundoano/termoquimica',6], ['SICQ','segundoano/cinetica',7],
 ['SIEQ','segundoano/equilibrio',9], ['SIEL','segundoano/eletroquimica',6],
 ['SIRAD','segundoano/radioatividade',6], ['SIPC','segundoano/coligativas',5],
 ['SIPT','terceiroano/petroleo',0], ['SIPL','terceiroano/polimeros',0],
 ['SIQA','terceiroano/ambiental',3], ['SIQB','terceiroano/bioquimica',3]
].map(([id,folder,expected])=>({id,route:folder+'/index.html',expected}));
const profiles=[
 {name:'desktop',viewport:{width:1440,height:900},deviceScaleFactor:1},
 {name:'mobile',viewport:{width:390,height:844},deviceScaleFactor:1,...(engine==='firefox'?{}:{isMobile:true}),hasTouch:true}
];
const captures=[], inventory=[], failures=[];
const modesSelector='.mode-tab[data-mode-tab], .mode-activate-btn';
const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,90)||'sem-nome';
const commit=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
fs.mkdirSync(out,{recursive:true});
function save(){
 fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({browser:engine,commit,scope,profiles:profiles.map(p=>p.name),inventory,captures,failures},null,2));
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
async function drawer(page,side,open){
 const loc=page.locator(side==='left'?'#mobile-info-btn':'#mobile-menu-btn');
 if(!await visible(loc))return false;
 const current=await loc.first().getAttribute('aria-expanded')==='true';
 if(current!==open){await loc.first().click({timeout:3500});await page.waitForTimeout(350)}
 return true;
}
async function activate(page,mode,profile){
 // Mobile usa a aba nativa quando existir. SITQ usa o menu esquerdo.
 let matches=(await discover(page)).filter(x=>x.key===mode.key);
 if(matches.some(x=>x.active))return;
 for(const m of matches.filter(x=>x.kind==='tab')){
  const b=page.locator(modesSelector).nth(m.index);
  if(await visible(b)){await b.click({timeout:3500});return}
 }
 if(profile==='mobile')await drawer(page,'left',true);else await openRail(page,'left');
 matches=(await discover(page)).filter(x=>x.key===mode.key);
 for(const m of matches.filter(x=>x.kind==='button')){
  const b=page.locator(modesSelector).nth(m.index);
  if(!await visible(b)){
   const head=b.locator('xpath=ancestor::section[1]').locator('.panel-header').first();
   if(await visible(head)&&await head.getAttribute('aria-expanded')!=='true')await head.click({timeout:3500});
  }
  if(await visible(b)){await b.click({timeout:3500});return}
 }
 throw Error('Controle de ativação inacessível: '+mode.key);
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
(async()=>{
 const browser=await playwright[engine].launch({headless:true});
 try{
  for(const sim of scope){
   for(const profile of profiles){
    const {name,...options}=profile;
    const context=await browser.newContext({...options,...(engine==='chromium'?{serviceWorkers:'block'}:{})});
    const page=await context.newPage(),logs=[];
    page.on('pageerror',e=>logs.push({type:'pageerror',message:String(e)}));
    page.on('console',m=>{if(m.type()==='error')logs.push({type:'console',message:m.text()})});
    page.on('requestfailed',r=>logs.push({type:'requestfailed',url:r.url(),message:r.failure()?.errorText}));
    page.on('response',r=>{if(r.status()>=400)logs.push({type:'http',url:r.url(),status:r.status()})});
    try{
     const dismissed=await ready(page,sim.route);
     const modes=[...new Map((await discover(page)).map(m=>[m.key,m])).values()];
     inventory.push({simulator:sim.id,profile:name,expected:sim.expected,modes:modes.map(({key,label})=>({key,label})),dismissed,classification:sim.expected===0?'construcao':'mecanicas'});
     if(modes.length!==sim.expected)failures.push({simulator:sim.id,profile:name,state:'inventario',error:'Esperados '+sim.expected+' modos; identificados '+modes.length});
     await shot(page,sim.expected===0?'construcao':'referencia',sim.id,name,'00-inicial',{dismissed,route:sim.route});
     for(let i=0;i<modes.length;i++){
      const mode=modes[i], label=String(i+1).padStart(2,'0')+'-'+slug(mode.key);
      try{
       await ready(page,sim.route);
       await activate(page,mode,name);
       await page.waitForTimeout(450);
       const dismissedAfter=await dismiss(page);
       await page.waitForTimeout(2200);
       await dismiss(page);
       if(!(await discover(page)).some(m=>m.key===mode.key&&m.active))throw Error('Modo não confirmou estado ativo: '+mode.key);
       if(name==='mobile'){
        await drawer(page,'left',false);await drawer(page,'right',false);
       }
       await shot(page,'mecanicas',sim.id,name,label+'-bancada',{mode:mode.key,label:mode.label,dismissed:dismissedAfter});
       const opened=name==='mobile'?await drawer(page,'right',true):await openRail(page,'right');
       if(opened){
        await shot(page,'mecanicas',sim.id,name,label+'-controles',{mode:mode.key,label:mode.label});
       }
      }catch(e){await fail(page,sim.id,name,label,e)}
     }
    }catch(e){await fail(page,sim.id,name,'navegacao',e)}
    finally{
     const row=inventory.find(x=>x.simulator===sim.id&&x.profile===name);
     if(row)row.logs=logs;
     if(logs.some(l=>l.type==='pageerror'))failures.push({simulator:sim.id,profile:name,state:'javascript',error:'Exceção JS registrada'});
     await context.close();save();
    }
   }
  }
 }finally{await browser.close();save()}
 console.log(JSON.stringify({engine,simulators:scope.length,inventory:inventory.length,mechanics:captures.filter(c=>c.category==='mecanicas').length,construction:captures.filter(c=>c.category==='construcao').length,reference:captures.filter(c=>c.category==='referencia').length,failures:failures.length}));
 if(failures.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
