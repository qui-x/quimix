// Baseline do piloto QRel/SIRO. Execute na raiz: node --test tests/siro-relatorios.cjs
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function storage() {
  const data = new Map();
  return {
    getItem(key) { return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { data.set(key, String(value)); },
    removeItem(key) { data.delete(key); }
  };
}
function carregar(localStorage = storage(), sessionStorage = storage()) {
  class ModuloMecanismo {}
  const context = vm.createContext({
    localStorage, sessionStorage, ModuloMecanismo,
    document: { readyState: 'complete', getElementById() { return null; } }
  });
  context.window = context;
  for (const file of ['relatorio-core.js', 'terceiroano/reacoes/js/render/desenho-mecanismo.js', 'terceiroano/reacoes/js/simulation/relatorio-siro.js']) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, '..', file), 'utf8'), context, { filename: file });
  }
  return context;
}

test('SIRO: registros intercalados permanecem nas respectivas tentativas', () => {
  const { QRel, RelatorioSIRO } = carregar();
  const reg = (tipo, dados) => QRel.registrar('SIRO', tipo, dados);
  reg('tentativa', { n: 1, modulo: 'Adição', reacao: 'A' });
  reg('seta', { tent: 1, desc: 'seta A', farpa: false });
  reg('tentativa', { n: 2, modulo: 'Combustão', reacao: 'B' });
  reg('literatura', { tent: 2, evento: 'aberta' });
  reg('recusa', { tent: 1, motivo: 'Valência', setas: ['seta A'] });
  reg('passo', { tent: 1, n: 1, setas: ['seta A'], resumo: ['Ligação formada'], estavel: true });
  reg('resultado', { tent: 1, produto: 'Produto A', formula: 'C2H6', igualLiteratura: true });
  reg('literatura', { tent: 1, evento: 'aberta' });
  const rel = QRel.ativo('SIRO', null, false);
  const [a, b] = RelatorioSIRO.agrupar(rel.registros);
  assert.equal(a.setas, 1);
  assert.equal(a.recusas.length, 1);
  assert.equal(a.passos.length, 1);
  assert.equal(a.resultado.produto, 'Produto A');
  assert.equal(a.literaturaAbertaAntes, false);
  assert.equal(b.resultado, null);
  assert.equal(b.literaturaAbertaAntes, true);
});

test('SIRO: recarga, identificação, autoria e importação sem sobrescrita', () => {
  const local = storage(), session = storage();
  let { QRel } = carregar(local, session);
  const rel = QRel.novo('SIRO');
  QRel.identificacao(rel.id, { nome: 'Aluno de teste', turma: '3A' });
  QRel.autoral(rel.id, 'conclusao', 'Conclusão experimental');
  QRel.registrar('SIRO', 'tentativa', { n: 1, reacao: 'A' });
  ({ QRel } = carregar(local, session));
  const recuperado = QRel.ativo('SIRO', null, false);
  assert.equal(recuperado.id, rel.id);
  assert.equal(recuperado.identificacao.nome, 'Aluno de teste');
  assert.equal(recuperado.autoral.conclusao, 'Conclusão experimental');
  assert.equal(recuperado.registros.length, 1);
  const importado = QRel.importar(QRel.paraJson(rel.id));
  assert.equal(importado.ok, true);
  assert.notEqual(importado.relatorio.id, rel.id);
  assert.equal(QRel.obter(rel.id).registros.length, 1);
  assert.equal(QRel.importar('invalid').ok, false);
});

