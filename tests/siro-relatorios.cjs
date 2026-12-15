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
  for (const file of ['relatorio-core.js', 'terceiroano/reacoes/js/simulation/relatorio-siro.js']) {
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
    assert.match(html, /Tentativas e resultados/);
    assert.match(html, /Registro passo a passo/);
    assert.match(html, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(html, /<img src=x/);
  }
});

// Pontos da auditoria estática; serão reproduzidos e corrigidos antes da homologação.
test.todo('SIRO: trocar, importar ou criar relatório durante uma tentativa não deixa registros órfãos');
test.todo('SIRO: voltar de um produto estável atualiza o resultado vigente sem apagar o histórico');
test.todo('SIRO: números de tentativa e demais campos importados são validados e escapados');
test.todo('SIRO: conferir em navegador real PDF, impressão em branco, mobile e fluxo de setas');
