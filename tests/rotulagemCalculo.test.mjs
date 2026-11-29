// Motor de cálculo da Tabela Nutricional (SPEC 24/11/2026, seções 5 e 12).
// Resultados esperados escritos à mão.
import assert from "node:assert/strict";
import { test } from "node:test";
import { calcular } from "../lib/rotulagem/calculo.ts";

const V = (valor) => ({ estado: "valor", valor, fonte: "teste" });
const TR = (teto) => ({ estado: "traco", teto, fonte: "teste" });
const NADA = { estado: "indisponivel" };
const CRITERIOS = { sem_acucares_adicionados: true, sem_ingredientes_com_acucares_adicionados: true, sem_substitutos_de_acucar: true, sem_processo_que_aumente_acucares: true };
const completo = (extra) => ({
  carboidratos: V(0), acucares_totais: V(0), acucares_adicionados: V(0), proteinas: V(0), gorduras_totais: V(0),
  gorduras_saturadas: V(0), gorduras_trans: V(0), fibras: V(0), fibras_soluveis: V(0), sodio: V(0), ...extra,
});
const ing = (id, quantidade, composicao) => ({ id, nome: id, quantidade, base: "g", conversao: `${quantidade} g`, composicao });
const entrada = (ingredientes, extra = {}) => ({
  base: "g", rendimento: 400, porcao: 80, conteudoDaEmbalagem: 400, ingredientes,
  semAdicaoDeAcucares: {}, lupa: { vedada: false, opcional: false }, ...extra,
});
const linha = (r, chave) => r.tabela.find((l) => l.chave === chave);

test("caso mínimo da SPEC: 20 g de proteína e 1.000 mg de sódio no lote; 5 g e 250 mg por 100 g; 4 g e 200 mg na porção de 80 g", () => {
  const r = calcular(entrada([
    ing("A", 100, { proteinas: V(10), sodio: V(200) }),
    ing("B", 200, { proteinas: V(5), sodio: V(400) }),
    ing("Água", 200, { proteinas: V(0), sodio: V(0) }),
  ]));
  assert.deepEqual(r.memoria.totais.proteinas, { min: 20, max: 20 });
  assert.deepEqual(r.memoria.totais.sodio, { min: 1000, max: 1000 });
  assert.equal(r.memoria.massaInicial, 500);
  assert.deepEqual(linha(r, "proteinas").bruto100, { min: 5, max: 5 });
  assert.equal(linha(r, "proteinas").por100.texto, "5");
  assert.equal(linha(r, "proteinas").porPorcao.texto, "4");
  assert.equal(linha(r, "sodio").por100.texto, "250");
  assert.equal(linha(r, "sodio").porPorcao.texto, "200");
  assert.equal(linha(r, "proteinas").vd.texto, "8");
  assert.equal(linha(r, "sodio").vd.texto, "10");
  // Faltam os outros nutrientes: não é receita apta a emitir.
  assert.equal(linha(r, "carboidratos").por100.estado, "pendente");
  assert.equal(linha(r, "energia").por100.estado, "pendente");
  assert.ok(r.pendencias.some((p) => p.onde.startsWith("A · Carboidratos")));
});

test("indisponível nunca vira soma parcial", () => {
  const r = calcular(entrada([ing("A", 100, completo({ sodio: V(100) })), ing("B", 100, completo({ sodio: NADA }))]));
  assert.equal(r.memoria.totais.sodio, null);
  assert.equal(linha(r, "sodio").por100.estado, "pendente");
});

