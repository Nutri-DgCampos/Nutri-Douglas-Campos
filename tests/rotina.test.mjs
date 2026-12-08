// Importar rotina preservando alimentos (SPEC 02/12/2026): correspondência
// por períodos, preservação do conteúdo, criação na posição e repetição.
import assert from "node:assert/strict";
import { test } from "node:test";
import { documentoVazio, novaOpcao, novoItem, totaisDaDieta } from "../lib/nutricao/dieta.ts";
import {
  aplicarRotina,
  normalizarNome,
  pendenciasDaProposta,
  proporRotina,
  recordatorioServeDeRotina,
  refeicaoSemAlimentos,
  rotinaDoRecordatorio,
  textoDoResumo,
} from "../lib/nutricao/rotina.ts";

const ALIMENTO = "11111111-1111-4111-8111-111111111111";
const MEDIDA = { id: "22222222-2222-4222-8222-222222222222", singular: "colher", plural: "colheres", quantidade: 10 };

function item(nome, extra = {}) {
  return { ...novoItem(), alimentoId: ALIMENTO, nomeOriginal: nome, nomeExibido: nome, unidade: "g", medida: MEDIDA, numeroMedidas: 2, ...extra };
}

// refeicao("Almoço", "12:00", ["Arroz"]) ; sem alimentos: []
function refeicao(nome, horario, alimentos = [], extra = {}) {
  const opcao = novaOpcao();
  opcao.itens = alimentos.map((a) => (typeof a === "string" ? item(a) : a));
  return { id: crypto.randomUUID(), nome, horario, observacao: null, opcaoReferencia: opcao.id, opcoes: [opcao], ...extra };
}

function doc(refeicoes, extra = {}) {
  return { ...documentoVazio("Dieta"), refeicoes, ...extra };
}

const nomes = (d) => d.refeicoes.map((r) => r.nome);

function anterior() {
  return doc([
    refeicao("Café da manhã", "07:30", ["Pão"]),
    refeicao("Lanche da manhã", "09:30", ["Fruta"]),
    refeicao("Segundo lanche", "11:00", ["Iogurte"]),
    refeicao("Almoço", "12:30", ["Arroz", "Feijão"]),
    refeicao("Lanche da tarde", "16:00", ["Castanhas"]),
    refeicao("Jantar", "20:00", ["Sopa"]),
    refeicao("Ceia", "22:00", ["Chá"]),
  ]);
}

function aplicar(origem, destino, ajustes) {
  const proposta = proporRotina(origem, destino, ajustes);
  return { proposta, ...aplicarRotina(origem, destino, proposta) };
}

test("nomes: caixa, acentos e espaços", () => {
  assert.equal(normalizarNome("  CAFÉ   da  Manhã "), "cafe da manha");
  assert.equal(normalizarNome("Almoço"), normalizarNome("almoco"));
});

test("aceite 1: três refeições antes do almoço na origem e duas preenchidas no destino", () => {
  const origem = anterior();
  const cafe = refeicao("Café da manhã", "07:00", ["Ovos"]);
  const lanche = refeicao("Lanche da manhã", null, ["Banana"]);
  const almoco = refeicao("Almoço", "13:00", ["Frango"]);
  const destino = doc([cafe, lanche, almoco]);
  const { documento, resumo, proposta } = aplicar(origem, destino);

  assert.deepEqual(pendenciasDaProposta(proposta), []);
  assert.deepEqual(nomes(documento).slice(0, 4), ["Café da manhã", "Lanche da manhã", "Segundo lanche", "Almoço"]);
  const [c, l, s, a] = documento.refeicoes;
  assert.equal(c.horario, "07:30");
  assert.equal(l.horario, "09:30");
  assert.equal(c.opcoes[0].itens[0].nomeExibido, "Ovos");
  assert.equal(l.opcoes[0].itens[0].nomeExibido, "Banana");
  assert.equal(c.id, cafe.id);
  // Segundo lanche: criado às 11h, em cinza, antes do almoço.
  assert.equal(s.horario, "11:00");
  assert.ok(s.opcoes[0].itens.every((i) => i.referencia === true));
  // Almoço continua com os alimentos dele.
  assert.equal(a.id, almoco.id);
  assert.equal(a.horario, "12:30");
  assert.deepEqual(a.opcoes[0].itens.map((i) => i.nomeExibido), ["Frango"]);
  assert.ok(resumo.refeicoesCriadas >= 1);
});

