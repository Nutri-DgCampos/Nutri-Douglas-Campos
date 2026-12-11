"use client";

import { useCallback, useEffect, useState } from "react";
import { Button } from "primereact/button";
import { Tag } from "primereact/tag";
import AvisoPeloWhatsApp, { type ConferenciaBase, type EstadoDoAviso } from "@/components/AvisoPeloWhatsApp";
import { avisar } from "@/lib/avisos";
import { mensagemDeTreinoDisponivel, NOME_DA_MODALIDADE, type ModalidadeDoAviso } from "@/lib/avisoTreino";

type AvisoDoPrograma = {
  id: string;
  prescricaoId: string;
  estado: "pendente" | "aguardando_confirmacao" | "confirmado" | "substituido";
  versao: number;
  modalidade: ModalidadeDoAviso;
  confirmado_em: string | null;
};

type ConferenciaDoTreino = ConferenciaBase & {
  prescricaoId: string;
  treino: { modalidade: ModalidadeDoAviso; versao: number; titulo: string | null; publicada_em: string };
};

const dataHora = (iso: string) => new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

// Avisar pelo WhatsApp que o treino está disponível (SPEC 08/12/2026), no
// editor de Musculação, Corrida ou Ciclismo. Aparece só depois da primeira
// versão publicada (rascunho não tem aviso) e mostra o estado do aviso da
// última versão, que continua ao recarregar: pendente, aguardando
// confirmação ou "Aviso enviado". Cada versão tem o seu aviso.
export default function AvisoDoTreino({ programaId, versaoPublicada }: { programaId: string; versaoPublicada: number | null }) {
  const [aviso, setAviso] = useState<AvisoDoPrograma | null>(null);
  const [aberto, setAberto] = useState(false);
  const [confirmando, setConfirmando] = useState(false);

  const buscar = useCallback(
    () =>
      fetch(`/api/treino/programas/${programaId}/aviso`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => (d?.aviso ?? null) as AvisoDoPrograma | null)
        .catch(() => null),
    [programaId]
  );

  useEffect(() => {
    if (versaoPublicada === null) return;
    let ativo = true;
    buscar().then((a) => ativo && setAviso(a));
    return () => {
      ativo = false;
    };
  }, [buscar, versaoPublicada]);

  async function confirmar() {
    if (!aviso || confirmando) return;
    setConfirmando(true);
    try {
      const r = await fetch(`/api/treino/avisos-whatsapp/${aviso.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "confirmar", prescricaoId: aviso.prescricaoId }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) avisar(d?.erro ?? "Não foi possível salvar a confirmação. O aviso continua pendente; tente novamente.", "error");
    } catch {
      avisar("Não foi possível salvar a confirmação. O aviso continua pendente; tente novamente.", "error");
    } finally {
      setConfirmando(false);
      setAviso(await buscar());
    }
  }

  if (!aviso || versaoPublicada === null) return null;

  return (
    <section className="flex flex-wrap items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 text-sm" aria-label="Aviso pelo WhatsApp">
      <span className="min-w-0 flex-1 text-gray-700">
        Versão {aviso.versao} ({NOME_DA_MODALIDADE[aviso.modalidade]}) publicada.{" "}
        {aviso.estado === "confirmado"
          ? null
          : aviso.estado === "aguardando_confirmacao"
            ? "Confirme somente se você já enviou a mensagem ao aluno pelo WhatsApp."
            : "Avise o aluno pelo WhatsApp."}
      </span>
      {aviso.estado === "confirmado" ? (
        <Tag value={`Aviso enviado${aviso.confirmado_em ? ` · ${dataHora(aviso.confirmado_em)}` : ""}`} severity="success" icon="pi pi-check" />
      ) : aviso.estado === "aguardando_confirmacao" ? (
        <>
          <Tag value="Aguardando confirmação de envio" severity="warning" />
          <Button type="button" size="small" outlined icon="pi pi-whatsapp" severity="success" label="Abrir WhatsApp novamente" onClick={() => setAberto(true)} />
          <Button type="button" size="small" icon="pi pi-check" label="Confirmar envio e concluir" loading={confirmando} onClick={confirmar} />
        </>
      ) : aviso.estado === "pendente" ? (
        <Button type="button" size="small" icon="pi pi-whatsapp" severity="success" label="Avisar pelo WhatsApp" onClick={() => setAberto(true)} />
      ) : null}

      {aberto && (aviso.estado === "pendente" || aviso.estado === "aguardando_confirmacao") ? (
        <AvisoPeloWhatsApp<ConferenciaDoTreino>
          key={aviso.id}
          aviso={{ id: aviso.id, estado: aviso.estado }}
          endpoint={`/api/treino/avisos-whatsapp/${aviso.id}`}
          pessoa="aluno"
          linhas={(c) => [
            ["Modalidade", NOME_DA_MODALIDADE[c.treino.modalidade]],
            ["Versão", `${c.treino.versao}${c.treino.titulo ? ` · ${c.treino.titulo}` : ""} · publicada em ${dataHora(c.treino.publicada_em)}`],
          ]}
          mensagem={(c, acesso) =>
            mensagemDeTreinoDisponivel({ nome: c.nome, email: c.email ?? "", modalidade: c.treino.modalidade, acesso, recuperacaoDisponivel: c.recuperacaoDisponivel })
          }
          corpoDaConfirmacao={(c) => ({ prescricaoId: c.prescricaoId })}
          linkDoCadastro={(c) => `/treino/alunos/${c.pacienteId}`}
          onFechar={() => {
            setAberto(false);
            void buscar().then(setAviso);
          }}
          onEstado={(estado: EstadoDoAviso) => setAviso((a) => (a ? { ...a, estado } : a))}
          onConcluido={() => {
            setAberto(false);
            void buscar().then(setAviso);
          }}
        />
      ) : null}
    </section>
  );
}
