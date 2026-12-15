/* ═══════════════════════════════════════════════════════════════
   CAMADA: SIMULAÇÃO
   ARQUIVO: js/simulation/relatorio-siro.js (SIRO · adaptador do relatório)
   ═══════════════════════════════════════════════════════════════

   O QUE FAZ
   Liga o SIRO ao relatório compartilhado da raiz (relatorio-core.js).
   Duas tarefas:
     A) REGISTRAR o que o aluno faz (tentativas, setas, passos,
        recusas, consulta à literatura, resultado).
     B) MOSTRAR isso no relatório (as seções do SIRO).

   COMO REGISTRA SEM MEXER NOS OUTROS ARQUIVOS
   Em vez de editar modulo-mecanismo.js, este arquivo "envolve" alguns
   métodos da classe: guarda o original, chama-o e, DEPOIS, anota o que
   aconteceu. Por isso este arquivo carrega depois de modulo-mecanismo.js
   e modulo-combustao.js. Se um dia ele for removido do index.html, o
   simulador continua igual — só deixa de gerar relatório.

   REGRAS
     - NUNCA quebrar o simulador: todo registro fica dentro de try/catch
       e o resultado do método original é sempre devolvido intacto.
     - O relatório só guarda o que o aluno FEZ. Escolher uma reação na
       lista, sozinho, não cria tentativa; a primeira seta, o aplicar, a
       consulta à literatura (etc.) é que abrem a tentativa.
     - UM EXPERIMENTO por relatório ativo. Antes de substituir um registro,
       pedir confirmação; cancelar preserva o relatório e impede a ação.
     - Navegar entre módulos sem experimentar não apaga o relatório.
   ═══════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  if (!window.QRel || typeof ModuloMecanismo === 'undefined') return;

  var SIM = 'SIRO';
  var BASE = {
    origem: 'livre',
    proposta: {
      titulo: 'Mecanismos de reações orgânicas com setas de elétrons',
      objetivo: 'Prever, com setas de elétrons, como cada reação acontece e comparar o seu caminho com o mecanismo da literatura.',
      pergunta: 'Para cada reação: quais ligações se rompem e quais se formam, em que ordem, e qual é o produto?'
    }
  };

  /* ═══ A) REGISTRAR ═══════════════════════════════════════════ */
  function reg(tipo, dados) { return QRel.registrar(SIM, tipo, dados, BASE); }

  /* o número da tentativa em curso, lido do próprio relatório (sobrevive a recarregar a página) */
  function nTent() {
    var r = QRel.ativo(SIM, BASE, false), n = 0;
    if (r) r.registros.forEach(function (x) { if (x.tipo === 'tentativa' && Number.isSafeInteger(x.n) && x.n>0) n=Math.max(n,x.n); });
    return n;
  }
  function condicoes(self) {
    var c = {};
    if (self.reacao && self.reacao.catalisadores && Q3.Mecanismo.CATALISADORES[self.cat]) c.catalisador = Q3.Mecanismo.CATALISADORES[self.cat].nome;
    if (self.cfg && self.cfg.pref === 'cb') { c.ar = self.ar === 'pouco' ? 'pouco ar (incompleta)' : 'ar suficiente (completa)'; }
    return c;
  }
  /* Evidência imutável: grafo e geometria reais, com origem/destino de cada seta. */
  function cena(S,pos,setas,escala,abertas,compactar,escFonte) {
    try {
      if (!S || !pos) return null;
      var c=JSON.parse(JSON.stringify({S:S,pos:pos,setas:(setas||[]).map(function(s){
        return {n:s.n,de:s.de,para:s.para,k:s.k,completada:!!s.completada,sugerida:!!s.sugerida,parEscolhido:s.parEscolhido};
      })}));
      var ad=compactar===true||(Number.isFinite(escala)&&escala>0&&escala<=200);
      var DM=Q3.DesenhoMecanismo,comp=null;
      if(ad){c.compactacao=true;c.aguasAbertas=(abertas||[]).slice();comp=DM.compactarAgua(c.S,c.pos,c.setas,c.aguasAbertas);}
      if(ad&&Number.isFinite(escFonte)&&escFonte>0&&escFonte<=200){
        if(!(Number.isFinite(escala)&&escala>0&&escala<=200)){
          var tf=DM.transformarDenso({esc:escFonte,ox:0,oy:0},{x:0,y:0,w:0,h:0});escala=tf.esc;
        }
        if(escFonte>=escala-1e-7&&escFonte<=escala/.88+1e-7){c.escalaFonte=escFonte;c.escalaRotas=escala;}
      }
      if(Number.isFinite(escala)&&escala>0&&escala<=200&&c.setas.length){
        c.escalaRotas=escala;
        var geo=DM.geometriaSetas(c.S,c.pos,escala,comp,c.escalaFonte);
        var plano=DM.planejarSetas(geo,c.setas,function(s,enc){return ModuloMecanismo.prototype._pontos(s,enc);},4);
        c.rotaVersao=4;
        c.rotas=plano.map(function(r){return r?[r.original,r.curva,r.antes,r.custo]:null;});
        c.formasRotas=plano.map(function(r){return r?r.forma:null;});
      }
      return c;
    } catch(e) { return null; }
  }
  function cenaAtual(self,setas) {
    var h=self.hist&&self.hist[self.hist.length-1];
    return h?cena(h.S,h.pos,setas,self.cfg.pref==='ad'?self._escalaRotas():null,self._aguasAbertas,self.cfg.pref==='ad',self.cfg.pref==='ad'?self._escalaFonteRotas():null):null;
  }
  function relAtual(self) {
    var r=QRel.ativo(SIM,BASE,false);
    return !!(r&&self.__relAberta&&r.id===self.__relId);
  }
  /* Guardar antes de executar a ação, nunca depois de misturar os dados.
     Um relatório importado/reaberto não é associado automaticamente a uma
     nova instância do experimento: o aluno decide se quer substituí-lo. */
  function autorizar(self,reinicio){
    var r=QRel.ativo(SIM,BASE,false);
    if(!r)return true;
    if(!reinicio&&relAtual(self))return true;
    var temDados=r.registros.length>0||Object.keys(r.autoral||{}).some(function(k){return !!r.autoral[k];})||
      Object.keys(r.identificacao||{}).some(function(k){return k!=='data'&&!!r.identificacao[k];});
    if(!temDados)return true;
    if(typeof window.confirm!=='function'||!window.confirm('Já existe um relatório de experimento. Deseja apagar o relatório atual e iniciar um novo? Se quiser guardá-lo, cancele e baixe o arquivo JSON antes.'))return false;
    QRel.remover(r.id);QRel.novo(SIM,BASE);
    self.__relAberta=false;
    return true;
  }
  /* abre a tentativa na PRIMEIRA ação do aluno desde o último recomeço */
  function garantir(self) {
    if (relAtual(self)) return self.__relTent;
    var rel=QRel.ativo(SIM,BASE,true);
    if(rel.registros.some(function(r){return r.tipo==='tentativa';}))throw Error('Novo experimento não autorizado');
    self.__relAberta = true; self.__relId=rel.id;
    var n = nTent() + 1; self.__relTent = n;       // o nº fica na instância: cada módulo sabe qual é a SUA tentativa
    reg('tentativa', {
      n: n, modulo: self.cfg.nome, moduloId: self.cfg.pref, reacaoId: self.reacao ? self.reacao.id : null,
      reacao: self.reacao ? self.reacao.nome : '—', condicoes: condicoes(self),
      modelo:self.reacao&&self.reacao.modelo, substrato:self.reacao&&self.reacao.nomeSubstrato,
      inicial:cenaAtual(self,[]), passoInicial:self.hist?Math.max(0,self.hist.length-1):0
    });
    return n;
  }
  /* guarda sem exceção: relatório nunca derruba o simulador */
  function seguro(fn) { try { fn(); } catch (e) { /* silêncio de propósito */ } }

  function resultadoDe(self, S, extra) {
    var pr = self._produto(S);
    var d = {
      tent: self.__relTent, produto: pr.nome || null, formula: pr.formula || null,
      classificacao: pr.classe && pr.classe.tipo ? pr.classe.tipo : null,   // (não pode se chamar "tipo": é o nome do tipo do registro)
      literatura: pr.literatura || null,
      igualLiteratura: typeof pr.igualLiteratura === 'boolean' ? pr.igualLiteratura : null,
      lateral: !!pr.lateral
    };
    if (extra) Object.keys(extra).forEach(function (k) { d[k] = extra[k]; });
    return d;
  }

  /* ── envolver um método de uma classe ── */
  function envolver(Classe, nome, depois) {
    var original = Classe.prototype[nome];
    if (typeof original !== 'function') return;
    Classe.prototype[nome] = function () {
      var args = arguments, pre = null;
      if(depois.permitir){
        try{if(!depois.permitir.call(this,args))return false;}catch(e){return false;}
      }
      try { pre = depois.antes ? depois.antes.call(this, args) : null; } catch (e) { pre = null; }
      var r = original.apply(this, args);
      try { if (depois.apos) depois.apos.call(this, r, args, pre); } catch (e) { /* ok */ }
      return r;
    };
  }

  /* ativar(): o módulo carrega a 1ª reação sozinho — isso NÃO é uma escolha do aluno */
  envolver(ModuloMecanismo, 'ativar', {
    antes: function () { this.__auto = true; },
    apos: function () { this.__auto = false; }
  });

  /* carregar(): nova reação → a tentativa só abre na 1ª ação. Hidrogenação (sem setas) já mostra o produto: é o experimento inteiro. */
  function aoCarregar(r) {
    if (!r) return;
    this.__relAberta = false;
    if (!this.__auto && this.estado === 'semSetas' && this.mod && this.mod.produto) {
      garantir(this);
      reg('resultado', resultadoDe(this, this.mod.produto, { semSetas:true, estrutura:cena(this.mod.produto,this.pos[0],[],null,[],this.cfg.pref==='ad',this.cfg.pref==='ad'?64:null), explica:this.mod.explica }));
    }
  }
  function permitirCarga(args){
    if(this.__auto)return true;
    var existe=this._todas().some(function(r){return r.id===args[0];});
    return !existe||autorizar(this,true);
  }
  envolver(ModuloMecanismo,'carregar',{permitir:permitirCarga,apos:aoCarregar});
  if(typeof ModuloCombustao!=='undefined')envolver(ModuloCombustao,'carregar',{permitir:permitirCarga,apos:aoCarregar});

  /* seta desenhada (por arrasto ou por toque) */
  envolver(ModuloMecanismo, '_acrescentar', {
    permitir:function(args){return (args[0].at&&args[1].at&&args[0].at===args[1].at)||autorizar(this,false);},
    antes: function () { return this.setas.length; },
    apos: function (r, args, antes) {
      if (!r || this.setas.length <= antes) return;
      var n=garantir(this),s=this.setas[this.setas.length-1];
      // O átomo pode ter vários pares isolados: conservar o encaixe efetivamente escolhido.
      if(s.de.at&&this._geo&&this._geo.encaixes&&args[0]){
        var f=args[0].viaCarga||args[0],pares=this._geo.encaixes.pares.filter(function(p){return p.at===s.de.at;});
        var i=pares.findIndex(function(p){return p===f||(p.x===f.x&&p.y===f.y&&!!p.radical===!!f.radical);});
        if(i>=0)s.parEscolhido=i;
      }
      reg('seta', { tent:n, desc:this._descSeta(s), farpa:s.n===1, escolha:cenaAtual(this,this.setas) });
    }
  });

  /* aplicar as setas: passo aceito OU recusado pela química (com o motivo) */
  envolver(ModuloMecanismo, 'aplicar', {
    permitir:function(){return this.estado!=='lab'||this.lit||this.anim||!this.setas.length||autorizar(this,false);},
    antes: function () {
      var self = this, podia = this.estado === 'lab' && !this.lit && !this.anim && this.setas.length > 0;
      var usadas = podia ? this.setas.map(function (s) { return self._descSeta(s); }) : [];
      this.__relSetas = usadas;
      this.__relEscolha = podia?cenaAtual(this,this.setas):null;
      return { podia:podia, usadas:usadas, escolha:this.__relEscolha };
    },
    apos: function (ok, args, pre) {
      if (!pre || !pre.podia) return;
      if (!ok && this.msg) { reg('recusa', { tent: garantir(this), setas:pre.usadas, motivo:this.msg, escolha:pre.escolha }); }
    }
  });

  /* o passo só vale quando a animação termina (é aí que o motor grava o histórico) */
  envolver(ModuloMecanismo, '_animar', {
    antes: function (args) {
      var o = args[0], self = this;
      if (!o || o.uma || typeof o.aoFim !== 'function') return null;
      var fim=o.aoFim, usadas=this.__relSetas||[], escolha=self.__relEscolha;
      var n=garantir(self), idRel=self.__relId, motor=cena(o.antes,o.posA,o.setas,self.cfg.pref==='ad'?self._escalaRotas():null,self._aguasAbertas,self.cfg.pref==='ad',self.cfg.pref==='ad'?self._escalaFonteRotas():null);
      o.aoFim = function () {
        fim.call(this);
        seguro(function () {
          var topo = self.hist[self.hist.length - 1], desc = topo && topo.desc; if (!desc) return;
          if(!relAtual(self)||self.__relId!==idRel||self.__relTent!==n)return;
          reg('passo',{tent:n,n:self.hist.length-1,setas:usadas,resumo:(desc.itens||[]).slice(),estavel:!!desc.estavel,
            escolha:escolha,motor:motor,depois:cena(topo.S,topo.pos,[],null,[],self.cfg.pref==='ad',self.cfg.pref==='ad'?64:null),
            dH:Number.isFinite(desc.dH)?desc.dH:null,especies:desc.especies||[]});
          if(desc.estavel)reg('resultado',resultadoDe(self,topo.S,{estrutura:cena(topo.S,topo.pos,[],null,[],self.cfg.pref==='ad',self.cfg.pref==='ad'?64:null)}));
        });
      };
      return null;
    }
  });

  /* as ações do painel: literatura, catalisador, desfazer, limpar, voltar, recomeçar */
  envolver(ModuloMecanismo, 'acao', {
    permitir:function(args){
      var pre=this.cfg.pref+'-',a=String(args[0]||'');
      if(a.indexOf(pre)!==0)return true;a=a.slice(pre.length);
      if(a==='recomecar'||a.indexOf('cat:')===0)return autorizar(this,true);
      if(a==='literatura'&&this.mod&&this.mod.passos&&this.mod.passos.length)return autorizar(this,false);
      return true;
    },
    apos: function (r, args) {
      if (!r) return;
      var nome = String(args[0] || ''), pre = this.cfg.pref + '-', a = nome.indexOf(pre) === 0 ? nome.slice(pre.length) : '';
      if (a === 'literatura') { reg('literatura', { tent: garantir(this), evento: 'aberta' }); }
      else if (a === 'lit-proximo' && this.lit && this.lit.fim) { reg('literatura',{tent:garantir(this),evento:'concluida'}); }
      else if (a === 'desfazer' && relAtual(this)) { reg('seta-desfeita',{tent:this.__relTent,escolha:cenaAtual(this,this.setas)}); }
      else if (a === 'limpar' && relAtual(this)) { reg('setas-limpas',{tent:this.__relTent,escolha:cenaAtual(this,this.setas)}); }
      else if(a==='voltar'&&relAtual(this)){
        var h=this.hist[this.hist.length-1];
        reg('voltar',{tent:this.__relTent,n:this.hist.length-1,escolha:cenaAtual(this,[])});
        if(h&&h.desc&&h.desc.estavel)reg('resultado',resultadoDe(this,h.S,{estrutura:cenaAtual(this,[])}));
      }
      else if (a === 'recomecar') { this.__relAberta = false; }
      else if (a.indexOf('cat:') === 0) { this.__relAberta = false; }         // a cena reinicia com o novo catalisador
    }
  });
  if (typeof ModuloCombustao !== 'undefined') {
    envolver(ModuloCombustao, 'acao', {
      permitir:function(args){
        var pre=this.cfg.pref+'-ar:',a=String(args[0]||'');
        return a.indexOf(pre)!==0||(a.slice(pre.length)==='pouco'?'pouco':'suficiente')===this.ar||autorizar(this,true);
      },
      apos: function (r, args) {
        if (!r) return;
        var nome = String(args[0] || ''), pre = this.cfg.pref + '-';
        if (nome.indexOf(pre + 'ar:') === 0) this.__relAberta = false;           // o ar reinicia a cena
        else if (nome === pre + 'faisca') reg('faisca', { tent: garantir(this) });
      }
    });
  }

  if(typeof ModuloCombustao!=='undefined')envolver(ModuloCombustao,'acender',{
    permitir:function(){return this.estado!=='lab'||this.lit||this.anim||this._chamaAcesa()||autorizar(this,false);},
    apos:function(r){if(r&&!relAtual(this))garantir(this);}
  });
  envolver(ModuloMecanismo,'_soltarIon',{
    permitir:function(){return autorizar(this,false);},
    antes:function(){return this.setas.length;},
    apos:function(r,args,antes){
      if(this.setas.length<=antes)return;
      var n=garantir(this),s=this.setas[this.setas.length-1];
      reg('seta',{tent:n,desc:this._descSeta(s),farpa:s.n===1,escolha:cenaAtual(this,this.setas)});
    }
  });

  /* ═══ B) MOSTRAR ═════════════════════════════════════════════ */

  /* junta os registros soltos em "tentativas" — pelo número que cada registro carrega (tent),
     não pela ordem: o aluno pode alternar entre módulos e voltar à tentativa anterior */
  function agrupar(registros) {
    var tents=[],por=Object.create(null);
    registros.forEach(function (r) {
      if(!r||typeof r!=='object')return;
      if(r.tipo==='tentativa'){
        if(!Number.isSafeInteger(r.n)||r.n<=0||por[r.n])return;
        var nova = { n: r.n, t: r.t, modulo:r.modulo,moduloId:r.moduloId,modelo:r.modelo,substrato:r.substrato,inicial:r.inicial,passoInicial:r.passoInicial,reacao:r.reacao,condicoes:r.condicoes||{},setas:0,farpas:0,desfeitas:0,recusas:[],passos:[],vigentes:[],pendente:null,pendenteRecusada:false,
                     literaturaAbertaAntes: null, literatura: 0, resultado: null, faisca: false, voltas: 0 };
        por[r.n] = nova; tents.push(nova); return;
      }
      var atual=Number.isSafeInteger(r.tent)?por[r.tent]:null;if(!atual)return;
      if(r.tipo==='seta'){atual.setas++;if(r.farpa)atual.farpas++;atual.pendente=r.escolha||null;atual.pendenteRecusada=false;}
      else if(r.tipo==='seta-desfeita'||r.tipo==='setas-limpas'){atual.desfeitas++;atual.pendente=r.escolha||null;atual.pendenteRecusada=false;}
      else if(r.tipo==='recusa'){atual.recusas.push(r);atual.pendenteRecusada=true;}
      else if(r.tipo==='passo'){atual.passos.push(r);atual.vigentes.push(r);atual.pendente=null;}
      else if(r.tipo==='voltar'){atual.voltas++;atual.vigentes.pop();atual.resultado=null;atual.pendente=null;}
      else if (r.tipo === 'faisca') atual.faisca = true;
      else if (r.tipo === 'literatura') {
        if(r.evento==='aberta'){atual.literatura++;atual.pendente=null;if(atual.literaturaAbertaAntes===null)atual.literaturaAbertaAntes=!atual.resultado;}   // consultou ANTES de concluir?
      }
      else if (r.tipo === 'resultado') atual.resultado = r;
    });
    return tents;
  }

  function condTxt(c, esc) { var p = []; if (c.catalisador) p.push(c.catalisador); if (c.ar) p.push(c.ar); return p.length ? esc(p.join(' · ')) : '—'; }
  function textoLit(t, esc) {
    var r = t.resultado, consulta;
    if (!t.literatura) consulta = 'não consultou';
    else consulta = t.literaturaAbertaAntes ? 'consultou antes de concluir' : 'consultou depois de concluir';
    var cmp = '';
    if (r) cmp = r.igualLiteratura === true ? '<span class="qrel-ok">igual à literatura</span>'
      : r.igualLiteratura === false ? '<span class="qrel-alerta">diferente da literatura' + (r.literatura ? ' (' + esc(r.literatura) + ')' : '') + '</span>' : '';
    return (cmp ? cmp + '<br>' : '') + esc(consulta);
  }

  /* Validação de dados importados antes de renderizar. Nenhum HTML do arquivo é executado. */
  function valida(c){
    if(!c||!c.S||!c.S.at||!c.S.lig||!c.pos||!Array.isArray(c.setas)||c.setas.length>128)return false;
    var ids=Object.keys(c.S.at),ligs=Object.keys(c.S.lig),tem=function(id){return typeof id==='string'&&ids.indexOf(id)>=0;};
    var inteiro=function(n,min,max){return Number.isInteger(n)&&n>=min&&n<=max;};
    if(!ids.length||ids.length>256||ligs.length>512)return false;
    if(!ids.every(function(id){var a=c.S.at[id],p=c.pos[id];return /^[A-Za-z0-9_]{1,40}$/.test(id)&&! /^(constructor|prototype|__proto__)$/.test(id)&&a&&/^(H|C|N|O|F|Cl|Br|I|S|P|B)$/.test(a.el)&&inteiro(a.nb,0,24)&&inteiro(a.hImp,0,8)&&p&&Number.isFinite(p.x)&&Number.isFinite(p.y)&&Math.abs(p.x)<10000&&Math.abs(p.y)<10000;}))return false;
    if(!ligs.every(function(k){var p=k.split('|');return p.length===2&&p.every(tem)&&inteiro(c.S.lig[k],0,8);}))return false;
    function extremo(x){return x&&(tem(x.at)||(Array.isArray(x.lig)&&x.lig.length===2&&x.lig.every(tem)));}
    return c.setas.every(function(s){return s&&(s.n===1||s.n===2)&&extremo(s.de)&&extremo(s.para)&&(s.k==null||Number.isFinite(s.k)&&Math.abs(s.k)<=2)&&(s.parEscolhido==null||inteiro(s.parEscolhido,0,24));});
  }
  /* Contexto vetorial: o mesmo desenhista químico do SIRO, sem capturar pixels.
     O enquadramento inclui TODOS os traços, rótulos, cargas, pares e pontas.
     Não há dependência de tema, resolução, canvas visível ou tamanho da janela. */
  function ContextoSVG(){
    this.elementos=[];this.caixa=[Infinity,Infinity,-Infinity,-Infinity];this.pilha=[];
    this.fillStyle='#142130';this.strokeStyle='#142130';this.lineWidth=1;this.lineCap='round';this.lineJoin='round';
    this.globalAlpha=1;this.font='600 18px system-ui';this.textAlign='center';this.textBaseline='middle';this.dash=[];
    this.beginPath();
  }
  var CP=ContextoSVG.prototype;
  var CAMPOS=['fillStyle','strokeStyle','lineWidth','lineCap','lineJoin','globalAlpha','font','textAlign','textBaseline','dash'];
  function num(v){if(!Number.isFinite(v))throw Error('coordenada inválida');return String(Math.round(v*1000)/1000);}
  CP.save=function(){var self=this;this.pilha.push(CAMPOS.map(function(k){return self[k];}));};
  CP.restore=function(){var self=this,v=this.pilha.pop();if(v)CAMPOS.forEach(function(k,i){self[k]=v[i];});};
  CP.setLineDash=function(d){this.dash=d.slice();};
  CP.beginPath=function(){this.traco=[];this.pontos=[];};
  CP.moveTo=function(x,y){this.traco.push('M'+num(x)+' '+num(y));this.pontos.push([x,y]);};
  CP.lineTo=function(x,y){this.traco.push('L'+num(x)+' '+num(y));this.pontos.push([x,y]);};
  CP.closePath=function(){this.traco.push('Z');};
  CP.arc=function(x,y,r,a,b){
    if(Math.abs(b-a-2*Math.PI)>0.0001||r<0)throw Error('arco não suportado');
    this.traco.push('M'+num(x+r)+' '+num(y)+' A'+num(r)+' '+num(r)+' 0 1 0 '+num(x-r)+' '+num(y)+' A'+num(r)+' '+num(r)+' 0 1 0 '+num(x+r)+' '+num(y)+' Z');
    this.pontos.push([x-r,y-r],[x+r,y+r]);
  };
  CP.limite=function(x,y,m){var b=this.caixa;b[0]=Math.min(b[0],x-m);b[1]=Math.min(b[1],y-m);b[2]=Math.max(b[2],x+m);b[3]=Math.max(b[3],y+m);};
  CP.emitir=function(tag,attrs,txt){this.elementos.push({tag:tag,attrs:attrs,txt:txt});};
  CP.pintar=function(stroke){
    var self=this;if(!this.traco.length)return;
    this.pontos.forEach(function(p){self.limite(p[0],p[1],stroke?self.lineWidth/2+1:1);});
    var a={d:this.traco.join(' '),fill:stroke?'none':this.fillStyle,opacity:num(this.globalAlpha)};
    if(stroke){a.stroke=this.strokeStyle;a['stroke-width']=num(this.lineWidth);a['stroke-linecap']=this.lineCap;a['stroke-linejoin']=this.lineJoin;if(this.dash.length)a['stroke-dasharray']=this.dash.map(num).join(' ');}
    this.emitir('path',a);
  };
  CP.stroke=function(){this.pintar(true);};CP.fill=function(){this.pintar(false);};
  CP.fillText=function(t,x,y){
    var f=this.font.match(/([0-9.]+)px/),size=f?Number(f[1]):18;
    var m=Math.max(size*.8,String(t).length*size*.48);this.limite(x,y,m);
    this.emitir('text',{x:num(x),y:num(y),'font-size':num(size),'font-family':'Arial, sans-serif','font-weight':/^700/.test(this.font)?'700':'600','text-anchor':'middle','dominant-baseline':'central',fill:this.fillStyle,opacity:num(this.globalAlpha)},String(t));
  };
  CP.svg=function(legenda,esc){
    var b=this.caixa,pad=12,x=b[0]-pad,y=b[1]-pad,w=b[2]-b[0]+pad*2,h=b[3]-b[1]+pad*2;
    if(!(w>0&&h>0))throw Error('figura vazia');
    var corpo=this.elementos.map(function(e){
      var a=Object.keys(e.attrs).map(function(k){return ' '+k+'="'+esc(e.attrs[k])+'"';}).join('');
      return '<'+e.tag+a+'>'+(e.txt==null?'':esc(e.txt))+'</'+e.tag+'>';
    }).join('');
    return '<svg xmlns="http://www.w3.org/2000/svg" class="siro-rel-svg" role="img" aria-label="'+esc(legenda)+'" viewBox="'+[x,y,w,h].map(num).join(' ')+'" width="'+num(w)+'" height="'+num(h)+'" style="display:block;width:auto;height:auto;max-width:100%;margin:auto;background:#fff"><rect x="'+num(x)+'" y="'+num(y)+'" width="'+num(w)+'" height="'+num(h)+'" fill="#fff"/>'+corpo+'</svg>';
  };
  function figura(c,legenda,esc,compacta,legivel){
    try{
      if(!valida(c)||!window.Q3)throw Error('sem cena');
      var ctx=new ContextoSVG(),DM=Q3.DesenhoMecanismo;
      var P={claro:true,fundo:'#fff',painel:'#fff',texto:'#142130',suave:'#405266',acento:'#205f35',
        elementos:{C:'#142130',H:'#142130',O:'#b3261e',N:'#1d4ed8',F:'#2f6f31',Cl:'#146c34',Br:'#7c4210',I:'#6b21a8',S:'#7a5c00'}};
      // Escala química constante; caixa de saída cresce apenas conforme o desenho real.
      var capturada=Number.isFinite(c.escalaRotas)&&c.escalaRotas>0&&c.escalaRotas<=200;
      legivel=!!(legivel||capturada);
      var escala=capturada?c.escalaRotas:64;
      var escFonte=Number.isFinite(c.escalaFonte)&&c.escalaFonte>=escala-1e-7&&c.escalaFonte<=Math.min(200,escala/.88+1e-7)?c.escalaFonte:escala;
      var comp=c.compactacao===true?DM.compactarAgua(c.S,c.pos,c.setas,Array.isArray(c.aguasAbertas)?c.aguasAbertas:[]):null;
      var geo=DM.desenhar(ctx,c.S,c.pos,{x:0,y:0,w:1,h:1},P,{transform:{esc:escala,escFonte:escFonte,ox:0,oy:0},rotas:legivel,compactacao:comp});
      var inferidas=0,sugeridas=0,ajustes=0,diagnostico=[];
      var refinar=c.rotaVersao===4?4:c.rotaVersao===3?3:c.rotaVersao===2,formas=[],plano=legivel?DM.planejarSetas(geo,c.setas,function(s,enc){return ModuloMecanismo.prototype._pontos(s,enc);},refinar):null;
      c.setas.forEach(function(s,i){
        var enc=refinar?DM.encaixesDaSeta(s,geo.encaixes,true):geo.encaixes;
        if(!refinar&&s.de.at&&Number.isInteger(s.parEscolhido)){
          var pares=enc.pares.filter(function(p){return p.at===s.de.at;});
          if(pares[s.parEscolhido])enc=Object.assign({},enc,{pares:enc.pares.filter(function(p){return p.at!==s.de.at;}).concat(pares[s.parEscolhido])});
        }
        var q=ModuloMecanismo.prototype._pontos(s,enc);if(!q||q.ok===false)throw Error('seta sem encaixe');
        var L=Math.hypot(q.x1-q.x0,q.y1-q.y0);
        // Não substituir o sentido do gesto pelo lado livre quando k já foi registrado.
        var k=s.k;
        if(k==null){k=0.32*DM.ladoLivre(geo.encaixes.atomos,q.x0,q.y0,q.x1,q.y1,0.32*L);inferidas++;}
        if(s.sugerida)sugeridas++;
        var curva=(k>=0?1:-1)*Math.max(18,Math.abs(k)*L);
        var forma=null;
        if(legivel){
          var rota=plano[i];if(!rota)throw Error('rota sem encaixe');
          // Registros novos guardam a decisão da bancada. Registros antigos
          // reproduzem a mesma rotina na escala padrão. Só aceitar metadados
          // compatíveis com a cena e a decisão recalculada.
          var salva=Array.isArray(c.rotas)&&c.rotas[i],dados=[rota.original,rota.curva,rota.antes,rota.custo];
          if(Array.isArray(salva)&&salva.length===4&&salva.every(function(x,j){return Number.isFinite(x)&&Math.abs(x-dados[j])<.001;}))dados=salva;
          if(Math.abs(dados[1]-dados[0])>.001)ajustes++;
          diagnostico.push(dados.map(num));curva=dados[1];
          if(refinar){forma=rota.forma;var salvaForma=Array.isArray(c.formasRotas)&&c.formasRotas[i];if(Array.isArray(salvaForma)&&salvaForma.length===4&&salvaForma.every(function(x,j){return Number.isFinite(x)&&Math.abs(x-forma[j])<.001;}))forma=salvaForma;formas.push(forma);}
        }
        ctx.save();if(s.completada)ctx.setLineDash([5,4]);
        // O halo branco do canvas apagava letras/traços no papel. No piloto
        // tipográfico, eliminar esse halo; a curva já procura uma rota livre.
        DM.seta(ctx,q.x0,q.y0,q.x1,q.y1,s.n,s.completada?'#74541c':P.acento,curva,1,legivel?null:P.fundo,forma);ctx.restore();
      });
      return '<figure class="siro-rel-fig"'+(capturada&&escFonte>escala?' data-siro-densidade="'+num(escala/escFonte)+'"':'')+(comp&&comp.grupos.length?' data-siro-aguas="'+comp.grupos[0].n+'"':'')+(refinar&&formas.length?' data-siro-formas="'+esc(JSON.stringify(formas))+'"':'')+(legivel&&diagnostico.length?' data-siro-rotas="'+esc(JSON.stringify(diagnostico))+'" data-siro-ajustes="'+ajustes+'"':'')+'><div class="siro-rel-molecula">'+ctx.svg(legenda,esc)+'</div><figcaption'+(compacta&&!inferidas&&!sugeridas?' class="siro-rel-legenda-redundante"':'')+'>'+esc(legenda)+(inferidas?' · '+inferidas+' seta(s) sem curvatura registrada: reconstrução automática.':'')+(sugeridas?' · '+sugeridas+' seta(s) sugerida(s) pelo simulador.':'')+'</figcaption></figure>';
    }catch(e){return '<p class="qrel-vazio">'+esc(legenda)+' — estrutura não registrada ou indisponível.</p>';}
  }
  var MODULOS=[['ad','Adição','Quais ligações e grupos foram adicionados?'],['el','Eliminação','Qual grupo saiu e onde se formou a insaturação?'],['sb','Substituição','Qual espécie atacou e qual grupo foi substituído?'],['cb','Combustão','Como a ignição e o oxigênio afetaram as espécies e a energia?']];
  var MODELOS={hx:'Hidro-halogenação',halogenacao:'Halogenação',hidratacao:'Hidratação',hidrogenacao:'Hidrogenação',desidratacao:'Desidratação',e2:'E2',sn1:'SN1',sn2:'SN2',radicalar:'Radicalar',aromatica:'Aromática',acetilacao:'Substituição acílica',combustao:'Combustão'};
  function itens(v,esc){return esc(Array.isArray(v)?v.join('; '):v||'');}
  function incluirRecusas(id){
    try{return window.sessionStorage.getItem('siro_rel_recusas_'+id)==='1';}catch(e){return false;}
  }
  function resumo(tents,esc,rel,modo){
    if(!tents.length)return '<p class="qrel-vazio">Nenhuma tentativa registrada. Use um módulo para iniciar.</p>';
    var fim=tents.filter(function(t){return t.resultado;});
    var h=tents.length===1?'<p>Experimento: <strong>'+esc(tents[0].reacao)+'</strong> · '+(fim.length?'resultado registrado':'em andamento')+'.</p>':'<p>Relatório anterior: '+tents.length+' experimentos registrados. Novos relatórios contêm somente um experimento.</p>';
    if(modo==='completo')h+='<label><input type="checkbox" data-siro-recusas="'+esc(rel.id)+'"'+(incluirRecusas(rel.id)?' checked':'')+'> Incluir tentativas e resultados adicionais na impressão (inclui recusas)</label>';
    return h;
  }
  // Duas cenas podem representar o mesmo intermediário, mesmo se o aluno
  // reposicionou um íon. Nunca substituímos as setas da escolha pelo gabarito.
  function chaveEstado(c){
    if(!c||!c.S||!c.S.at||!c.S.lig)return null;
    var a=Object.keys(c.S.at).sort().map(function(k){
      var v=c.S.at[k];return [k,v.el,v.nb,v.hImp,v.mol];
    });
    var l=Object.keys(c.S.lig).sort().filter(function(k){return c.S.lig[k]!==0;}).map(function(k){return [k,c.S.lig[k]];});
    return JSON.stringify([a,l]);
  }
  function mesmoEstado(a,b){var x=chaveEstado(a);return x!==null&&x===chaveEstado(b);}
  // Cada quadro contém uma estrutura real. O intermediário da etapa anterior
  // pode ser o reagente do quadro seguinte; não desenhá-lo duas vezes.
  // Em retornos/descontinuidades, mostrar os dois estados e separar os trechos.
  function quadros(t){
    var q=[],passos=t.passos;
    if(!passos.length){if(t.inicial)q.push({tipo:'inicio',cena:t.inicial});return q;}
    if(t.inicial&&!mesmoEstado(t.inicial,passos[0].escolha))q.push({tipo:'inicio',cena:t.inicial});
    passos.forEach(function(p,i){
      var desfeito=t.vigentes.indexOf(p)<0,seguinte=passos[i+1];
      var continua=!!(seguinte&&!desfeito&&t.vigentes.indexOf(seguinte)>=0&&mesmoEstado(p.depois,seguinte.escolha));
      q.push({tipo:'etapa',cena:p.escolha,p:p,n:i+1,desfeito:desfeito,liga:true,continua:continua});
      if(!continua)q.push({tipo:'resultado',cena:p.depois,n:i+1,desfeito:desfeito,final:!desfeito&&i===passos.length-1&&!!t.resultado});
    });
    return q;
  }
  /* Seta de reação: traço fino, ponta triangular cheia, distinta das
     setas curvas que representam o movimento dos elétrons. */
  function setaReacao(){
    return '<svg class="siro-rel-seta-reacao" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 16" aria-hidden="true"><path d="M2 8 H53" stroke="currentColor" stroke-width="1.3" fill="none"/><path d="M62 8 L50 3.5 L53 8 L50 12.5 Z" fill="currentColor"/></svg>';
  }
  function quadroHtml(q,esc,cb,legivel){
    var h='<div class="siro-rel-quadro'+(q.desfeito?' siro-rel-desfeito':'')+'" data-siro-quadro="'+q.tipo+'">';
    if(q.lacuna)return h+'<h5>'+esc(q.titulo||'Complete a estrutura')+'</h5><div class="siro-rel-lacuna" data-siro-lacuna="'+esc(q.lacuna)+'" aria-label="'+esc(q.titulo||'Complete a estrutura')+'"></div></div>';
    if(q.tipo==='inicio')return h+'<h5>Reagentes iniciais</h5>'+figura(q.cena,'Estrutura inicial dos reagentes',esc,true)+'</div>';
    if(q.tipo==='resultado')return h+'<h5>'+(q.final?'Produto final':'Resultado da etapa '+esc(q.n))+(q.desfeito?' (desfeito)':'')+'</h5>'+figura(q.cena,'Estrutura resultante',esc,true)+'</div>';
    var p=q.p;
    h+='<h5>Etapa '+esc(q.n)+(q.desfeito?' (desfeita)':'')+'</h5>';
    h+=figura(q.cena,q.semSetas?'Estrutura para desenhar setas':'Setas do estudante',esc,true,legivel);
    if(q.semSetas)h+='<p class="siro-rel-instrucao-setas">Desenhe as setas eletrônicas.</p>';
    if(!q.semSetas&&p.motor&&Array.isArray(p.motor.setas)&&p.motor.setas.some(function(s){return s&&s.completada;}))
      h+=figura(p.motor,'Motor: setas complementares tracejadas',esc,false,legivel);
    if(cb&&Number.isFinite(p.dH))h+='<p class="siro-rel-energia">ΔH = '+esc(p.dH.toFixed(1))+' kJ/mol</p>';
    return h+'</div>';
  }
  function sequencia(t,esc,cb){
    return desenharQuadros(quadros(t),esc,cb,t.moduloId==='ad');
  }
  function desenharQuadros(q,esc,cb,legivel){
    var h='<div class="siro-rel-sequencia">';
    for(var i=0;i<q.length;i+=2){
      var a=q[i],b=q[i+1],inversa=!legivel&&Math.floor(i/2)%2===1;
      h+='<div class="siro-rel-linha'+(!b?' siro-rel-linha-unica':'')+(inversa?' siro-rel-linha-inversa':'')+'">'+quadroHtml(a,esc,cb,legivel);
      if(b)h+='<div class="siro-rel-conector" aria-hidden="true">'+(a.liga?setaReacao():'')+'</div>'+quadroHtml(b,esc,cb,legivel);
      h+='</div>';
      if(b&&b.liga&&i+2<q.length)h+='<div class="siro-rel-continua'+(legivel?' siro-rel-retorno-linha':inversa?' siro-rel-continua-esquerda':'')+'" aria-hidden="true">'+(legivel?'<svg class="siro-rel-seta-reacao" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 26"><path d="M280 1 V9 H20 V24" stroke="currentColor" stroke-width="1.2" fill="none"/><path d="M20 25 L16 17 L24 17 Z" fill="currentColor"/></svg>':setaReacao())+'</div>';
    }
    return h+'</div>'+(legivel&&/data-siro-ajustes="[1-9]/.test(h)?'<p class="siro-rel-legenda">Trajetórias da bancada; origens, destinos e sentidos preservados.</p>':'');
  }
  function transformacoes(t,esc){
    var p=t.passos.map(function(x,i){
      return x.resumo&&x.resumo.length?'<li><strong>Etapa '+esc(i+1)+'</strong>'+(t.vigentes.indexOf(x)<0?' (desfeita)':'')+' — '+itens(x.resumo,esc)+'</li>':'';
    }).filter(Boolean);
    return p.length?'<div class="siro-rel-notas"><h5>Transformações registradas</h5><ol>'+p.join('')+'</ol></div>':'';
  }
  function detalhe(t,m,esc,opcional){
    var r=t.resultado,cb=m[0]==='cb',modelo=typeof t.modelo==='string'&&Object.prototype.hasOwnProperty.call(MODELOS,t.modelo)?MODELOS[t.modelo]:t.modelo;
    var h='<article class="siro-rel-experimento"><h4>Experimento '+esc(t.n)+' — '+esc(t.reacao)+'</h4>';
    if(modelo)h+='<p><strong>Modalidade:</strong> '+esc(modelo)+'</p>';
    h+='<p><strong>Condições:</strong> '+condTxt(t.condicoes,esc)+(cb?' · '+(t.faisca?'faísca registrada':'sem faísca registrada'):'')+'</p>';
    if(t.passos.length)h+='<h4>Sequência experimental</h4><p class="siro-rel-legenda">Setas curvas: estudante; tracejadas: complemento do motor.</p>';
    h+=sequencia(t,esc,cb);
    if(t.pendente&&Array.isArray(t.pendente.setas)&&t.pendente.setas.length&&!t.pendenteRecusada)h+=figura(t.pendente,'Última seleção de setas ainda não aplicada',esc);
    if(r){
      h+='<h4>Resultado observado</h4><p><strong>'+esc(r.produto||'—')+'</strong>'+ (r.formula?' · '+esc(r.formula):'')+(r.classificacao?' · '+esc(r.classificacao):'')+'</p>';
      if(r.semSetas)h+=figura(r.estrutura,'Produto observado — reação sem mecanismo por setas no SIRO',esc)+'<p>'+esc(r.explica||'')+'</p>';
      else if(!t.vigentes.length||!t.vigentes[t.vigentes.length-1].depois)h+=figura(r.estrutura,'Estrutura do produto',esc);
    }else h+='<p class="qrel-vazio">Experimento sem resultado vigente registrado.</p>';
    if(cb&&t.vigentes.length){
      var dados=t.vigentes.filter(function(p){return Number.isFinite(p.dH);});
      if(dados.length)h+='<p><strong>Σ ΔH das etapas vigentes:</strong> '+esc(dados.reduce(function(v,p){return v+p.dH;},0).toFixed(1))+' kJ/mol'+(dados.length<t.vigentes.length?' (parcial: há etapas sem dado)':'')+'</p>';
    }
    h+='<p><strong>Literatura:</strong> '+textoLit(t,esc)+'</p>';
    h+=transformacoes(t,esc);
    if(opcional&&t.recusas.length){
      h+='<div data-siro-opcional><h4>Tentativas recusadas (opcional)</h4>';
      t.recusas.forEach(function(x){h+='<p>'+esc(x.motivo)+'</p>'+figura(x.escolha,'Setas da tentativa recusada — não aplicadas',esc);});
      h+='</div>';
    }
    return h+'<p><strong>Questão para discussão:</strong> '+esc(m[2])+'</p></article>';
  }
  function secoes(rel,ctx){
    var t=agrupar(rel.registros),esc=ctx.esc,op=incluirRecusas(rel.id);
    // Na tela fica disponível a opção de inclusão. No papel, omitir a seção
    // inteira quando desmarcada, para o núcleo numerar apenas as seções reais.
    var out=[];
    if(ctx.modo==='completo'||op)out.push({titulo:'Tentativas e resultados',html:resumo(t,esc,rel,ctx.modo)});
    MODULOS.forEach(function(m){var ts=t.filter(function(x){return x.moduloId===m[0]||(!x.moduloId&&x.modulo===m[1]);});if(ts.length)out.push({titulo:m[1]+' — Registro passo a passo',html:ts.map(function(x){return detalhe(x,m,esc,op);}).join('')});});
    var outros=t.filter(function(x){return !MODULOS.some(function(m){return x.moduloId===m[0]||(!x.moduloId&&x.modulo===m[1]);});});
    if(outros.length)out.push({titulo:'Registro passo a passo — outros',html:outros.map(function(x){return detalhe(x,['','Outros','O que mudou na estrutura?'],esc,op);}).join('')});
    return out;
  }

  /* Piloto de atividade docente: somente Adição e somente dados concluídos.
     Nenhuma cena, resposta autoral ou registro original é alterado. */
  function adicaoConcluida(rel){
    var ts=agrupar(rel.registros),t=ts[0];
    if(ts.length!==1||!t||t.moduloId!=='ad'||!t.resultado||!valida(t.inicial)||!valida(t.resultado.estrutura))return null;
    if(t.resultado.semSetas)return t;
    var p=t.vigentes;
    if(!p.length||!p.every(function(x,i){
      return valida(x.escolha)&&valida(x.depois)&&mesmoEstado(i?p[i-1].depois:t.inicial,x.escolha);
    })||!mesmoEstado(p[p.length-1].depois,t.resultado.estrutura))return null;
    return t;
  }
  var OBJETIVOS_ADICAO={
    hx:'Investigar a adição de um haleto de hidrogênio a um alceno.',
    hidratacao:'Investigar a adição de água a um alceno e a influência do catalisador.',
    halogenacao:'Investigar a adição de halogênio a uma ligação dupla.',
    hidrogenacao:'Comparar a estrutura do alceno antes e após a hidrogenação.'
  };
  function atividadeAdicao(rel){
    var t=adicaoConcluida(rel);if(!t)return null;
    var tipos=[{id:'texto',label:'Interpretação textual',pergunta:'Explique as alterações nas ligações e justifique o resultado observado.'}];
    if(!t.resultado.semSetas){
      tipos.push({id:'setas',label:'Completar setas eletrônicas',pergunta:'Desenhe as setas que representam a movimentação dos elétrons em cada etapa.'});
      if(t.vigentes.length>1)tipos.push({id:'intermediario',label:'Completar intermediários',pergunta:'Desenhe os intermediários ausentes e explique sua formação.'});
    }
    tipos.push({id:'produto',label:'Completar produto final',pergunta:'Desenhe e nomeie o produto obtido e justifique sua formação.'});
    return {tipos:tipos,proposta:{titulo:t.reacao,objetivo:OBJETIVOS_ADICAO[t.modelo]||'Investigar as alterações estruturais na reação de adição.'},
      evidencias:[{id:'condicoes',label:'Condições registradas'},{id:'transformacoes',label:'Transformações registradas'},{id:'literatura',label:'Comparação com a literatura'},{id:'recusas',label:'Tentativas recusadas'}]};
  }
  function semSetas(c){return c?Object.assign({},c,{setas:[],rotas:[],compactacao:false,aguasAbertas:[]}):c;}
  function secoesAtividadeAdicao(rel,ctx){
    var t=adicaoConcluida(rel),c=ctx.config,esc=ctx.esc;if(!t)return [];
    var r=t.resultado,q;
    if(r.semSetas){
      q=[{tipo:'inicio',cena:semSetas(t.inicial),liga:true},{tipo:'resultado',cena:semSetas(r.estrutura),final:true}];
    }else{
      q=quadros(Object.assign({},t,{passos:t.vigentes,pendente:null}));
    }
    q=q.map(function(x,i){
      var y=Object.assign({},x);
      if(c.tipo==='setas'&&y.tipo==='etapa'){y.cena=semSetas(y.cena);y.semSetas=true;}
      if(c.tipo==='intermediario'&&i>0&&!y.final){y.lacuna='intermediario';y.titulo='Intermediário '+i;}
      if(c.tipo==='produto'&&y.final){y.lacuna='produto';y.titulo='Produto final';}
      return y;
    });
    var h='';
    if(c.incluir.condicoes)h+='<p><strong>Condições:</strong> '+condTxt(t.condicoes,esc)+'</p>';
    h+=desenharQuadros(q,esc,false,true);
    if(c.tipo!=='produto')h+='<p><strong>Produto observado:</strong> '+esc(r.produto||'—')+(r.formula?' · '+esc(r.formula):'')+'</p>';
    // Explicações, complementos e recusas podem revelar a resposta. Só são
    // selecionáveis em interpretação textual. Não reutilizar a seção completa.
    if(c.tipo==='texto'){
      if(r.semSetas&&r.explica&&c.incluir.transformacoes)h+='<p>'+esc(r.explica)+'</p>';
      if(c.incluir.transformacoes)h+=transformacoes(Object.assign({},t,{passos:t.vigentes}),esc);
      if(c.incluir.literatura)h+='<p><strong>Literatura:</strong> '+textoLit(t,esc)+'</p>';
      if(c.incluir.recusas&&t.recusas.length){
        h+='<div data-siro-opcional><h4>Tentativas recusadas (opcional)</h4>';
        t.recusas.forEach(function(x){h+='<p>'+esc(x.motivo)+'</p>'+figura(x.escolha,'Setas da tentativa recusada — não aplicadas',esc);});h+='</div>';
      }
    }
    return [{titulo:'Adição — Evidências para investigação',html:h}];
  }
  QRel.adaptador(SIM, {
    base: BASE,
    secoes: secoes,
    atividade:atividadeAdicao,
    secoesAtividade:secoesAtividadeAdicao
  });

  /* o botão do cabeçalho */
  function ligarBotao() {
    if(document.addEventListener)document.addEventListener('change',function(e){
      var el=e.target,id=el&&el.getAttribute&&el.getAttribute('data-siro-recusas');if(!id)return;
      try{window.sessionStorage.setItem('siro_rel_recusas_'+id,el.checked?'1':'0');}catch(err){return;}
      // O relatório é redesenhado pelo núcleo ao reabrir; não perde edições pendentes.
      var aviso=document.getElementById('qrel-estado');if(aviso)aviso.textContent='Preferência salva. Feche e reabra o relatório para atualizar a prévia; a impressão já respeita a escolha.';
    });
    var b = document.getElementById('btn-relatorio'); if (!b) return;
    b.addEventListener('click', function () { QRel.abrir(SIM); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ligarBotao); else ligarBotao();

  /* para os testes e para depuração */
  window.RelatorioSIRO = { agrupar:agrupar, cena:cena, valida:valida, figura:figura, autorizar:autorizar, quadros:quadros, rotaSeta:function(DM,q,k,obs){return Q3.DesenhoMecanismo.rotaSeta(DM,q,k,obs);} };
}());
