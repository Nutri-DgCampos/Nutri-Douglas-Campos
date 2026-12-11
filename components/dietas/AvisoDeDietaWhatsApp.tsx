"use client";

import AvisoPeloWhatsApp, { type ConferenciaBase } from "@/components/AvisoPeloWhatsApp";
import { mensagemDeDietaDisponivel } from "@/lib/avisoDieta";

type ConferenciaDaDieta = ConferenciaBase & {
  entregaId: string;
  dieta: { data: string; titulo: string | null; versao: number | null };
};

export type AvisoNaLista = { id: string; patient_id: string; nome: string; estado: "pendente" | "aguardando_confirmacao"; entrega_id: string };

const dataBr = (iso: string) => iso.split("-").reverse().join("/");

// Avisar pelo WhatsApp que a dieta está disponível (SPEC 05/12/2026): a
// janela comum (AvisoPeloWhatsApp) com os dados e a mensagem da dieta.
export default function AvisoDeDietaWhatsApp({
  aviso,
  onFechar,
  onEstado,
  onConcluido,
}: {
  aviso: AvisoNaLista;
  onFechar: () => void;
  onEstado: (estado: "pendente" | "aguardando_confirmacao") => void;
  onConcluido: () => void;
}) {
  return (
    <AvisoPeloWhatsApp<ConferenciaDaDieta>
      aviso={aviso}
      endpoint={`/api/nutricao/avisos-dieta/${aviso.id}`}
      pessoa="paciente"
      linhas={(c) => [
        ["Dieta", `${c.dieta.titulo?.trim() || "Dieta"}${c.dieta.versao ? ` (versão ${c.dieta.versao})` : ""} · publicada em ${dataBr(c.dieta.data)}`],
      ]}
      mensagem={mensagemDaDieta}
      corpoDaConfirmacao={(c) => ({ entregaId: c.entregaId })}
      linkDoCadastro={(c) => `/pacientes/${c.pacienteId}`}
      onFechar={onFechar}
      onEstado={onEstado}
      onConcluido={onConcluido}
    />
  );
}

function mensagemDaDieta(c: ConferenciaDaDieta, acesso: Parameters<typeof mensagemDeDietaDisponivel>[0]["acesso"]) {
  return mensagemDeDietaDisponivel({ nome: c.nome, email: c.email ?? "", acesso });
}
