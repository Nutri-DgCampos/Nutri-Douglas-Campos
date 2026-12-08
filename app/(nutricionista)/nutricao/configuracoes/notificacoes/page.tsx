"use client";

import NotificacoesDoProfissional from "@/components/NotificacoesDoProfissional";

// Configurações → Notificações da Nutrição.
export default function NotificacoesPage() {
  return (
    <NotificacoesDoProfissional
      voltar={{ rotulo: "Voltar às configurações", destino: "/nutricao/configuracoes" }}
      descricao="Avisos quando o paciente envia a anamnese, o relatório nutricional, exames ou pede a renovação do plano."
    />
  );
}
