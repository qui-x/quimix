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
   await page.evaluate(()=>{
     // Escolha incorreta plausível feita pelo método de desenho do programa.
     // Duas setas de 2 elétrons saem de uma ligação que só contém 2 elétrons.
     // Não gravar recusas manualmente e não modificar o motor para fazê-lo falhar.
     window.__siroRecusar=(m)=>{
       const topo=m.hist.at(-1),S=topo.S,DM=Q3.DesenhoMecanismo;
       const lig=Object.keys(S.lig).find(k=>S.lig[k]===2);
       if(!lig)throw Error('Fixture sem ligação simples');
       const ids=lig.split('|');
       const canvas=document.createElement('canvas');canvas.width=900;canvas.height=600;
       const geo=DM.desenhar(canvas.getContext('2d'),S,topo.pos,{x:20,y:20,w:860,h:560},
         {fundo:'#fff',texto:'#142130',elementos:{},acento:'#205f35'},{maxEsc:100});
       const f=geo.encaixes.ligacoes.find(e=>!e.lado&&e.lig.includes(ids[0])&&e.lig.includes(ids[1]));
       const destinos=ids.map(id=>geo.encaixes.atomos.find(e=>e.at===id));
       if(!f||destinos.some(x=>!x))throw Error('Encaixes de teste ausentes');
       const antes=JSON.stringify(topo),hist=m.hist.length,n=m.n,oldGeo=m._geo;
       const relAntes=QRel.ativo('SIRO',null,false);
       const nRecusas=relAntes?relAntes.registros.filter(x=>x.tipo==='recusa').length:0;
       const nPassos=relAntes?relAntes.registros.filter(x=>x.tipo==='passo').length:0;
       m.acao(m.cfg.pref+'-limpar');
       try{
         m._geo=geo;
         m.acao(m.cfg.pref+'-seta2');
         if(!m._acrescentar(f,destinos[0],35)||!m._acrescentar(f,destinos[1],-35))throw Error('Não desenhou escolhas erradas');
         const esperado=RelatorioSIRO.cena(S,topo.pos,m.setas,m.cfg.pref==='ad'?m._escalaRotas():null,m._aguasAbertas,m.cfg.pref==='ad',m.cfg.pref==='ad'?m._escalaFonteRotas():null);
         if(m.acao(m.cfg.pref+'-aplicar')!==false)throw Error('Motor aceitou excesso de elétrons');
         const motivo=m.msg,r=QRel.ativo('SIRO',null,false);
         const recusas=r.registros.filter(x=>x.tipo==='recusa'),ultima=recusas.at(-1);
         if(recusas.length!==nRecusas+1||!ultima||ultima.motivo!==motivo||!motivo)throw Error('Motivo real não registrado');
         if(JSON.stringify(ultima.escolha)!==JSON.stringify(esperado))throw Error('Escolha recusada não foi preservada');
         if(m.hist.length!==hist||JSON.stringify(m.hist.at(-1))!==antes||r.registros.filter(x=>x.tipo==='passo').length!==nPassos||m.anim)throw Error('Recusa alterou a reação ou registrou etapa válida');
         const svg=RelatorioSIRO.figura(ultima.escolha,'Teste da recusa',QRel.esc);
         if(!svg.includes('<svg')||ultima.escolha.setas.length!==2||!(ultima.escolha.setas[0].k>0&&ultima.escolha.setas[1].k<0))throw Error('Setas recusadas não renderizadas com sentidos opostos');
         return {passo:hist-1,motivo,escolha:ultima.escolha};
       }finally{
         m.acao(m.cfg.pref+'-limpar');m.n=n;m._geo=oldGeo;
       }
     };
   });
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
     const recusa=window.__siroRecusar(m);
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
     return {id,recusa,ok,estrutura:!!passo.depois,fiel:JSON.stringify(passo.escolha.setas)===esperado,curvas:passo.escolha.setas.map(s=>s.k),confirmacoes:window.__confirmacoes.length};
    },{id});
    console.log(nome,JSON.stringify({id,ok:dados.ok,estrutura:dados.estrutura,fiel:dados.fiel,curvas:dados.curvas,confirmacoes:dados.confirmacoes}));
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
      const recusaIntermediaria=window.__siroRecusar(m);
      for(let i=1;i<p.length;i++){
        m.setas=JSON.parse(JSON.stringify(p[i].setas)).map((s,j)=>Object.assign(s,{k:j%2===0?.35:-.35}));
        if(!m.aplicar()){erro=m.msg||'Passo não aplicado';break;}
        if(m.anim)m.acao(m.cfg.pref+'-pular');
        aceitos++;
      }
      const r=QRel.ativo('SIRO',null,false);
      QRel.abrir('SIRO');
      return {id,recusaIntermediaria,aceitos,previstos:p.length,erro,resultado:r.registros.filter(x=>x.tipo==='resultado').at(-1)?.produto||null};
    },{id});
    const erros=[dados.recusa,percurso.recusaIntermediaria];
    fs.writeFileSync('siro-capturas/'+nome+'-'+id+'-recusas.json',JSON.stringify(erros,null,2));
    console.log('recusas-reais',nome,JSON.stringify({id,erros:erros.map(e=>({passo:e.passo,motivo:e.motivo,setas:e.escolha.setas}))}));
    console.log('percurso',nome,JSON.stringify({id,aceitos:percurso.aceitos,previstos:percurso.previstos,erro:percurso.erro,resultado:percurso.resultado}));
    assert.equal(await page.locator('[data-siro-opcional]').count(),0,'Recusas visíveis por padrão');
    // Exercitar a opção real, incluindo reabertura da prévia (como orienta a UI).
    for(const marcado of [true,false]){
      await page.locator('input[data-siro-recusas]').setChecked(marcado);
      await page.evaluate(()=>{QRel.fechar();QRel.abrir('SIRO');});
      const bloco=page.locator('[data-siro-opcional]');
      assert.equal(await bloco.count(),marcado?1:0);
      if(marcado){
        assert.equal(await bloco.locator('.siro-rel-svg').count(),erros.length);
        const fidelidade=await bloco.evaluate((e)=>{
          const r=QRel.ativo('SIRO',null,false);
          const recusas=r.registros.filter(x=>x.tipo==='recusa');
          const svgs=[...e.querySelectorAll('.siro-rel-svg')];
          return recusas.every((x,i)=>{
            const doc=new DOMParser().parseFromString(RelatorioSIRO.figura(x.escolha,'Setas da tentativa recusada — não aplicadas',QRel.esc),'text/html');
            const esperado=doc.querySelector('.siro-rel-svg');
            return esperado&&svgs[i]&&esperado.outerHTML===svgs[i].outerHTML&&e.textContent.includes(x.motivo);
          });
        });
        assert.ok(fidelidade,'A prévia não reproduz as setas e motivos registrados');
        for(let i=0;i<erros.length;i++){
          await bloco.locator('.siro-rel-fig').nth(i).scrollIntoViewIfNeeded();
          await page.screenshot({path:'siro-capturas/'+nome+'-'+id+'-recusa-'+(i+1)+'.png'});
        }
        await bloco.screenshot({path:'siro-capturas/'+nome+'-'+id+'-opcional.png'});
      }
    }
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
    // Esquema limpo: nenhuma moldura, nenhuma indicação textual de continuidade;
    // setas de reação são SVGs separados das setas eletrônicas.
    const conferirEsquema=(e)=>{
      const q=[...e.querySelectorAll('.siro-rel-quadro')];
      const setas=[...e.querySelectorAll('.siro-rel-seta-reacao')];
      const linhas=[...e.querySelectorAll('.siro-rel-linha')];
      return {semBordas:q.every(x=>parseFloat(getComputedStyle(x).borderTopWidth)===0),
        setas:setas.length,vetoriais:setas.every(x=>x.tagName.toLowerCase()==='svg'&&x.querySelectorAll('path').length===2),
        semTexto:!e.querySelector('.siro-rel-transformacao,.siro-rel-destino')&&!e.textContent.includes('Continuação na linha seguinte'),
        semNotas:!e.querySelector('.siro-rel-notas'),
        linhasInversas:linhas.filter(x=>getComputedStyle(x).direction==='rtl').length,
        semCortes:q.every(x=>x.scrollWidth<=x.clientWidth+2)};
    };
    const esquema=await page.locator('.siro-rel-sequencia').evaluate(conferirEsquema);
    assert.ok(esquema.semBordas&&esquema.vetoriais&&esquema.semTexto&&esquema.semNotas&&esquema.semCortes);
    assert.equal(esquema.setas,percurso.previstos);
    assert.equal(esquema.linhasInversas,nome==='desktop'&&id!=='adicao'?Math.floor(grade.linhas/2):0);
    const rotas=await page.locator('.siro-rel-sequencia [data-siro-rotas]').evaluateAll(es=>es.flatMap(e=>JSON.parse(e.dataset.siroRotas)));
    if(id==='adicao'){
      assert.ok(rotas.length>0,'Sem roteamento da adição');
      for(const [a,b,antes,depois] of rotas){assert.equal(Math.sign(Number(a)),Math.sign(Number(b)));assert.ok(Number(depois)<=Number(antes)+.001);}
      console.log('rotas-adicao',nome,JSON.stringify(rotas));
    }else assert.equal(rotas.length,0,'Roteamento deve permanecer isolado da adição');
    console.log('esquema-limpo',nome,JSON.stringify({id,...esquema}));
    await page.locator('.siro-rel-sequencia').screenshot({path:'siro-capturas/'+nome+'-'+id+'-esquema.png'});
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
        const blocoImp=page.locator('#qrel-print [data-siro-opcional]');
        assert.equal(await blocoImp.count(),marcado?1:0);
        if(marcado){
          const fiel=await blocoImp.evaluate(e=>{
            const r=QRel.ativo('SIRO',null,false);
            const recusas=r.registros.filter(x=>x.tipo==='recusa');
            const svgs=[...e.querySelectorAll('.siro-rel-svg')];
            return svgs.length===recusas.length&&recusas.every((x,i)=>{
              const esperado=new DOMParser().parseFromString(RelatorioSIRO.figura(x.escolha,'Setas da tentativa recusada — não aplicadas',QRel.esc),'text/html').querySelector('.siro-rel-svg');
              return esperado&&esperado.outerHTML===svgs[i].outerHTML&&e.textContent.includes(x.motivo);
            });
          });
          assert.ok(fiel,'Impressão perdeu geometria da escolha incorreta');
        }
        await page.evaluate(()=>QRel.fechar());
        await page.emulateMedia({media:'print'});
        const esquemaImp=await page.locator('#qrel-print .siro-rel-sequencia').evaluate(conferirEsquema);
        assert.ok(esquemaImp.semBordas&&esquemaImp.vetoriais&&esquemaImp.semTexto&&esquemaImp.semNotas&&esquemaImp.semCortes,'Esquema impresso divergente');
        assert.equal(esquemaImp.setas,percurso.previstos);
        assert.equal(esquemaImp.linhasInversas,id==='adicao'?0:Math.floor(grade.linhas/2));
        console.log('esquema-impresso',JSON.stringify({id,marcado,...esquemaImp}));
        const arquivo='siro-capturas/'+id+'-relatorio'+(marcado?'-com-opcional':'')+'.pdf';
        await page.pdf({path:arquivo,format:'A4',printBackground:true,preferCSSPageSize:true});
        const info=execFileSync('pdfinfo',[arquivo],{encoding:'utf8'});
        const paginas=Number((info.match(/^Pages:\s+(\d+)/m)||[])[1]);
        const texto=execFileSync('pdftotext',[arquivo,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
        assert.ok(paginas>=1,'PDF sem páginas: '+arquivo);
        assert.equal(texto.includes('Tentativas e resultados'),marcado);
        assert.equal(texto.includes('Tentativas recusadas (opcional)'),marcado);
        const rotuloRecusa='Setas da tentativa recusada — não aplicadas';
        assert.equal(texto.split(rotuloRecusa).length-1,marcado?erros.length:0,'Número de figuras de recusas no PDF');
        for(const erro of erros)assert.equal(texto.includes(erro.motivo.replace(/\s+/g,' ')),marcado,'Motivo da recusa no PDF divergente');
        console.log('pdf-recusas',JSON.stringify({id,marcado,recusas:marcado?erros.length:0,motivos:true}));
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
   // Piloto isolado: as quatro famílias de adição, sem alterar a bateria anterior.
   for(const [reacao,modelo] of [['propeno-hbr','hx'],['propeno-agua','hidratacao'],['eteno-br2','halogenacao'],['propeno-h2','hidrogenacao']]){
     const fixture=await page.evaluate(({reacao,modelo,nome})=>{
       QRel.fechar();window.__aceitar=true;
       const mech=window.__siroTeste;mech.setMode('adicao');
       const m=mech.mods.adicao;
       if(!m.carregar(reacao))throw Error('Não carregou '+reacao);
       if(m.mod.naoAvanca)throw Error('Catalisador de fixture não permite avanço');
       const DM=Q3.DesenhoMecanismo,M=Q3.Mecanismo,layout=[],bancadas=[],W=nome==='mobile'?390:1000,H=700;
       function verifica(S,pos,antes){
         const original=JSON.stringify([S,pos]),r=DM.organizarAdicao(S,pos,nome==='mobile'?.65:1.45);
         if(JSON.stringify([S,pos])!==original)throw Error('Organização alterou registro original');
         const org=M.organico(S);
         if(org.some(id=>r.pos[id].x!==pos[id].x||r.pos[id].y!==pos[id].y))throw Error('Substrato deslocado');
         for(const c of M.componentes(S))for(let i=0;i<c.length;i++)for(let j=i+1;j<c.length;j++){
           const a=c[i],b=c[j],d=(p)=>Math.hypot(p[a].x-p[b].x,p[a].y-p[b].y);
           if(Math.abs(d(r.pos)-d(pos))>1e-7)throw Error('Espécie deformada');
         }
         if(r.comparacoes.some(x=>x.depois>x.antes+1e-7))throw Error('Disposição piorou custo local');
         const lados=DM.ladosAdicao(S,r.pos);
         if(lados&&lados.componentes.some(c=>!c.direita))throw Error('Componente automático à esquerda: '+antes+' '+JSON.stringify(lados));
         layout.push({etapa:antes,comparacoes:r.comparacoes,lados});
       }
       const orientacoes=[];
       function verificarEixo(S,pos,rotulo){
         const eixo=DM.eixoCadeia(S,pos),caixa=DM.caixaOrganica(S,pos);
         if(eixo&&Math.abs(pos[eixo.a].y-pos[eixo.b].y)>1e-7)throw Error('Eixo da cadeia não horizontal: '+rotulo);
         if(eixoInicial&&pos[eixoInicial.a]&&pos[eixoInicial.b]&&pos[eixoInicial.a].x<=pos[eixoInicial.b].x)throw Error('Meia-volta perdida: '+rotulo);
         const lados=DM.ladosAdicao(S,pos);
         // A posição original antes da organização pode ter reagente de outro lado.
         if(rotulo!=='inicial-horizontal'&&lados&&lados.componentes.some(c=>!c.direita))throw Error('Bancada/resultado: reagente à esquerda '+rotulo+' '+JSON.stringify(lados));
         orientacoes.push({etapa:rotulo,eixo:eixo?{a:eixo.a,b:eixo.b,ang:eixo.ang}:null,caixa,lados});
       }
       const basePos=DM.posicoesIniciais(m.mod.inicio,m.reacao.substrato,false);
       const horizontalPos=DM.posicoesIniciais(m.mod.inicio,m.reacao.substrato,false,{eixoHorizontal:true});
       const novoPos=DM.girarOrganico180(m.mod.inicio,horizontalPos);
       const eixoInicial=DM.eixoCadeia(m.mod.inicio,horizontalPos),refInicial=DM.referenciaAdicao(m.mod.inicio,horizontalPos);
       if(!M.organico(m.mod.inicio).every(id=>Math.abs(novoPos[id].x+horizontalPos[id].x-2*refInicial.x)<1e-7&&Math.abs(novoPos[id].y+horizontalPos[id].y-2*refInicial.y)<1e-7))throw Error('Meia-volta não preservou geometria');
       orientacoes.push({etapa:'original',caixa:DM.caixaOrganica(m.mod.inicio,basePos),eixo:DM.eixoCadeia(m.mod.inicio,basePos)});
       verificarEixo(m.mod.inicio,novoPos,'inicial-horizontal');
       verifica(m.mod.inicio,novoPos,'inicial');
       // Renderizar as duas orientações do MESMO substrato, com todos os H.
       // Mesma escala, sem reagentes, sem compactação, sem alterar a bancada.
       const idsOrg=M.organico(m.mod.inicio);
       for(const [tag,src] of [['orientacao-original',basePos],['orientacao-horizontal',horizontalPos],['orientacao-180',novoPos],['ligacoes-compactas',novoPos]]){
         const pos=Object.fromEntries(idsOrg.map(id=>[id,src[id]])),cv=document.createElement('canvas');cv.width=W;cv.height=H;
         const ctx=cv.getContext('2d'),P=Q3.Desenho.paleta();ctx.fillStyle=P.fundo;ctx.fillRect(0,0,W,H);
         const area={x:20,y:20,w:W-40,h:H-40},normal=DM.transformar([pos],area,Math.min(84,(W-40)/7),null),tf=tag==='ligacoes-compactas'?DM.transformarDenso(normal,area):normal;
         const geo=DM.desenhar(ctx,m.mod.inicio,pos,area,P,{transform:tf});
         if(tag==='ligacoes-compactas'){
           if(geo.esc>normal.esc+1e-7||geo.esc<normal.esc*.88-1e-7||geo.escFonte!==normal.esc)throw Error('Densidade fora do limite');
           orientacoes.push({etapa:tag,escala:geo.esc,fonte:geo.escFonte,reducao:1-geo.esc/geo.escFonte});
         }
         bancadas.push({etapa:tag,png:cv.toDataURL('image/png').split(',')[1]});
       }
       if(modelo==='hx'){
         // Verifica a orientação em toda a biblioteca de adição, sem criar
         // experimentos nem alterar o relatório corrente.
         const biblioteca=m.cfg.biblioteca.map(r=>{
           const mod=M.modelos[r.modelo](r.substrato,r.catalisadores?m.cat:r.reagente);
           if(!mod.inicio)return {id:r.id,ignorado:true};
           const antes=DM.posicoesIniciais(mod.inicio,r.substrato,false),horizontal=DM.posicoesIniciais(mod.inicio,r.substrato,false,{eixoHorizontal:true}),depois=DM.girarOrganico180(mod.inicio,horizontal),e=DM.eixoCadeia(mod.inicio,depois);
           if(e&&Math.abs(depois[e.a].y-depois[e.b].y)>1e-7)throw Error('Biblioteca: eixo inclinado '+r.id);
           const organizado=DM.organizarAdicao(mod.inicio,depois,nome==='mobile'?.65:1.45).pos,lados=DM.ladosAdicao(mod.inicio,organizado);
           if(lados&&lados.componentes.some(c=>!c.direita))throw Error('Biblioteca: reagente à esquerda '+r.id);
           return {id:r.id,eixo:!!e,antes:DM.caixaOrganica(mod.inicio,antes),depois:DM.caixaOrganica(mod.inicio,depois),lados};
         });
         console.log('eixos-biblioteca',JSON.stringify(biblioteca));
         orientacoes.push({biblioteca});
       }
       // Captura da composição completa, com reagentes visíveis e escala
       // idêntica à utilizada no teste de mecanismo, antes das setas.
       const cv0=document.createElement('canvas');cv0.width=W;cv0.height=H;
       const cx0=cv0.getContext('2d'),p0=Q3.Desenho.paleta();
       cx0.fillStyle=p0.fundo;cx0.fillRect(0,0,W,H);m.desenhar(cx0,W,H);
       verificarEixo(m.hist[0].S,m.hist[0].pos,'bancada-inicial');
       bancadas.push({etapa:'composicao-inicial',png:cv0.toDataURL('image/png').split(',')[1]});
       let etapa=0;
       if(modelo==='hidratacao'){
         const S=m.hist[0].S,pos=m.hist[0].pos,aguas=DM.aguasLivres(S),antes=JSON.stringify([S,pos]);
         if(aguas.length<2)throw Error('Fixture não possui águas livres');
         const cv=document.createElement('canvas');cv.width=W;cv.height=H;const ctx=cv.getContext('2d');
         const capturar=(sufixo)=>{ctx.fillStyle=Q3.Desenho.paleta().fundo;ctx.fillRect(0,0,W,H);m.desenhar(ctx,W,H);bancadas.push({etapa:sufixo,png:cv.toDataURL('image/png').split(',')[1]});};
         // Renderizar antes de gravar a posição: a primeira orientação da tela é legítima.
         capturar('compactada');
         if(m._geo.gruposCompactos[0].n!==aguas.length)throw Error('Agrupamento inicial incorreto');
         const estado=JSON.stringify(m.hist[0].S),ids=aguas[0].ids;
         if(!m.acao('ad-agua:'+aguas[0].id))throw Error('Expansão individual falhou');
         capturar('uma-expandida');
         if(!ids.every(id=>m._geo.encaixes.atomos.some(x=>x.at===id)))throw Error('Água expandida sem encaixes');
         if(!m.acao('ad-agua:todas'))throw Error('Expansão coletiva falhou');
         capturar('expandida');
         if(m._geo.gruposCompactos.length)throw Error('Águas ainda compactas');
         if(!m.acao('ad-agua:todas'))throw Error('Recompactação falhou');
         capturar('recompactada');
         if(JSON.stringify(m.hist[0].S)!==estado)throw Error('Expansão alterou química');
       }
       for(const p of m.mod.passos||[]){
         etapa++;
         m.setas=JSON.parse(JSON.stringify(p.setas)).map((s,i)=>Object.assign(s,{k:i%2?.35:-.35}));
         const canvas=document.createElement('canvas');canvas.width=W;canvas.height=H;
         const ctx=canvas.getContext('2d'),P=Q3.Desenho.paleta(),original=DM.seta,curvas=[],formas=[];
         // Captura do próprio renderizador da bancada, com a seta já consolidada.
         ctx.fillStyle=P.fundo;ctx.fillRect(0,0,W,H);
         m.setas.forEach(s=>s.nasce=performance.now()-1000);
         DM.seta=function(...args){curvas.push(args[7]);formas.push(args[10]);return original.apply(this,args);};
         try{m.desenhar(ctx,W,H);}finally{DM.seta=original;}
         bancadas.push({etapa,png:canvas.toDataURL('image/png').split(',')[1]});
         const topo=m.hist.at(-1),plano=m._planoSetas(topo.S,topo.pos,m.setas,m._escalaRotas());
         verificarEixo(topo.S,topo.pos,'etapa-'+etapa);
         if(curvas.length!==plano.length||plano.some((r,i)=>Math.abs(r.curva-curvas[i])>1e-6||JSON.stringify(r.forma)!==JSON.stringify(formas[i])))throw Error('Bancada não usa o plano comum');
         if(plano.some(r=>!r||!Number.isFinite(r.arqueamento)||r.forma[0]+r.forma[1]>.920001))throw Error('Geometria Bézier inválida');
         if(plano.some(r=>!r.pontosFinos||r.pontosFinos.length<97||r.pontosFinos.length>193||r.custoFino>r.antesFino+1e-6))throw Error('Amostragem fina inválida ou colisão aumentada');
         console.log('bezier-v4',nome,modelo,etapa,JSON.stringify(plano.map((r,i)=>({forma:r.forma,arco:r.arqueamento,ponta:r.colPonta,custo:r.custo,pontos:r.pontosFinos.length,custoFino:r.custoFino,antesFino:r.antesFino,saida:r.saida,chegada:r.chegada,separacao:plano.slice(0,i).reduce((s,p)=>s+DM.separacaoSetas(r,p),0)}))));
         if(m._geo.esc>m._geo.escFonte+1e-7||m._geo.esc<m._geo.escFonte*.88-1e-7)throw Error('Densidade da bancada inválida');
         const fonteCapturada=m._geo.escFonte,escCapturada=m._geo.esc;
         const posAntes=JSON.stringify(topo.pos);m.atualizar();
         if(JSON.stringify(topo.pos)!==posAntes)throw Error('Íon moveu com seta consolidada');
         if(!m.aplicar())throw Error('Passo recusado em '+reacao+': '+m.msg);
         if(m.anim){verifica(m.anim.depois,m.anim.posB,etapa);verificarEixo(m.anim.depois,m.anim.posB,'resultado-'+etapa);}
         if(m.anim)m.acao(m.cfg.pref+'-pular');
         const r=QRel.ativo('SIRO',null,false),escolha=r.registros.filter(x=>x.tipo==='passo').at(-1).escolha;
         if(!escolha.rotas||escolha.rotas.some((r,i)=>Math.abs(r[1]-curvas[i])>1e-6)||escolha.rotaVersao!==4||JSON.stringify(escolha.formasRotas)!==JSON.stringify(formas))throw Error('Relatório não registrou as curvas da bancada');
         if(escolha.escalaFonte!==fonteCapturada||escolha.escalaRotas!==escCapturada)throw Error('Tipografia do relatório divergiu da bancada');
         const comp=DM.compactarAgua(escolha.S,escolha.pos,escolha.setas,escolha.aguasAbertas);
         if(!escolha.compactacao||comp.grupos.length!==m._geo.gruposCompactos.length)throw Error('Compactação divergente da bancada');
         const fig=new DOMParser().parseFromString(RelatorioSIRO.figura(escolha,'paridade',QRel.esc),'text/html').querySelector('[data-siro-rotas]');
         if(!fig||JSON.parse(fig.dataset.siroRotas).some((r,i)=>Math.abs(Number(r[1])-curvas[i])>.001)||JSON.stringify(JSON.parse(fig.dataset.siroFormas))!==JSON.stringify(formas))throw Error('SVG divergiu da bancada');
         if(fonteCapturada>escCapturada&&Math.abs(Number(fig.dataset.siroDensidade)-escCapturada/fonteCapturada)>.001)throw Error('Densidade SVG divergente');
       }
       const r=QRel.ativo('SIRO',null,false),d=QRel.descritorAtividade(r);
       if(!d)throw Error('Atividade não disponível: '+reacao);
       QRel.autoral(r.id,'observacoes','TEXTO ORIGINAL DO ALUNO');
       QRel.abrir('SIRO');
       return {id:r.id,tipos:d.tipos.map(x=>x.id),registros:JSON.stringify(r.registros),produto:r.registros.filter(x=>x.tipo==='resultado').at(-1).produto,modelo,layout,bancadas,orientacoes};
     },{reacao,modelo,nome});
     for(const b of fixture.bancadas)fs.writeFileSync('siro-capturas/'+nome+'-bancada-'+modelo+'-etapa-'+b.etapa+'.png',Buffer.from(b.png,'base64'));
     fs.writeFileSync('siro-capturas/'+nome+'-disposicao-'+modelo+'.json',JSON.stringify(fixture.layout,null,2));
     console.log('disposicao-adicao',nome,JSON.stringify({modelo,layout:fixture.layout}));
     fs.writeFileSync('siro-capturas/'+nome+'-orientacao-'+modelo+'.json',JSON.stringify(fixture.orientacoes,null,2));
     console.log('orientacao-adicao',nome,JSON.stringify({modelo,orientacoes:fixture.orientacoes.filter(x=>!x.biblioteca)}));
     assert.ok(fixture.tipos.includes('texto')&&fixture.tipos.includes('produto'));
     assert.equal(fixture.tipos.includes('setas'),modelo!=='hidrogenacao');
     assert.ok(await page.locator('[data-qrel-preparar]').count());
     // Usar a interface real para configurar e visualizar.
     await page.locator('[data-qrel-preparar] summary').click();
     await page.locator('[data-prep-campo="observacoes"]').selectOption('omitir');
     await page.locator('[data-prep-linhas="analise"]').fill('8');
     await page.locator('[data-prep-linhas="analise"]').press('Tab');
     await page.locator('[data-prep-campo="conclusao"]').selectOption('texto');
     await page.locator('[data-prep-texto="conclusao"]').fill('Orientação do professor: justifique com evidências.');
     await page.locator('[data-prep-texto="conclusao"]').press('Tab');
     for(const tipo of fixture.tipos){
       await page.locator('[data-prep-tipo]').selectOption(tipo);
       await page.locator('[data-q="previa-atividade"]').click();
       const doc=page.locator('.qrel-doc[data-modo="analise"]');
       assert.equal(await doc.count(),1);
       assert.equal(await doc.locator('[data-qrel-escrita="analise"] .qrel-linha-resposta').count(),8);
       assert.equal(await doc.locator('[data-qrel-escrita="observacoes"]').count(),0);
       assert.ok((await doc.innerText()).includes('Orientação do professor'));
       assert.ok(!(await doc.innerText()).includes('TEXTO ORIGINAL DO ALUNO'));
       if(tipo==='produto'){
         assert.equal(await doc.locator('[data-siro-lacuna="produto"]').count(),1);
         assert.ok(!(await doc.innerText()).includes(fixture.produto),'Produto vazou na atividade');
       }
       if(tipo==='setas'){
         assert.ok(await doc.locator('.siro-rel-instrucao-setas').count()>0);
         assert.equal(await doc.locator('[data-siro-rotas]').count(),0,'Lacuna de setas revelou trajetórias');
         assert.equal(await doc.locator('[data-siro-quadro="etapa"] [data-siro-aguas]').count(),0,'Compactação revelou a espécie da resposta');
       }else{
         const rotas=await doc.locator('[data-siro-rotas]').evaluateAll(es=>es.flatMap(e=>JSON.parse(e.dataset.siroRotas)));
         for(const [a,b,antes,depois] of rotas){assert.equal(Math.sign(Number(a)),Math.sign(Number(b)));assert.ok(Number(depois)<=Number(antes)+.001);}
         console.log('rotas-atividade',nome,JSON.stringify({modelo,tipo,rotas}));
       }
       if(tipo==='intermediario')assert.ok(await doc.locator('[data-siro-lacuna="intermediario"]').count()>0);
       assert.ok(await doc.locator('.siro-rel-svg').count()>0);
       if(modelo==='hidratacao'&&tipo==='texto')assert.ok(await doc.locator('[data-siro-aguas="2"]').count()>0,'Atividade sem grupo de duas águas');
       assert.equal(await doc.locator('.siro-rel-linha-inversa').count(),0,'Ordem de leitura invertida');
       await doc.locator('.siro-rel-sequencia').screenshot({path:'siro-capturas/'+nome+'-atividade-'+modelo+'-'+tipo+'.png'});
       if(nome==='desktop'){
         await page.evaluate(()=>{window.print=()=>{};});
         await page.locator('[data-q="imprimir-atividade"]').click();
         await page.waitForSelector('#qrel-print',{state:'attached'});
         await page.emulateMedia({media:'print'});
         const arquivo='siro-capturas/atividade-'+modelo+'-'+tipo+'.pdf';
         await page.pdf({path:arquivo,format:'A4',printBackground:true,preferCSSPageSize:true});
         const texto=execFileSync('pdftotext',[arquivo,'-'],{encoding:'utf8'}).replace(/\s+/g,' ');
         assert.ok(texto.includes('Atividade de análise experimental')&&texto.includes('Orientação do professor'));
         assert.ok(!texto.includes('TEXTO ORIGINAL DO ALUNO'));
         if(tipo==='produto')assert.ok(!texto.includes(fixture.produto));
         await page.evaluate(()=>window.dispatchEvent(new Event('afterprint')));
         await page.emulateMedia({media:'screen'});
       }
       await page.locator('[data-q="previa-atividade"]').click();
     }
     const dados=await page.evaluate(id=>({registros:JSON.stringify(QRel.obter(id).registros),observacoes:QRel.obter(id).autoral.observacoes}),fixture.id);
     assert.equal(dados.registros,fixture.registros);
     assert.equal(dados.observacoes,'TEXTO ORIGINAL DO ALUNO');
     console.log('atividade-adicao',nome,JSON.stringify({modelo,tipos:fixture.tipos,originalPreservado:true}));
     await page.evaluate(()=>QRel.fechar());
   }
   await page.close();
  }
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
