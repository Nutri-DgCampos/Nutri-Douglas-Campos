// Tabela Nutricional: composição do ingrediente (TACO, traço, trans,
// complementos) e geometria da lupa (IN 75, Anexo XVIII). Esperados
// escritos à mão.
import assert from "node:assert/strict";
import { test } from "node:test";
import { composicaoDoIngrediente } from "../lib/rotulagem/composicao.ts";
import { geometriaDaLupa } from "../lib/rotulagem/layout.ts";

const item = (extra = {}) => ({ tipo: "alimento", aguaSemNutrientes: false, carboidratoIncluiFibra: null, complementos: {}, ...extra });
const v = (valor, fonte = "taco") => ({ valor, traco: false, fonte });
const tr = (fonte = "taco") => ({ valor: null, traco: true, fonte });

test("TACO: carboidrato inclui a fibra (p. 13) → rótulo = carboidrato − fibra", () => {
  const c = composicaoDoIngrediente(item(), { carboidratos: v(28.1), fibras: v(1.6) }, "taco");
  assert.equal(c.carboidratos.estado, "intervalo");
  assert.ok(Math.abs(c.carboidratos.min - 26.5) < 1e-9 && Math.abs(c.carboidratos.max - 26.5) < 1e-9);
  // Fibra em traço (0 a 0,1): carboidrato entre 28,0 e 28,1.
  const t = composicaoDoIngrediente(item(), { carboidratos: v(28.1), fibras: tr() }, "taco");
  assert.ok(Math.abs(t.carboidratos.min - 28.0) < 1e-9 && Math.abs(t.carboidratos.max - 28.1) < 1e-9);
});

test("alimento próprio: o profissional confirma se o carboidrato inclui a fibra", () => {
  const base = { carboidratos: v(20, "manual"), fibras: v(2, "manual") };
  assert.equal(composicaoDoIngrediente(item(), base, "manual").carboidratos.estado, "indisponivel");
  assert.equal(composicaoDoIngrediente(item({ carboidratoIncluiFibra: false }), base, "manual").carboidratos.valor, 20);
  assert.equal(composicaoDoIngrediente(item({ carboidratoIncluiFibra: true }), base, "manual").carboidratos.min, 18);
});

test("traço: TACO com teto da legenda; valor manual sem teto fica indisponível", () => {
  assert.deepEqual(composicaoDoIngrediente(item(), { sodio: tr() }, "taco").sodio.teto, 0.5);
  assert.equal(composicaoDoIngrediente(item(), { sodio: tr("manual") }, "taco").sodio.estado, "indisponivel");
  assert.equal(composicaoDoIngrediente(item(), { sodio: tr("manual") }, "manual").sodio.estado, "indisponivel");
});

test("trans = 18:1t + 18:2t; faltando um, indisponível", () => {
  const c = composicaoDoIngrediente(item(), { ag_18_1_trans: v(0.2), ag_18_2_trans: v(0.1) }, "taco");
  assert.ok(Math.abs(c.gorduras_trans.min - 0.3) < 1e-9);
  assert.equal(composicaoDoIngrediente(item(), { ag_18_1_trans: v(0.2) }, "taco").gorduras_trans.estado, "indisponivel");
});

test("açúcares só por complemento; complemento sem fonte não vale; água exige confirmação", () => {
  assert.equal(composicaoDoIngrediente(item(), {}, "taco").acucares_totais.estado, "indisponivel");
  const comFonte = composicaoDoIngrediente(item({ complementos: { acucares_totais: { estado: "valor", valor: 4, teto: null, fonte: "Rótulo do fornecedor", justificativa: "" } } }), {}, "taco");
  assert.equal(comFonte.acucares_totais.valor, 4);
  const semFonte = composicaoDoIngrediente(item({ complementos: { acucares_totais: { estado: "valor", valor: 4, teto: null, fonte: "", justificativa: "" } } }), {}, "taco");
  assert.equal(semFonte.acucares_totais.estado, "indisponivel");
  assert.equal(composicaoDoIngrediente(item({ tipo: "agua" }), {}, "agua").sodio.estado, "indisponivel");
  assert.equal(composicaoDoIngrediente(item({ tipo: "agua", aguaSemNutrientes: true }), {}, "agua").sodio.valor, 0);
});

// Medidor linear: "A" com 0,7 × tamanho de altura, "I" com 0,1 × tamanho.
const medidor = { largura: (t, s) => t.length * 0.5 * s, larguraDoGlifo: (_c, s) => 0.1 * s, alturaDaMaiuscula: (s) => 0.7 * s };

test("lupa: painel acima de 100 cm² usa de 9 a 15 pt e busca a ocupação mínima", () => {
  // 3 blocos (2 nutrientes) em painel de 400 cm²: ocupação mínima 3% = 12 cm².
  const g = geometriaDaLupa(medidor, 2, 400);
  assert.ok(g.fonte >= 9 && g.fonte <= 15);
  assert.ok(g.ocupacaoPct >= 3 || g.limiteAtingido === "maximo");
  // Painel enorme: para no máximo (RDC 429, art. 22, parágrafo único).
  assert.equal(geometriaDaLupa(medidor, 3, 100000).fonte, 15);
  assert.equal(geometriaDaLupa(medidor, 3, 100000).limiteAtingido, "maximo");
});

test("lupa: de 35 a 100 cm², no máximo 9 pt; abaixo de 35 cm² não dimensiona", () => {
  assert.ok(geometriaDaLupa(medidor, 1, 60).fonte <= 9);
  assert.equal(geometriaDaLupa(medidor, 1, 34.9), null);
});

test("lupa: módulos com 3Y × 8Y e borda/margens em Z", () => {
  const g = geometriaDaLupa(medidor, 1, 200);
  assert.ok(Math.abs(g.modulo.altura - 3 * g.Y) < 1e-9 && Math.abs(g.modulo.largura - 8 * g.Y) < 1e-9);
  // Largura: 8Y + 2 × (margem 2Z) + 2 × (borda 1Z).
  assert.ok(Math.abs(g.largura - (8 * g.Y + 6 * g.Z)) < 1e-9);
  // Altura com 2 blocos: 2 × 3Y + 2Z entre eles + 4Z de margens + 2Z de borda.
  assert.ok(Math.abs(g.altura - (6 * g.Y + 8 * g.Z)) < 1e-9);
});
