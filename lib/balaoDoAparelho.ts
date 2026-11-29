import type { SituacaoDaInstalacao } from "./instalacao";
import type { EstadoDasNotificacoes } from "./notificacoesDoAparelho";

// Conteúdo do balão de instalação e notificações (SPEC 28/11/2026, v1.1):
// só as etapas que faltam NESTE aparelho/contexto. Instalação e
// notificações são independentes.

export type AcaoDoBalao = "instalar" | "como-instalar" | "ativar" | "como-habilitar";

export type ConteudoDoBalao = {
  tipo: "ambos" | "notificacoes" | "instalacao";
  titulo: string;
  texto: string;
  // Orientação condicional quando a instalação não pode ser confirmada.
  nota: string | null;
  // Falha técnica de verificação (não é recusa).
  erro: string | null;
  acoes: AcaoDoBalao[];
};

export const TUDO_PRONTO = "Tudo pronto! Seu aplicativo e as notificações estão configurados neste aparelho.";
export const ORIENTACAO_CONDICIONAL =
  "Se você ainda não instalou o Solução Fit DLC, adicione-o à tela inicial. Se já instalou, abra pelo ícone do aplicativo para verificar as notificações.";
export const ERRO_DE_VERIFICACAO = "Não foi possível verificar/configurar as notificações agora.";

export function faltaInstalar(instalacao: SituacaoDaInstalacao) {
  return instalacao !== "instalado";
}

// sem-suporte: não há ativação possível aqui (não vira botão impossível).
export function faltaNotificar(notificacoes: EstadoDasNotificacoes) {
  return notificacoes !== "configuradas" && notificacoes !== "sem-suporte";
}

// null: nada a oferecer (instalado e configurado, ou nada possível).
export function conteudoDoBalao(instalacao: SituacaoDaInstalacao, notificacoes: EstadoDasNotificacoes): ConteudoDoBalao | null {
  const instalar = faltaInstalar(instalacao);
  const notificar = faltaNotificar(notificacoes);
  if (!instalar && !notificar) return null;

  const acaoDeInstalar: AcaoDoBalao = instalacao === "pode-instalar" ? "instalar" : "como-instalar";
  const acaoDeNotificar: AcaoDoBalao = notificacoes === "bloqueadas" ? "como-habilitar" : "ativar";
  const nota = instalar && instalacao !== "pode-instalar" ? ORIENTACAO_CONDICIONAL : null;
  const erro = notificar && notificacoes === "falha" ? ERRO_DE_VERIFICACAO : null;

  if (instalar && notificar)
    return {
      tipo: "ambos",
      titulo: "Uma experiência melhor para você",
      texto: "Instale o Solução Fit DLC e ative as notificações para receber lembretes de relatórios e novidades do seu profissional.",
      nota,
      erro,
      acoes: [acaoDeInstalar, acaoDeNotificar],
    };
  if (notificar)
    return {
      tipo: "notificacoes",
      titulo: "Ative as notificações do aplicativo",
      // A primeira frase só com a instalação confirmada (aqui sempre).
      texto: "Seu aplicativo já está instalado! Ative as notificações para receber lembretes de relatórios e novidades do seu profissional.",
      nota: null,
      erro,
      acoes: [acaoDeNotificar],
    };
  return {
    tipo: "instalacao",
    titulo: "Instale o Solução Fit DLC",
    texto:
      notificacoes === "configuradas"
        ? "Suas notificações já estão configuradas neste navegador. Recomendamos instalar o Solução Fit DLC para facilitar o acesso pela tela inicial do seu aparelho."
        : "Recomendamos instalar o Solução Fit DLC para facilitar o acesso pela tela inicial do seu aparelho.",
    nota,
    erro: null,
    acoes: [acaoDeInstalar],
  };
}
