// Análise do treino enviado pelo aluno (SPEC 04/12/2026): volume pelas
// funções compartilhadas, com o que falta sinalizado, e kcal parcial.
import assert from "node:assert/strict";
import { test } from "node:test";
import { analiseDoVolume, kcalDaAnalise, volumeDoExercicio, volumePorGrupo } from "../lib/treino.ts";

const ex = (extra) => ({ nome: "X", grupo: "Peito", series: 3, repeticoes: 10, descanso_segundos: 60, carga_kg: 20, observacao: null, ...extra });

test("3 séries × 10 repetições × 20 kg = 30 repetições e 600 kg", () => {
  assert.deepEqual(volumeDoExercicio(ex()), { repeticoes: 30, cargaKg: 600 });
});

test("dado ausente não vira zero: volume do exercício fica nulo", () => {
  assert.deepEqual(volumeDoExercicio(ex({ carga_kg: null })), { repeticoes: 30, cargaKg: null });
  assert.deepEqual(volumeDoExercicio(ex({ series: null })), { repeticoes: null, cargaKg: null });
  assert.deepEqual(volumeDoExercicio(ex({ repeticoes: null })), { repeticoes: null, cargaKg: null });
});

test("mesmos volumes da tabela da Nutrição (volumePorGrupo)", () => {
  const plano = {
    dias: [
      { dia: "seg", titulo: "A", kcal_estimadas: 300, exercicios: [ex(), ex({ grupo: "Costas", series: 4, repeticoes: 12, carga_kg: 30 })] },
      { dia: "qua", titulo: "B", kcal_estimadas: 250, exercicios: [ex({ carga_kg: 25 })] },
    ],
  };
  const analise = analiseDoVolume(plano);
  for (const v of volumePorGrupo(plano).filter((v) => v.series > 0)) {
    const g = analise.grupos.find((x) => x.grupo === v.grupo);
    assert.equal(g.series, v.series);
    assert.equal(g.repeticoes, v.repeticoes);
    assert.equal(g.cargaKg, v.cargaKg);
  }
  const peito = analise.grupos.find((g) => g.grupo === "Peito");
  assert.equal(peito.cargaKg, 600 + 750);
  assert.equal(analise.parcial, false);
  assert.equal(analise.cargaParcial, false);
});

test("carga ausente deixa o volume de carga parcial; faixa marca aproximação", () => {
  const plano = {
    dias: [
      {
        dia: "seg",
        titulo: "A",
        kcal_estimadas: null,
        exercicios: [ex(), ex({ carga_kg: null, repeticoes_faixa: "8 a 12" }), ex({ grupo: "Cardio", series: null, repeticoes: null, carga_kg: null })],
      },
    ],
  };
  const analise = analiseDoVolume(plano);
  const peito = analise.grupos.find((g) => g.grupo === "Peito");
  assert.equal(peito.semCarga, 1);
  assert.equal(peito.aproximado, true);
  assert.equal(analise.cargaParcial, true);
  assert.equal(analise.parcial, false);
  assert.equal(analise.aproximado, true);
  assert.equal(analise.foraDosGrupos, 1);
});

test("kcal: total semanal parcial quando falta estimativa em alguma sessão", () => {
  const dia = (d, kcal) => ({ dia: d, titulo: d, kcal_estimadas: kcal, exercicios: [] });
  assert.deepEqual(kcalDaAnalise({ dias: [dia("seg", 300), dia("qua", null)] }).semanal, 300);
  assert.equal(kcalDaAnalise({ dias: [dia("seg", 300), dia("qua", null)] }).parcial, true);
  assert.deepEqual(kcalDaAnalise({ dias: [dia("seg", null)] }), { porDia: [{ dia: "seg", titulo: "seg", kcal: null }], semanal: null, parcial: false });
  assert.equal(kcalDaAnalise({ dias: [dia("seg", 300), dia("qua", 200)] }).semanal, 500);
});
