// Aviso de treino disponível pelo WhatsApp (SPEC 08/12/2026): texto
// aprovado. Mesmo padrão do aviso de dieta: o acesso na mensagem depende do
// estado real da conta (senha provisória conferida, senha própria ou
// recuperação por "Esqueci minha senha").

import { ENDERECO_DO_APLICATIVO, emailValido, type AcessoNaMensagem } from "./avisoDieta.ts";
import { primeiroNome } from "./whatsapp.ts";

export const MODELO_DO_AVISO_DE_TREINO = "treino-disponivel-v1";

export type ModalidadeDoAviso = "musculacao" | "corrida" | "ciclismo";

export const NOME_DA_MODALIDADE: Record<ModalidadeDoAviso, string> = {
  musculacao: "musculação",
  corrida: "corrida",
  ciclismo: "ciclismo",
};

export function mensagemDeTreinoDisponivel(dados: {
  nome: string;
  email: string;
  modalidade: ModalidadeDoAviso;
  acesso: AcessoNaMensagem;
  // "Esqueci minha senha" funciona (envio de e-mails configurado).
  recuperacaoDisponivel: boolean;
}) {
  const nome = primeiroNome(dados.nome);
  if (!nome) throw new Error("Nome do aluno ausente.");
  if (!emailValido(dados.email)) throw new Error("E-mail de acesso inválido.");
  if (dados.acesso.tipo === "provisoria" && !dados.acesso.senha) throw new Error("Senha provisória ausente.");
  if (dados.acesso.tipo === "recuperar" && !dados.recuperacaoDisponivel) throw new Error("Recuperação de senha indisponível.");

  const recuperacao = "Se não lembrar, toque em “Esqueci minha senha” na tela de entrada.";
  const senha =
    dados.acesso.tipo === "provisoria"
      ? [`Senha provisória: ${dados.acesso.senha}`, "", "No primeiro acesso, troque a senha provisória por uma de sua preferência."]
      : dados.acesso.tipo === "propria"
        ? [`Senha: utilize a senha que você já cadastrou.${dados.recuperacaoDisponivel ? ` ${recuperacao}` : ""}`]
        : ["Para definir ou recuperar sua senha, toque em “Esqueci minha senha” na tela de entrada e siga as instruções."];

  return [
    `Olá, ${nome}! Seu treino de ${NOME_DA_MODALIDADE[dados.modalidade]} já está disponível no Solução Fit DLC. Acesse ${ENDERECO_DO_APLICATIVO} e abra *Meu treino* para conferir as sessões e orientações.`,
    "",
    `E-mail de acesso: ${dados.email.trim()}`,
    ...senha,
    "",
    "Para receber avisos de novidades, instale o aplicativo e ative as notificações. Se tiver alguma dúvida sobre o treino, me chame por aqui!",
  ].join("\n");
}