test("aceite 1 (variação): uma das refeições existentes vazia recebe referências", () => {
  const destino = doc([refeicao("Café da manhã", null, ["Ovos"]), refeicao("Lanche da manhã", null, [novoItem()]), refeicao("Almoço", null, ["Frango"])]);
  const { documento, resumo } = aplicar(anterior(), destino);
  const lanche = documento.refeicoes[1];
  assert.equal(lanche.id, destino.refeicoes[1].id);
  assert.deepEqual(lanche.opcoes[0].itens.map((i) => [i.nomeExibido, i.referencia]), [["Fruta", true]]);
  assert.equal(resumo.refeicoesPreenchidas, 1);
});

test("aceite 2: extras entre almoço e jantar e depois do jantar não deslocam períodos", () => {
  const destino = doc([
    refeicao("Café da manhã", null, ["Ovos"]),
    refeicao("Almoço", null, ["Frango"]),
    refeicao("Jantar", null, ["Peixe"]),
  ]);
  const { documento } = aplicar(anterior(), destino);
  assert.deepEqual(nomes(documento), [
    "Café da manhã",
    "Lanche da manhã",
    "Segundo lanche",
    "Almoço",
    "Lanche da tarde",
    "Jantar",
    "Ceia",
  ]);
  const jantar = documento.refeicoes[5];
  assert.deepEqual(jantar.opcoes[0].itens.map((i) => i.nomeExibido), ["Peixe"]);
  assert.equal(jantar.horario, "20:00");
});

test("aceite 3: refeição preenchida mantém tudo; só o horário muda", () => {
  const sub = { id: crypto.randomUUID(), alimentoId: ALIMENTO, nome: "Tapioca", unidade: "g", medida: null, numeroMedidas: null, quantidade: 40 };
  const opA = novaOpcao();
  opA.itens = [item("Pão", { substituicoes: [sub], quantidadeAjustada: 55 })];
  const opB = novaOpcao();
  opB.itens = [item("Cuscuz")];
  const cafe = { id: crypto.randomUUID(), nome: "Desjejum reforçado", horario: "06:00", observacao: "Sem açúcar", opcaoReferencia: opB.id, opcoes: [opA, opB] };
  const destino = doc([cafe]);
  const origem = doc([refeicao("Desjejum reforçado", "07:15", ["Leite"])]);
  const { documento } = aplicar(origem, destino);
  const r = documento.refeicoes[0];
  assert.deepEqual({ ...r, horario: "06:00" }, cafe);
  assert.equal(r.horario, "07:15");
});

test("aceite 4: opção vazia com outra preenchida, linha parcial e referência antiga protegem a refeição", () => {
  const vazia = novaOpcao();
  vazia.itens = [novoItem()];
  const cheia = novaOpcao();
  cheia.itens = [item("Ovo")];
  const r1 = { id: crypto.randomUUID(), nome: "Café da manhã", horario: null, observacao: null, opcaoReferencia: vazia.id, opcoes: [vazia, cheia] };
  const parcial = refeicao("Lanche da manhã", null, [{ ...novoItem(), nomeExibido: "algo a decidir" }]);
  const antiga = refeicao("Almoço", null, [item("Arroz", { referencia: true })]);
  const destino = doc([r1, parcial, antiga]);
  const { documento, resumo } = aplicar(anterior(), destino);
  assert.equal(resumo.refeicoesPreenchidas, 0);
  assert.deepEqual(documento.refeicoes[0].opcoes, r1.opcoes);
  assert.deepEqual(documento.refeicoes[1].opcoes, parcial.opcoes);
  const almoco = documento.refeicoes.find((r) => r.id === antiga.id);
  assert.deepEqual(almoco.opcoes, antiga.opcoes);
  for (const r of [r1, parcial, antiga]) assert.equal(refeicaoSemAlimentos(r), false);
});

test("aceite 5: refeição vazia mantém id, nome e observação e recebe cópias novas", () => {
  const origem = doc([refeicao("Almoço", "12:00", ["Arroz", "Feijão"])]);
  const vazia = refeicao("Almoço", null, [], { observacao: "Comer devagar" });
  const { documento } = aplicar(origem, doc([vazia]));
  const r = documento.refeicoes[0];
  assert.equal(r.id, vazia.id);
  assert.equal(r.observacao, "Comer devagar");
  assert.equal(r.horario, "12:00");
  const idsOrigem = new Set(origem.refeicoes[0].opcoes.flatMap((o) => [o.id, ...o.itens.map((i) => i.id)]));
  for (const o of r.opcoes) {
    assert.ok(!idsOrigem.has(o.id));
    for (const i of o.itens) {
      assert.ok(!idsOrigem.has(i.id));
      assert.equal(i.referencia, true);
    }
  }
  assert.ok(r.opcoes.some((o) => o.id === r.opcaoReferencia));
});

