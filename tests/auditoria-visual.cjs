const playwright = require('playwright');
const engine = process.env.AUDIT_BROWSER || 'chromium';
if (!['chromium','firefox','webkit'].includes(engine)) throw new Error('Navegador inválido: '+engine);
const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');

const out = process.env.AUDIT_OUT || 'audit-quimix';
const base = process.env.AUDIT_URL || 'http://127.0.0.1:8765/';
const files = execFileSync('git',['ls-files','*.html'],{encoding:'utf8'}).trim().split('\n').filter(Boolean);
const priority = /^(segundoano\/[^/]+\/|terceiroano\/(?:petroleo|polimeros|ambiental|bioquimica)\/)/;
const rank = f => priority.test(f)?0:1;
const routes = files.sort((a,b)=>rank(a)-rank(b)||a.localeCompare(b));
const profiles = [
  {name:'desktop',viewport:{width:1440,height:900},deviceScaleFactor:1},
  {name:'mobile',viewport:{width:390,height:844},deviceScaleFactor:1,...(engine==='firefox'?{}:{isMobile:true}),hasTouch:true}
];
const report=[];
const slug=s=>String(s).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-|-$/g,'').slice(0,100)||'sem-nome';
const modesSelector='.mode-tab[data-mode-tab], .mode-activate-btn, .bond-mode-btn[data-mode]';
fs.mkdirSync(out,{recursive:true});
function save(){fs.writeFileSync(path.join(out,'manifest.json'),JSON.stringify({browser:engine,commit:execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim(),routes,profiles:profiles.map(p=>p.name),captures:report},null,2));}
async function ready(page,route){
  const res=await page.goto(new URL(route,base).href,{waitUntil:'load',timeout:30000});
  await page.evaluate(()=>Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,2500))])).catch(()=>{});
  await page.waitForTimeout(750);
  return res?.status();
}
async function snapshot(page,dir,name,info){
  const row={...info,state:name,url:page.url()};
  try{
    row.metrics=await page.evaluate(()=>({title:document.title,viewport:[innerWidth,innerHeight],document:[document.documentElement.scrollWidth,document.documentElement.scrollHeight],horizontalOverflow:document.documentElement.scrollWidth>innerWidth+2,canvases:[...document.querySelectorAll('canvas')].map(c=>({width:c.width,height:c.height,visible:!!c.getClientRects().length})),active:[...document.querySelectorAll('.mode-activate-btn[aria-pressed="true"],.mode-tab[aria-selected="true"]')].map(x=>x.textContent.trim()),dialogs:[...document.querySelectorAll('dialog[open],[role="dialog"]')].filter(x=>x.getClientRects().length).map(x=>x.getAttribute('aria-label')||x.id)}));
    const filename=path.join(dir,slug(name)+'.png');fs.mkdirSync(dir,{recursive:true});
    await page.screenshot({path:filename,timeout:15000,animations:'disabled'});
    row.image=filename.replaceAll('\\','/');
  }catch(e){row.error=String(e)}
  report.push(row);save();
}
async function discover(page){
  return page.locator(modesSelector).evaluateAll(els=>els.map((el,i)=>({index:i,kind:el.matches('.mode-tab')?'tab':'button',key:el.dataset.modeTab||el.dataset.mode||el.dataset.modulo||el.dataset.model||el.closest('[data-mode-card]')?.dataset.modeCard||el.id||el.textContent.trim(),label:el.textContent.trim()})));
}
async function activate(page,mode){
  const list=await discover(page);
  const matching=list.filter(m=>m.key===mode.key);
  for(const m of matching){
    const b=page.locator(modesSelector).nth(m.index);
    if(await b.isVisible()){
      await b.click({timeout:2500});return;
    }
  }
  for(const m of matching){
    const b=page.locator(modesSelector).nth(m.index);
    const section=b.locator('xpath=ancestor::section[1]');
    const head=section.locator('.panel-header').first();
    if(await head.count()&&await head.isVisible()){
      if(await head.getAttribute('aria-expanded')!=='true')await head.click({timeout:2500});
      if(await b.isVisible()){await b.click({timeout:2500});return;}
    }
  }
  throw new Error('Modo sem controle acessível neste viewport: '+mode.key);
}
async function controls(page){
  for(const sel of ['#mobile-menu-btn','#mobile-info-btn']){
    const b=page.locator(sel).first();
    if(await b.count()&&await b.isVisible()){
      if(await b.getAttribute('aria-expanded')!=='true')await b.click({timeout:2500});
      await page.waitForTimeout(350);return true;
    }
  }
  return false;
}
(async()=>{
 const browser=await playwright[engine].launch({headless:true});
 try{
  for(const profile of profiles){
   const {name,...options}=profile;
   for(const route of routes){
    const context=await browser.newContext({...options,...(engine==='chromium'?{serviceWorkers:'block'}:{})});
    const page=await context.newPage();
    const logs=[];
    page.on('pageerror',e=>logs.push({type:'pageerror',message:String(e)}));
    page.on('console',m=>{if(m.type()==='error')logs.push({type:'console',message:m.text()});});
    page.on('requestfailed',r=>logs.push({type:'requestfailed',url:r.url(),message:r.failure()?.errorText}));
    page.on('response',r=>{if(r.status()>=400)logs.push({type:'http',url:r.url(),status:r.status()});});
    const dir=path.join(out,priority.test(route)?'prioridade':'regressao',route.replace(/\.html$/,''),name);
    const info=()=>({browser:engine,route,profile:name,priority:priority.test(route),logs:[...logs]});
    try{
      const status=await ready(page,route);
      await snapshot(page,dir,'00-inicial',{...info(),status});
      const candidates=await discover(page);
      const modes=[...new Map(candidates.map(m=>[m.key,m])).values()];
      if(name==='mobile'){
        try{if(await controls(page))await snapshot(page,dir,'01-controles-iniciais',info());}catch(e){report.push({...info(),state:'controles-iniciais',error:String(e)})}
      }
      for(let i=0;i<modes.length;i++){
        const m=modes[i], label='modo-'+String(i+1).padStart(2,'0')+'-'+slug(m.key);
        try{
          await ready(page,route);
          await activate(page,m);
          await page.waitForTimeout(650);
          await snapshot(page,dir,label,{...info(),mode:m});
          if(name==='mobile'&&await controls(page))await snapshot(page,dir,label+'-controles',{...info(),mode:m});
        }catch(e){await snapshot(page,dir,label+'-falha',{...info(),mode:m,activationError:String(e)});}
      }
    }catch(e){await snapshot(page,dir,'falha-de-navegacao',{...info(),navigationError:String(e)});}
    finally{await context.close();save();}
   }
  }
 }finally{await browser.close();save();}
 const failures=report.filter(r=>r.error||r.navigationError||r.activationError||r.status>=400);
 const runtimeErrors=report.filter(r=>r.logs?.some(l=>l.type==='pageerror'));
 console.log('Engine: '+engine+'; rotas: '+routes.length+'; registros: '+report.length+'; falhas de captura/ativação: '+failures.length+'; registros com exceções JS: '+runtimeErrors.length);
 if(failures.length||runtimeErrors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exitCode=1});
