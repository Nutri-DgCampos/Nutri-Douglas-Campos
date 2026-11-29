// SPEC Semana atual no ciclo de acompanhamento (29/11/2026). Esperados à mão.
import assert from "node:assert/strict";
import { test } from "node:test";
import { situacaoDaSemana, tempoAteOTermino } from "../lib/semanaDoAcompanhamento.ts";
import { hojeNoBrasil } from "../lib/cronograma.ts";

const ciclo = { start_date: "2026-11-01", end_date: "2026-12-04" }; // 33 dias, como o ciclo comercial
const semana = (hoje) => situacaoDaSemana(ciclo, hoje);

test("semana muda a cada 7 dias desde o início (não na segunda-feira)", () => {
  const casos = [["2026-11-01", 1], ["2026-11-07", 1], ["2026-11-08", 2], ["2026-11-14", 2], ["2026-11-15", 3], ["2026-11-22", 4], ["2026-11-28", 4], ["2026-11-29", 5], ["2026-12-04", 5]];
  for (const [hoje, n] of casos) assert.equal(semana(hoje).semana, n, hoje);
  // Início numa quarta-feira: a troca acontece na quarta seguinte.
  const quarta = { start_date: "2026-11-04", end_date: "2026-12-07" };
  assert.equal(situacaoDaSemana(quarta, "2026-11-10").semana, 1);
  assert.equal(situacaoDaSemana(quarta, "2026-11-11").semana, 2);
});

test("exemplo da SPEC: em 08/11, Semana 2 e 3 semanas e 5 dias até 04/12", () => {
  assert.deepEqual(semana("2026-11-08"), { tipo: "vigente", semana: 2, restante: "Tempo até o término: 3 semanas e 5 dias", inicio: "2026-11-01", termino: "2026-12-04" });
});

test("tempo até o término: singular, plural, só dias e o dia do término", () => {
  assert.equal(tempoAteOTermino(1), "Tempo até o término: 1 dia");
  assert.equal(tempoAteOTermino(6), "Tempo até o término: 6 dias");
  assert.equal(tempoAteOTermino(7), "Tempo até o término: 1 semana");
  assert.equal(tempoAteOTermino(8), "Tempo até o término: 1 semana e 1 dia");
  assert.equal(tempoAteOTermino(16), "Tempo até o término: 2 semanas e 2 dias");
  assert.equal(semana("2026-12-04").restante, "Termina hoje");
});

test("depois do término não cresce a semana; início futuro; sem ciclo; datas inválidas", () => {
  assert.equal(semana("2026-12-05").tipo, "encerrado");
  assert.equal(semana("2027-01-20").tipo, "encerrado");
  assert.equal(semana("2026-10-31").tipo, "futuro");
  assert.equal(situacaoDaSemana(null, "2026-11-08").tipo, "sem_ciclo");
  assert.equal(situacaoDaSemana({ start_date: "2026-12-04", end_date: "2026-11-01" }, "2026-11-08").tipo, "invalido");
  assert.equal(situacaoDaSemana({ start_date: null, end_date: "2026-11-01" }, "2026-11-08").tipo, "invalido");
});

test("renovação: novo ciclo começa na Semana 1 pela própria data (cycle_number não importa)", () => {
  const novo = { start_date: "2026-12-05", end_date: "2027-01-07", cycle_number: 3 };
  assert.equal(situacaoDaSemana(novo, "2026-12-05").semana, 1);
  assert.equal(situacaoDaSemana(novo, "2026-12-11").semana, 1);
  assert.equal(situacaoDaSemana(novo, "2026-12-12").semana, 2);
});

test("o dia é o de Brasília, qualquer que seja o fuso do servidor", () => {
  // 02:30 UTC de 08/11 = 23:30 de 07/11 em Brasília: ainda Semana 1.
  assert.equal(semana(hojeNoBrasil(new Date("2026-11-08T02:30:00Z"))).semana, 1);
  assert.equal(semana(hojeNoBrasil(new Date("2026-11-08T03:30:00Z"))).semana, 2);
});
