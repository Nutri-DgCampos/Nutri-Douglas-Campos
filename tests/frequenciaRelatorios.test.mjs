// Frequência dos relatórios (SPEC 09/12/2026): textos para o paciente e o
// aviso ao nutricionista.
import assert from "node:assert/strict";
import { test } from "node:test";
import { avisoDeFrequencia, DESCRICAO_DA_FREQUENCIA, EXPLICACAO_DA_FREQUENCIA, frequenciaValida, textoDaMudanca } from "../lib/frequenciaRelatorios.ts";

test("explicação e descrições aprovadas", () => {
  assert.equal(EXPLICACAO_DA_FREQUENCIA, "Semanal, quinzenal e mensal indicam a frequência dos seus relatórios de acompanhamento. As condições de pagamento são informadas separadamente.");
  assert.equal(DESCRICAO_DA_FREQUENCIA.Semanal, "Você preenche um relatório a cada semana.");
  assert.equal(DESCRICAO_DA_FREQUENCIA.Quinzenal, "Você preenche um relatório a cada 15 dias.");
  assert.equal(DESCRICAO_DA_FREQUENCIA.Mensal, "Você preenche um relatório uma vez por mês.");
});

test("confirmação adaptada às opções", () => {
  assert.equal(
    textoDaMudanca("Semanal", "Mensal"),
    "Você está mudando de relatórios semanais para relatórios mensais. “Mensal” se refere aos relatórios. Confira as condições de pagamento do seu plano separadamente."
  );
  assert.match(textoDaMudanca("Mensal", "Quinzenal"), /^Você está mudando de relatórios mensais para relatórios quinzenais\. “Quinzenal” se refere aos relatórios\./);
  assert.match(textoDaMudanca("Semanal", "Semanal"), /^Você vai manter os relatórios semanais\./);
  assert.match(textoDaMudanca(null, "Mensal"), /^Você está escolhendo relatórios mensais\./);
});

test("aviso ao nutricionista e validação", () => {
  assert.equal(avisoDeFrequencia("Mariana Souza", "Semanal", "Mensal"), "Mariana alterou a frequência dos relatórios de Semanal para Mensal.");
  assert.equal(frequenciaValida(" mensal "), "Mensal");
  assert.equal(frequenciaValida("Anual"), null);
  assert.equal(frequenciaValida(null), null);
});
