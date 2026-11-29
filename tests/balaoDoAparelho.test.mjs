// SPEC do balão de instalação e notificações (28/11/2026, v1.1): só as
// etapas que faltam neste aparelho, com os textos aprovados.
import assert from "node:assert/strict";
import { test } from "node:test";
import { conteudoDoBalao, ORIENTACAO_CONDICIONAL, ERRO_DE_VERIFICACAO } from "../lib/balaoDoAparelho.ts";

test("instalado e configurado: nenhum convite", () => {
  assert.equal(conteudoDoBalao("instalado", "configuradas"), null);
});

test("instalado sem suporte a push: nada possível, nenhum botão impossível", () => {
  assert.equal(conteudoDoBalao("instalado", "sem-suporte"), null);
});

test("instalado, notificações pendentes: só ativação, com a frase de instalado", () => {
  for (const estado of ["pendente", "reparar"]) {
    const c = conteudoDoBalao("instalado", estado);
    assert.equal(c.tipo, "notificacoes");
    assert.equal(c.titulo, "Ative as notificações do aplicativo");
    assert.ok(c.texto.startsWith("Seu aplicativo já está instalado!"));
    assert.deepEqual(c.acoes, ["ativar"]);
    assert.equal(c.nota, null);
  }
});

test("permissão bloqueada: “Como habilitar notificações” no lugar de ativar", () => {
  assert.deepEqual(conteudoDoBalao("instalado", "bloqueadas").acoes, ["como-habilitar"]);
  assert.deepEqual(conteudoDoBalao("pode-instalar", "bloqueadas").acoes, ["instalar", "como-habilitar"]);
});

test("as duas etapas: instalar (nativo quando houver) e ativar", () => {
  const c = conteudoDoBalao("pode-instalar", "pendente");
  assert.equal(c.tipo, "ambos");
  assert.equal(c.titulo, "Uma experiência melhor para você");
  assert.deepEqual(c.acoes, ["instalar", "ativar"]);
  assert.equal(c.nota, null, "com o evento nativo a instalação não é desconhecida");
});

test("instalação desconhecida/iOS/Samsung: “Como instalar” e orientação condicional", () => {
  for (const instalacao of ["desconhecido", "ios", "samsung"]) {
    const c = conteudoDoBalao(instalacao, "pendente");
    assert.equal(c.acoes[0], "como-instalar");
    assert.equal(c.nota, ORIENTACAO_CONDICIONAL);
  }
  assert.deepEqual(conteudoDoBalao("ios", "precisa-instalar").acoes, ["como-instalar", "ativar"]);
});

test("notificações já configuradas no navegador: só instalação", () => {
  const c = conteudoDoBalao("pode-instalar", "configuradas");
  assert.equal(c.tipo, "instalacao");
  assert.ok(c.texto.startsWith("Suas notificações já estão configuradas neste navegador."));
  assert.deepEqual(c.acoes, ["instalar"]);
});

test("falha de verificação aparece como erro técnico, não como recusa", () => {
  const c = conteudoDoBalao("instalado", "falha");
  assert.equal(c.erro, ERRO_DE_VERIFICACAO);
  assert.deepEqual(c.acoes, ["ativar"]);
});