test('SIRO: relatório completo e impressão escapam texto da reação', () => {
  const { QRel } = carregar();
  const reg = (tipo, dados) => QRel.registrar('SIRO', tipo, dados);
  reg('tentativa', { n: 1, modulo: 'Adição', reacao: '<img src=x onerror=alert(1)>' });
  reg('resultado', { tent: 1, produto: 'Produto', formula: 'C2H6', igualLiteratura: true });
  const rel = QRel.ativo('SIRO', null, false);
  for (const modo of ['completo', 'impressao']) {
    const html = QRel.html(rel, modo);
    if(modo==='completo')assert.match(html,/Tentativas e resultados/);
    else assert.doesNotMatch(html,/Tentativas e resultados/);
    assert.match(html, /Registro passo a passo/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(html, /<img src=x/);
  }
});

// Pontos da auditoria estática; serão reproduzidos e corrigidos antes da homologação.
test.todo('SIRO: trocar, importar ou criar relatório durante uma tentativa não deixa registros órfãos');
test('SIRO: voltar de produto estável preserva histórico e invalida resultado', () => {
  const {QRel, RelatorioSIRO} = carregar();
  const reg = (tipo,dados) => QRel.registrar('SIRO',tipo,dados);
  reg('tentativa',{n:1,modulo:'Adição'});
  reg('passo',{tent:1,n:1,estavel:true});
  reg('resultado',{tent:1,produto:'A'});
  reg('voltar',{tent:1,n:0});
  const t = RelatorioSIRO.agrupar(QRel.ativo('SIRO').registros)[0];
  assert.equal(t.resultado,null);
  assert.equal(t.passos.length,1);
  assert.equal(t.vigentes.length,0);
});
test.todo('SIRO: números de tentativa e demais campos importados são validados e escapados');
test.todo('SIRO: conferir em navegador real PDF, impressão em branco, mobile e fluxo de setas');

test('SIRO: recusas são opcionais na visualização e impressão', () => {
  const {QRel,sessionStorage} = carregar();
  QRel.registrar('SIRO','tentativa',{n:1,moduloId:'ad',modulo:'Adição',reacao:'A'});
  QRel.registrar('SIRO','recusa',{tent:1,motivo:'Recusa específica'});
  const r=QRel.ativo('SIRO');
  for (const modo of ['completo','impressao','mao']) {
    assert.doesNotMatch(QRel.html(r,modo),/Recusa específica/);
  }
  sessionStorage.setItem('siro_rel_recusas_'+r.id,'1');
  for (const modo of ['completo','impressao','mao']) {
    assert.match(QRel.html(r,modo),/Recusa específica/);
  }
});

test('SIRO: instantâneo guarda os átomos exatos, ligação, lado e curvatura da seta', () => {
  const {RelatorioSIRO}=carregar();
  const S={at:{a1:{el:'C',nb:0,hImp:2,mol:0},a2:{el:'C',nb:0,hImp:2,mol:0},b1:{el:'Br',nb:6,hImp:0,mol:1}},lig:{'a1|a2':4},nmol:2};
  const pos={a1:{x:0,y:0},a2:{x:1,y:0},b1:{x:2,y:1}};
  const setas=[{n:2,de:{lig:['a1','a2'],lado:'a2'},para:{at:'b1'},k:-0.35}];
  const c=RelatorioSIRO.cena(S,pos,setas);
  assert.equal(RelatorioSIRO.valida(c),true);
  S.lig['a1|a2']=2; pos.a2.x=50; setas[0].para.at='a1';
  assert.equal(c.S.lig['a1|a2'],4);
  assert.equal(c.pos.a2.x,1);
  assert.equal(c.setas[0].para.at,'b1');
  assert.equal(c.setas[0].de.lado,'a2');
  assert.equal(c.setas[0].k,-0.35);
  c.setas[0].para.at='inexistente';
  assert.equal(RelatorioSIRO.valida(c),false);
});

test('SIRO: iniciar outro experimento exige confirmação e não mistura registros', () => {
  const ctx=carregar(), {QRel,RelatorioSIRO}=ctx;
  QRel.registrar('SIRO','tentativa',{n:1,moduloId:'ad',reacao:'A'});
  const anterior=QRel.ativo('SIRO');
  const mesmo={__relAberta:true,__relId:anterior.id};
  const outro={};
  let avisos=0;
  ctx.confirm=()=>{avisos++;return false;};
  assert.equal(RelatorioSIRO.autorizar(mesmo,false),true);
  assert.equal(avisos,0);
  assert.equal(RelatorioSIRO.autorizar(outro,false),false);
  assert.equal(QRel.ativo('SIRO').id,anterior.id);
  assert.equal(QRel.obter(anterior.id).registros.length,1);
  ctx.confirm=()=>{avisos++;return true;};
  assert.equal(RelatorioSIRO.autorizar(outro,false),true);
  assert.notEqual(QRel.ativo('SIRO').id,anterior.id);
  assert.equal(QRel.obter(anterior.id),null);
  assert.equal(QRel.ativo('SIRO').registros.length,0);
});

test('SIRO: seção opcional não deixa lacuna na numeração impressa',()=>{
  const {QRel,sessionStorage}=carregar();
  QRel.registrar('SIRO','tentativa',{n:1,moduloId:'ad',modulo:'Adição',reacao:'A'});
  QRel.registrar('SIRO','recusa',{tent:1,motivo:'Recusa específica'});
  QRel.registrar('SIRO','resultado',{tent:1,produto:'Produto final'});
  const r=QRel.ativo('SIRO');
  for(const modo of ['impressao','mao']){
    sessionStorage.removeItem('siro_rel_recusas_'+r.id);
    const sem=QRel.html(r,modo);
    assert.doesNotMatch(sem,/Tentativas e resultados|Recusa específica/);
    assert.match(sem,/<h3>3\. Adição — Registro passo a passo<\/h3>/);
    assert.match(sem,/Produto final/);
    sessionStorage.setItem('siro_rel_recusas_'+r.id,'1');
    const com=QRel.html(r,modo);
    assert.match(com,/<h3>3\. Tentativas e resultados<\/h3>/);
    assert.match(com,/<h3>4\. Adição — Registro passo a passo<\/h3>/);
    assert.match(com,/Recusa específica/);
    assert.match(com,/Produto final/);
  }
});

test('SIRO: sequência reutiliza intermediário químico e não inventa continuidade',()=>{
  const {RelatorioSIRO}=carregar();
  const cena=(n,x=0)=>({S:{at:{a1:{el:'C',nb:n,hImp:2,mol:0}},lig:{}},pos:{a1:{x,y:0}},setas:[]});
  const A=cena(0),B=cena(1),Bmov=cena(1,2),C=cena(2);
  const p1={escolha:A,depois:B},p2={escolha:Bmov,depois:C};
  const t={inicial:A,passos:[p1,p2],vigentes:[p1,p2],resultado:{}};
  const q=RelatorioSIRO.quadros(t);
  assert.equal(q.length,3);
  assert.equal(q[0].continua,true);
  assert.equal(q[1].cena,Bmov);
  assert.equal(q[2].cena,C);
  assert.equal(q[2].final,true);
  t.vigentes=[p2];
  const separado=RelatorioSIRO.quadros(t);
  assert.equal(separado.length,4);
  assert.equal(separado[0].continua,false);
  assert.equal(separado[0].desfeito,true);
});

test('atividade de análise: só Adição concluída; configuração não altera dados nem autoria',()=>{
  const {QRel,RelatorioSIRO}=carregar();
  const a=RelatorioSIRO.cena({at:{a:{el:'C',nb:0,hImp:2,mol:0}},lig:{}},{a:{x:0,y:0}},[]);
  const b=RelatorioSIRO.cena({at:{a:{el:'C',nb:0,hImp:3,mol:0}},lig:{}},{a:{x:0,y:0}},[]);
  const r=QRel.novo('SIRO');
  QRel.registrar('SIRO','tentativa',{n:1,moduloId:'ad',reacao:'Substrato + reagente',modelo:'hidrogenacao',inicial:a});
  assert.equal(QRel.descritorAtividade(QRel.obter(r.id)),null);
  QRel.registrar('SIRO','resultado',{tent:1,semSetas:true,estrutura:b,produto:'SEGREDO_PRODUTO',formula:'SEGREDO_FORMULA'});
  QRel.autoral(r.id,'analise','SEGREDO_ALUNO');
  const original=QRel.obter(r.id),d=QRel.descritorAtividade(original);
  assert.equal(d.tipos.map(x=>x.id).join(','),'texto,produto');
  assert.ok(QRel.configurarAtividade(r.id,{tipo:'produto',campos:{observacoes:{modo:'omitir'},analise:{modo:'mao',linhas:8},conclusao:{modo:'texto',texto:'<script>Professor</script>'}},incluir:{literatura:true,transformacoes:true,recusas:true}}));
  const atual=QRel.obter(r.id),h=QRel.html(atual,'analise');
  assert.doesNotMatch(h,/SEGREDO_PRODUTO|SEGREDO_FORMULA|SEGREDO_ALUNO|<script>/);
  assert.match(h,/data-siro-lacuna="produto"/);
  assert.match(h,/data-qrel-escrita="analise" data-linhas="8"/);
  assert.doesNotMatch(h,/data-qrel-escrita="observacoes"/);
  assert.match(h,/&lt;script&gt;Professor&lt;\/script&gt;/);
  assert.deepEqual(atual.registros,original.registros);
  assert.deepEqual(atual.autoral,original.autoral);
  assert.match(QRel.html(atual,'impressao'),/SEGREDO_PRODUTO/);
  const im=QRel.importar(QRel.paraJson(r.id));
  assert.ok(im.ok);assert.equal(im.relatorio.preparacao.tipo,'produto');
  assert.match(QRel.html(im.relatorio,'analise'),/data-linhas="8"/);
  const outro=QRel.novo('SIRO');
  QRel.registrar('SIRO','tentativa',{n:1,moduloId:'el',inicial:a});
  QRel.registrar('SIRO','resultado',{tent:1,estrutura:b});
  assert.equal(QRel.descritorAtividade(QRel.obter(outro.id)),null);
  assert.equal(QRel.configurarAtividade(outro.id,{}),false);
});

test('SIRO: rota tipográfica mantém lado e extremos, melhora a folga e não muta a escolha',()=>{
  const {RelatorioSIRO}=carregar();
  const DM={pontoNaSeta(x0,y0,x1,y1,k,u){return {x:x0+(x1-x0)*u,y:y0+(y1-y0)*u+4*k*u*(1-u)};}};
  const q={x0:0,y0:0,x1:100,y1:0},obs=[{x:50,y:30,rx:12,ry:12,peso:5}];
  const r=RelatorioSIRO.rotaSeta(DM,q,30,obs);
  assert.ok(r.curva>0);assert.ok(r.custo<r.antes);
  assert.equal(r.pontos[0].x,0);assert.equal(r.pontos[40].x,100);
  assert.equal(r.pontos[0].y,0);assert.equal(r.pontos[40].y,0);
  assert.equal(RelatorioSIRO.rotaSeta(DM,q,-30,obs).curva,-30);
  assert.equal(q.x1,100);
});

test('SIRO: organizar adição mantém substrato, distâncias internas e estado químico',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo;
  const S={at:{a:{el:'C'},b:{el:'C'},h:{el:'H'},x:{el:'Br'}},lig:{'a|b':4,'h|x':2}};
  const pos={a:{x:0,y:0},b:{x:1,y:0},h:{x:1,y:0.2},x:{x:2,y:0.2}};
  Q3.Mecanismo={organico:()=>['a','b'],duplaCC:()=>({a:'a',b:'b'}),componentes:()=>[['a','b'],['h','x']],carga:()=>0};
  DM.hImplicitos=()=>({});
  const antes=JSON.stringify([S,pos]),r=DM.organizarAdicao(S,pos,1.4);
  assert.equal(JSON.stringify([S,pos]),antes);
  assert.equal(JSON.stringify(r.pos.a),JSON.stringify(pos.a));assert.equal(JSON.stringify(r.pos.b),JSON.stringify(pos.b));
  assert.ok(Math.abs(Math.hypot(r.pos.h.x-r.pos.x.x,r.pos.h.y-r.pos.x.y)-1)<1e-8);
  assert.ok(r.comparacoes[0].depois<r.comparacoes[0].antes);
  assert.equal(JSON.stringify(r),JSON.stringify(DM.organizarAdicao(S,pos,1.4)));
});

