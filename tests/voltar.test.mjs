// Link de retorno depois do login (SPEC Início, 28/11/2026, seção 6).
import assert from "node:assert/strict";
import { test } from "node:test";
import { destinoDeVolta, loginComVolta } from "../lib/voltar.ts";

test("profissional volta para fichas, relatórios e avisos internos", () => {
  assert.equal(destinoDeVolta("/treino/relatorios/abc", false), "/treino/relatorios/abc");
  assert.equal(destinoDeVolta("/pacientes/123?aba=dietas#x", false), "/pacientes/123?aba=dietas#x");
  assert.equal(destinoDeVolta("/avisos/0f0e0d0c-0b0a-4000-8000-000000000001", false), "/avisos/0f0e0d0c-0b0a-4000-8000-000000000001");
  assert.equal(destinoDeVolta("/treino/inicio", false), "/treino/inicio");
});

test("paciente só volta para a própria área; profissional nunca vai para ela", () => {
  assert.equal(destinoDeVolta("/area-paciente/treino", true), "/area-paciente/treino");
  assert.equal(destinoDeVolta("/area-paciente", true), "/area-paciente");
  assert.equal(destinoDeVolta("/pacientes/123", true), null);
  assert.equal(destinoDeVolta("/area-paciente/treino", false), null);
  assert.equal(destinoDeVolta("/area-pacientexyz", true), null);
});

test("recusa endereços externos, malformados e telas de autenticação", () => {
  for (const v of [
    null,
    "",
    "https://exemplo.com/x",
    "//exemplo.com/x",
    "/\\exemplo.com",
    "/\texemplo",
    "pacientes",
    "javascript:alert(1)",
    "/",
    "/?x=1",
    "/login",
    "/login?voltar=/x",
    "/trocar-senha",
    "/api/dados",
    "/_next/static/x.js",
    "/" + "a".repeat(600),
  ]) {
    assert.equal(destinoDeVolta(v, false), null, String(v));
  }
});

test("login guarda o retorno, exceto para o início", () => {
  assert.equal(loginComVolta("/treino/alunos/1"), "/login?voltar=%2Ftreino%2Falunos%2F1");
  assert.equal(loginComVolta("/"), "/login");
  assert.equal(loginComVolta(null), "/login");
  assert.equal(loginComVolta("//x.com"), "/login");
});
