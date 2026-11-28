"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Button } from "primereact/button";
import { OverlayPanel } from "primereact/overlaypanel";

type Lembrete = { texto: string; anamneseId: string; titulo: string; atualizadoEm: string };

const dataHora = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });

// Estrela do editor de treinos (SPEC 24/11/2026, seção 12): o lembrete
// importante que o próprio profissional escreveu na anamnese do Treino.
// Somente leitura; editar é na anamnese de origem. Atualiza ao voltar para a
// janela (sem mexer no rascunho do treino). Falha de carga não é "sem
// lembrete".
export default function EstrelaDoLembrete({ alunoId }: { alunoId: string }) {
  const painel = useRef<OverlayPanel>(null);
  const [estado, setEstado] = useState<{ lembrete: Lembrete | null } | "falha" | null>(null);

  const carregar = useCallback(() => {
    fetch(`/api/treino/alunos/${alunoId}/lembrete-anamnese`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d: { lembrete: Lembrete | null }) => setEstado({ lembrete: d.lembrete }))
      .catch(() => setEstado("falha"));
  }, [alunoId]);

  useEffect(() => {
    carregar();
    window.addEventListener("focus", carregar);
    return () => window.removeEventListener("focus", carregar);
  }, [carregar]);

  const lembrete = estado && estado !== "falha" ? estado.lembrete : null;
  const rotulo = estado === "falha" ? "Lembrete da anamnese (não carregado)" : lembrete ? "Lembrete importante da anamnese" : "Lembrete da anamnese (nenhum cadastrado)";

  return (
    <>
      <Button
        type="button"
        icon={estado === "falha" ? "pi pi-exclamation-circle" : lembrete ? "pi pi-star-fill" : "pi pi-star"}
        rounded
        text
        aria-label={rotulo}
        tooltip={rotulo}
        tooltipOptions={{ position: "top" }}
        className={`!h-9 !w-9 ${estado === "falha" ? "text-atencao-600" : lembrete ? "text-amber-500" : "text-gray-400"}`}
        onClick={(e) => painel.current?.toggle(e)}
      />
      <OverlayPanel ref={painel} className="w-[22rem] max-w-[calc(100vw-1rem)]" aria-label="Lembrete importante da anamnese">
        <p className="font-semibold text-gray-900">Lembrete importante da anamnese</p>
        {estado === "falha" ? (
          <div className="mt-1 text-sm text-gray-700">
            <p>Não foi possível carregar o lembrete.</p>
            <Button type="button" label="Tentar de novo" icon="pi pi-refresh" size="small" text className="mt-1 !px-0" onClick={carregar} />
          </div>
        ) : estado === null ? (
          <p className="mt-1 text-sm text-gray-500">Carregando...</p>
        ) : lembrete ? (
          <>
            <p className="mt-1 max-h-[50vh] overflow-y-auto whitespace-pre-wrap break-words text-sm text-gray-800">{lembrete.texto}</p>
            <p className="mt-2 text-xs text-gray-500">
              {lembrete.titulo} · atualizado em {dataHora(lembrete.atualizadoEm)}
            </p>
            <Link
              href={`/treino/alunos/${alunoId}/anamnese/${lembrete.anamneseId}`}
              className="mt-1 inline-block text-sm font-semibold text-primary-700 hover:underline"
              onClick={() => painel.current?.hide()}
            >
              Abrir a anamnese para editar
            </Link>
          </>
        ) : (
          <p className="mt-1 text-sm text-gray-600">Nenhum lembrete cadastrado.</p>
        )}
        <p className="mt-2 text-xs text-gray-500">Só você vê. Não vai para o aluno, o PDF nem a IA.</p>
      </OverlayPanel>
    </>
  );
}