test('SIRO: águas livres compactadas por identidade, sem esconder átomos usados',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo;
  const S={at:{c:{el:'C'},o:{el:'O'},h1:{el:'H'},h2:{el:'H'},p:{el:'O'},h3:{el:'H'},h4:{el:'H'}},lig:{'h1|o':2,'h2|o':2,'h3|p':2,'h4|p':2}};
  Q3.Mecanismo={componentes:()=>[['c'],['o','h1','h2'],['p','h3','h4']],carga:()=>0,radical:()=>false,chaveLig:(a,b)=>[a,b].sort().join('|')};
  const pos=Object.fromEntries(Object.keys(S.at).map((id,i)=>[id,{x:i,y:0}]));
  const antes=JSON.stringify([S,pos]);
  const comp=DM.compactarAgua(S,pos,[],[]);
  assert.equal(comp.grupos[0].texto,'2 H₂O');assert.equal(Object.keys(comp.ocultos).length,6);
  assert.equal(DM.compactarAgua(S,pos,[{de:{at:'p'},para:{at:'c'}}],[]).grupos[0].texto,'H₂O');
  assert.equal(DM.compactarAgua(S,pos,[],['o']).ocultos.o,undefined);
  assert.equal(DM.compactarAgua(S,pos,[],['o','p']).grupos.length,0);
  assert.equal(JSON.stringify([S,pos]),antes);
});

