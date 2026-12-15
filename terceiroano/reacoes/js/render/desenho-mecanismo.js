/* ══════════════════════════════════════════════════════════════════
   SIRO · O DESENHO DO MECANISMO
   ──────────────────────────────────────────────────────────────────
   A fórmula em BASTÃO: carbono sem rótulo; heteroátomos e os H que reagem
   com o símbolo; pares isolados como pares de pontos nos espaços livres;
   a carga formal num círculo; o radical, um ponto. As posições seguem os
   passos: quando uma ligação nova une duas moléculas, a menor vem para
   junto da outra (no halônio, o X fica entre os dois carbonos, por fora).
   As setas: curvas, com ponta cheia (par de elétrons) ou farpa (um
   elétron). Devolve os PONTOS DE ENCAIXE (pares, ligações, átomos) para o
   imã — na dupla, um perto de cada carbono (a decisão de Markovnikov).
   ══════════════════════════════════════════════════════════════════ */
(function () {
  'use strict';
  var Q3 = window.Q3 = window.Q3 || {};
  var DM = Q3.DesenhoMecanismo = {};
  var M = function () { return Q3.Mecanismo; };

  /* ══ AS POSIÇÕES ══════════════════════════════════════════════════ */
  /* um reagente COM CADEIA (o anidrido acético): desenhado pelo mesmo motor de layout do substrato */
  var temCadeia = function (S, c, pes) {
    var Mc = M();
    return pes.length >= 3 || (pes.length === 2 && c.length > 2 && pes.every(function (id) { return S.at[id].el === 'C' || S.at[id].el === 'O'; }) && Mc.vizinhos(S, pes[0]).indexOf(pes[1]) >= 0 && S.at[pes[0]].el === 'C');
  };
  /* as posições do reagente com cadeia, pelo layout 2D (só a conectividade importa), relativas ao canto (x mínimo, y médio) */
  var layoutCadeia = function (S, pes) {
    var Mc = M(), g2 = new Q3.Grafo(), mapa = {}, out = {};
    pes.forEach(function (id) { mapa[id] = g2.addAtomo(S.at[id].el); });
    pes.forEach(function (id) { Mc.vizinhos(S, id).forEach(function (v) { if (mapa[v] && id < v) g2.ligacoes.push({ a: mapa[id], b: mapa[v], ordem: Math.max(1, Math.round((S.lig[Mc.chaveLig(id, v)] || 2) / 2)) }); }); });
    var lay2 = Q3.Geometria.layout(g2), xs2 = pes.map(function (id) { return lay2[mapa[id]].x; }), ys2 = pes.map(function (id) { return lay2[mapa[id]].y; });
    var mx = Math.min.apply(null, xs2), my = (Math.min.apply(null, ys2) + Math.max.apply(null, ys2)) / 2;
    pes.forEach(function (id) { out[id] = { x: lay2[mapa[id]].x - mx, y: lay2[mapa[id]].y - my }; });
    return out;
  };
  /* posições iniciais: o substrato pelo desenho 2D do SIQC; os reagentes à direita da dupla, um embaixo do outro.
     embaixo (opcional, { alvo, reagente }): numa área MAIS ALTA QUE LARGA (o celular em pé), os reagentes vão
     EMBAIXO do substrato, numa fileira — ver reagentesEmbaixo. alvo: o que o primeiro reagente ataca no substrato,
     pela literatura ({ at } ou { lig }); o substrato fica com ele virado para baixo, para os reagentes. reagente: o
     átomo do reagente que faz esse ataque (fica no alto do reagente). */
  /* Eixo editorial da cadeia carbônica acíclica. O maior caminho em número
     de ligações C–C define o eixo, não a caixa da tela nem o gabarito.
     Empates: maior extensão geométrica, depois IDs ordenados.
     Anéis mantêm a geometria convencional do layout original. */
  DM.eixoCadeia=function(S,pos){
    var Mc=M(),org=Mc.organico(S)||[],ids=org.filter(function(id){return pos[id]&&S.at[id].el==='C';}).sort();
    if(ids.length<2)return null;
    var viz={},arestas=0;
    ids.forEach(function(id){viz[id]=Mc.vizinhos(S,id).filter(function(v){return ids.indexOf(v)>=0;}).sort();arestas+=viz[id].length;});
    if(arestas/2>=ids.length)return null;
    var melhor=null;
    ids.forEach(function(a,i){
      var dist={},fila=[a];dist[a]=0;
      for(var j=0;j<fila.length;j++)viz[fila[j]].forEach(function(b){if(dist[b]==null){dist[b]=dist[fila[j]]+1;fila.push(b);}});
      ids.slice(i+1).forEach(function(b){
        if(!dist[b])return;
        var dx=pos[b].x-pos[a].x,dy=pos[b].y-pos[a].y,L=Math.hypot(dx,dy);
        if(L<1e-8)return;
        if(!melhor||dist[b]>melhor.n||(dist[b]===melhor.n&&L>melhor.L+1e-8))melhor={a:a,b:b,n:dist[b],L:L,ang:Math.atan2(dy,dx)};
      });
    });
    return melhor;
  };
  DM.horizontalizarCadeia=function(S,pos){
    var eixo=DM.eixoCadeia(S,pos),out={};
    Object.keys(pos).forEach(function(id){out[id]={x:pos[id].x,y:pos[id].y};});
    if(!eixo)return out;
    var org=M().organico(S).filter(function(id){return pos[id];}),cx=0,cy=0;
    org.forEach(function(id){cx+=pos[id].x/org.length;cy+=pos[id].y/org.length;});
    var c=Math.cos(eixo.ang),s=Math.sin(eixo.ang);
    org.forEach(function(id){var x=pos[id].x-cx,y=pos[id].y-cy;out[id]={x:cx+x*c+y*s,y:cy-x*s+y*c};});
    return out;
  };
  /* Meia-volta do substrato no plano: x e y invertem simultaneamente
     em torno do centro da cadeia. Determinante +1 (não é espelhamento).
     A posição de cada espécie livre permanece intacta até a organização.
     Executar apenas na origem da reação: os passos herdam as coordenadas. */
  DM.girarOrganico180=function(S,pos){
    var out={},org=M().organico(S)||[],ids=org.filter(function(id){return pos[id];});
    Object.keys(pos).forEach(function(id){out[id]={x:pos[id].x,y:pos[id].y};});
    var ref=DM.referenciaAdicao(S,pos);
    if(!ref)return out;
    ids.forEach(function(id){out[id]={x:2*ref.x-pos[id].x,y:2*ref.y-pos[id].y};});
    return out;
  };
  /* Medidas reais da caixa molecular, incluindo H implícitos desenhados.
     Não conta os reagentes livres nem a faixa de fórmulas compactadas. */
  DM.caixaOrganica=function(S,pos){
    var ids=M().organico(S).filter(function(id){return pos[id];}),hi=DM.hImplicitos(S,pos),pts=[];
    ids.forEach(function(id){pts.push(pos[id]);(hi[id]||[]).forEach(function(p){pts.push(p);});});
    if(!pts.length)return null;
    var xs=pts.map(function(p){return p.x;}),ys=pts.map(function(p){return p.y;});
    var w=Math.max.apply(null,xs)-Math.min.apply(null,xs),h=Math.max.apply(null,ys)-Math.min.apply(null,ys);
    return {largura:w,altura:h,proporcao:h>1e-8?w/h:null};
  };
  DM.posicoesIniciais = function (S, smilesSubstrato, embaixo, opcoes) {
    var pos = {}, Mc = M(), g = typeof smilesSubstrato === 'string' ? Q3.deSmiles(smilesSubstrato) : smilesSubstrato, lay = Q3.Geometria.layout(g), ids = g.pesados();
    ids.forEach(function (id, i) { pos['a' + (i + 1)] = { x: lay[id].x, y: lay[id].y }; });
    if(opcoes&&opcoes.eixoHorizontal)pos=DM.horizontalizarCadeia(S,pos);
    // os H EXPLÍCITOS do substrato (os dos carbonos vizinhos, na eliminação): nos espaços livres em volta do carbono
    Object.keys(S.at).forEach(function (id) {
      if (!pos[id] || S.at[id].el === 'H') return;
      var hs = Mc.vizinhos(S, id).filter(function (v) { return S.at[v].el === 'H' && !pos[v]; }); if (!hs.length) return;
      var p0 = pos[id], ocup = Mc.vizinhos(S, id).filter(function (v) { return pos[v]; }).map(function (v) { return Math.atan2(pos[v].y - p0.y, pos[v].x - p0.x); });
      var obst = Object.keys(pos).filter(function (q) { return q !== id && Mc.vizinhos(S, id).indexOf(q) < 0; }).map(function (q) { return pos[q]; });
      DM.esquivar(p0, ocup, hs.length + S.at[id].hImp, 0.75, obst).slice(0, hs.length).forEach(function (ang, k) { pos[hs[k]] = { x: p0.x + Math.cos(ang) * 0.75, y: p0.y + Math.sin(ang) * 0.75 }; });
    });
    // o alvo dos reagentes: a dupla (adição) ou o carbono do grupo que sai (eliminação)
    var d = Mc.duplaCC(S), grupo = Object.keys(S.at).filter(function (id) { return pos[id] && /^(O|Cl|Br|I)$/.test(S.at[id].el) && Mc.vizinhos(S, id).some(function (v) { return S.at[v].el === 'C'; }); })[0];
    var alvo = d ? { x: (pos[d.a].x + pos[d.b].x) / 2, y: (pos[d.a].y + pos[d.b].y) / 2 } : grupo ? { x: pos[grupo].x, y: pos[grupo].y } : { x: 0, y: 0 };
    var maxX = Math.max.apply(null, Object.keys(pos).map(function (id) { return pos[id].x; }));
    var comps = Mc.componentes(S).filter(function (c) { return c.indexOf('a1') < 0 && !c.some(function (id) { return pos[id]; }); }), y0 = alvo.y - (comps.length - 1) * 0.9;
    if (embaixo) {
      /* o que o reagente ataca, virado para BAIXO: se está na metade de cima do substrato, o desenho é espelhado
         (de cima para baixo — a mesma molécula vista do outro lado). O metano que perde um H para o O₂: o H de
         cima passa para baixo, de frente para o O₂, e as farpas ficam curtas. */
      var a0 = embaixo.alvo, T = a0 && a0.at && pos[a0.at] ? { x: pos[a0.at].x, y: pos[a0.at].y }
        : a0 && a0.lig && pos[a0.lig[0]] && pos[a0.lig[1]] ? { x: (pos[a0.lig[0]].x + pos[a0.lig[1]].x) / 2, y: (pos[a0.lig[0]].y + pos[a0.lig[1]].y) / 2 } : { x: alvo.x, y: alvo.y };
      var ysS = Object.keys(pos).map(function (id) { return pos[id].y; }), meio = (Math.min.apply(null, ysS) + Math.max.apply(null, ysS)) / 2;
      if (T.y < meio - 0.05) { Object.keys(pos).forEach(function (id) { pos[id].y = 2 * meio - pos[id].y; }); T.y = 2 * meio - T.y; }
      DM.reagentesEmbaixo(S, pos, comps, T, embaixo.reagente);
    }
    else comps.forEach(function (c, k) {
      var pes = c.filter(function (id) { return S.at[id].el !== 'H'; }), cx = Math.max(maxX, alvo.x) + 2.2, cy = y0 + k * 1.8;
      if (pes.length === 2 && c.length === 2) { pos[pes[0]] = { x: cx, y: cy }; pos[pes[1]] = { x: cx + 1, y: cy }; return; }   // X–X
      if (temCadeia(S, c, pes)) {
        // um reagente COM CADEIA (o anidrido acético): o mesmo motor de layout do substrato (só a conectividade importa)
        var lay2 = layoutCadeia(S, pes);
        pes.forEach(function (id) { pos[id] = { x: cx + lay2[id].x, y: cy + lay2[id].y }; });
        c.filter(function (id) { return S.at[id].el === 'H'; }).forEach(function (h) { var pai = Mc.vizinhos(S, h)[0]; if (pai && pos[pai]) { var ang = DM.vao(S, pos, pai); pos[h] = { x: pos[pai].x + Math.cos(ang) * 0.75, y: pos[pai].y + Math.sin(ang) * 0.75 }; } });
        return;
      }
      var central = pes[0] || c[0]; pos[central] = { x: cx + 0.6, y: cy };
      var hs = c.filter(function (id) { return id !== central; }), n = hs.length;
      hs.forEach(function (h, i) {                                   // os H em volta, o primeiro virado para o substrato
        var ang = Math.PI + (n === 1 ? 0 : (i - (n - 1) / 2) * (n === 2 ? 1.85 : 2.1));
        pos[h] = { x: pos[central].x + Math.cos(ang) * 0.85, y: pos[central].y + Math.sin(ang) * 0.85 };
      });
    });
    DM.relaxarH(S, pos, true);                                        // os H se acomodam juntos
    return DM.arrumar(S, pos, embaixo || false);                       // a cena inicial também, arrumada
  };
  /* OS REAGENTES EMBAIXO DO SUBSTRATO (a área mais alta que larga: o celular em pé). Lado a lado eles alargam o
     desenho, e a escala é a que cabe na largura: o desenho vira uma faixa no meio da tela. Embaixo, ocupam a altura
     que sobra. Cada reagente com o lado que reage virado para CIMA, para o substrato — o X–X em pé (como se desenha
     o Br₂ chegando à dupla), o H do HX em cima, os H da água para cima —, numa fileira sob o alvo, sem passar
     da largura do substrato quando cabe. O átomo mais alto fica a 2,1 ligações do substrato, como à direita.
     reag (opcional, { at } ou { lig }): o átomo do reagente que a primeira seta da literatura liga ao substrato
     (o H do H₃O⁺ que o O do álcool ataca). Ele fica no alto do seu reagente, e a fileira se ajeita para ele cair
     o mais perto possível de baixo do alvo, sem alargar o desenho.
     As caixas são as do arrumar (com a folga dos H): lado a lado, ninguém é empurrado para a faixa. */
  DM.reagentesEmbaixo = function (S, pos, comps, alvo, reag) {
    var Mc = M(), folgaAt = function (id) { return S.at[id].hImp ? 1.0 : 0.62; }, R = reag ? (reag.at || (reag.lig && reag.lig[0])) : null;
    var subs = Object.keys(pos), sx0 = Infinity, sx1 = -Infinity, sy1 = -Infinity;
    subs.forEach(function (id) { sx0 = Math.min(sx0, pos[id].x - folgaAt(id)); sx1 = Math.max(sx1, pos[id].x + folgaAt(id)); sy1 = Math.max(sy1, pos[id].y); });
    // cada reagente na sua forma, em coordenadas locais (o átomo que reage no alto)
    var blocos = comps.map(function (c) {
      var pes = c.filter(function (id) { return S.at[id].el !== 'H'; }), loc = {}, hsSoltos = [], temR = !!R && c.indexOf(R) >= 0;
      if (pes.length === 2 && c.length === 2) {                                                                         // X–X em pé, o que reage em cima
        var cima = temR && R === pes[1] ? pes[1] : pes[0], baixo = cima === pes[0] ? pes[1] : pes[0];
        loc[cima] = { x: 0, y: 0 }; loc[baixo] = { x: 0, y: 1 };
      } else if (temCadeia(S, c, pes)) {                                                                                // a cadeia: deitada, como no papel
        var lay2 = layoutCadeia(S, pes); pes.forEach(function (id) { loc[id] = lay2[id]; });
        if (temR && loc[R] && loc[R].y > 0.05) pes.forEach(function (id) { loc[id] = { x: loc[id].x, y: -loc[id].y }; });   // o que reage para cima
        hsSoltos = c.filter(function (id) { return S.at[id].el === 'H'; });                                              // os H explícitos, depois, nos vãos
      } else {
        var central = pes[0] || c[0], hs = c.filter(function (id) { return id !== central; }), n = hs.length;
        var angs = hs.map(function (h, i) { return -Math.PI / 2 + (n === 1 ? 0 : (i - (n - 1) / 2) * (n === 2 ? 1.85 : 2.1)); });
        if (temR && hs.indexOf(R) >= 0) {                                                                               // o H que reage no lugar mais alto
          var iCima = 0; angs.forEach(function (a, i) { if (Math.sin(a) < Math.sin(angs[iCima]) - 1e-9) iCima = i; });
          var iR = hs.indexOf(R); hs[iR] = hs[iCima]; hs[iCima] = R;
        }
        loc[central] = { x: 0, y: 0 };
        hs.forEach(function (h, i) { loc[h] = { x: Math.cos(angs[i]) * 0.85, y: Math.sin(angs[i]) * 0.85 }; });
      }
      var b = { x0: Infinity, x1: -Infinity, y0: Infinity, y1: -Infinity, topo: Infinity };
      Object.keys(loc).forEach(function (id) { var f = folgaAt(id), q = loc[id]; b.x0 = Math.min(b.x0, q.x - f); b.x1 = Math.max(b.x1, q.x + f); b.y0 = Math.min(b.y0, q.y - f); b.y1 = Math.max(b.y1, q.y + f); b.topo = Math.min(b.topo, q.y); });
      if (hsSoltos.length) { b.y0 -= 0.75; b.y1 += 0.75; }                                                            // espaço para os H da cadeia
      return { c: c, loc: loc, b: b, hs: hsSoltos, reage: temR };
    });
    /* a fileira: o reagente que reage primeiro numa das pontas (a mais perto do alvo), e a fileira posta para o átomo
       dele cair o mais perto possível de baixo do alvo — sem passar da largura do substrato quando cabe nela, ou, se
       é mais larga, cobrindo o substrato (a largura do desenho é a menor possível nos dois casos) */
    var vao = 0.25, larg = blocos.reduce(function (s, q) { return s + q.b.x1 - q.b.x0; }, 0) + vao * (blocos.length - 1);
    var lo = (sx1 - sx0) >= larg ? sx0 : sx1 - larg, hi = (sx1 - sx0) >= larg ? sx1 - larg : sx0;
    var iRe = Math.max(0, blocos.findIndex(function (k) { return k.reage; })), melhor = null;
    [true, false].forEach(function (primeiro) {
      var ordem = blocos.slice(), kR = ordem.splice(iRe, 1)[0]; if (primeiro) ordem.unshift(kR); else ordem.push(kR);
      var ini = 0, offR = 0;                                              // onde cai o átomo que reage, a partir do começo da fileira
      ordem.forEach(function (k) { if (k === kR) offR = ini + ((R && k.loc[R] ? k.loc[R].x : (k.b.x0 + k.b.x1) / 2) - k.b.x0); ini += k.b.x1 - k.b.x0 + vao; });
      var x0 = Math.max(lo, Math.min(hi, alvo.x - offR)), d = Math.abs(x0 + offR - alvo.x);
      if (!melhor || d < melhor.d - 1e-6) melhor = { d: d, x0: x0, ordem: ordem };
    });
    var x = melhor.x0, topoAt = Math.max(sy1, alvo.y) + 2.1;
    melhor.ordem.forEach(function (k) {
      var dx = x - k.b.x0, dy = topoAt - k.b.topo;
      Object.keys(k.loc).forEach(function (id) { pos[id] = { x: k.loc[id].x + dx, y: k.loc[id].y + dy }; });
      k.hs.forEach(function (h) { var pai = Mc.vizinhos(S, h)[0]; if (pai && pos[pai]) { var ang = DM.vao(S, pos, pai); pos[h] = { x: pos[pai].x + Math.cos(ang) * 0.75, y: pos[pai].y + Math.sin(ang) * 0.75 }; } });
      x += k.b.x1 - k.b.x0 + vao;
    });
  };
  /* o maior espaço livre em volta de um átomo (para pôr um H, um par, um grupo que chega) */
  DM.vao = function (S, pos, id, ignora) {
    var p = pos[id], angs = M().vizinhos(S, id).filter(function (v) { return pos[v] && v !== ignora; }).map(function (v) { return Math.atan2(pos[v].y - p.y, pos[v].x - p.x); }).sort(function (a, b) { return a - b; });
    if (!angs.length) return 0; if (angs.length === 1) return angs[0] + Math.PI;
    var melhor = -1, ang = 0; angs.forEach(function (a, i) { var b = i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI; if (b - a > melhor) { melhor = b - a; ang = a + (b - a) / 2; } });
    return ang;
  };
  /* as posições depois de um passo: as moléculas que se uniram vêm para junto; o resto fica.
     embaixo: a cena tem os reagentes embaixo do substrato (a área mais alta que larga) — o que sai vai para baixo */
  DM.posicoesDepois = function (Sa, Sd, posA, embaixo) {
    /* QUEM SE MOVE: a parte com carbonos é a âncora (fica); do outro lado, só vem o que CHEGA — os átomos
       da molécula nova que vieram da molécula de quem se liga (o H que passa do H3O+ vem sozinho; a água
       que ataca o C+ vem inteira; no halônio, só o X que fecha o anel) */
    var Mc = M(), pos = {}; for (var k in posA) pos[k] = { x: posA[k].x, y: posA[k].y };
    var compA = {}, partesA = Mc.componentes(Sa); partesA.forEach(function (c, i) { c.forEach(function (id) { compA[id] = i; }); });
    var compD = {}; Mc.componentes(Sd).forEach(function (c, i) { c.forEach(function (id) { compD[id] = i; }); });
    var peso = function (i) { return partesA[i].reduce(function (s, id) { return s + (Sa.at[id].el === 'C' ? 100 : 1) + Sa.at[id].hImp; }, 0); };
    var novas = []; for (var l in Sd.lig) if (!Sa.lig[l]) { var p = l.split('|'); if (compA[p[0]] !== compA[p[1]]) novas.push(p); }
    var movidos = {};
    novas.forEach(function (p) {
      var a = p[0], b = p[1], ca = compA[a], cb = compA[b];
      var vem = peso(ca) <= peso(cb) ? a : b, fica = vem === a ? b : a, cVem = compA[vem];
      if (movidos[vem]) return;
      /* o PEDAÇO que chega por esta ligação: o que continua ligado a 'vem' DEPOIS do passo, sem passar pelo lado
         que fica. Num passo só, o H–Br se rompe e cada um se liga a um carbono: são dois pedaços, cada um no seu lugar */
      var parte = [vem], visto = {}, alternativas = null; visto[vem] = 1;
      for (var qi = 0; qi < parte.length; qi++) Mc.vizinhos(Sd, parte[qi]).forEach(function (v) { if (!visto[v] && compA[v] === cVem && pos[v]) { visto[v] = 1; parte.push(v); } });
      var outros = Mc.vizinhos(Sd, vem).filter(function (v) { return compA[v] === compA[fica]; }), alvo;
      if (outros.length >= 2) {                                    // o halônio: entre os dois carbonos, por fora
        var m = { x: (pos[outros[0]].x + pos[outros[1]].x) / 2, y: (pos[outros[0]].y + pos[outros[1]].y) / 2 };
        var ux = pos[outros[1]].y - pos[outros[0]].y, uy = pos[outros[0]].x - pos[outros[1]].x, n = Math.hypot(ux, uy) || 1; ux /= n; uy /= n;
        var c0 = { x: 0, y: 0 }, cnt = 0; for (var id0 in pos) if (compA[id0] === compA[fica]) { c0.x += pos[id0].x; c0.y += pos[id0].y; cnt++; } c0.x /= cnt; c0.y /= cnt;
        if ((m.x - c0.x) * ux + (m.y - c0.y) * uy < 0) { ux = -ux; uy = -uy; }          // para FORA: a partir do meio da ligação
        alvo = { x: m.x + ux * 0.85, y: m.y + uy * 0.85 };
      } else {
        /* QUEM CHEGA: a direção com MAIS FOLGA no arco livre do carbono (a cada 10°, a mais de 40° das ligações),
           contando os átomos e os H implícitos da molécula; no empate, o ziguezague dos livros (120°) */
        var hTerm = function (v) { return Sa.at[v].el === 'H' && Mc.vizinhos(Sa, v).length === 1; };   // um H terminal se reacomoda depois
        var vz = Mc.vizinhos(Sa, fica).filter(function (v) { return pos[v] && !hTerm(v); }), dist = Sd.at[vem].el === 'H' ? 0.75 : 1, pf = pos[fica];
        var ocupF = vz.map(function (v) { return Math.atan2(pos[v].y - pf.y, pos[v].x - pf.x); });
        var hiA = DM.hImplicitos(Sa, pos), obstF = [];
        Object.keys(pos).forEach(function (q) { if (compA[q] === compA[fica] && q !== fica && !(hTerm(q) && Mc.vizinhos(Sa, q)[0] === fica)) obstF.push(pos[q]); });
        // PARA FORA: o grupo que chega se estende para longe do centro da molécula que o recebe
        var cxA = 0, cyA = 0, nA = 0; Object.keys(pos).forEach(function (q) { if (compA[q] === compA[fica] && Sa.at[q].el !== 'H') { cxA += pos[q].x; cyA += pos[q].y; nA++; } });
        var fora = nA > 1 ? Math.atan2(pf.y - cyA / nA, pf.x - cxA / nA) : null;
        Object.keys(hiA).forEach(function (q) { if (q !== fica && compA[q] === compA[fica]) hiA[q].forEach(function (h) { obstF.push(h); }); });
        var difA = function (a, b) { var d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
        var preferidas = vz.length === 1 ? [ocupF[0] + 2 * Math.PI / 3, ocupF[0] - 2 * Math.PI / 3] : [DM.vao(Sa, pos, fica)];
        var dentro = [];                                             // os anéis do carbono: para dentro, não (a convenção dos livros)
        DM.aneisDe(Sa, pos).forEach(function (r) { if (r.indexOf(fica) < 0) return; var cx = 0, cy = 0; r.forEach(function (q) { cx += pos[q].x / r.length; cy += pos[q].y / r.length; }); dentro.push(Math.atan2(cy - pf.y, cx - pf.x)); });
        var melhorA = null, cands = [];
        for (var g10 = 0; g10 < 36; g10++) {
          var an = g10 * Math.PI / 18; if (ocupF.some(function (o) { return difA(o, an) < 0.7; }) || dentro.some(function (d) { return difA(d, an) < 1.1; })) continue;
          var px = pf.x + Math.cos(an) * dist, py = pf.y + Math.sin(an) * dist, f = Infinity;
          obstF.forEach(function (q) { f = Math.min(f, Math.hypot(q.x - px, q.y - py)); });
          var bonus = (preferidas.some(function (pr) { return difA(pr, an) < 0.18; }) ? 0.12 : 0) + (fora != null ? 0.35 * Math.cos(an - fora) : 0);   // o ziguezague; para fora
          cands.push({ an: an, f: f + bonus }); if (!melhorA || f + bonus > melhorA.f) melhorA = { an: an, f: f + bonus };
        }
        var ang2 = melhorA ? melhorA.an : preferidas[0];
        alvo = { x: pf.x + Math.cos(ang2) * dist, y: pf.y + Math.sin(ang2) * dist };
        var alternativas = cands.sort(function (x, y) { return y.f - x.f; }).slice(0, 3).map(function (c3) { return { x: pf.x + Math.cos(c3.an) * dist, y: pf.y + Math.sin(c3.an) * dist }; });
      }
      var dx = alvo.x - pos[vem].x, dy = alvo.y - pos[vem].y;
      parte.forEach(function (id) { pos[id].x += dx; pos[id].y += dy; });
      /* A MOLÉCULA QUE CHEGA: o centro que ganha a ligação nova SE REABRE, como nos livros — as ramificações de
         quem chega giram RÍGIDAS em volta dele: três vão a 90°, 180° e 270° da ligação nova (a cruz do sp³ no papel),
         duas a ±120°, uma ao lado oposto. Testam-se as três melhores direções de chegada × os dois sentidos (a imagem
         e o espelho): fica a de mais folga, contando o alcance dos H implícitos. */
      if (parte.length > 1) {
        var ramos = Mc.vizinhos(Sd, vem).filter(function (u) { return parte.indexOf(u) >= 0; }).map(function (u) {
          var r = [u], vr = {}; vr[u] = 1; vr[vem] = 1;
          for (var qi2 = 0; qi2 < r.length; qi2++) Mc.vizinhos(Sd, r[qi2]).forEach(function (w) { if (!vr[w] && parte.indexOf(w) >= 0) { vr[w] = 1; r.push(w); } });
          return r;
        });
        var rel = {}; parte.forEach(function (id) { rel[id] = { x: pos[id].x - pos[vem].x, y: pos[id].y - pos[vem].y }; });
        var obstP = []; Object.keys(pos).forEach(function (q) { if (parte.indexOf(q) < 0 && compD[q] === compD[vem]) obstP.push(pos[q]); });
        var hiP = DM.hImplicitos(Sa, pos); Object.keys(hiP).forEach(function (q) { if (parte.indexOf(q) < 0 && compD[q] === compD[vem] && q !== fica) hiP[q].forEach(function (h) { obstP.push(h); }); });
        var angDe = function (v) { return Math.atan2(v.y, v.x); };
        var ordem = ramos.slice().sort(function (r1, r2) { return angDe(rel[r1[0]]) - angDe(rel[r2[0]]); });
        var passoAng = ordem.length === 3 ? Math.PI / 2 : ordem.length === 2 ? 2 * Math.PI / 3 : Math.PI;
        var pontosVem = (alternativas && alternativas.length) ? alternativas : [{ x: alvo.x, y: alvo.y }];
        var melhorC = null;
        pontosVem.forEach(function (pv) {
          var thF = Math.atan2(pos[fica].y - pv.y, pos[fica].x - pv.x);           // de quem chega até quem fica
          [1, -1].forEach(function (sentido) {
            var cand = {}; cand[vem] = { x: pv.x, y: pv.y };
            ordem.forEach(function (ramo, k) {
              var alvoAng = thF + sentido * passoAng * (k + 1), rot = alvoAng - angDe(rel[ramo[0]]), cr = Math.cos(rot), sr = Math.sin(rot);
              ramo.forEach(function (id) { var v = rel[id]; cand[id] = { x: pv.x + v.x * cr - v.y * sr, y: pv.y + v.x * sr + v.y * cr }; });
            });
            var f = Infinity;
            Object.keys(cand).forEach(function (id) { var q = cand[id], margem = Sd.at[id] && Sd.at[id].hImp ? 0.55 : 0; obstP.forEach(function (o) { f = Math.min(f, Math.hypot(o.x - q.x, o.y - q.y) - margem); }); });
            if (!melhorC || f > melhorC.f + 0.02) melhorC = { f: f, cand: cand };
          });
        });
        if (melhorC) parte.forEach(function (id) { if (melhorC.cand[id]) { pos[id].x = melhorC.cand[id].x; pos[id].y = melhorC.cand[id].y; } });
      }

      parte.forEach(function (id) { movidos[id] = true; });
    });
    DM.relaxarH(Sd, pos, true);                                     // os H (explícitos e implícitos) se acomodam juntos
    DM.arrumar(Sd, pos, embaixo);                                   // o que SAIU não fica em cima de ninguém
    return pos;
  };
  /* ARRUMAR A CENA (como se arruma uma lousa): a molécula orgânica é a âncora e fica; toda molécula que se
     separou dela e ENCOSTA em outra (a água que saiu, o haleto, o H3O+ que se formou) vai para uma faixa livre
     ao lado da orgânica, empilhada sem se sobrepor. O tamanho conta os H desenhados em volta. O que não
     encosta em nada fica onde está (os reagentes que ainda vão reagir).
     embaixo (a área mais alta que larga; { aspecto: largura/altura da área }): uma faixa fixa ao lado alarga o
     desenho, e uma embaixo o faz descer à toa. Cada molécula que precisa sair do lugar vai para o lugar LIVRE onde a
     cena fica mais compacta PARA A FORMA DA TELA — o menor max(largura/aspecto, altura) da caixa de tudo —, e,
     entre lugares iguais, o mais perto de onde ela estava (a animação anda menos). Nunca acima da orgânica. */
  DM.arrumar = function (S, pos, embaixo) {
    var Mc = M(), comps = Mc.componentes(S).map(function (c) { return c.filter(function (id) { return pos[id]; }); }).filter(function (c) { return c.length; });
    var nC = function (c) { return c.filter(function (id) { return S.at[id].el === 'C'; }).length; };
    comps.sort(function (a, b) { return nC(b) - nC(a) || b.length - a.length; });
    var caixa = function (c) {
      var b = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
      c.forEach(function (id) { var m = S.at[id].hImp ? 1.0 : 0.62, q = pos[id]; b.minX = Math.min(b.minX, q.x - m); b.maxX = Math.max(b.maxX, q.x + m); b.minY = Math.min(b.minY, q.y - m); b.maxY = Math.max(b.maxY, q.y + m); });
      return b;
    };
    var bate = function (a, b) { return !(a.maxX <= b.minX || b.maxX <= a.minX || a.maxY <= b.minY || b.maxY <= a.minY); };
    var ocupado = [caixa(comps[0])], ancora = ocupado[0];
    var faixaX = ancora.maxX + 1.2, topo = ancora.minY - 0.6;
    comps.slice(1).forEach(function (c, i) {
      var b = caixa(c);
      if (ocupado.some(function (o) { return bate(b, o); })) {
        var w = b.maxX - b.minX, h = b.maxY - b.minY, x = faixaX, y = topo, tent = 0, livre = function () { return !ocupado.some(function (o) { return bate({ minX: x, maxX: x + w, minY: y, maxY: y + h }, o); }); };
        if (embaixo) {
          // os outros: os já postos e os que ainda vêm (onde estão); a cena sem esta molécula
          var outros = ocupado.concat(comps.slice(i + 2).map(caixa)), asp = embaixo.aspecto || 0.7, U = { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity };
          outros.forEach(function (o) { U.minX = Math.min(U.minX, o.minX); U.maxX = Math.max(U.maxX, o.maxX); U.minY = Math.min(U.minY, o.minY); U.maxY = Math.max(U.maxY, o.maxY); });
          var livreDeTodos = function () { var q = { minX: x, maxX: x + w, minY: y, maxY: y + h }; return !outros.some(function (o) { return bate(q, o); }); };
          var melhor = null, cx0 = (b.minX + b.maxX) / 2, cy0 = (b.minY + b.maxY) / 2;
          for (var yy = ancora.minY; yy <= U.maxY + h + 3; yy += 0.35) for (var xx = U.minX - w - 0.6; xx <= U.maxX + 0.6; xx += 0.35) {
            x = xx; y = yy; if (!livreDeTodos()) continue;
            var cu = Math.max((Math.max(U.maxX, xx + w) - Math.min(U.minX, xx)) / asp, Math.max(U.maxY, yy + h) - Math.min(U.minY, yy)), di = Math.hypot(xx + w / 2 - cx0, yy + h / 2 - cy0);
            if (!melhor || cu < melhor.cu - 1e-6 || (cu <= melhor.cu + 1e-6 && di < melhor.di)) melhor = { cu: cu, di: di, x: xx, y: yy };
          }
          if (melhor) { x = melhor.x; y = melhor.y; }
          else { x = ancora.minX; y = U.maxY + 0.6; }                  // sem lugar livre por perto: logo abaixo de tudo
        }
        else while (!livre() && tent < 60) { y += 0.35; tent++; if (tent % 20 === 0) { x += 2.2; y = topo; } }
        var dx = x - b.minX, dy = y - b.minY; c.forEach(function (id) { pos[id].x += dx; pos[id].y += dy; });
        b = caixa(c);
      }
      ocupado.push(b);
    });
    return pos;
  };

  /* Adição: a disposição precede as setas. Usar somente o estado químico
     atual (dupla, cargas, vizinhança), nunca os passos da literatura.
     As espécies livres só sofrem rotação/translação; o substrato não muda. */
  DM.regiaoAdicao=function(S,pos){
    var Mc=M(),org=Mc.organico(S)||[],p=function(id){return pos[id];};
    function centro(ids){return {x:ids.reduce(function(v,id){return v+p(id).x;},0)/ids.length,y:ids.reduce(function(v,id){return v+p(id).y;},0)/ids.length};}
    var d=Mc.duplaCC(S);
    if(d&&p(d.a)&&p(d.b)){
      var q=centro([d.a,d.b]),dx=p(d.b).x-p(d.a).x,dy=p(d.b).y-p(d.a).y;
      return {x:q.x,y:q.y,normal:Math.atan2(dy,dx)+Math.PI/2,tipo:'dupla',ids:[d.a,d.b]};
    }
    var positivos=org.filter(function(id){return p(id)&&Mc.carga(S,id)>0;});
    if(!positivos.length)return null;
    var id=positivos[0],cs=Mc.vizinhos(S,id).filter(function(v){return p(v)&&S.at[v].el==='C';});
    if(/^(Br|Cl|I)$/.test(S.at[id].el)&&cs.length===2&&Mc.vizinhos(S,cs[0]).indexOf(cs[1])>=0){
      var c=centro(cs);
      return {x:c.x,y:c.y,tipo:'ponte',ids:cs,ponte:id,normal:Math.atan2(c.y-p(id).y,c.x-p(id).x)};
    }
    return {x:p(id).x,y:p(id).y,tipo:'carga',ids:[id]};
  };
  DM.pontosOcupadosAdicao=function(S,pos,ids){
    var hi=DM.hImplicitos(S,pos),out=[];
    ids.forEach(function(id){
      if(!pos[id])return;
      out.push({x:pos[id].x,y:pos[id].y,id:id});
      (hi[id]||[]).forEach(function(h){out.push({x:h.x,y:h.y,id:id+'~h'});});
    });
    return out;
  };
  function distSegmento(q,a,b){
    var dx=b.x-a.x,dy=b.y-a.y,L=dx*dx+dy*dy||1;
    var t=Math.max(0,Math.min(1,((q.x-a.x)*dx+(q.y-a.y)*dy)/L));
    return Math.hypot(q.x-a.x-t*dx,q.y-a.y-t*dy);
  }
  function custoCorredor(reg,alvo,obst){
    // Reserva uma faixa livre a partir da região, não uma seta-resposta.
    var c=0;obst.forEach(function(o){
      if(Math.hypot(o.x-reg.x,o.y-reg.y)<.68)return;
      var d=distSegmento(o,reg,alvo);
      if(d<.66)c+=3*Math.pow(.66-d,2);
    });return c;
  }
  /* Convenção editorial da adição: o esqueleto de carbonos é a referência
     à esquerda, independente da carga ou do tamanho dos grupos incorporados.
     Apenas componentes livres mudam de lugar; nenhum átomo é espelhado. */
  DM.referenciaAdicao=function(S,pos){
    var org=M().organico(S)||[],ids=org.filter(function(id){return pos[id]&&S.at[id].el==='C';});
    if(!ids.length)return null;
    var xs=ids.map(function(id){return pos[id].x;}),ys=ids.map(function(id){return pos[id].y;});
    var min=Math.min.apply(null,xs),max=Math.max.apply(null,xs);
    return {x:(min+max)/2,y:(Math.min.apply(null,ys)+Math.max.apply(null,ys))/2,direita:max,ids:ids};
  };
  function centroComponenteAdicao(S,c,obter){
    var pes=c.filter(function(id){return S.at[id].el!=='H';});
    if(!pes.length)pes=c;
    return pes.reduce(function(x,id){return x+obter(id).x/pes.length;},0);
  }
  /* O semiplano direito começa após o centro do esqueleto. Uma preferência
     suave pela borda direita evita que uma espécie fique sobre o substrato;
     a folga dos átomos e a aproximação anti continuam a decidir a diagonal. */
  function custoLadoAdicao(ref,x,centro){
    if(!ref)return 0;
    return 90*Math.pow(Math.max(0,ref.x+.25-x),2)+90*Math.pow(Math.max(0,ref.x+.45-centro),2)+.9*Math.pow(Math.max(0,ref.direita+.35-centro),2);
  }
  DM.ladosAdicao=function(S,pos){
    var Mc=M(),ref=DM.referenciaAdicao(S,pos),org=Mc.organico(S)||[];
    if(!ref)return null;
    return {centroCarbonico:ref.x,bordaCarbonica:ref.direita,componentes:Mc.componentes(S).filter(function(c){return c.every(function(id){return pos[id];})&&!c.some(function(id){return org.indexOf(id)>=0;});}).map(function(c){
      var x=centroComponenteAdicao(S,c,function(id){return pos[id];});
      return {ids:c.slice(),centro:x,delta:x-ref.x,direita:x>ref.x+.2};
    })};
  };
  DM.organizarAdicao=function(S,pos,aspecto){
    var Mc=M(),reg=DM.regiaoAdicao(S,pos),org=Mc.organico(S)||[],out={},ref=DM.referenciaAdicao(S,pos);
    Object.keys(pos).forEach(function(id){out[id]={x:pos[id].x,y:pos[id].y};});
    var comps=Mc.componentes(S).filter(function(c){return c.every(function(id){return out[id];})&&!c.some(function(id){return org.indexOf(id)>=0;});});
    if(!ref||!comps.length)return {pos:out,comparacoes:[]};
    // Também manter catalisador e espécies espectadoras à direita no produto.
    if(!reg)reg={x:ref.direita,y:ref.y,tipo:'produto'};
    aspecto=Math.max(.55,Math.min(2.2,aspecto||1.45));
    function ancora(c){
      // O H de um HX ou de um doador positivo pode ficar voltado à região
      // da dupla. Todos os H equivalentes e ambos os carbonos seguem disponíveis.
      var h=c.filter(function(id){return S.at[id].el==='H';});
      if(reg.tipo==='dupla'&&h.length&&(c.length===2||c.some(function(id){return Mc.carga(S,id)>0;})))return h[0];
      return c.filter(function(id){return S.at[id].el!=='H';})[0]||c[0];
    }
    function prioridade(c){
      if(reg.tipo==='dupla')return c.some(function(id){return Mc.carga(S,id)>0;})?0:c.length===2?1:2;
      return c.some(function(id){return Mc.carga(S,id)<0;})?0:1;
    }
    comps.sort(function(a,b){return prioridade(a)-prioridade(b)||a[0].localeCompare(b[0]);});
    var fixos=DM.pontosOcupadosAdicao(S,out,org),reservas=[],comparacoes=[];
    comps.forEach(function(c,idx){
      var id=ancora(c),orig=out[id],loc=DM.pontosOcupadosAdicao(S,out,c),mov={};
      c.forEach(function(k){mov[k]={x:out[k].x-orig.x,y:out[k].y-orig.y};});
      function transforma(p,alvo,ang){var x=p.x-orig.x,y=p.y-orig.y;return {x:alvo.x+x*Math.cos(ang)-y*Math.sin(ang),y:alvo.y+x*Math.sin(ang)+y*Math.cos(ang)};}
      function avalia(alvo,ang){
        var pts=loc.map(function(p){return transforma(p,alvo,ang);}),custo=0,dist=Math.hypot(alvo.x-reg.x,alvo.y-reg.y);
        pts.forEach(function(p){
          fixos.forEach(function(q){var d=Math.hypot(p.x-q.x,p.y-q.y);if(d<1.05)custo+=24*Math.pow(1.05-d,2);});
          reservas.forEach(function(r){var d=distSegmento(p,reg,r);if(d<.68)custo+=8*Math.pow(.68-d,2);});
        });
        var centro=centroComponenteAdicao(S,c,function(k){return transforma(out[k],alvo,ang);});
        custo+=custoLadoAdicao(ref,alvo.x,centro);
        // Aproximar a altura da fonte à região reativa sem sacrificar a folga.
        custo+=.65*Math.pow(Math.max(0,Math.abs(alvo.y-reg.y)-.65),2);
        if(reg.tipo!=='produto')custo+=custoCorredor(reg,alvo,fixos)*3;
        // A aproximação anti ao halônio é uma disposição geométrica,
        // sem decidir o carbono atacado.
        if(reg.tipo==='ponte'&&idx===0){
          var alinh=(alvo.x-reg.x)*Math.cos(reg.normal)+(alvo.y-reg.y)*Math.sin(reg.normal);
          if(alinh<.7)custo+=8*Math.pow(.7-alinh,2);
        }
        if(reg.tipo==='dupla'&&idx===0){
          var angAlvo=Math.atan2(alvo.y-reg.y,alvo.x-reg.x);
          custo+=.8*(1-Math.abs(Math.cos(angAlvo-reg.normal)));
        }
        // Evitar que a própria espécie encubra a região de aproximação.
        pts.forEach(function(p,i){
          if(loc[i].id===id)return;
          var d=distSegmento(p,reg,alvo);
          if(d<.45&&Math.hypot(p.x-reg.x,p.y-reg.y)<dist-.2)custo+=4*Math.pow(.45-d,2);
        });
        var todos=fixos.concat(pts),xs=todos.map(function(p){return p.x;}),ys=todos.map(function(p){return p.y;});
        var w=Math.max.apply(null,xs)-Math.min.apply(null,xs),h=Math.max.apply(null,ys)-Math.min.apply(null,ys);
        custo+=.22*Math.max(w/aspecto,h)+.42*dist+.025*Math.hypot(alvo.x-orig.x,alvo.y-orig.y);
        return {alvo:alvo,ang:ang,pts:pts,custo:custo,centro:centro,direita:alvo.x>=ref.x+.25&&centro>=ref.x+.45};
      }
      var inicial=avalia(orig,0),melhor=inicial,baseAng=Number.isFinite(reg.normal)?reg.normal:0;
      // Candidatos em torno da região inteira. Sem espelhamento nem troca
      // de átomos. Para as espécies secundárias, reservar espaço adicional.
      var raios=idx===0?[1.65,2.0,2.4,2.9,3.5,4.2]:[1.95,2.4,2.9,3.5,4.2,5.2];
      // Para cadeias longas, também explorar a faixa à direita da âncora.
      var alcance=Math.max(0,ref.direita-reg.x);if(alcance>2)raios.push(alcance+1.5,alcance+2.3);
      raios.forEach(function(r){
        for(var i=0;i<12;i++){
          var a=baseAng+i*Math.PI/6,alvo={x:reg.x+r*Math.cos(a),y:reg.y+r*Math.sin(a)};
          // Não procurar candidatos automáticos do lado esquerdo.
          if(alvo.x<ref.x+.25)continue;
          for(var j=0;j<(c.length>1?6:1);j++){
            var t=avalia(alvo,j*Math.PI/3);
            if(t.direita&&t.custo<melhor.custo-1e-6)melhor=t;
          }
        }
      });
      c.forEach(function(k){out[k]=transforma(out[k],melhor.alvo,melhor.ang);});
      fixos=fixos.concat(melhor.pts);reservas.push(melhor.alvo);
      comparacoes.push({ids:c.slice(),antes:inicial.custo,depois:melhor.custo,deltaDireita:melhor.centro-ref.x,direita:melhor.direita,distancia:Math.hypot(melhor.alvo.x-reg.x,melhor.alvo.y-reg.y)});
    });
    return {pos:out,comparacoes:comparacoes};
  };
  /* Ponto de aproximação de um íon já selecionado pela física. A escolha
     química continua a mesma; consideramos todos os átomos e H do entorno. */
  DM.contatoAdicao=function(S,pos,ion,carregado,alvo,ocupados,anterior){
    var reg=DM.regiaoAdicao(S,pos),pa=pos[alvo],pc=pos[carregado],ref=DM.referenciaAdicao(S,pos);
    if(!reg||!pa||!pc)return anterior;
    var ids=Object.keys(pos).filter(function(id){return ion.ids.indexOf(id)<0;});
    var obst=DM.pontosOcupadosAdicao(S,pos,ids),loc=DM.pontosOcupadosAdicao(S,pos,ion.ids);
    var centro=reg.tipo==='ponte'&&reg.ponte===alvo?reg:pa,anti=centro===reg;
    function custo(q){
      var d=Math.hypot(q.x-pa.x,q.y-pa.y);if(d>3.05)return Infinity;
      var xcomp=centroComponenteAdicao(S,ion.ids,function(id){return {x:q.x+pos[id].x-pc.x};});
      var score=custoCorredor(centro,q,obst)*3+.30*d+.12*Math.hypot(q.x-pc.x,q.y-pc.y)+custoLadoAdicao(ref,q.x,xcomp)+.5*Math.pow(Math.max(0,Math.abs(q.y-centro.y)-.65),2);
      loc.forEach(function(p){
        var x=q.x+p.x-pc.x,y=q.y+p.y-pc.y;
        obst.concat(ocupados||[]).forEach(function(o){var r=Math.hypot(x-o.x,y-o.y);if(r<1.15)score+=25*Math.pow(1.15-r,2);});
      });
      if(anti){var a=(q.x-centro.x)*Math.cos(reg.normal)+(q.y-centro.y)*Math.sin(reg.normal);if(a<.8)score+=10*Math.pow(.8-a,2);}
      return score;
    }
    var best={q:anterior,c:custo(anterior)},base=anti?reg.normal:Math.atan2(pc.y-pa.y,pc.x-pa.x);
    [1.65,1.95,2.25].forEach(function(r){
      for(var i=0;i<24;i++){var a=base+i*Math.PI/12,q={x:centro.x+r*Math.cos(a),y:centro.y+r*Math.sin(a)};
        if(ref&&q.x<ref.x+.25)continue;
        var c=custo(q);
        if(c<best.c-1e-6)best={q:q,c:c};}
    });
    return best.q;
  };

  /* ══ O DESENHO ═══════════════════════════════════════════════════
     desenhar(ctx, S, pos, area, P, o) → { T(id) na tela, encaixes: { pares, ligacoes, atomos } }
     o: { setas: [...], realce: { at: id } (a fonte escolhida no modo toque), fantasma: {de, x, y} (a seta sendo arrastada) } */
  /* Compactação puramente visual: nesta fase, só água neutra livre.
     Não altera S, pos nem os identificadores dos átomos. Sem usar gabarito. */
  DM.aguasLivres=function(S){
    var Mc=M();
    return Mc.componentes(S).filter(function(c){
      if(c.length!==3)return false;
      var o=c.filter(function(id){return S.at[id].el==='O';});
      if(o.length!==1||c.some(function(id){return Mc.carga(S,id)!==0||Mc.radical(S,id)||S.at[id].hImp;}))return false;
      return c.filter(function(id){return id!==o[0];}).every(function(id){return S.at[id].el==='H'&&S.lig[Mc.chaveLig(o[0],id)]===2;});
    }).map(function(c){return {id:c.filter(function(id){return S.at[id].el==='O';})[0],ids:c.slice()};}).sort(function(a,b){return a.id.localeCompare(b.id);});
  };
  DM.compactarAgua=function(S,pos,setas,expandidas){
    var usados={},escolhidas=expandidas||[],ocultos={},grupos=[];
    (setas||[]).forEach(function(s){[s.de,s.para].forEach(function(e){if(!e)return;(e.at?[e.at]:e.lig||[]).forEach(function(id){usados[id]=true;});});});
    var aguas=DM.aguasLivres(S).filter(function(c){return c.ids.every(function(id){return pos[id]&&!usados[id];})&&escolhidas.indexOf(c.id)<0;});
    if(!aguas.length)return {ocultos:ocultos,grupos:grupos};
    aguas.forEach(function(c){c.ids.forEach(function(id){ocultos[id]=true;});});
    var vis=Object.keys(pos).filter(function(id){return !ocultos[id];}).map(function(id){return pos[id];});
    // Fórmula única em faixa livre sob a estrutura, sem acumular moléculas
    // fora da área útil. O agrupamento guarda a identidade de cada água.
    if(!vis.length)vis=[pos[aguas[0].id]];
    var xs=vis.map(function(p){return p.x;}),ys=vis.map(function(p){return p.y;});
    grupos.push({ids:aguas.map(function(c){return c.id;}),n:aguas.length,texto:(aguas.length>1?aguas.length+' ':'')+'H₂O',
      x:(Math.min.apply(null,xs)+Math.max.apply(null,xs))/2,y:Math.max.apply(null,ys)+1.65});
    return {ocultos:ocultos,grupos:grupos};
  };
  DM.posVisiveis=function(pos,compactacao){
    if(!compactacao||!compactacao.grupos.length)return pos;
    var p={};Object.keys(pos).forEach(function(id){if(!compactacao.ocultos[id])p[id]=pos[id];});
    compactacao.grupos.forEach(function(g,i){p['~grupo'+i]={x:g.x,y:g.y};});
    return p;
  };
  DM.desenhar = function (ctx, S, pos, area, P, o) {
    o = o || {}; var Mc = M(), comp=o.compactacao||{ocultos:{},grupos:[]},ids = Object.keys(S.at).filter(function (id) { return pos[id]&&!comp.ocultos[id]; });
    /* ESTRUTURAL COMPLETA: os H que não reagem (implícitos no sistema) também aparecem, nos maiores espaços livres */
    var hImp = DM.hImplicitos(S, pos);                                 // mesma geometria interna da molécula
    Object.keys(comp.ocultos).forEach(function(id){delete hImp[id];});
    /* AS CUNHAS: o carbono sp3 (quatro ligações simples) em perspectiva, como nos livros — dois ligantes no
       plano (os pesados; no CH3 da ponta, também o H oposto), um para a FRENTE (cunha cheia) e um para TRÁS
       (tracejada), no espaço entre os do plano. O carbono da dupla e o carbocátion (sp2) ficam planos.
       A escolha só depende da geometria: a mesma em todos os quadros da animação. */
    var cunha = {}, difAng = function (a, b) { var d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
    ids.forEach(function (id) {
      var a = S.at[id]; if (a.el !== 'C') return;
      var viz = Mc.vizinhos(S, id).filter(function (v) { return pos[v]; });
      if (viz.some(function (v) { return S.lig[chaveLigD(id, v)] > 2; }) || viz.length + a.hImp !== 4) return;   // só o sp3
      var p0 = pos[id];
      var subs = viz.map(function (v) { return { chave: id + '>' + v, ang: Math.atan2(pos[v].y - p0.y, pos[v].x - p0.x), pesado: S.at[v].el !== 'H' }; })
        .concat((hImp[id] || []).map(function (q, k) { return { chave: id + '>h' + k, ang: q.ang, pesado: false }; }));
      var pesados = subs.filter(function (x) { return x.pesado; }), leves = subs.filter(function (x) { return !x.pesado; });
      if (pesados.length >= 3) { if (leves.length) cunha[leves[0].chave] = 'tras'; return; }        // CH com três pesados: o H para trás
      var plano = pesados.slice(0, 2);
      if (plano.length === 1) {                                     // CH3 da ponta: no plano, também o H oposto ao pesado
        var op = leves.slice().sort(function (x, y) { return difAng(y.ang, plano[0].ang) - difAng(x.ang, plano[0].ang); })[0]; plano.push(op);
      } else if (!plano.length) plano = leves.slice(0, 2);
      var fora = subs.filter(function (x) { return plano.indexOf(x) < 0; }); if (fora.length !== 2) return;
      var vira = Math.atan2(Math.sin(fora[1].ang - fora[0].ang), Math.cos(fora[1].ang - fora[0].ang)) > 0;
      cunha[fora[vira ? 0 : 1].chave] = 'frente'; cunha[fora[vira ? 1 : 0].chave] = 'tras';
    });
    var xs = ids.map(function (id) { return pos[id].x; }), ys = ids.map(function (id) { return pos[id].y; });
    for (var hk in hImp) hImp[hk].forEach(function (q) { xs.push(q.x); ys.push(q.y); });
    comp.grupos.forEach(function(g){xs.push(g.x);ys.push(g.y);});
    var esc, ox, oy;
    if (o.transform) { esc = o.transform.esc; ox = o.transform.ox; oy = o.transform.oy; }      // o mesmo enquadramento do antes e do depois
    else {
      var minX = Math.min.apply(null, xs) - 0.8, maxX = Math.max.apply(null, xs) + 0.8, minY = Math.min.apply(null, ys) - 0.8, maxY = Math.max.apply(null, ys) + 0.8;
      esc = Math.min(o.maxEsc || 120, area.w / (maxX - minX), area.h / (maxY - minY));
      ox = area.x + area.w / 2 - (minX + maxX) / 2 * esc; oy = area.y + area.h / 2 - (minY + maxY) / 2 * esc;
    }
    var T = function (id) { return { x: ox + pos[id].x * esc, y: oy + pos[id].y * esc }; };
    var rotulado = function () { return true; };                          // estrutural completa: todos os átomos com o símbolo
    // A densidade é uma propriedade do desenho, não das coordenadas químicas.
    // Rótulos, pares e espaçamento entre traços duplos conservam a escala tipográfica.
    var escFonte=o.transform&&Number.isFinite(o.transform.escFonte)?o.transform.escFonte:esc;
    var fonte = Math.max(13, Math.min(22, escFonte * 0.3)), raio = fonte * 0.62;
    var enc = { pares: [], ligacoes: [], atomos: [], cargas: [] }, obst=o.rotas?[]:null;
    function rotulo(t,x,y,tam){
      if(obst)obst.push({x:x,y:y,rx:Math.max(tam*.38,String(t).length*tam*.35)+3,ry:tam*.55+3,peso:5});
    }
    function segmento(a,b){
      if(!obst)return;
      var n=Math.max(1,Math.ceil(Math.hypot(b.x-a.x,b.y-a.y)/5));
      for(var j=0;j<=n;j++)obst.push({x:a.x+(b.x-a.x)*j/n,y:a.y+(b.y-a.y)*j/n,rx:3.5,ry:3.5,peso:.45});
    }
    ctx.save(); ctx.lineCap = 'round'; if (o.alpha != null) ctx.globalAlpha = o.alpha;
    // as ligações
    Object.keys(S.lig).forEach(function (k) {
      var p = k.split('|'); if (!pos[p[0]] || !pos[p[1]]||comp.ocultos[p[0]]||comp.ocultos[p[1]]) return;
      var a = T(p[0]), b = T(p[1]), ordem = S.lig[k] / 2, dx = b.x - a.x, dy = b.y - a.y, n = Math.hypot(dx, dy) || 1, ux = dx / n, uy = dy / n, nx = -uy, ny = ux;
      var ra = rotulado(p[0]) ? raio : 0, rb = rotulado(p[1]) ? raio : 0;
      var a2 = { x: a.x + ux * ra, y: a.y + uy * ra }, b2 = { x: b.x - ux * rb, y: b.y - uy * rb };
      var cu = cunha[p[0] + '>' + p[1]] ? [cunha[p[0] + '>' + p[1]], a2, b2] : cunha[p[1] + '>' + p[0]] ? [cunha[p[1] + '>' + p[0]], b2, a2] : null;
      segmento(a2,b2);
      if (cu && ordem === 1) { DM.cunha(ctx, cu[1], cu[2], cu[0], P.texto, Math.max(3.5, esc * 0.06)); var meio0 = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }; enc.ligacoes.push({ lig: [p[0], p[1]], x: meio0.x, y: meio0.y, ordem: ordem }); return; }
      ctx.strokeStyle = P.texto; ctx.lineWidth = Math.max(1.8, esc * 0.035);
      for (var i = 0; i < ordem; i++) {
        var off = (i - (ordem - 1) / 2) * Math.max(5, escFonte * 0.09);
        ctx.beginPath(); ctx.moveTo(a2.x + nx * off, a2.y + ny * off); ctx.lineTo(b2.x + nx * off, b2.y + ny * off); ctx.stroke();
      }
      var meio = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      enc.ligacoes.push({ lig: [p[0], p[1]], x: meio.x, y: meio.y, ordem: ordem });
      if (ordem >= 2) {                                           // a dupla: um encaixe perto de cada carbono (de onde parte o lado)
        enc.ligacoes.push({ lig: [p[0], p[1]], lado: p[0], x: a.x + dx * 0.3, y: a.y + dy * 0.3, ordem: ordem });
        enc.ligacoes.push({ lig: [p[0], p[1]], lado: p[1], x: a.x + dx * 0.7, y: a.y + dy * 0.7, ordem: ordem });
      }
    });
    // os H que não reagem: a ligação e o rótulo
    var fH = fonte * 0.88, rH = fH * 0.6;
    Object.keys(hImp).forEach(function (id) {
      var p = T(id); hImp[id].forEach(function (q, k) {
        var t = { x: ox + q.x * esc, y: oy + q.y * esc }, dx = t.x - p.x, dy = t.y - p.y, n = Math.hypot(dx, dy) || 1;
        var ini = { x: p.x + dx / n * raio, y: p.y + dy / n * raio }, fim = { x: t.x - dx / n * rH, y: t.y - dy / n * rH }, tipo = cunha[id + '>h' + k];
        segmento(ini,fim);
        if (tipo) DM.cunha(ctx, ini, fim, tipo, P.texto, Math.max(3.2, esc * 0.055));
        else { ctx.strokeStyle = P.texto; ctx.lineWidth = Math.max(1.4, esc * 0.028); ctx.beginPath(); ctx.moveTo(ini.x, ini.y); ctx.lineTo(fim.x, fim.y); ctx.stroke(); }
        ctx.fillStyle = P.texto; ctx.font = '600 ' + fH.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('H', t.x, t.y + 0.5); rotulo('H',t.x,t.y+0.5,fH);
      });
    });
    // os átomos: rótulos, pares, cargas, radicais
    ids.forEach(function (id) {
      var a = S.at[id], p = T(id), q = Mc.carga(S, id), pares = Mc.pares(S, id), rad = Mc.radical(S, id);
      if (rotulado(id)) {
        ctx.fillStyle = P.fundo; ctx.beginPath(); ctx.arc(p.x, p.y, raio, 0, Math.PI * 2); ctx.fill();
        var fAt = a.el === 'H' ? fonte * 0.88 : fonte;                     // todo H do mesmo tamanho (os que reagem e os outros)
        ctx.fillStyle = (P.elementos && P.elementos[a.el]) || P.texto; ctx.font = (a.el === 'H' ? '600 ' : '700 ') + fAt.toFixed(1) + 'px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(a.el, p.x, p.y + 0.5); rotulo(a.el,p.x,p.y+0.5,fAt);                                // os H já estão desenhados um a um
      }
      // os espaços livres: pares isolados, radical e carga, nos maiores vãos
      var ocupados = Mc.vizinhos(S, id).filter(function (v) { return pos[v]; }).map(function (v) { var t = T(v); return Math.atan2(t.y - p.y, t.x - p.x); }).concat((hImp[id] || []).map(function (q) { return q.ang; }));   // os H também ocupam
      var itens = []; for (var i2 = 0; i2 < pares; i2++) itens.push('par'); if (rad) itens.push('rad');
      var angs = DM.angulosLivres(ocupados, itens.length + (q ? 1 : 0));
      var dist = (rotulado(id) ? raio : 6) + fonte * 0.32;
      itens.forEach(function (it, i3) {
        var ang = angs[i3], cx = p.x + Math.cos(ang) * dist, cy = p.y + Math.sin(ang) * dist, tx = -Math.sin(ang), ty = Math.cos(ang);
        ctx.fillStyle = P.texto;
        if (it === 'par') { [-1, 1].forEach(function (s) { ctx.beginPath(); ctx.arc(cx + tx * s * fonte * 0.17, cy + ty * s * fonte * 0.17, Math.max(1.8, fonte * 0.1), 0, Math.PI * 2); ctx.fill(); }); enc.pares.push({ at: id, x: cx, y: cy }); }
        else {                                                       // o RADICAL: o elétron num círculo (⊙), a mesma linguagem do ⊕ e do ⊖ das cargas
          var rr = fonte * 0.36, cxr = p.x + Math.cos(ang) * (dist + 3), cyr = p.y + Math.sin(ang) * (dist + 3);
          ctx.strokeStyle = P.texto; ctx.lineWidth = 1.6; ctx.fillStyle = P.fundo; ctx.beginPath(); ctx.arc(cxr, cyr, rr, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = P.texto; ctx.beginPath(); ctx.arc(cxr, cyr, Math.max(2.2, fonte * 0.13), 0, Math.PI * 2); ctx.fill();
          enc.pares.push({ at: id, x: cxr, y: cyr, radical: true });
        }
      });
      if (q) {
        var ang = angs[itens.length], cx2 = p.x + Math.cos(ang) * (dist + 3), cy2 = p.y + Math.sin(ang) * (dist + 3), r = fonte * 0.36;
        ctx.strokeStyle = P.texto; ctx.lineWidth = 1.6; ctx.fillStyle = P.fundo; ctx.beginPath(); ctx.arc(cx2, cy2, r, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(cx2 - r * 0.55, cy2); ctx.lineTo(cx2 + r * 0.55, cy2); if (q > 0) { ctx.moveTo(cx2, cy2 - r * 0.55); ctx.lineTo(cx2, cy2 + r * 0.55); } ctx.stroke();
        enc.cargas.push({ at: id, x: cx2, y: cy2, q: q });                // pegar o íon pela carga também
      }
      enc.atomos.push({ at: id, x: p.x, y: p.y, r: rotulado(id) ? raio : 9 });
    });
    var gruposCompactos=[];
    comp.grupos.forEach(function(g){
      var x=ox+g.x*esc,y=oy+g.y*esc;
      ctx.fillStyle=P.texto;ctx.font='600 '+fonte.toFixed(1)+'px system-ui, sans-serif';
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(g.texto,x,y);
      rotulo(g.texto,x,y,fonte);
      gruposCompactos.push({ids:g.ids.slice(),n:g.n,texto:g.texto,x:x,y:y,r:Math.max(22,g.texto.length*fonte*.34+8)});
    });
    // o realce da fonte escolhida (modo toque)
    if (o.realce) { var pr = o.realce; ctx.strokeStyle = P.acento; ctx.lineWidth = 3; ctx.beginPath(); ctx.arc(pr.x, pr.y, 14, 0, Math.PI * 2); ctx.stroke(); }
    // as setas
    (o.setas || []).forEach(function (s) { DM.seta(ctx, s.x0, s.y0, s.x1, s.y1, s.n, s.cor || P.acento, s.lado || 1); });
    if (o.fantasma) { var f = o.fantasma; ctx.globalAlpha = 0.6; DM.seta(ctx, f.x0, f.y0, f.x1, f.y1, f.n, P.acento, 1); ctx.globalAlpha = 1; }
    ctx.restore();
    if(obst){
      enc.cargas.forEach(function(a){obst.push({x:a.x,y:a.y,rx:10,ry:10,peso:5});});
      enc.pares.forEach(function(a){obst.push({x:a.x,y:a.y,rx:7,ry:7,peso:2});});
    }
    return { T: T, esc: esc, escFonte:escFonte, ox: ox, oy: oy, encaixes: enc, obstaculos:obst, gruposCompactos:gruposCompactos };
  };
  /* a cunha: cheia (para a FRENTE: estreita no carbono, larga no ligante) ou tracejada (para TRÁS) */
  DM.cunha = function (ctx, p, q, tipo, cor, larg) {
    var dx = q.x - p.x, dy = q.y - p.y, n = Math.hypot(dx, dy) || 1, nx = -dy / n, ny = dx / n;
    ctx.save(); ctx.fillStyle = cor; ctx.strokeStyle = cor;
    if (tipo === 'frente') { ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(q.x + nx * larg, q.y + ny * larg); ctx.lineTo(q.x - nx * larg, q.y - ny * larg); ctx.closePath(); ctx.fill(); }
    else { ctx.lineWidth = 1.5; ctx.lineCap = 'butt'; for (var t = 0.12; t <= 1.001; t += 0.15) { var mx = p.x + dx * t, my = p.y + dy * t, w = larg * t; ctx.beginPath(); ctx.moveTo(mx + nx * w, my + ny * w); ctx.lineTo(mx - nx * w, my - ny * w); ctx.stroke(); } }
    ctx.restore();
  };
  var chaveLigD = function (a, b) { return a < b ? a + '|' + b : b + '|' + a; };
  /* os anéis (ciclos pequenos) de cada molécula, pelos índices do sistema */
  DM.aneisDe = function (S, pos) {
    var Mc = M(), ids = Object.keys(S.at).filter(function (id) { return pos[id] && S.at[id].el !== 'H'; }), aneis = [];
    var viz = function (id) { return Mc.vizinhos(S, id).filter(function (v) { return ids.indexOf(v) >= 0; }); };
    ids.forEach(function (a) { viz(a).forEach(function (b) {
      if (b < a) return; var pai = {}; pai[b] = null; var fila = [b];                // o menor caminho de b até a sem usar a ligação a–b
      while (fila.length) { var x = fila.shift(); if (x === a) break; viz(x).forEach(function (y) { if (y in pai || (x === b && y === a)) return; pai[y] = x; fila.push(y); }); }
      if (!(a in pai)) return; var ciclo = []; for (var y = a; y != null; y = pai[y]) ciclo.push(y);
      if (ciclo.length >= 3 && ciclo.length <= 8) { var k = ciclo.slice().sort().join(','); if (!aneis.some(function (r) { return r.slice().sort().join(',') === k; })) aneis.push(ciclo); }
    }); });
    return aneis;
  };
  /* O DESVIO: os n itens de um átomo (H) começam nos maiores espaços livres (a geometria dos livros) e o
     conjunto GIRA EM BLOCO até ±60° para a rotação com MAIS FOLGA em relação aos obstáculos (átomos e H já
     postos); nunca a menos de 35° das ligações do próprio átomo. Determinístico: o mesmo resultado em todo quadro. */
  DM.esquivar = function (p, ocupados, n, dist, obst, giroMax) {
    var base = DM.angulosLivres(ocupados, n); if (!base.length) return base;
    var difAng = function (a, b) { var d = Math.abs(a - b) % (2 * Math.PI); return d > Math.PI ? 2 * Math.PI - d : d; };
    var folga = function (angs) {
      var m = Infinity;
      for (var i = 0; i < angs.length; i++) {
        if (ocupados.some(function (o) { return difAng(o, angs[i]) < 0.96; })) return -1;             // a menos de 55° de uma ligação: não
        var x = p.x + Math.cos(angs[i]) * dist, y = p.y + Math.sin(angs[i]) * dist;
        obst.forEach(function (q) { var d = Math.hypot(q.x - x, q.y - y); if (d < m) m = d; });
        for (var j = 0; j < i; j++) { var x2 = p.x + Math.cos(angs[j]) * dist, y2 = p.y + Math.sin(angs[j]) * dist, d2 = Math.hypot(x2 - x, y2 - y); if (d2 < m) m = d2; }
      }
      return m;
    };
    var melhor = { angs: base, f: folga(base) };
    if (melhor.f >= 0.95) return base;                                 // já folgado: fica a geometria dos livros
    for (var g = 5; g <= (giroMax || 60); g += 5) [g, -g].forEach(function (gr) {
      var r = gr * Math.PI / 180, angs = base.map(function (a) { return a + r; }), f = folga(angs);
      if (f > melhor.f + 0.02) melhor = { angs: angs, f: f };
    });
    return melhor.angs;
  };
  /* OS H IMPLÍCITOS DA MOLÉCULA INTEIRA (o desenho e o verificador usam esta mesma função): átomo por átomo,
     cada um desviando dos átomos e dos H já postos */
  /* A RELAXAÇÃO DOS H (como se espalham rótulos sem choque nos desenhos de moléculas): cada H é um ponto que
     só DESLIZA num círculo em volta do seu átomo; todos os pontos se repelem (átomos e H, mais forte de perto),
     e cada H é empurrado para longe das ligações do próprio átomo. Todos andam juntos, em passos pequenos;
     partem da posição dos livros (os maiores espaços livres). Determinístico: o mesmo em todo quadro.
     moverExplicitos: também os átomos H do sistema (terminais), que então ganham a posição nova em pos. */
  DM.relaxarH = function (S, pos, moverExplicitos) {
    var Mc = M(), itens = [], fixos = [];
    var explicitoMovel = function (id) { if (!moverExplicitos || S.at[id].el !== 'H') return false; var v = Mc.vizinhos(S, id); return v.length === 1 && pos[v[0]]; };
    Object.keys(pos).forEach(function (id) { if (S.at[id] && !explicitoMovel(id)) fixos.push({ id: id, x: pos[id].x, y: pos[id].y }); });
    Object.keys(S.at).filter(function (id) { return pos[id] && S.at[id].el !== 'H'; }).sort().forEach(function (id) {
      var p = pos[id], viz = Mc.vizinhos(S, id).filter(function (v) { return pos[v]; });
      var movE = viz.filter(function (v) { return explicitoMovel(v); }), fixosV = viz.filter(function (v) { return !explicitoMovel(v); });
      var ocup = fixosV.map(function (v) { return Math.atan2(pos[v].y - p.y, pos[v].x - p.x); });
      var n = S.at[id].hImp + movE.length; if (!n) return;
      var angs = DM.angulosLivres(ocup, n);
      // os explícitos móveis ficam com os ângulos mais próximos dos que já têm (para não trocarem de lugar)
      var livres = angs.slice();
      movE.forEach(function (h) { var a0 = Math.atan2(pos[h].y - p.y, pos[h].x - p.x), k = 0, dm = 9; livres.forEach(function (a, i) { var d = Math.abs(Math.atan2(Math.sin(a - a0), Math.cos(a - a0))); if (d < dm) { dm = d; k = i; } }); itens.push({ pai: id, ang: livres[k], r: 0.75, h: h, ocup: ocup }); livres.splice(k, 1); });
      livres.forEach(function (a) { itens.push({ pai: id, ang: a, r: 0.68, h: null, ocup: ocup }); });
    });
    var ponto = function (it) { var p = pos[it.pai]; return { x: p.x + Math.cos(it.ang) * it.r, y: p.y + Math.sin(it.ang) * it.r }; };
    for (var it = 0; it < 90; it++) {
      var pts = itens.map(ponto), passo = 0.12 * (1 - it / 100);
      itens.forEach(function (a, i) {
        var pa = pts[i], fx = 0, fy = 0;
        var empurra = function (q, peso) { var dx = pa.x - q.x, dy = pa.y - q.y, d = Math.hypot(dx, dy); if (d < 1e-6 || d > 2) return; var f = peso / (d * d * d); fx += dx * f; fy += dy * f; };
        fixos.forEach(function (q) { if (q.id !== a.pai && q.id !== a.h) empurra(q, S.at[q.id].el === 'H' ? 1 : 1.6); });   // os pesados empurram mais
        pts.forEach(function (q, j) { if (j !== i) empurra(q, 1); });
        var tx = -Math.sin(a.ang), ty = Math.cos(a.ang), t = (fx * tx + fy * ty) / a.r;
        a.ocup.forEach(function (o) { var d = Math.atan2(Math.sin(a.ang - o), Math.cos(a.ang - o)); if (Math.abs(d) < 1.3) t += 0.35 * Math.sign(d || 1) / Math.max(0.15, d * d); });   // longe das ligações do átomo
        a.ang += Math.max(-passo, Math.min(passo, t * 0.02));
      });
    }
    var out = {};
    itens.forEach(function (a) { var q = ponto(a); if (a.h) { pos[a.h].x = q.x; pos[a.h].y = q.y; } else (out[a.pai] = out[a.pai] || []).push({ ang: a.ang, x: q.x, y: q.y }); });
    return out;
  };
  DM.hImplicitos = function (S, pos) { return DM.relaxarH(S, pos, false); };          // o desenho: só os implícitos se movem


  /* O ENQUADRAMENTO DE VÁRIAS CENAS JUNTAS (o antes e o depois de um passo): a mesma escala e o mesmo
     centro, para a animação não saltar de tamanho; folga para os H e os pares.
     folga (opcional): { lig, px } — a folga em cada borda, em ligações mais px. A de sempre é 1,4 ligação.
     DM.FOLGA_JUSTA cobre o que se desenha além dos átomos: o H que não reage (a 0,68 ligação do átomo, com o
     rótulo), os pares, a carga e o radical (até 1,3 letra + 3 px do átomo). */
  DM.FOLGA_JUSTA = { lig: 0.8, px: 10 };
  DM.transformar = function (posicoes, area, maxEsc, folga) {
    var fl = folga ? folga.lig : 1.4, fp = folga ? folga.px : 0;
    var xs = [], ys = []; posicoes.forEach(function (pos) { for (var id in pos) { xs.push(pos[id].x); ys.push(pos[id].y); } });
    var minX = Math.min.apply(null, xs) - fl, maxX = Math.max.apply(null, xs) + fl, minY = Math.min.apply(null, ys) - fl, maxY = Math.max.apply(null, ys) + fl;
    var esc = Math.min(maxEsc || 120, (area.w - 2 * fp) / (maxX - minX), (area.h - 2 * fp) / (maxY - minY));
    return { esc: esc, ox: area.x + area.w / 2 - (minX + maxX) / 2 * esc, oy: area.y + area.h / 2 - (minY + maxY) / 2 * esc };
  };
  /* Adição: encurtar a distância gráfica, sem encolher letras nem apertar
     ligações duplas. Limite conservador para uma ligação C–H de ~0,70 unidade:
     os dois raios tipográficos mais uma faixa de traço de 7 px.
     Se a cena já é pequena, não aplicar redução adicional. */
  DM.transformarDenso=function(tf,area){
    var e=tf.esc;if(!Number.isFinite(e)||e<=0)return tf;
    var fonte=Math.max(13,Math.min(22,e*.3));
    var fator=Math.min(1,Math.max(.88,(1.24*fonte+7)/(.70*e)));
    var cx=area.x+area.w/2,cy=area.y+area.h/2;
    return {esc:e*fator,escFonte:e,ox:cx+(tf.ox-cx)*fator,oy:cy+(tf.oy-cy)*fator};
  };
  /* as posições a meio caminho (s de 0 a 1) */
  DM.interpolar = function (pa, pb, s) { var out = {}; for (var id in pa) { var b = pb[id] || pa[id]; out[id] = { x: pa[id].x + (b.x - pa[id].x) * s, y: pa[id].y + (b.y - pa[id].y) * s }; } return out; };
  /* os ângulos livres: n itens nos maiores vãos entre as ligações, como os H */
  DM.angulosLivres = function (ocupados, n) {
    if (!n) return [];
    var angs = ocupados.slice().sort(function (a, b) { return a - b; }), out = [];
    if (!angs.length) { for (var i = 0; i < n; i++) out.push(-Math.PI / 2 + i * 2 * Math.PI / n); return out; }
    var vaos = angs.map(function (a, i) { return { ini: a, tam: (i + 1 < angs.length ? angs[i + 1] : angs[0] + 2 * Math.PI) - a, k: 0 }; });
    for (var j = 0; j < n; j++) { vaos.sort(function (x, y) { return y.tam / (y.k + 1) - x.tam / (x.k + 1); }); vaos[0].k++; }
    vaos.forEach(function (v) { for (var k = 1; k <= v.k; k++) out.push(v.ini + v.tam * k / (v.k + 1)); });
    return out;
  };
  /* ══ A SETA ═════════════════════════════════════════════════════
     curva CÚBICA (como nos programas de desenho químico): 'curva' é o afastamento máximo da corda, em px,
     com sinal (o lado); a ponta segue a tangente do fim; um contorno da cor do fundo por baixo separa a seta
     das ligações que ela cruza. n = 2: ponta cheia (par de elétrons); n = 1: farpa (meia ponta, por fora).
     progresso (0–1): a seta cresce da fonte até a ponta (ao nascer). */
  DM.controles = function (x0, y0, x1, y1, curva, forma) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, k = curva * 4 / 3;
    var f=forma||[.22,.22,1,1];
    return [{ x: x0, y: y0 }, { x: x0 + dx*f[0] + nx*k*f[2], y: y0 + dy*f[0] + ny*k*f[2] }, { x: x1 - dx*f[1] + nx*k*f[3], y: y1 - dy*f[1] + ny*k*f[3] }, { x: x1, y: y1 }];
  };
  var bez = function (c, t) { var u = 1 - t; return { x: u * u * u * c[0].x + 3 * u * u * t * c[1].x + 3 * u * t * t * c[2].x + t * t * t * c[3].x, y: u * u * u * c[0].y + 3 * u * u * t * c[1].y + 3 * u * t * t * c[2].y + t * t * t * c[3].y }; };
  /* Subdividir o traçado sem alterar os quatro controles da cúbica.
     O comprimento do polígono de controle limita o comprimento do arco.
     A mesma amostragem serve ao canvas, SVG e à verificação final. */
  DM.amostrarBezier=function(c,progresso,minimo,maximo){
    var t=progresso==null?1:Math.max(0,Math.min(1,progresso)),L=0;
    for(var i=1;i<c.length;i++)L+=Math.hypot(c[i].x-c[i-1].x,c[i].y-c[i-1].y);
    var n=Math.min(maximo||192,Math.max(minimo||96,Math.ceil(L/2)));
    // Para a seta que nasce, não calcular o trecho ainda invisível.
    n=Math.max(1,Math.ceil(n*t));
    var pts=[];for(var j=0;j<=n;j++)pts.push(bez(c,t*j/n));
    return pts;
  };
  DM.seta = function (ctx, x0, y0, x1, y1, n, cor, curva, progresso, fundo, forma) {
    if (typeof curva !== 'number') curva = 30;
    var c = DM.controles(x0, y0, x1, y1, curva, forma), t1 = progresso == null ? 1 : Math.max(0.02, Math.min(1, progresso)), pts = [];
    if(forma)pts=DM.amostrarBezier(c,t1,96,192);
    else for (var i = 0; i <= 28; i++) pts.push(bez(c, t1 * i / 28));
    var fim = pts[pts.length - 1], antes = t1>=.999?c[2]:(pts[pts.length - 3] || pts[0]), ang = Math.atan2(fim.y - antes.y, fim.x - antes.x);
    ctx.save(); ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    var traco = function () { ctx.beginPath(); ctx.moveTo(pts[0].x, pts[0].y); for (var k = 1; k < pts.length; k++) ctx.lineTo(pts[k].x, pts[k].y); ctx.stroke(); };
    if (fundo) { ctx.strokeStyle = fundo; ctx.lineWidth = 6.5; traco(); }
    ctx.strokeStyle = cor; ctx.lineWidth = 2.4; traco();
    if (t1 >= 0.999) {                                           // a ponta, alinhada com o fim da curva
      var tam = forma?Math.max(8,Math.min(13,Math.hypot(x1-x0,y1-y0)*.25)):13, ab = 0.42, lado = curva >= 0 ? 1 : -1;
      var b1 = { x: fim.x + Math.cos(ang + Math.PI - ab) * tam, y: fim.y + Math.sin(ang + Math.PI - ab) * tam };
      var b2 = { x: fim.x + Math.cos(ang + Math.PI + ab) * tam, y: fim.y + Math.sin(ang + Math.PI + ab) * tam };
      var mio = { x: fim.x + Math.cos(ang + Math.PI) * tam * 0.62, y: fim.y + Math.sin(ang + Math.PI) * tam * 0.62 };
      ctx.fillStyle = cor; ctx.beginPath();
      if (n === 1) { var bx = lado > 0 ? b1 : b2; ctx.moveTo(fim.x, fim.y); ctx.lineTo(bx.x, bx.y); ctx.lineTo(mio.x, mio.y); }   // a farpa: meia ponta, por fora
      else { ctx.moveTo(fim.x, fim.y); ctx.lineTo(b1.x, b1.y); ctx.lineTo(mio.x, mio.y); ctx.lineTo(b2.x, b2.y); }
      ctx.closePath(); if (fundo) { ctx.strokeStyle = fundo; ctx.lineWidth = 2; ctx.stroke(); } ctx.fill();
    }
    ctx.restore();
  };
  DM.pontoNaSeta = function (x0, y0, x1, y1, curva, u, forma) { return bez(DM.controles(x0, y0, x1, y1, curva, forma), Math.max(0, Math.min(1, u))); };
  DM.rotaSeta = function(DM,q,original,obst){
    var L=Math.hypot(q.x1-q.x0,q.y1-q.y0)||1,sinal=original<0?-1:1,mag=Math.abs(original);
    function pontos(curva){
      return Array.from({length:41},function(_,i){return DM.pontoNaSeta(q.x0,q.y0,q.x1,q.y1,curva,i/40);});
    }
    function custo(pts){
      var total=0;
      pts.forEach(function(p,i){
        if(i===0||i===pts.length-1)return;
        obst.forEach(function(o){
          // Só o contato local intencional com o encaixe da seta é permitido.
          var r0=Math.hypot(o.x-q.x0,o.y-q.y0),r1=Math.hypot(o.x-q.x1,o.y-q.y1);
          if((r0<12&&Math.hypot(p.x-q.x0,p.y-q.y0)<14)||(r1<12&&Math.hypot(p.x-q.x1,p.y-q.y1)<14))return;
          var d=Math.hypot((p.x-o.x)/o.rx,(p.y-o.y)/o.ry);
          if(d<1.15)total+=o.peso*(1.15-d);
        });
      });
      return total;
    }
    var ini=pontos(original),antes=custo(ini),melhor={curva:original,pontos:ini,custo:antes};
    var limite=Math.max(mag,Math.min(110,L*.85+16));
    var candidatos=[12,18,mag*.5,mag*.7,mag*.85,mag*1.15,mag*1.35,mag*1.6,mag*1.9,limite];
    for(var j=12;j<=limite;j+=6)candidatos.push(j);
    candidatos.forEach(function(v){
      if(v<8||v>limite)return;
      var curva=sinal*v,pts=pontos(curva),score=custo(pts);
      // Evitar arcos enormes por uma melhora desprezível. Nunca piorar colisões.
      if(score+Math.abs(v-mag)*.015<melhor.custo+Math.abs(melhor.curva-original)*.015-1e-7)
        melhor={curva:curva,pontos:pts,custo:score};
    });
    melhor.antes=antes;
    return melhor;
  };
  /* Curva editorial v2: controles independentes, mesmo lado escolhido
     pelo aluno e mesmos encaixes. Ajustar as tangentes para sair do
     par eletrônico para fora do átomo e chegar em direção ao alvo. */
  DM.refinarRotaSeta=function(q,original,obst,dir){
    var base=DM.rotaSeta(DM,q,original,obst),L=Math.hypot(q.x1-q.x0,q.y1-q.y0)||1;
    var sinal=original<0?-1:1,melhor=null,limite=Math.max(Math.abs(original),Math.min(110,.85*L+16));
    function angulo(ax,ay,bx,by){
      var n=Math.hypot(ax,ay)*Math.hypot(bx,by);
      return n?1-Math.max(-1,Math.min(1,(ax*bx+ay*by)/n)):0;
    }
    function avalia(curva,forma){
      var c=DM.controles(q.x0,q.y0,q.x1,q.y1,curva,forma),pts=[],col=0,len=0;
      for(var i=0;i<=40;i++){
        var p=bez(c,i/40);pts.push(p);
        if(i)len+=Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y);
        if(!i||i===40)continue;
        obst.forEach(function(o){
          var r0=Math.hypot(o.x-q.x0,o.y-q.y0),r1=Math.hypot(o.x-q.x1,o.y-q.y1);
          if((r0<12&&Math.hypot(p.x-q.x0,p.y-q.y0)<14)||(r1<12&&Math.hypot(p.x-q.x1,p.y-q.y1)<14))return;
          var d=Math.hypot((p.x-o.x)/o.rx,(p.y-o.y)/o.ry);
          if(d<1.15)col+=o.peso*(1.15-d);
        });
      }
      if(col>base.antes+1e-7)return;
      var t0={x:c[1].x-c[0].x,y:c[1].y-c[0].y},t1={x:c[3].x-c[2].x,y:c[3].y-c[2].y};
      var saida=dir&&dir.saida?angulo(t0.x,t0.y,dir.saida.x,dir.saida.y):0;
      var chegada=dir&&dir.chegada?angulo(t1.x,t1.y,dir.chegada.x,dir.chegada.y):0;
      var score=col*5+saida*2.3+chegada*2.8+.028*Math.max(0,len-L)+.008*Math.abs(curva-original);
      if(!melhor||score<melhor.score-1e-7)melhor={curva:curva,forma:forma.slice(),pontos:pts,custo:col,score:score,comprimento:len,saida:saida,chegada:chegada};
    }
    var padrao=[.22,.22,1,1];
    avalia(original,padrao);avalia(base.curva,padrao);
    // Controles assimétricos no mesmo semiplano. Não gerar laços.
    var mags=[Math.abs(base.curva),Math.abs(original),Math.max(8,.18*L),Math.max(8,.32*L),Math.max(8,Math.abs(base.curva)*.65),Math.min(limite,Math.abs(base.curva)*1.25)];
    mags.forEach(function(m){
      if(m>limite||m<8)return;
      [.22,.38].forEach(function(t){
        [.25,.65,1,1.35].forEach(function(a){
          [.25,.65,1,1.35].forEach(function(b){avalia(sinal*m,[t,.22,a,b]);});
        });
      });
    });
    if(!melhor)return Object.assign(base,{forma:padrao});
    melhor.antes=base.antes;return melhor;
  };
  /* Roteamento v3. O sinal do gesto e seus encaixes são invariantes.
     Candidatos têm tangentes independentes (avanço e afastamento),
     com progressão monotônica sobre a corda para não gerar laços.
     A colisão histórica de cada candidato não pode superar a original.
     A pontuação nova considera folga, ponta, arqueamento e suavidade. */
  DM.candidatosBezier=function(q,original,obst,dir,denso){
    var base=DM.rotaSeta(DM,q,original,obst),L=Math.hypot(q.x1-q.x0,q.y1-q.y0)||1,
        dx=(q.x1-q.x0)/L,dy=(q.y1-q.y0)/L,sg=original<0?-1:1,
        mag=Math.abs(original),lim=Math.max(mag,Math.min(110,.85*L+16)),todos=[],vistos={};
    var origem={x:q.x0,y:q.y0},destino={x:q.x1,y:q.y1};
    var obs=obst.map(function(o){return {o:o,r0:Math.hypot(o.x-q.x0,o.y-q.y0),r1:Math.hypot(o.x-q.x1,o.y-q.y1)};});
    function ang(ax,ay,bx,by){
      var n=Math.hypot(ax,ay)*Math.hypot(bx,by);
      return n?1-Math.max(-1,Math.min(1,(ax*bx+ay*by)/n)):0;
    }
    function avalia(curva,forma){
      if(!Number.isFinite(curva)||Math.sign(curva)!==sg||forma[0]<.10||forma[1]<.10||forma[0]+forma[1]>.92||forma[2]<.12||forma[3]<.12)return;
      var chave=[curva].concat(forma).map(function(x){return x.toFixed(5);}).join('|');
      if(vistos[chave])return;vistos[chave]=true;
      var c=DM.controles(q.x0,q.y0,q.x1,q.y1,curva,forma),pts=[],col=0,folga=0,len=0,arqueamento=0,virada=0;
      // Limite convexo da Bézier: obstáculos exteriores não a atingem.
      var minX=Math.min.apply(null,c.map(function(p){return p.x;}))-24,maxX=Math.max.apply(null,c.map(function(p){return p.x;}))+24,
          minY=Math.min.apply(null,c.map(function(p){return p.y;}))-24,maxY=Math.max.apply(null,c.map(function(p){return p.y;}))+24;
      var perto=obs.filter(function(z){var o=z.o;return o.x+o.rx>=minX&&o.x-o.rx<=maxX&&o.y+o.ry>=minY&&o.y-o.ry<=maxY;});
      function contato(p,z){
        return (z.r0<12&&Math.hypot(p.x-q.x0,p.y-q.y0)<14)||(z.r1<12&&Math.hypot(p.x-q.x1,p.y-q.y1)<14);
      }
      for(var i=0;i<=40;i++){
        var p=bez(c,i/40);pts.push(p);
        if(i)len+=Math.hypot(p.x-pts[i-1].x,p.y-pts[i-1].y);
        arqueamento=Math.max(arqueamento,Math.abs((p.x-q.x0)*(-dy)+(p.y-q.y0)*dx));
        if(i>=2){var A=pts[i-2],B=pts[i-1];virada+=ang(B.x-A.x,B.y-A.y,p.x-B.x,p.y-B.y);}
        if(!i||i===40)continue;
        for(var j=0;j<perto.length;j++){
          var z=perto[j],o=z.o;if(contato(p,z))continue;
          var xx=p.x-o.x,yy=p.y-o.y;
          if(Math.abs(xx)>o.rx+5||Math.abs(yy)>o.ry+5){
            // Ainda computar exatamente a métrica anterior para elipses grandes.
            if(Math.abs(xx)>o.rx*1.15||Math.abs(yy)>o.ry*1.15)continue;
          }
          var e=Math.hypot(xx/o.rx,yy/o.ry);
          if(e<1.15)col+=o.peso*(1.15-e);
          var margem=Math.hypot(xx/(o.rx+3),yy/(o.ry+3));
          if(margem<1.05)folga+=o.peso*Math.pow(1.05-margem,2);
        }
      }
      if(col>base.antes+1e-6)return;
      var t0={x:c[1].x-c[0].x,y:c[1].y-c[0].y},t1={x:c[3].x-c[2].x,y:c[3].y-c[2].y};
      var saida=dir&&dir.saida?ang(t0.x,t0.y,dir.saida.x,dir.saida.y):0,
          chegada=dir&&dir.chegada?ang(t1.x,t1.y,dir.chegada.x,dir.chegada.y):0;
      // Mesma ponta do desenho; avaliar as duas bordas, inclusive a zona
      // próxima do destino onde o eixo da curva sozinho não acusa colisão.
      var theta=Math.atan2(t1.y,t1.x),tam=Math.max(8,Math.min(13,L*.25)),ponta=[];
      [theta+Math.PI-.42,theta+Math.PI+.42].forEach(function(an){
        var b={x:q.x1+tam*Math.cos(an),y:q.y1+tam*Math.sin(an)};
        for(var j=1;j<=4;j++)ponta.push({x:q.x1+(b.x-q.x1)*j/4,y:q.y1+(b.y-q.y1)*j/4});
      });
      var colPonta=0;
      ponta.forEach(function(p){perto.forEach(function(z){
        var o=z.o;
        // Permitir só o encaixe terminal, não a asa sobre outro símbolo.
        if(z.r1<6||z.r0<6&&L<18)return;
        var e=Math.hypot((p.x-o.x)/(o.rx+1),(p.y-o.y)/(o.ry+1));
        if(e<1)colPonta+=o.peso*(1-e);
      });});
      var minArco=Math.min(14,Math.max(4,.15*L)),maxArco=Math.max(minArco+3,.58*L);
      if(dir&&dir.ruptura)minArco=Math.min(14,Math.max(6,.24*L));
      var arco=0.16*Math.pow(Math.max(0,minArco-arqueamento),2)+.025*Math.pow(Math.max(0,arqueamento-maxArco),2);
      var score=col*6+folga*1.8+colPonta*2.6+saida*3+chegada*4+arco+.035*Math.max(0,len-L)+virada*1.4+.006*Math.abs(curva-original);
      todos.push({curva:curva,forma:forma.slice(),pontos:pts,ponta:ponta,custo:col,antes:base.antes,score:score,comprimento:len,arqueamento:arqueamento,saida:saida,chegada:chegada,colPonta:colPonta,folga:folga});
    }
    var padrao=[.22,.22,1,1];
    avalia(original,padrao);avalia(base.curva,padrao);
    var mags=[Math.abs(base.curva),mag,Math.max(8,.22*L),Math.max(8,.40*L),Math.max(8,.65*Math.abs(base.curva)),Math.min(lim,Math.max(10,1.25*Math.abs(base.curva)))];
    mags.forEach(function(mm){
      if(mm>lim||mm<8)return;
      // Cada tangente pode avançar e afastar-se independentemente.
      [[.14,.18],[.38,.14],[.14,.38],[.32,.32],[.22,.22]].forEach(function(t){
        [[.3,1],[1,.3],[.6,.6],[.6,1.25],[1.25,.6],[1,1],[1.35,1.35]].forEach(function(h){
          avalia(sg*mm,[t[0],t[1],h[0],h[1]]);
        });
      });
    });
    // Refinamento local dos melhores controles sem sair do lado escolhido.
    for(var passo=0;passo<2;passo++){
      todos.sort(function(a,b){return a.score-b.score;});
      todos.slice(0,3).forEach(function(r){
        r.forma.forEach(function(_,k){
          var delta=k<2?(passo?.045:.09):(passo?.12:.24);
          [-1,1].forEach(function(s){var f=r.forma.slice();f[k]+=s*delta;if(f[k]<=1.8)avalia(r.curva,f);});
        });
        [-1,1].forEach(function(s){var mm=Math.abs(r.curva)*(1+s*(passo?.10:.20));if(mm>=8&&mm<=lim)avalia(sg*mm,r.forma);});
      });
    }
    todos.sort(function(a,b){return a.score-b.score;});
    // Manter alternativas geometricamente distintas, não apenas variações
    // numéricas quase idênticas, para que o plano coletivo possa separá-las.
    var pool=[];
    todos.forEach(function(r){
      if(pool.length>=12)return;
      if(pool.every(function(b){
        return [10,20,30].some(function(i){return Math.hypot(r.pontos[i].x-b.pontos[i].x,r.pontos[i].y-b.pontos[i].y)>3;});
      }))pool.push(r);
    });
    if(!pool.length)pool.push(Object.assign(base,{forma:padrao,score:base.custo*6,ponta:[],arqueamento:Math.abs(base.curva),colPonta:0}));
    if(denso){
      // Busca inicial continua econômica; verificar apenas finalistas na
      // resolução do traçado. Normalizar a soma para a mesma escala de 40
      // segmentos, sem misturar métricas históricas de relatórios.
      function detalhar(r){
        var c=DM.controles(q.x0,q.y0,q.x1,q.y1,r.curva,r.forma),pts=DM.amostrarBezier(c,1,96,192),col=0,folga=0;
        for(var i=1;i<pts.length-1;i++){
          var p=pts[i];
          for(var j=0;j<obs.length;j++){
            var z=obs[j],o=z.o;
            if((z.r0<12&&Math.hypot(p.x-q.x0,p.y-q.y0)<14)||(z.r1<12&&Math.hypot(p.x-q.x1,p.y-q.y1)<14))continue;
            var xx=p.x-o.x,yy=p.y-o.y;
            if(Math.abs(xx)>Math.max(o.rx*1.15,(o.rx+3)*1.05)||Math.abs(yy)>Math.max(o.ry*1.15,(o.ry+3)*1.05))continue;
            var e=Math.hypot(xx/o.rx,yy/o.ry),margem=Math.hypot(xx/(o.rx+3),yy/(o.ry+3));
            if(e<1.15)col+=o.peso*(1.15-e);
            if(margem<1.05)folga+=o.peso*Math.pow(1.05-margem,2);
          }
        }
        var escala=40/(pts.length-1);
        return Object.assign({},r,{pontosFinos:pts,custoFino:col*escala,folgaFina:folga*escala});
      }
      var bruto=detalhar({curva:original,forma:padrao}),originalR=todos.find(function(r){return r.curva===original&&r.forma.every(function(x,i){return x===padrao[i];});});
      if(originalR&&pool.indexOf(originalR)<0)pool.push(originalR);
      var finos=pool.map(detalhar);
      finos.forEach(function(r){
        r.antesFino=bruto.custoFino;
        // Reponderar com a medida fina, preservando o custo histórico.
        r.score+=6*(r.custoFino-r.custo)+1.8*(r.folgaFina-(r.folga||0));
      });
      var livres=finos.filter(function(r){return r.custoFino<=bruto.custoFino+1e-6;});
      pool=(livres.length?livres:finos).sort(function(a,b){return a.score-b.score;}).slice(0,12);
    }
    return pool;
  };
  /* Distância entre trajetórias inteiras, incluindo a ponta. As zonas de
     um encaixe compartilhado são excluídas apenas junto daquele encaixe. */
  DM.separacaoSetas=function(a,b){
    if(!a||!b)return 0;
    var densos=!!(a.pontosFinos&&b.pontosFinos),pa=a.pontosFinos||a.pontos,pb=b.pontosFinos||b.pontos,comuns=[];
    [pa[0],pa[pa.length-1]].forEach(function(p){
      [pb[0],pb[pb.length-1]].forEach(function(q){if(Math.hypot(p.x-q.x,p.y-q.y)<3)comuns.push(p);});
    });
    function junto(p){return comuns.some(function(q){return Math.hypot(p.x-q.x,p.y-q.y)<11;});}
    function lado(a,b){
      var ap=a.pontosFinos||a.pontos,bp=b.pontosFinos||b.pontos,passo=densos?2:2;
      var pts=ap.filter(function(_,i){return i%passo===0||i===ap.length-1;}),c=0,normal=densos?21/pts.length:1;
      function custoPonto(p){
        if(junto(p))return;
        var d=Infinity;
        for(var j=0;j<bp.length-1;j+=passo)d=Math.min(d,distSegmento(p,bp[j],bp[Math.min(j+passo,bp.length-1)]));
        (b.ponta||[]).forEach(function(q){d=Math.min(d,Math.hypot(p.x-q.x,p.y-q.y));});
        return d<10?Math.pow((10-d)/10,2):0;
      }
      pts.forEach(function(p){c+=(custoPonto(p)||0)*normal;});
      (a.ponta||[]).forEach(function(p){c+=custoPonto(p)||0;});
      return c;
    }
    return lado(a,b)+lado(b,a);
  };
  DM.escolherPlanoBezier=function(pools){
    var plano=pools.map(function(p){return p&&p[0];});
    function custo(p){
      var s=0;p.forEach(function(r,i){if(!r)return;s+=r.score;for(var j=0;j<i;j++)s+=14*DM.separacaoSetas(r,p[j]);});return s;
    }
    var antes=custo(plano),melhor=antes;
    // Busca por coordenadas em ambas as ordens: não congelar a primeira seta
    // e obrigar todas as outras a aceitarem seu corredor.
    for(var rodada=0;rodada<3;rodada++){
      var mudou=false;
      for(var j=0;j<pools.length;j++){
        var i=rodada%2?pools.length-1-j:j;if(!pools[i])continue;
        var atual=plano[i],escolha=atual;
        pools[i].forEach(function(r){plano[i]=r;var c=custo(plano);if(c<melhor-1e-7){melhor=c;escolha=r;}});
        plano[i]=escolha;if(escolha!==atual)mudou=true;
      }
      if(!mudou&&rodada>0)break;
    }
    return {plano:plano,antes:antes,depois:melhor};
  };
  /* O desenho da bancada e o SVG usam a mesma geometria e o mesmo plano.
     Não há pixels capturados, e as setas químicas não são modificadas. */
  DM.encaixesDaSeta=function(s,enc,refinar){
    if(s.de.at&&Number.isInteger(s.parEscolhido)){
      var pares=enc.pares.filter(function(p){return p.at===s.de.at;});
      if(pares[s.parEscolhido])return Object.assign({},enc,{pares:enc.pares.filter(function(p){return p.at!==s.de.at;}).concat(pares[s.parEscolhido])});
    }
    // Sem par explicitamente escolhido, usar o par que realmente aponta
    // para o destino. Não alterar a origem de uma quebra de ligação.
    if(refinar&&s.de.at&&!Number.isInteger(s.parEscolhido)){
      var fonte=enc.atomos.filter(function(p){return p.at===s.de.at;})[0],alvo=s.para.at?enc.atomos.filter(function(p){return p.at===s.para.at;})[0]:null;
      if(!alvo&&s.para.lig){
        var a=enc.atomos.filter(function(p){return p.at===s.para.lig[0];})[0],b=enc.atomos.filter(function(p){return p.at===s.para.lig[1];})[0];
        if(a&&b)alvo={x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      }
      if(fonte&&alvo){
        var dx=alvo.x-fonte.x,dy=alvo.y-fonte.y,L=Math.hypot(dx,dy)||1;
        var pares=enc.pares.filter(function(p){return p.at===s.de.at&&(s.n===1?!!p.radical:!p.radical);});
        function nota(p){var x=p.x-fonte.x,y=p.y-fonte.y;return (x*dx+y*dy)/(Math.hypot(x,y)*L||1);}
        pares.sort(function(a,b){return nota(b)-nota(a);});
        if(pares.length)return Object.assign({},enc,{pares:enc.pares.filter(function(p){return p.at!==s.de.at;}).concat(pares[0])});
      }
    }
    return enc;
  };
  DM.geometriaSetas=function(S,pos,escala,compactacao,escFonte){
    var ctx={},noop=function(){};
    ['save','restore','beginPath','closePath','moveTo','lineTo','arc','fill','stroke','fillText','setLineDash'].forEach(function(k){ctx[k]=noop;});
    return DM.desenhar(ctx,S,pos,{x:0,y:0,w:1,h:1},{fundo:'#fff',texto:'#142130',acento:'#205f35'},{transform:{esc:escala,escFonte:escFonte,ox:0,oy:0},rotas:true,compactacao:compactacao});
  };
  DM.planejarSetas=function(geo,setas,resolver,refinar){
    var obst=(geo.obstaculos||[]).slice();
    var coletivo=refinar===3||refinar===4,pools=[];
    var plano=setas.map(function(s){
      var enc=DM.encaixesDaSeta(s,geo.encaixes,refinar),q=resolver(s,enc);
      if(!q||q.ok===false){pools.push(null);return null;}
      var L=Math.hypot(q.x1-q.x0,q.y1-q.y0),k=s.k;
      if(k==null)k=.32*DM.ladoLivre(geo.encaixes.atomos,q.x0,q.y0,q.x1,q.y1,.32*L);
      var original=(k>=0?1:-1)*Math.max(18,Math.abs(k)*L);
      // Filtrar obstáculos que nenhum arco candidato poderia alcançar.
      var alcance=Math.max(110,Math.abs(original))+30;
      var perto=obst.filter(function(o){return o.x>=Math.min(q.x0,q.x1)-alcance&&o.x<=Math.max(q.x0,q.x1)+alcance&&o.y>=Math.min(q.y0,q.y1)-alcance&&o.y<=Math.max(q.y0,q.y1)+alcance;});
      var dir={};
      if(refinar){
        var fonte=s.de.at&&enc.atomos.find(function(p){return p.at===s.de.at;}),alvo=s.para.at&&enc.atomos.find(function(p){return p.at===s.para.at;});
        if(fonte)dir.saida={x:q.x0-fonte.x,y:q.y0-fonte.y};
        if(alvo)dir.chegada={x:alvo.x-q.x1,y:alvo.y-q.y1};
      }
      if(coletivo){
        dir.ruptura=!!(s.de.lig&&s.para.at&&s.de.lig.indexOf(s.para.at)>=0);
        var pool=DM.candidatosBezier(q,original,perto,dir,refinar===4);
        pool.forEach(function(r){r.original=original;r.q=q;});
        pools.push(pool);return pool[0];
      }
      var r=refinar?DM.refinarRotaSeta(q,original,perto,dir):DM.rotaSeta(DM,q,original,perto);
      r.original=original;r.q=q;
      r.pontos.slice(3,-3).forEach(function(p){obst.push({x:p.x,y:p.y,rx:4,ry:4,peso:refinar?3.5:1.2});});
      return r;
    });
    if(coletivo){
      var escolha=DM.escolherPlanoBezier(pools);
      return escolha.plano;
    }
    return plano;
  };
  /* o lado mais livre: dos dois lados possíveis, o que passa mais longe dos átomos (a curva não atravessa a molécula) */
  DM.ladoLivre = function (atomos, x0, y0, x1, y1, mag) {
    var folga = function (sinal) {
      var c = DM.controles(x0, y0, x1, y1, sinal * mag), d = Infinity;
      for (var i = 2; i <= 18; i++) { var q = bez(c, i / 20); atomos.forEach(function (a) { var dd = Math.hypot(a.x - q.x, a.y - q.y); if (dd > 2 && dd < d) d = dd; }); }
      return d;
    };
    return folga(1) >= folga(-1) ? 1 : -1;
  };
  /* a curva do gesto: o maior afastamento (com sinal) da trilha do dedo em relação à corda */
  DM.curvaDoGesto = function (trilha, x0, y0, x1, y1) {
    var dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L, m = 0;
    trilha.forEach(function (p) { var t = ((p.x - x0) * dx + (p.y - y0) * dy) / (L * L); if (t < 0.1 || t > 0.9) return; var d = (p.x - x0) * nx + (p.y - y0) * ny; if (Math.abs(d) > Math.abs(m)) m = d; });
    return m;
  };
})();
