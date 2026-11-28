// SPEC Renovação e encerramento da Nutrição e do Treino (24/11/2026): regras
// puras. O fluxo completo (banco, telas e avisos) está em
// tests/navegacao/encerramento1124.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import { segundasPrevistas, situacaoDosRelatorios } from "../lib/cronograma.ts";
import { aberturaDoEncerramento, LIMITE_DAS_OBSERVACOES, observacoesDoAluno } from "../lib/encerramento.ts";

test("Treino: o formulário abre nos sete dias finais, com o vencimento (30/11 abre em 24/11)", () => {
  assert.equal(aberturaDoEncerramento("2026-11-30"), "2026-11-24");
  assert.equal(aberturaDoEncerramento("2026-03-01"), "2026-02-23");
});

test("Treino: observações opcionais, texto simples, limite de 5.000 caracteres", () => {
  assert.deepEqual(observacoesDoAluno(undefined), { texto: null });
  assert.deepEqual(observacoesDoAluno("   \n  "), { texto: null }, "só espaços = não informado");
  assert.deepEqual(observacoesDoAluno("  Primeiro parágrafo.\r\n\r\nSegundo.  "), { texto: "Primeiro parágrafo.\n\nSegundo." }, "preserva parágrafos");
  assert.deepEqual(observacoesDoAluno("<b>oi</b>"), { texto: "<b>oi</b>" }, "HTML fica como texto");
  assert.ok("texto" in observacoesDoAluno("a".repeat(LIMITE_DAS_OBSERVACOES)));
  assert.ok("erro" in observacoesDoAluno("a".repeat(LIMITE_DAS_OBSERVACOES + 1)));
  // emoji conta como um caractere, como no contador da tela
  assert.ok("texto" in observacoesDoAluno("😀".repeat(LIMITE_DAS_OBSERVACOES)));
  assert.ok("erro" in observacoesDoAluno(42));
});

test("Nutrição: 'último relatório' segue o último item do calendário, não a 4ª semana", () => {
  // Semanal começando numa quinta: a 4ª data (28 dias depois) é quinta e
  // arredonda para a segunda da mesma semana.
  const ciclo = { start_date: "2026-10-29", followup_frequency: "semanal" };
  const previstos = segundasPrevistas(ciclo);
  assert.equal(previstos.length, 4);
  const ultimo = previstos.at(-1).segunda;
  assert.equal(ultimo, "2026-11-23");
  // Na semana 4 (a partir de 19/11), mas antes da semana do último: ainda não é o último.
  assert.equal(situacaoDosRelatorios(ciclo, 0, "2026-11-19", new Set()).mensagem, "Resta 1 relatório a ser preenchido.");
  assert.equal(situacaoDosRelatorios(ciclo, 0, "2026-11-23", new Set()).mensagem, "Este é seu último relatório.");
  assert.equal(situacaoDosRelatorios(ciclo, 0, "2026-11-24", new Set([ultimo])).concluido, true);

  // Quinzenal e mensal: o último é o 2º e o único, respectivamente.
  const quinzenal = { start_date: "2026-11-02", followup_frequency: "quinzenal" };
  assert.equal(segundasPrevistas(quinzenal).length, 2);
  assert.equal(situacaoDosRelatorios(quinzenal, 0, segundasPrevistas(quinzenal)[1].segunda, new Set()).mensagem, "Este é seu último relatório.");
  const mensal = { start_date: "2026-11-02", followup_frequency: "mensal" };
  assert.equal(situacaoDosRelatorios(mensal, 0, segundasPrevistas(mensal)[0].segunda, new Set()).mensagem, "Este é seu último relatório.");
});