test('SIRO: cadeia vertical gira rigidamente antes do desenho dos H; anéis não são achatados',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo;
  const S={at:{a1:{el:'C'},a2:{el:'C'},a3:{el:'C'},h:{el:'H'},r:{el:'Br'}},lig:{'a1|a2':2,'a2|a3':4,'a2|h':2}};
  const pos={a1:{x:0,y:0},a2:{x:.4,y:1},a3:{x:0,y:2},h:{x:1.2,y:1},r:{x:8,y:8}};
  Q3.Mecanismo={organico:()=>['a1','a2','a3','h'],vizinhos:(S,id)=>Object.keys(S.lig).map(k=>k.split('|')).filter(p=>p.includes(id)).map(p=>p.find(k=>k!==id))};
  const antes=JSON.stringify([S,pos]),r=DM.horizontalizarCadeia(S,pos);
  assert.equal(JSON.stringify([S,pos]),antes);
  assert.ok(Math.abs(r.a1.y-r.a3.y)<1e-8);assert.ok(r.a3.x>r.a1.x);
  assert.equal(JSON.stringify(r.r),JSON.stringify(pos.r));
  const ids=['a1','a2','a3','h'];for(const a of ids)for(const b of ids)assert.ok(Math.abs(Math.hypot(pos[a].x-pos[b].x,pos[a].y-pos[b].y)-Math.hypot(r[a].x-r[b].x,r[a].y-r[b].y))<1e-8);
  const area=p=>(p.a2.x-p.a1.x)*(p.a3.y-p.a1.y)-(p.a2.y-p.a1.y)*(p.a3.x-p.a1.x);
  assert.ok(Math.abs(area(r)-area(pos))<1e-8);
  const anel={at:S.at,lig:Object.assign({},S.lig,{'a1|a3':2})};
  assert.equal(DM.eixoCadeia(anel,pos),null);
  assert.equal(JSON.stringify(DM.horizontalizarCadeia(anel,pos)),JSON.stringify(pos));
});