test("traço é intervalo: declara quando os extremos arredondam igual; senão pendente", () => {
  // Traço de 0 a 0,1 g/100 g em 100 g de ingrediente, rendimento 400: 0 a 0,025 g/100 g → "0" (não significativo).
  const r1 = calcular(entrada([ing("A", 100, completo({ proteinas: TR(0.1) })), ing("B", 300, completo({ proteinas: V(2) }))]));
  // Proteína: 6 + [0; 0,1] g no lote → por 100 g: 1,5 a 1,525 → "1,5" nos dois extremos.
  assert.equal(linha(r1, "proteinas").por100.texto, "1,5");
  // Sódio com traço que cruza a casa decisiva: 0 a 50 mg no lote → por 100 g 0 a 12,5 mg → pendente.
  const r2 = calcular(entrada([ing("A", 100, completo({ sodio: TR(50) })), ing("B", 300, completo())]));
  assert.equal(linha(r2, "sodio").por100.estado, "pendente");
});

test("não significativo exige o limite por 100 g E por porção (Anexo IV)", () => {
  // Gordura saturada 0,1 g/100 g e 0,08 g na porção → 0.
  const r = calcular(entrada([ing("A", 400, completo({ gorduras_saturadas: V(0.1), gorduras_trans: V(0) }))]));
  assert.equal(linha(r, "gorduras_saturadas").por100.texto, "0");
  assert.equal(linha(r, "gorduras_saturadas").vd.texto, "0");
  // 0,11 g/100 g passa do limite: declara 0,1.
  const r2 = calcular(entrada([ing("A", 400, completo({ gorduras_saturadas: V(0.11) }))]));
  assert.equal(linha(r2, "gorduras_saturadas").por100.texto, "0,1");
  assert.equal(linha(r2, "gorduras_saturadas").por100.naoSignificativo, false);
});

test("açúcares adicionados só zeram com os quatro critérios do Anexo XX", () => {
  const base = [ing("A", 400, completo({ acucares_adicionados: V(0), acucares_totais: V(0.2), carboidratos: V(10) }))];
  const sem = calcular(entrada(base));
  assert.equal(linha(sem, "acucares_adicionados").por100.texto, "0,0"); // número calculado, não "zero" legal
  assert.equal(linha(sem, "acucares_totais").por100.texto, "0,2"); // sem os critérios, açúcar total não zera
  const com = calcular(entrada(base, { semAdicaoDeAcucares: CRITERIOS }));
  assert.equal(linha(com, "acucares_adicionados").por100.texto, "0");
  assert.equal(linha(com, "acucares_totais").por100.texto, "0");
  // Critérios confirmados com açúcar adicionado no ingrediente: conflito.
  const conflito = calcular(entrada([ing("A", 400, completo({ acucares_adicionados: V(1) }))], { semAdicaoDeAcucares: CRITERIOS }));
  assert.ok(conflito.pendencias.some((p) => p.onde === "Açúcares adicionados"));
});

test("energia pelos valores arredondados e fibra solúvel como intervalo", () => {
  // Por 100 g: carb 12, prot 3, gord 2, fibra 0 → 4×12 + 4×3 + 9×2 = 78 kcal.
  const r = calcular(entrada([ing("A", 400, completo({ carboidratos: V(12), proteinas: V(3), gorduras_totais: V(2), gorduras_saturadas: V(0.5) }))]));
  assert.equal(linha(r, "energia").por100.texto, "78");
  // Porção de 80 g: 9,6 → "9,6"; 2,4; 1,6 → 4×9,6 + 4×2,4 + 9×1,6 = 62,4 → 62.
  assert.equal(linha(r, "energia").porPorcao.texto, "62");
  assert.equal(linha(r, "energia").vd.texto, "3"); // 62/2000 = 3,1%
  // Fibra 3 g/100 g sem fibra solúvel conhecida: energia entre 78 e 84 → pendente.
  const comFibra = calcular(entrada([ing("A", 400, completo({ carboidratos: V(12), proteinas: V(3), gorduras_totais: V(2), fibras: V(3), fibras_soluveis: NADA }))]));
  assert.equal(linha(comFibra, "energia").por100.estado, "pendente");
  // Com a fibra solúvel informada (1 g/100 g): 78 + 2 = 80.
  const informada = calcular(entrada([ing("A", 400, completo({ carboidratos: V(12), proteinas: V(3), gorduras_totais: V(2), fibras: V(3), fibras_soluveis: V(1) }))]));
  assert.equal(linha(informada, "energia").por100.texto, "80");
});

