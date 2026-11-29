// Módulo Tabela Nutricional: regras do catálogo normativo conferidas contra
// resultados escritos à mão a partir dos textos oficiais (IN 75/2020,
// Anexos III, V e VI; RDC 429/2020, art. 7º, § 1º, e art. 12). Os valores
// esperados não saem da própria função.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { arredondar, percentualVd, porcoesNaEmbalagem } from "../lib/rotulagem/normas/arredondamento.ts";
import { LIMITES_DA_LUPA, NAO_SIGNIFICATIVOS, VDR } from "../lib/rotulagem/normas/catalogo.ts";
import { PORCOES_DO_ANEXO_V } from "../lib/rotulagem/normas/porcoes.ts";

const t = (v, u) => arredondar(v, u).texto;

test("Anexo III: 10 ou mais, inteiro pela primeira casa decimal", () => {
  assert.equal(t(12.4, "g"), "12");
  assert.equal(t(12.5, "g"), "13");
  assert.equal(t(10.49, "g"), "10"); // só a primeira casa decide
  assert.equal(t(250.5, "mg"), "251");
  assert.equal(t(1234.5, "mg"), "1235");
});

test("Anexo III: de 1 a 10, uma casa pela segunda casa; primeira casa 0 vira inteiro", () => {
  assert.equal(t(9.94, "g"), "9,9");
  assert.equal(t(9.95, "g"), "10");
  assert.equal(t(1.04, "g"), "1");
  assert.equal(t(1.05, "g"), "1,1");
  assert.equal(t(1.15, "g"), "1,2"); // 1,15 em ponto flutuante é 1,1499...
  assert.equal(t(2.349, "g"), "2,3"); // só a segunda casa decide
  assert.equal(t(5, "mg"), "5");
  assert.equal(t(4.25, "mg"), "4,3");
});

test("Anexo III: menor que 1 g, uma casa; menor que 1 mg ou µg, duas casas", () => {
  assert.equal(t(0.44, "g"), "0,4");
  assert.equal(t(0.45, "g"), "0,5");
  assert.equal(t(0.96, "g"), "1,0");
  assert.equal(t(0.104, "mg"), "0,1"); // segunda casa 0: uma casa
  assert.equal(t(0.125, "mg"), "0,13");
  assert.equal(t(0.994, "µg"), "0,99");
});

test("valor energético e %VD sempre inteiros (RDC 429, art. 7º, § 1º)", () => {
  assert.equal(t(4.5, "kcal"), "5");
  assert.equal(t(4.49, "kcal"), "4");
  assert.equal(t(199.5, "kcal"), "200");
  // %VD sobre o valor arredondado da porção: 4 g de proteína / 50 g = 8%.
  assert.equal(percentualVd(4, VDR.proteinas).texto, "8");
  assert.equal(percentualVd(200, VDR.sodio).texto, "10");
  assert.equal(percentualVd(0.5, VDR.gorduras_trans).texto, "25");
  assert.equal(percentualVd(1, VDR.carboidratos).texto, "0"); // 0,33%
  assert.equal(percentualVd(1.5, VDR.carboidratos).texto, "1"); // 0,5%
});

test("Anexo VI: porções por embalagem", () => {
  assert.equal(porcoesNaEmbalagem(400, 80)?.texto, "5");
  assert.equal(porcoesNaEmbalagem(500, 80)?.texto, "Cerca de 6"); // 6,25
  assert.equal(porcoesNaEmbalagem(380, 80)?.texto, "Cerca de 5"); // 4,75
  assert.equal(porcoesNaEmbalagem(180, 80)?.texto, "Cerca de 2"); // 2,25
  assert.equal(porcoesNaEmbalagem(160, 80), null); // 2 porções: embalagem individual
  assert.equal(porcoesNaEmbalagem(60, 80), null);
});

test("Anexo XV e Anexo IV: limites copiados do texto oficial", () => {
  assert.deepEqual(
    Object.fromEntries(Object.entries(LIMITES_DA_LUPA).map(([k, v]) => [k, [v.solido, v.liquido]])),
    { acucares_adicionados: [15, 7.5], gorduras_saturadas: [6, 3], sodio: [600, 300] }
  );
  assert.equal(NAO_SIGNIFICATIVOS.energia, 4);
  assert.equal(NAO_SIGNIFICATIVOS.gorduras_trans, 0.1);
  assert.equal(NAO_SIGNIFICATIVOS.sodio, 5);
});

test("Anexo V extraído do texto: amostras conferidas na fonte", () => {
  const achar = (produto) => PORCOES_DO_ANEXO_V.find((p) => p.produto === produto);
  assert.deepEqual(achar("Bolos, todos os tipos sem recheio").porcao, { tipo: "fixa", valores: [{ valor: 60, unidade: "g" }] });
  assert.deepEqual(achar("Óleos vegetais, todos os tipos").porcao, { tipo: "fixa", valores: [{ valor: 13, unidade: "ml" }] });
  assert.deepEqual(achar("Sorvetes de massa").porcao.valores, [{ valor: 60, unidade: "g" }, { valor: 130, unidade: "ml" }]);
  assert.equal(achar("Ovo").porcao.tipo, "especial");
  assert.equal(achar("Pratos preparados prontos e semipronto não incluídos em outros itens da tabela").porcao.valores[0].valor, 100);
  // Todas as linhas de produto do Anexo V no texto viraram itens.
  const texto = fs.readFileSync(path.join(import.meta.dirname, "../docs/rotulagem/fontes/in75-2020.txt"), "utf8").split(/\r?\n/);
  const ini = texto.indexOf("ANEXO V");
  const fim = texto.indexOf("ANEXO VI");
  const linhas = texto.slice(ini, fim).filter((l) => /^\| [^|]+ \| [^|]+ \| [^|]+$/.test(l) && !l.startsWith("| Produtos | "));
  assert.equal(PORCOES_DO_ANEXO_V.length, linhas.length);
});