test('SIRO: densidade reduz até 12% com centro e tipografia preservados',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo,area={x:0,y:0,w:800,h:600};
  const tf={esc:100,ox:350,oy:250},r=DM.transformarDenso(tf,area);
  assert.equal(r.esc,88);assert.equal(r.escFonte,100);
  assert.equal(r.ox,356);assert.equal(r.oy,256);
  assert.equal(tf.esc,100);
  const pequeno=DM.transformarDenso({esc:24,ox:350,oy:250},area);
  assert.equal(pequeno.esc,24);assert.equal(pequeno.escFonte,24);
  for(const e of [28,40,46,50,64,84,120]){
    const q=DM.transformarDenso({esc:e,ox:0,oy:0},area);
    assert.ok(q.esc<=e+1e-7&&q.esc>=.88*e-1e-7);
    assert.equal(q.escFonte,e);
    if(q.esc<e-1e-7)assert.ok(.7*q.esc>=1.24*Math.max(13,Math.min(22,e*.3))+7-1e-7);
  }
});

test('SIRO: convenção orgânico à esquerda vale para reagentes, íons e espectadores finais',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo;
  const S={at:{a:{el:'C'},b:{el:'C'},h:{el:'H'},x:{el:'Br'},o:{el:'O'}},lig:{'a|b':4,'h|x':2}};
  const pos={a:{x:0,y:0},b:{x:1,y:0},h:{x:-2,y:0},x:{x:-3,y:0},o:{x:-2,y:2}};
  const mock={organico:()=>['a','b'],duplaCC:S=>S.lig['a|b']===4?{a:'a',b:'b'}:null,componentes:()=>[['a','b'],['h','x'],['o']],carga:()=>0,vizinhos:()=>[]};
  Q3.Mecanismo=mock;DM.hImplicitos=()=>({});
  const original=JSON.stringify([S,pos]),r=DM.organizarAdicao(S,pos,.65);
  assert.equal(JSON.stringify([S,pos]),original);
  assert.ok(DM.ladosAdicao(S,r.pos).componentes.every(c=>c.direita));
  assert.equal(JSON.stringify(r.pos.a),JSON.stringify(pos.a));
  assert.equal(JSON.stringify(r.pos.b),JSON.stringify(pos.b));
  assert.ok(Math.abs(Math.hypot(r.pos.h.x-r.pos.x.x,r.pos.h.y-r.pos.x.y)-1)<1e-8);
  const produto={at:S.at,lig:{'a|b':2,'h|x':2}};
  const fim=DM.organizarAdicao(produto,pos,1.45);
  assert.ok(DM.ladosAdicao(produto,fim.pos).componentes.every(c=>c.direita));
  mock.carga=(s,id)=>id==='b'?1:id==='o'?-1:0;
  const contato=DM.contatoAdicao(produto,pos,{ids:['o']},'o','b',[],{x:-.5,y:0});
  assert.ok(contato.x>.5);
  assert.ok(Math.hypot(contato.x-pos.b.x,contato.y-pos.b.y)<=3.05);
});

