// SPEC Quatro lembretes push do relatório nutricional (24/11/2026): horários,
// janelas e chaves (regras puras). Agendador, fila, cancelamento e push
// simulado: tests/navegacao/lembretes1124.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  chaveDoLembrete,
  horarioDoLembrete,
  janelaAberta,
  LEMBRETES_DO_RELATORIO,
  lerChaveDoLembrete,
  oportunidadeAberta,
} from "../lib/lembretesRelatorio.ts";

// Instante em Brasília (UTC−3).
const em = (dataHora) => new Date(`${dataHora}:00-03:00`);

test("quatro oportunidades: segunda 09h e 18h, terça 09h e 18h", () => {
  assert.equal(horarioDoLembrete("2026-11-23", "segunda"), "2026-11-23T12:00:00Z");
  assert.equal(horarioDoLembrete("2026-11-23", "segunda_18"), "2026-11-23T21:00:00Z");
  assert.equal(horarioDoLembrete("2026-11-23", "terca_09"), "2026-11-24T12:00:00Z");
  assert.equal(horarioDoLembrete("2026-11-23", "terca"), "2026-11-24T21:00:00Z");
});

test("janelas: do horário (inclusive) até uma hora depois (exclusive), só no dia", () => {
  const casos = [
    ["2026-11-23T08:59", null],
    ["2026-11-23T09:00", "segunda"],
    ["2026-11-23T09:59", "segunda"],
    ["2026-11-23T10:00", null],
    ["2026-11-23T17:59", null],
    ["2026-11-23T18:00", "segunda_18"],
    ["2026-11-23T18:59", "segunda_18"],
    ["2026-11-23T19:00", null],
    ["2026-11-24T08:59", null],
    ["2026-11-24T09:00", "terca_09"],
    ["2026-11-24T10:00", null],
    ["2026-11-24T18:00", "terca"],
    ["2026-11-24T18:59", "terca"],
    ["2026-11-24T19:00", null],
    ["2026-11-25T09:30", null],
    ["2026-11-22T18:30", null],
  ];
  for (const [instante, esperado] of casos) assert.equal(oportunidadeAberta(em(instante)), esperado, instante);
  // A janela de uma oportunidade não vale no horário de outra.
  assert.equal(janelaAberta("segunda", em("2026-11-23T18:30")), false);
  assert.equal(janelaAberta("terca", em("2026-11-24T09:30")), false);
});

test("o fuso do servidor não importa: o horário é o de Brasília", () => {
  // 21:30 UTC de segunda = 18:30 em Brasília.
  assert.equal(oportunidadeAberta(new Date("2026-11-23T21:30:00Z")), "segunda_18");
  // 01:30 UTC de terça = 22:30 de segunda em Brasília: nenhuma.
  assert.equal(oportunidadeAberta(new Date("2026-11-24T01:30:00Z")), null);
});

test("chaves: as duas antigas continuam reconhecidas e as novas identificam ciclo, semana e horário", () => {
  const ciclo = "03f991c3-5257-4c32-b72c-bf82f2f52c16";
  assert.equal(chaveDoLembrete(ciclo, "2026-11-23", "segunda"), `relatorio:${ciclo}:2026-11-23:segunda`);
  assert.equal(chaveDoLembrete(ciclo, "2026-11-23", "terca"), `relatorio:${ciclo}:2026-11-23:terca`);
  for (const o of Object.keys(LEMBRETES_DO_RELATORIO)) {
    assert.deepEqual(lerChaveDoLembrete(chaveDoLembrete(ciclo, "2026-11-23", o)), { cicloId: ciclo, segunda: "2026-11-23", oportunidade: o });
  }
  assert.equal(lerChaveDoLembrete(`relatorio:${ciclo}:2026-11-23:quarta`), null);
  assert.equal(lerChaveDoLembrete(`relatorio_liberado:${ciclo}:2026-11-23`), null);
});

test("textos preservados por dia", () => {
  assert.equal(LEMBRETES_DO_RELATORIO.segunda.titulo, "Seu relatório está disponível!");
  assert.equal(LEMBRETES_DO_RELATORIO.segunda_18.corpo, LEMBRETES_DO_RELATORIO.segunda.corpo);
  assert.equal(LEMBRETES_DO_RELATORIO.terca.titulo, "Lembrete do seu relatório");
  assert.equal(LEMBRETES_DO_RELATORIO.terca_09.corpo, "Você ainda não preencheu seu relatório desta semana. Acesse seu acompanhamento para responder.");
});
