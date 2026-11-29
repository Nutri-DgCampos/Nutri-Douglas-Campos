"use client";

import { useState } from "react";
import { Button } from "primereact/button";
import { Tag } from "primereact/tag";
import { avisar, pedirConfirmacao } from "@/lib/avisos";

type Versao = { id: string; numero: number; situacao: "emitida" | "substituida" | "revogada"; motivo_da_situacao: string | null; finalizada_em: string; versao_do_catalogo: string; pdf_sha256: string; pdf_bytes: number };

const SITUACAO = { emitida: { rotulo: "Emitida", cor: "success" }, substituida: { rotulo: "Substituída", cor: "secondary" }, revogada: { rotulo: "Revogada", cor: "danger" } } as const;

// Prévia em PDF, finalização (versão imutável com PDF) e histórico das
// versões, com reimpressão do arquivo exato e revogação.
export function VersoesDaReceita({
  receitaId,
  versoes,
  avaliacao,
  conferido,
  revisao,
  antesDeFinalizar,
  onFinalizada,
}: {
  receitaId: string;
  versoes: unknown[];
  avaliacao: { situacao: "rascunho" | "com_pendencias" | "pronta"; pendencias: unknown[] } | null;
  conferido: boolean;
  revisao: number;
  antesDeFinalizar: () => Promise<boolean>;
  onFinalizada: () => void;
}) {
  const [finalizando, setFinalizando] = useState(false);
  const lista = versoes as Versao[];
  const pronta = avaliacao?.situacao === "pronta" && conferido;

  async function finalizar() {
    if (finalizando) return;
    setFinalizando(true);
    try {
      if (!(await antesDeFinalizar())) return avisar("Não foi possível gravar a receita antes de finalizar.", "error");
      if (!(await pedirConfirmacao("Finalizar e emitir uma nova versão? A versão e o PDF ficam imutáveis; mudanças depois geram outra versão.", { aceitar: "Finalizar", rejeitar: "Cancelar", titulo: "Finalizar rotulagem" }))) return;
      const r = await fetch(`/api/rotulagem/receitas/${receitaId}/versoes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ revisao }) }).catch(() => null);
      const corpo = await r?.json().catch(() => null);
      if (!r?.ok) return avisar(corpo?.erro ?? "Não foi possível emitir. Nada foi registrado.", "error");
      avisar(corpo.repetida ? `A versão ${corpo.numero} já tinha sido emitida.` : `Versão ${corpo.numero} emitida.`, "success");
      onFinalizada();
    } finally {
      setFinalizando(false);
    }
  }

  async function revogar(v: Versao) {
    const motivo = window.prompt(`Motivo da revogação da versão ${v.numero}:`);
    if (!motivo?.trim()) return;
    const r = await fetch(`/api/rotulagem/versoes/${v.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "revogar", motivo }) }).catch(() => null);
    const corpo = await r?.json().catch(() => null);
    if (!r?.ok) return avisar(corpo?.erro ?? "Não foi possível revogar.", "error");
    avisar("Versão revogada. O registro e o PDF continuam guardados.", "success");
    onFinalizada();
  }

  return (
    <section className="cartao mt-4 p-4 lg:p-5" aria-label="Versões e PDF">
      <h2 className="text-lg font-bold text-gray-900">Versões e PDF</h2>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button type="button" icon="pi pi-eye" label={avaliacao?.situacao === "pronta" ? "Prévia do PDF" : "Prévia (rascunho)"} outlined size="small" onClick={() => window.open(`/api/rotulagem/receitas/${receitaId}/previa`, "_blank", "noopener")} />
        <Button type="button" icon="pi pi-check-circle" label="Finalizar e emitir" size="small" loading={finalizando} disabled={!pronta || finalizando} onClick={finalizar} />
      </div>
      {!pronta ? (
        <p className="mt-2 text-xs text-gray-500">
          {avaliacao?.situacao !== "pronta" ? "Resolva as pendências para finalizar. A prévia sai marcada como rascunho." : "Marque a conferência no resultado para finalizar."}
        </p>
      ) : null}
      {lista.length === 0 ? (
        <p className="mt-3 text-sm text-gray-500">Nenhuma versão emitida.</p>
      ) : (
        <ul className="mt-3 divide-y divide-gray-200">
          {lista.map((v) => (
            <li key={v.id} className="flex flex-wrap items-center gap-2 py-2">
              <span className="min-w-0 flex-1 text-sm">
                <span className="font-semibold text-gray-900">Versão {v.numero}</span>{" "}
                <span className="text-gray-500">· {new Date(v.finalizada_em).toLocaleString("pt-BR")} · {(v.pdf_bytes / 1024).toFixed(0)} KB</span>
                {v.motivo_da_situacao ? <span className="block text-xs text-gray-500">{v.motivo_da_situacao}</span> : null}
              </span>
              <Tag value={SITUACAO[v.situacao].rotulo} severity={SITUACAO[v.situacao].cor} className="selo-status" />
              <Button type="button" icon="pi pi-file-pdf" text rounded aria-label={`Abrir o PDF da versão ${v.numero}`} tooltip="Abrir PDF" onClick={() => window.open(`/api/rotulagem/versoes/${v.id}/pdf`, "_blank", "noopener")} />
              <a href={`/api/rotulagem/versoes/${v.id}/pdf?baixar=1`} download className="p-button p-button-text p-button-rounded p-button-icon-only" aria-label={`Baixar o PDF da versão ${v.numero}`} title="Baixar">
                <i className="pi pi-download" aria-hidden />
              </a>
              {v.situacao !== "revogada" ? <Button type="button" icon="pi pi-ban" text rounded severity="danger" aria-label={`Revogar a versão ${v.numero}`} tooltip="Revogar" onClick={() => revogar(v)} /> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
