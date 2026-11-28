"use client";

import { DECISOES_DE_RENOVACAO, ROTULO_DA_DECISAO, type DecisaoDeRenovacao } from "@/lib/encerramento";

// Duas opções exclusivas, com o mesmo destaque e nenhuma marcada de início
// (SPEC Renovação e encerramento, 24/11/2026). Usada na Nutrição e no Treino.
export default function EscolhaDeRenovacao({
  valor,
  onEscolher,
  desabilitado = false,
  claro = false,
  rotulo = "Deseja renovar?",
}: {
  valor: DecisaoDeRenovacao | null;
  onEscolher: (decisao: DecisaoDeRenovacao) => void;
  desabilitado?: boolean;
  // Sobre fundo escuro (cartão do relatório disponível).
  claro?: boolean;
  rotulo?: string;
}) {
  return (
    <div role="radiogroup" aria-label={rotulo} className="grid gap-2 sm:grid-cols-2">
      {DECISOES_DE_RENOVACAO.map((d) => {
        const marcada = valor === d;
        const cores = claro
          ? marcada
            ? "border-white bg-white text-primary-800"
            : "border-white/70 bg-transparent text-white hover:bg-white/10"
          : marcada
            ? "border-primary-700 bg-primary-700 text-white"
            : "border-gray-300 bg-white text-gray-900 hover:bg-gray-50";
        return (
          <button
            key={d}
            type="button"
            role="radio"
            aria-checked={marcada}
            disabled={desabilitado}
            onClick={() => onEscolher(d)}
            className={`flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 px-4 py-3 text-center font-semibold transition disabled:opacity-60 ${cores}`}
          >
            {marcada ? <i className="pi pi-check" aria-hidden /> : null}
            {ROTULO_DA_DECISAO[d]}
          </button>
        );
      })}
    </div>
  );
}
