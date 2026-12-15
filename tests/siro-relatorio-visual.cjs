// Capturas independentes: um experimento por relatório, SVG e curvaturas assinadas.
const {chromium}=require('playwright');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {execFileSync}=require('node:child_process');
(async()=>{
 const browser=await chromium.launch({headless:true});
 try{
  fs.mkdirSync('siro-capturas',{recursive:true});
  for(const [nome,viewport] of [['desktop',{width:1440,height:1000}],['mobile',{width:390,height:844}]]){
   const page=await browser.newPage({viewport,deviceScaleFactor:1});
   await page.goto('http://127.0.0.1:8765/terceiroano/reacoes/index.html',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>typeof Mech==='function'&&window.QRel&&window.RelatorioSIRO);
   await page.evaluate(()=>{window.__siroTeste=new Mech(window.SIM_DATA);window.__confirmacoes=[];window.__aceitar=true;window.confirm=(msg)=>{window.__confirmacoes.push(msg);return window.__aceitar;};});
   for(const [id,rotulo] of [['adicao','Adição'],['eliminacao','Eliminação'],['substituicao','Substituição'],['combustao','Combustão']]){
    const dados=await page.evaluate(({id})=>{
     const mech=window.__siroTeste;
     const anterior=QRel.ativo('SIRO',null,false);
     mech.setMode(id);
     const m=mech.mods[id],reacao=m.cfg.biblioteca[0].id;
     if(anterior&&anterior.registros.length){
      window.__aceitar=false;
      if(m.carregar(reacao)!==false||!QRel.obter(anterior.id))throw Error('Cancelamento não preservou relatório');
      window.__aceitar=true;
     }
     if(!m.carregar(reacao))throw Error('Não carregou reação');
     if(anterior&&anterior.registros.length&&QRel.obter(anterior.id))throw Error('Relatório anterior não foi substituído');
     if(id==='combustao')m.acao('cb-faisca');
     const p=m.mod.passos[0];
     // Fixture química conhecida, com lados e curvaturas deliberadamente definidos.
     // Não confundir com execução de gesto físico no navegador.
     m.setas=JSON.parse(JSON.stringify(p.setas)).map((s,i)=>Object.assign(s,{k:i%2===0?.35:-.35}));
     const esperado=JSON.stringify(m.setas.map(s=>({n:s.n,de:s.de,para:s.para,k:s.k,completada:!!s.completada,sugerida:!!s.sugerida})));
     const ok=m.aplicar();
     if(ok&&m.anim)m.acao(m.cfg.pref+'-pular');
     const rel=QRel.ativo('SIRO',null,false);
     const passo=rel.registros.filter(x=>x.tipo==='passo').at(-1);
     if(rel.registros.filter(x=>x.tipo==='tentativa').length!==1)throw Error('Experimentos misturados');
     if(!passo||!passo.escolha)throw Error('Sem passo');
     const fig=RelatorioSIRO.figura(passo.escolha,'teste',QRel.esc);
     const inversa=JSON.parse(JSON.stringify(passo.escolha));inversa.setas[0].k=-inversa.setas[0].k;
     if(!fig.includes('<svg')||fig===RelatorioSIRO.figura(inversa,'teste',QRel.esc))throw Error('Sentido da curva não altera SVG');
     const svgs=()=>Array.from(new DOMParser().parseFromString(QRel.html(rel,'impressao'),'text/html').querySelectorAll('.siro-rel-svg')).map(e=>e.outerHTML).join('');
     document.body.classList.add('light-mode');const claro=svgs();
     document.body.classList.remove('light-mode');const escuro=svgs();
     if(!claro||claro!==escuro)throw Error('Impressão depende do tema');
     document.body.classList.add('light-mode');
     QRel.abrir('SIRO');
     return {id,ok,estrutura:!!passo.depois,fiel:JSON.stringify(passo.escolha.setas)===esperado,curvas:passo.escolha.setas.map(s=>s.k),confirmacoes:window.__confirmacoes.length};
    },{id});
    console.log(nome,JSON.stringify(dados));
    assert.ok(dados.ok&&dados.estrutura&&dados.fiel,'Falha de registro: '+id);
    assert.ok(await page.locator('.siro-rel-svg').count()>0,'SVG ausente');
    assert.equal(await page.locator('.siro-rel-fig img').count(),0);
    if(id==='adicao')await page.screenshot({path:'siro-capturas/'+nome+'-01-relatorio.png'});
    const h=page.locator('.qrel-sec h3').filter({hasText:rotulo+' — Registro passo a passo'}).first();
    await h.scrollIntoViewIfNeeded();await page.screenshot({path:'siro-capturas/'+nome+'-'+rotulo+'.png'});
    const figs=page.locator('.siro-rel-fig');
    for(let i=0;i<await figs.count();i++)await figs.nth(i).screenshot({path:'siro-capturas/'+nome+'-'+id+'-fig-'+(i+1)+'.png'});
    // Completar o percurso de referência no motor real, sem simular que
    // as escolhas de teste foram feitas manualmente por um estudante.
    const percurso=await page.evaluate(({id})=>{
      QRel.fechar();
      const m=window.__siroTeste.mods[id],p=m.mod.passos;
      let aceitos=1,erro=null;
      for(let i=1;i<p.length;i++){
        m.setas=JSON.parse(JSON.stringify(p[i].setas)).map((s,j)=>Object.assign(s,{k:j%2===0?.35:-.35}));
        if(!m.aplicar()){erro=m.msg||'Passo não aplicado';break;}
        if(m.anim)m.acao(m.cfg.pref+'-pular');
        aceitos++;
      }
      const r=QRel.ativo('SIRO',null,false);
      QRel.abrir('SIRO');
      return {id,aceitos,previstos:p.length,erro,resultado:r.registros.filter(x=>x.tipo==='resultado').at(-1)?.produto||null};
    },{id});
    console.log('percurso',nome,JSON.stringify(percurso));
    const grade=await page.locator('.siro-rel-sequencia').evaluate(e=>{
      const linhas=Array.from(e.querySelectorAll('.siro-rel-linha'));
      const quadros=Array.from(e.querySelectorAll('.siro-rel-quadro'));
      const a=linhas[0].querySelectorAll('.siro-rel-quadro');
      const b=a[1]&&a[1].getBoundingClientRect(),r=a[0].getBoundingClientRect();
      return {linhas:linhas.length,quadros:quadros.length,etapas:e.querySelectorAll('[data-siro-quadro="etapa"]').length,
        duasColunas:!!b&&b.x>r.x+5,final:quadros.some(q=>q.querySelector('h5').textContent==='Produto final'),
        extravasamento:quadros.some(q=>q.scrollWidth>q.clientWidth+2)};
    });
    assert.equal(grade.etapas,percurso.previstos);
    assert.ok(grade.final,'Produto final ausente na grade');
    assert.equal(grade.duasColunas,nome==='desktop');
    assert.equal(grade.extravasamento,false);
    assert.equal(grade.linhas,Math.ceil(grade.quadros/2));
    console.log('grade',nome,JSON.stringify({id,...grade}));
    // Capturar a janela real em ordem, com sobreposição para não perder texto.
    const scroll=page.locator(viewport.width<=560?'.qrel-dialog':'.qrel-corpo');
    const dimensoes=await scroll.evaluate(e=>({h:e.clientHeight,total:e.scrollHeight}));
    for(let y=0,i=1;y<dimensoes.total;y+=Math.max(100,dimensoes.h-110),i++){
      await scroll.evaluate((e,y)=>{e.scrollTop=y;},y);
      await page.screenshot({path:'siro-capturas/'+nome+'-'+id+'-relatorio-'+String(i).padStart(2,'0')+'.png'});
      if(y+dimensoes.h>=dimensoes.total)break;
    }
    // Uma captura contínua do documento original (só expande o viewport de teste).
    const dialog=page.locator('.qrel-dialog');
    const altura=await dialog.evaluate(e=>{const c=e.querySelector('.qrel-corpo');return e.scrollHeight+(c?Math.max(0,c.scrollHeight-c.clientHeight):0)+80;});
    await page.setViewportSize({width:viewport.width,height:Math.max(viewport.height,altura)});
    await dialog.evaluate(e=>{e.style.setProperty('max-height','none','important');e.style.setProperty('height','auto','important');e.style.setProperty('position','absolute','important');e.style.setProperty('top','0','important');e.style.setProperty('bottom','auto','important');e.scrollTop=0;const c=e.querySelector('.qrel-corpo');if(c){c.style.overflow='visible';c.style.maxHeight='none';c.scrollTop=0;}});
    await dialog.screenshot({path:'siro-capturas/'+nome+'-'+id+'-documento-integral.png'});
    await dialog.evaluate(e=>{e.removeAttribute('style');const c=e.querySelector('.qrel-corpo');if(c)c.removeAttribute('style');});
    await page.setViewportSize(viewport);
    await page.evaluate(()=>QRel.fechar());
    if(nome==='desktop'){
      assert.equal(percurso.aceitos,percurso.previstos,'Percurso incompleto');
      assert.ok(percurso.resultado,'Produto final ausente');
      // Usar o controle real da interface. Conferir ambas as opções no PDF,
      // inclusive a conclusão no final, em vez de confiar apenas no DOM.
      for(const marcado of [false,true]){
        const relId=await page.evaluate(()=>{
          window.print=()=>{};
          const r=QRel.ativo('SIRO',null,false);
          QRel.autoral(r.id,'conclusao','Conclusão de teste: documento integral verificado.');
          QRel.abrir('SIRO');
          return r.id;
        });
        await page.locator('input[data-siro-recusas]').setChecked(marcado);
        await page.locator('[data-q="imprimir"]').click();
        await page.waitForSelector('#qrel-print',{state:'attached'});
        await page.evaluate(()=>QRel.fechar());
        await page.emulateMedia({media:'print'});
        const arquivo='siro-capturas/'+id+'-relatorio'+(marcado?'-com-opcional':'')+'.pdf';
        await page.pdf({path:arquivo,format:'A4',printBackground:true,preferCSSPageSize:true});
        const info=execFileSync('pdfinfo',[arquivo],{encoding:'utf8'});
        const paginas=Number((info.match(/^Pages:\s+(\d+)/m)||[])[1]);
        const texto=execFileSync('pdftotext',[arquivo,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
        assert.ok(paginas>=1,'PDF sem páginas: '+arquivo);
        assert.equal(texto.includes('Tentativas e resultados'),marcado);
        assert.ok(texto.includes((marcado?'4. ':'3. ')+rotulo+' — Registro passo a passo'),'Numeração incorreta');
        for(let i=1;i<=percurso.previstos;i++)assert.ok(new RegExp('Etapa '+i+'(?![0-9])').test(texto),'Etapa '+i+' ausente do PDF');
        assert.ok(texto.includes('Resultado observado'),'Resultado ausente do PDF');
        assert.ok(texto.includes('documento integral verificado.'),'Conclusão cortada no PDF');
        console.log('pdf-integral',JSON.stringify({id,marcado,paginas,etapas:percurso.previstos,conclusao:true}));
        await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
        await page.emulateMedia({media:'screen'});
      }
    }
   }
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