test("lupa: abaixo, igual e acima de cada limite, sólido e líquido (Anexo XV)", () => {
  const casos = [
    ["sodio", "sodio", "g", 599.9, "abaixo"], ["sodio", "sodio", "g", 600, "alto"], ["sodio", "sodio", "g", 600.1, "alto"],
    ["sodio", "sodio", "ml", 299.9, "abaixo"], ["sodio", "sodio", "ml", 300, "alto"],
    ["gorduras_saturadas", "gorduras_saturadas", "g", 5.99, "abaixo"], ["gorduras_saturadas", "gorduras_saturadas", "g", 6, "alto"],
    ["gorduras_saturadas", "gorduras_saturadas", "ml", 2.99, "abaixo"], ["gorduras_saturadas", "gorduras_saturadas", "ml", 3, "alto"],
    ["acucares_adicionados", "acucares_adicionados", "g", 14.99, "abaixo"], ["acucares_adicionados", "acucares_adicionados", "g", 15, "alto"],
    ["acucares_adicionados", "acucares_adicionados", "ml", 7.49, "abaixo"], ["acucares_adicionados", "acucares_adicionados", "ml", 7.5, "alto"],
  ];
  for (const [nutriente, entradaN, base, valor100, esperado] of casos) {
    // 100 da base de ingrediente com o valor, rendimento 100: por 100 = valor.
    const r = calcular({ ...entrada([{ ...ing("A", 100, completo({ [entradaN]: V(valor100) })), base }], { base, rendimento: 100, porcao: 50, conteudoDaEmbalagem: 100 }) });
    assert.equal(r.lupa.find((l) => l.nutriente === nutriente).estado, esperado, `${nutriente} ${base} ${valor100}`);
  }
});

test("lupa: vedada, só nutriente alterado e dados faltando", () => {
  const ingr = [ing("A", 400, completo({ sodio: V(800), gorduras_saturadas: V(8) }))];
  assert.ok(calcular(entrada(ingr, { lupa: { vedada: true, opcional: false } })).lupa.every((l) => l.estado === "nao_se_aplica"));
  const parcial = calcular(entrada(ingr, { lupa: { vedada: false, opcional: false, somenteNutrientes: ["sodio"] } }));
  assert.equal(parcial.lupa.find((l) => l.nutriente === "sodio").estado, "alto");
  assert.equal(parcial.lupa.find((l) => l.nutriente === "gorduras_saturadas").estado, "nao_se_aplica");
  const falta = calcular(entrada([ing("A", 400, completo({ acucares_adicionados: NADA }))]));
  assert.equal(falta.lupa.find((l) => l.nutriente === "acucares_adicionados").estado, "pendente"); // nunca "baixo" sem dado
});

test("rendimento muda só a concentração; sem rendimento, pendente", () => {
  const a = calcular(entrada([ing("A", 500, completo({ proteinas: V(10) }))], { rendimento: 400 }));
  assert.deepEqual(a.memoria.totais.proteinas, { min: 50, max: 50 });
  assert.equal(linha(a, "proteinas").por100.texto, "13"); // 12,5 → 13
  const b = calcular(entrada([ing("A", 500, completo({ proteinas: V(10) }))], { rendimento: 0 }));
  assert.ok(b.pendencias.some((p) => p.onde === "Rendimento"));
});

test("embalagem individual e porções por embalagem", () => {
  const ind = calcular(entrada([ing("A", 100, completo())], { conteudoDaEmbalagem: 150, porcao: 80 }));
  assert.equal(ind.embalagemIndividual, true);
  assert.equal(ind.porcoesPorEmbalagem, null);
  const mult = calcular(entrada([ing("A", 100, completo())], { conteudoDaEmbalagem: 500, porcao: 80 }));
  assert.equal(mult.porcoesPorEmbalagem.texto, "Cerca de 6");
});