test("aceite 6: refeição extra do destino fica intacta", () => {
  const extra = refeicao("Pré-treino", "17:30", ["Banana"]);
  const destino = doc([refeicao("Almoço", null, ["Frango"]), extra, refeicao("Jantar", null, ["Peixe"])]);
  const origem = anterior();
  // Nome livre no mesmo período: a prévia pede a escolha.
  const lancheTarde = proporRotina(origem, destino).linhas.find((l) => l.origemNome === "Lanche da tarde");
  assert.equal(lancheTarde.ambigua, true);
  assert.equal(lancheTarde.destinoId, extra.id);
  const { documento, proposta } = aplicar(origem, destino, { [lancheTarde.origemId]: "nova" });
  assert.deepEqual(pendenciasDaProposta(proposta), []);
  const mantida = documento.refeicoes.find((r) => r.id === extra.id);
  assert.deepEqual(mantida, extra);
  // Lanche da tarde ("tarde") é criado; o pré-treino não recebe os alimentos dele.
  assert.ok(nomes(documento).includes("Lanche da tarde"));
  assert.ok(nomes(documento).indexOf("Lanche da tarde") < nomes(documento).indexOf("Jantar"));
  assert.ok(proposta.mantidas.some((m) => m.id === extra.id));
});

test("aceite 7: dieta vazia recebe a rotina inteira em cinza e a origem não muda", () => {
  const origem = anterior();
  const antes = structuredClone(origem);
  const destino = doc([], { titulo: "Minha dieta", objetivo: "Hipertrofia", observacoes: [{ id: crypto.randomUUID(), titulo: "A", texto: "B" }] });
  const { documento, resumo, proposta } = aplicar(origem, destino);
  assert.deepEqual(origem, antes);
  assert.deepEqual(pendenciasDaProposta(proposta), []);
  assert.deepEqual(nomes(documento), nomes(origem));
  assert.equal(resumo.refeicoesCriadas, 7);
  assert.deepEqual(documento.refeicoes.map((r) => r.horario), origem.refeicoes.map((r) => r.horario));
  assert.ok(documento.refeicoes.every((r) => r.observacao === null && r.opcoes.every((o) => o.itens.every((i) => i.referencia))));
  assert.equal(documento.titulo, "Minha dieta");
  assert.equal(documento.objetivo, "Hipertrofia");
  assert.equal(documento.observacoes.length, 1);
});

test("aceite 8: referências importadas ficam fora dos totais; as preservadas contam", () => {
  const composicoes = { [ALIMENTO]: { kcal: { valor: 100, base: 100 } } };
  const destino = doc([refeicao("Café da manhã", null, ["Ovos"]), refeicao("Almoço", null, [])]);
  const antes = totaisDaDieta(destino, composicoes, ["kcal"]).kcal;
  const { documento } = aplicar(anterior(), destino);
  const depois = totaisDaDieta(documento, composicoes, ["kcal"]).kcal;
  assert.deepEqual(depois, antes);
});

test("aceite 9: horário vazio da origem não apaga o do destino e não é inventado", () => {
  const origem = doc([refeicao("Café da manhã", null, ["Pão"]), refeicao("Ceia", null, ["Chá"])]);
  const destino = doc([refeicao("Café da manhã", "06:45", ["Ovos"])]);
  const { documento, resumo } = aplicar(origem, destino);
  assert.equal(documento.refeicoes[0].horario, "06:45");
  assert.equal(documento.refeicoes[1].horario, null);
  assert.equal(resumo.horariosAtualizados, 0);
});

test("aceite 10: nomes livres com quantidades diferentes ficam para o profissional", () => {
  const origem = doc([refeicao("Refeição A", "08:00", ["Pão"]), refeicao("Refeição B", "10:00", ["Fruta"]), refeicao("Refeição C", "15:00", ["Leite"])]);
  const destino = doc([refeicao("Primeira", null, ["Ovos"]), refeicao("Segunda", null, ["Queijo"])]);
  const proposta = proporRotina(origem, destino);
  assert.ok(pendenciasDaProposta(proposta).length > 0);
  // Resolvido na prévia: A -> Primeira, B -> nova, C -> Segunda.
  const ajustes = {
    [origem.refeicoes[0].id]: destino.refeicoes[0].id,
    [origem.refeicoes[1].id]: "nova",
    [origem.refeicoes[2].id]: destino.refeicoes[1].id,
  };
  const resolvida = proporRotina(origem, destino, ajustes);
  assert.deepEqual(pendenciasDaProposta(resolvida), []);
  const { documento } = aplicarRotina(origem, destino, resolvida);
  assert.deepEqual(nomes(documento), ["Primeira", "Refeição B", "Segunda"]);
  assert.equal(documento.refeicoes[2].horario, "15:00");
});

