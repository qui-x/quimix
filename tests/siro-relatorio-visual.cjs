// Gera capturas reais do relatório a partir de experiências de teste no motor do SIRO.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  fs.mkdirSync('siro-capturas',{recursive:true});
  for(const [nome,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
   const page=await browser.newPage({viewport,deviceScaleFactor:1});
   await page.goto('http://127.0.0.1:8765/terceiroano/reacoes/index.html',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>typeof Mech==='function'&&window.QRel&&window.RelatorioSIRO);
   const dados=await page.evaluate(()=>{
    const mech=new Mech(window.SIM_DATA), out=[];
    for(const id of ['adicao','eliminacao','substituicao','combustao']){
     mech.setMode(id);
     const m=mech.mods[id];
     m.carregar(m.cfg.biblioteca[0].id);
     if(id==='combustao')m.acao('cb-faisca');
     const p=m.mod.passos&&m.mod.passos[0];
     if(!p)continue;
     // Fixture: setas do primeiro passo conhecido, submetidas ao motor real.
     // Não se afirma tratar de gesto de um aluno real.
     m.setas=JSON.parse(JSON.stringify(p.setas));
     const esperado=JSON.stringify(m.setas.map(s=>({n:s.n,de:s.de,para:s.para,k:s.k,completada:!!s.completada})));
     const ok=m.aplicar();
     if(ok&&m.anim)m.acao(m.cfg.pref+'-pular');
     const r=QRel.ativo('SIRO',null,false);
     const ultimo=r&&r.registros.filter(x=>x.tipo==='passo').at(-1);
     out.push({id,ok,estrutura:!!(ultimo&&ultimo.depois),fiel:!!(ultimo&&ultimo.escolha&&JSON.stringify(ultimo.escolha.setas)===esperado)});
    }
    QRel.abrir('SIRO');
    return out;
   });
   console.log(nome,JSON.stringify(dados));
   await page.screenshot({path:'siro-capturas/'+nome+'-01-relatorio.png'});
   for(const modulo of ['Adição','Eliminação','Substituição','Combustão']){
    const h=page.locator('.qrel-sec h3').filter({hasText:modulo+' — Registro passo a passo'}).first();
    if(await h.count()){await h.scrollIntoViewIfNeeded();await page.screenshot({path:'siro-capturas/'+nome+'-'+modulo+'.png'});}
   }
   const imagens=await page.locator('.siro-rel-fig img').count();
   assert.ok(imagens>0,'O relatório precisa conter estruturas desenhadas pelo renderizador real');
   assert.ok(dados.length===4&&dados.every(x=>x.ok&&x.estrutura&&x.fiel),'Cada módulo deve registrar as setas submetidas e a estrutura resultante');
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