test('SIRO: meia-volta orgânica inverte ambos os eixos e preserva distâncias e orientação estereoquímica',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo;
  const S={at:{a:{el:'C'},b:{el:'C'},h:{el:'H'},o:{el:'O'},r:{el:'Br'}}};
  const pos={a:{x:-1,y:0},b:{x:1,y:0},h:{x:-1,y:1},o:{x:1,y:-.7},r:{x:4,y:2}};
  Q3.Mecanismo={organico:()=>['a','b','h','o']};
  const antes=JSON.stringify([S,pos]),r=DM.girarOrganico180(S,pos);
  assert.equal(JSON.stringify([S,pos]),antes);
  assert.equal(r.a.x,1);assert.equal(r.b.x,-1);assert.equal(r.h.y,-1);assert.equal(r.o.y,.7);
  assert.equal(JSON.stringify(r.r),JSON.stringify(pos.r));
  for(const a of ['a','b','h','o'])for(const b of ['a','b','h','o'])assert.ok(Math.abs(Math.hypot(pos[a].x-pos[b].x,pos[a].y-pos[b].y)-Math.hypot(r[a].x-r[b].x,r[a].y-r[b].y))<1e-8);
  const area=p=>(p.b.x-p.a.x)*(p.h.y-p.a.y)-(p.b.y-p.a.y)*(p.h.x-p.a.x);
  assert.equal(area(pos),area(r));
  assert.equal(JSON.stringify(DM.girarOrganico180(S,r)),JSON.stringify(pos));
});