test("aceite 10: almoço duplicado não é escolhido em silêncio", () => {
  const destino = doc([refeicao("Almoço", null, ["Arroz"]), refeicao("almoço", null, ["Feijão"])]);
  const proposta = proporRotina(anterior(), destino);
  const almoco = proposta.linhas.find((l) => l.origemNome === "Almoço");
  assert.equal(almoco.ambigua, true);
});

test("sem limites reconhecíveis: a proposta segue a ordem, mas pede confirmação", () => {
  const origem = doc([refeicao("Refeição 1", "08:00", ["Pão"]), refeicao("Refeição 2", "12:00", ["Arroz"])]);
  const destino = doc([refeicao("Primeira", null, ["Ovos"]), refeicao("Segunda", null, [])]);
  const proposta = proporRotina(origem, destino);
  assert.equal(proposta.linhas[0].destinoId, destino.refeicoes[0].id);
  assert.equal(proposta.linhas[1].destinoId, destino.refeicoes[1].id);
  assert.equal(pendenciasDaProposta(proposta).length, 2);
});

test("nomes reconhecidos diferentes no mesmo período seguem a ordem", () => {
  const origem = doc([refeicao("Café da manhã", "07:00", ["Pão"]), refeicao("Lanche da manhã", "10:00", ["Fruta"]), refeicao("Almoço", "12:00", ["Arroz"])]);
  const destino = doc([refeicao("Desjejum", null, ["Ovos"]), refeicao("Colação", null, ["Maçã"]), refeicao("Almoço", null, ["Frango"])]);
  const { proposta, documento } = aplicar(origem, destino);
  assert.deepEqual(pendenciasDaProposta(proposta), []);
  assert.deepEqual(nomes(documento), ["Desjejum", "Colação", "Almoço"]);
  assert.deepEqual(documento.refeicoes.map((r) => r.horario), ["07:00", "10:00", "12:00"]);
});

test("aceite 11: aplicar de novo sobre o resultado não duplica nada", () => {
  const origem = anterior();
  const destino = doc([refeicao("Café da manhã", null, ["Ovos"]), refeicao("Lanche da manhã", null, []), refeicao("Almoço", null, ["Frango"])]);
  const primeira = aplicar(origem, destino);
  const segunda = aplicar(origem, primeira.documento);
  assert.deepEqual(segunda.resumo, { horariosAtualizados: 0, refeicoesPreenchidas: 0, refeicoesCriadas: 0 });
  assert.deepEqual(segunda.documento, primeira.documento);
});

// ---------------------------------------------------------------------------
// v1.1: recordatório como fonte da rotina

const recRef = (nome, horario, itens) => ({
  id: crypto.randomUUID(),
  nome,
  horario,
  observacao: "comentário do paciente",
  itens: itens.map(([alimento, quantidade]) => ({ id: crypto.randomUUID(), alimento, quantidade })),
});

function recordatorio() {
  return {
    observacoes: "observação geral do paciente",
    refeicoes: [
      recRef("Café da manhã", "07:30", [["Pão com manteiga", "2 unidades"]]),
      recRef("Lanche da manhã", "09:30", [["Banana", "1"]]),
      recRef("Segundo lanche", "11:00", [["Iogurte", ""]]),
      recRef("Almoço", "12:30", [["Arroz, feijão e carne", "1 prato"]]),
      recRef("Ceia", "22:00", []), // só horário: entra como estrutura
      recRef("", null, [["", ""]]), // placeholder: não entra
    ],
  };
}

test("v1.1: conversão estável, com horário sem alimento e sem placeholders", () => {
  const r = recordatorio();
  const a = rotinaDoRecordatorio(r);
  const b = rotinaDoRecordatorio(structuredClone(r));
  assert.deepEqual(a, b);
  assert.deepEqual(nomes(a), ["Café da manhã", "Lanche da manhã", "Segundo lanche", "Almoço", "Ceia"]);
  assert.equal(a.refeicoes[4].opcoes[0].itens.length, 0);
  assert.equal(a.refeicoes[0].opcoes[0].itens[0].informado, "Pão com manteiga — 2 unidades");
  assert.equal(a.refeicoes[0].opcoes[0].itens[0].alimentoId, null);
  assert.equal(a.refeicoes[0].opcoes[0].itens[0].quantidadeAjustada, null);
  assert.ok(a.refeicoes.every((x) => x.observacao === null));
  assert.equal(a.observacoes.length, 0);
  assert.ok(recordatorioServeDeRotina(r));
  assert.equal(recordatorioServeDeRotina({ observacoes: "", refeicoes: [recRef("", null, [["", ""]])] }), false);
  assert.ok(recordatorioServeDeRotina({ observacoes: "", refeicoes: [recRef("Café", "07:00", [])] }));
});

