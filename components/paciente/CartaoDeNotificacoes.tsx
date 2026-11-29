"use client";

import { Button } from "primereact/button";
import { useAparelho } from "@/components/paciente/BalaoDoAparelho";

// Cartão "Notificações" das telas iniciais (Nutrição e aluno do Treino). O
// estado é o do provedor da área (confirmado no servidor); o botão abre o
// balão executando a ativação, com o mesmo fluxo e as mesmas orientações.
export default function CartaoDeNotificacoes({ titulo, convite }: { titulo: string; convite: string }) {
  const { notificacoes, ativarPeloCartao } = useAparelho();
  const texto =
    notificacoes === null
      ? "Verificando este aparelho..."
      : notificacoes === "configuradas"
        ? "Notificações configuradas neste aparelho."
        : notificacoes === "sem-suporte"
          ? "Este navegador não oferece notificações. Abra pelo navegador do celular ou pelo aplicativo instalado."
          : convite;
  const botao = notificacoes === null || notificacoes === "configuradas" || notificacoes === "sem-suporte" ? null : notificacoes === "bloqueadas" ? "Como habilitar notificações" : "Ativar notificações";

  return (
    <section className="cartao mt-4 flex items-center gap-4 p-4" aria-label={titulo}>
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-atencao-50 text-atencao-700">
        <i className="pi pi-bell text-lg" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold text-gray-900">{titulo}</h2>
        <p className="text-sm text-gray-500">{texto}</p>
        {botao ? <Button type="button" label={botao} size="small" outlined className="mt-3" onClick={ativarPeloCartao} /> : null}
      </div>
    </section>
  );
}