test('SIRO: rota v2 mantém extremos e lado do gesto, com controles independentes e par escolhido',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo,q={x0:100,y0:10,x1:0,y1:0};
  const obst=[{x:70,y:30,rx:12,ry:10,peso:6},{x:25,y:20,rx:10,ry:12,peso:5}];
  const r=DM.refinarRotaSeta(q,-30,obst,{saida:{x:-1,y:0},chegada:{x:-1,y:0}});
  assert.ok(r.curva<0);assert.ok(r.custo<=r.antes+1e-7);assert.equal(r.forma.length,4);
  // Os pontos são objetos criados no contexto vm do renderizador. Compare
  // coordenadas, não protótipos de objetos entre contextos JavaScript.
  assert.equal(r.pontos[0].x,100);assert.equal(r.pontos[0].y,10);
  assert.equal(r.pontos[40].x,0);assert.equal(r.pontos[40].y,0);
  const meio=DM.pontoNaSeta(100,10,0,0,r.curva,.5,r.forma);
  assert.equal(meio.x,r.pontos[20].x);assert.equal(meio.y,r.pontos[20].y);
  const enc={atomos:[{at:'o',x:100,y:0},{at:'c',x:0,y:0}],pares:[{at:'o',x:110,y:0},{at:'o',x:90,y:0}]};
  const s={n:2,de:{at:'o'},para:{at:'c'}};
  assert.equal(DM.encaixesDaSeta(s,enc,true).pares[0].x,90);
  assert.equal(DM.encaixesDaSeta({...s,parEscolhido:0},enc,true).pares[0].x,110);
  assert.equal(enc.pares.length,2);
});

test('SIRO: Bézier v3 mantém as escolhas, pontas e arco, otimizando setas simultâneas',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo;
  const q1={x0:100,y0:5,x1:0,y1:0},q2={x0:102,y0:15,x1:0,y1:9};
  const pools=[DM.candidatosBezier(q1,-25,[],{saida:{x:-1,y:0},chegada:{x:-1,y:0}}),DM.candidatosBezier(q2,-26,[],{ruptura:true})];
  const plano=DM.escolherPlanoBezier(pools);
  assert.ok(plano.depois<=plano.antes+1e-7);
  plano.plano.forEach((r,i)=>{
    const q=[q1,q2][i];assert.ok(r.curva<0);assert.ok(r.custo<=r.antes+1e-6);
    assert.equal(r.pontos[0].x,q.x0);assert.equal(r.pontos[0].y,q.y0);
    assert.equal(r.pontos[40].x,q.x1);assert.equal(r.pontos[40].y,q.y1);
    assert.ok(r.arqueamento>=4);assert.equal(r.ponta.length,8);
    assert.ok(r.forma[0]+r.forma[1]<=.920001);
  });
  assert.ok(DM.separacaoSetas(plano.plano[0],plano.plano[1])>=0);
  assert.equal(JSON.stringify(plano),JSON.stringify(DM.escolherPlanoBezier(pools)));
});

test('SIRO: amostragem fina adaptativa da Bézier preserva os controles e os extremos',()=>{
  const {Q3}=carregar(),DM=Q3.DesenhoMecanismo;
  const q={x0:100,y0:5,x1:0,y1:0},c=DM.controles(100,5,0,0,-25,[.22,.22,1,1]);
  const pts=DM.amostrarBezier(c,1,96,192);
  assert.ok(pts.length>=97&&pts.length<=193);
  assert.equal(pts[0].x,100);assert.equal(pts[0].y,5);
  assert.equal(pts.at(-1).x,0);assert.equal(pts.at(-1).y,0);
  const longa=DM.amostrarBezier(DM.controles(1000,0,0,0,-80,[.22,.22,1,1]),1,96,192);
  assert.equal(longa.length,193);
  const obs=[{x:50,y:22,rx:8,ry:8,peso:5}];
  const pool=DM.candidatosBezier(q,-25,obs,{ruptura:true},true);
  assert.ok(pool.length&&pool.every(r=>r.pontosFinos.length>=97&&r.custoFino<=r.antesFino+1e-6));
  const traços=[],ctx={save(){},restore(){},beginPath(){},closePath(){},moveTo(){},lineTo(x,y){traços.push([x,y]);},stroke(){},fill(){}};
  DM.seta(ctx,100,5,0,0,2,'#333',-25,1,null,[.22,.22,1,1]);
  assert.ok(traços.length>=96);
});
