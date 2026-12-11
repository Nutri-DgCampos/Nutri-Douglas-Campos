// Aviso de treino disponível pelo WhatsApp (SPEC 08/12/2026): mensagem
// aprovada nas variantes de acesso.
import assert from "node:assert/strict";
import { test } from "node:test";
import { mensagemDeTreinoDisponivel } from "../lib/avisoTreino.ts";

const FINAL = "\n\nPara receber avisos de novidades, instale o aplicativo e ative as notificações. Se tiver alguma dúvida sobre o treino, me chame por aqui!";

test("senha provisória conferida, modalidade em português", () => {
  assert.equal(
    mensagemDeTreinoDisponivel({ nome: "Lucas Prado", email: "lucas@exemplo.com", modalidade: "musculacao", acesso: { tipo: "provisoria", senha: "abc&123" }, recuperacaoDisponivel: false }),
    "Olá, Lucas! Seu treino de musculação já está disponível no Solução Fit DLC. Acesse https://www.nutridgcampos.com e abra *Meu treino* para conferir as sessões e orientações.\n\n" +
      "E-mail de acesso: lucas@exemplo.com\nSenha provisória: abc&123\n\nNo primeiro acesso, troque a senha provisória por uma de sua preferência." +
      FINAL
  );
});

test("senha própria, com a recuperação só quando disponível", () => {
  const sem = mensagemDeTreinoDisponivel({ nome: "Ana", email: "ana@exemplo.com", modalidade: "corrida", acesso: { tipo: "propria" }, recuperacaoDisponivel: false });
  assert.ok(sem.includes("Seu treino de corrida") && sem.includes("Senha: utilize a senha que você já cadastrou.\n") && !sem.includes("Esqueci"));
  const com = mensagemDeTreinoDisponivel({ nome: "Ana", email: "ana@exemplo.com", modalidade: "ciclismo", acesso: { tipo: "propria" }, recuperacaoDisponivel: true });
  assert.ok(com.includes("Seu treino de ciclismo") && com.includes("Senha: utilize a senha que você já cadastrou. Se não lembrar, toque em “Esqueci minha senha” na tela de entrada."));
  assert.ok(com.endsWith("me chame por aqui!"));
});

test("senha provisória desconhecida: recuperação só se disponível", () => {
  assert.match(
    mensagemDeTreinoDisponivel({ nome: "Ana", email: "ana@exemplo.com", modalidade: "corrida", acesso: { tipo: "recuperar" }, recuperacaoDisponivel: true }),
    /Para definir ou recuperar sua senha, toque em “Esqueci minha senha”/
  );
  assert.throws(() => mensagemDeTreinoDisponivel({ nome: "Ana", email: "ana@exemplo.com", modalidade: "corrida", acesso: { tipo: "recuperar" }, recuperacaoDisponivel: false }));
});

test("não monta com dados ausentes", () => {
  assert.throws(() => mensagemDeTreinoDisponivel({ nome: "", email: "a@b.com", modalidade: "corrida", acesso: { tipo: "propria" }, recuperacaoDisponivel: true }));
  assert.throws(() => mensagemDeTreinoDisponivel({ nome: "Ana", email: "", modalidade: "corrida", acesso: { tipo: "propria" }, recuperacaoDisponivel: true }));
});