test("v1.1 exemplo 11.5: recordatório sobre a dieta aberta", () => {
  const origem = rotinaDoRecordatorio(recordatorio());
  const destino = doc([
    refeicao("Café da manhã", null, ["Ovos", "Aveia"]),
    refeicao("Lanche da manhã", null, ["Fruta"]),
    refeicao("Almoço", null, ["Frango"]),
  ]);
  const proposta = proporRotina(origem, destino);
  assert.deepEqual(pendenciasDaProposta(proposta), []);
  const { documento } = aplicarRotina(origem, destino, proposta, { manterInformado: true });
  assert.deepEqual(nomes(documento), ["Café da manhã", "Lanche da manhã", "Segundo lanche", "Almoço", "Ceia"]);
  const [cafe, lanche, segundo, almoco, ceia] = documento.refeicoes;
  assert.equal(cafe.horario, "07:30");
  assert.deepEqual(cafe.opcoes[0].itens.map((i) => i.nomeExibido), ["Ovos", "Aveia"]);
  assert.equal(lanche.horario, "09:30");
  assert.deepEqual(lanche.opcoes[0].itens.map((i) => i.nomeExibido), ["Fruta"]);
  assert.equal(segundo.horario, "11:00");
  assert.deepEqual(segundo.opcoes[0].itens.map((i) => [i.informado, i.referencia]), [["Iogurte", true]]);
  assert.equal(almoco.horario, "12:30");
  assert.deepEqual(almoco.opcoes[0].itens.map((i) => i.nomeExibido), ["Frango"]);
  // Refeição só com horário: estrutura e horário, sem inventar alimento.
  assert.equal(ceia.horario, "22:00");
  assert.equal(ceia.opcoes[0].itens.length, 0);
  // Referências fora dos totais; alimentos prescritos continuam.
  const composicoes = { [ALIMENTO]: { kcal: { valor: 100, base: 100 } } };
  assert.deepEqual(totaisDaDieta(documento, composicoes, ["kcal"]).kcal, totaisDaDieta(destino, composicoes, ["kcal"]).kcal);
  // Sem conversão automática: o texto do paciente fica, sem alimento da base.
  assert.ok(segundo.opcoes[0].itens.every((i) => i.alimentoId === null && i.numeroMedidas === null));
});

test("v1.1: lanche realmente vazio recebe a banana em cinza; aplicar de novo não duplica", () => {
  const origem = rotinaDoRecordatorio(recordatorio());
  const destino = doc([refeicao("Café da manhã", null, ["Ovos"]), refeicao("Lanche da manhã", null, [novoItem()]), refeicao("Almoço", null, ["Frango"])]);
  const primeira = aplicarRotina(origem, destino, proporRotina(origem, destino), { manterInformado: true });
  const lanche = primeira.documento.refeicoes[1];
  assert.deepEqual(lanche.opcoes[0].itens.map((i) => [i.informado, i.referencia]), [["Banana — 1", true]]);
  const segunda = aplicarRotina(origem, primeira.documento, proporRotina(origem, primeira.documento), { manterInformado: true });
  assert.deepEqual(segunda.resumo, { horariosAtualizados: 0, refeicoesPreenchidas: 0, refeicoesCriadas: 0 });
});

test("sem manterInformado (dieta anterior), o texto do paciente não vai junto", () => {
  const origem = rotinaDoRecordatorio(recordatorio());
  const { documento } = aplicarRotina(origem, doc([]), proporRotina(origem, doc([])));
  assert.ok(documento.refeicoes.flatMap((r) => r.opcoes[0].itens).every((i) => i.informado === undefined));
});

test("resumo usa os números reais", () => {
  assert.equal(
    textoDoResumo({ horariosAtualizados: 4, refeicoesPreenchidas: 1, refeicoesCriadas: 1 }),
    "Rotina aplicada: 4 horários atualizados, 1 refeição preenchida com referências e 1 refeição criada. Os alimentos existentes foram mantidos."
  );
  assert.match(textoDoResumo({ horariosAtualizados: 0, refeicoesPreenchidas: 0, refeicoesCriadas: 0 }), /nada a alterar/);
});
