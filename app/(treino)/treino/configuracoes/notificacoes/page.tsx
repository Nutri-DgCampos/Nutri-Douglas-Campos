"use client";

import NotificacoesDoProfissional from "@/components/NotificacoesDoProfissional";

// Notificações do Módulo de Treino (SPEC 08/12/2026): as mesmas preferências
// da Nutrição (este aparelho e aparelhos cadastrados), para os avisos do
// Treino no sino.
export default function NotificacoesDoTreinoPage() {
  return (
    <NotificacoesDoProfissional
      voltar={{ rotulo: "Voltar ao início", destino: "/treino/inicio" }}
      descricao="Avisos quando o aluno responde a anamnese de treino, quando o relatório semanal de treino fica pronto, relatos de desconforto, pedidos de vínculo, renovação, pagamento e encerramento do plano."
    />
  );
}
