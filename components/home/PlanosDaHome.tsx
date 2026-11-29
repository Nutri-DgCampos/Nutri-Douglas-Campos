"use client";

import { useState } from "react";
import ConversaDeInteresse from "@/components/planos/ConversaDeInteresse";
import { PLANOS } from "@/lib/planos";

// Os quatro planos reais (lib/planos, mesma fonte de /planos). "Quero saber
// mais" abre o fluxo de interesse com o plano escolhido.
export default function PlanosDaHome() {
  const [plano, setPlano] = useState<string | null>(null);
  const [aberto, setAberto] = useState(false);

  return (
    <>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {PLANOS.map((p) => (
          <li key={p.nome} className="flex flex-col overflow-hidden rounded-2xl bg-white shadow-[0_16px_40px_-28px_rgb(6_55_43/0.6)]">
            <div className="bg-primary-800 px-5 py-4 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-[family-name:var(--fonte-titulo)] text-xl font-bold">{p.nome}</h3>
                {p.destaque ? <span className="rounded-full bg-atencao-100 px-2.5 py-1 text-xs font-bold text-atencao-700">{p.destaque}</span> : null}
              </div>
            </div>
            <div className="flex flex-1 flex-col p-5">
              <p className="rounded-xl bg-primary-50 px-3 py-2 text-center text-gray-900">
                <span className="text-sm font-semibold">R$ </span>
                <span className="font-[family-name:var(--fonte-titulo)] text-3xl font-bold tabular-nums">{p.preco}</span>
                <span className="text-sm text-gray-600">,00/mês</span>
              </p>
              <p className="mt-3 text-sm font-medium text-gray-700">{p.indicacao}</p>
              <ul className="mt-4 flex-1 space-y-2 text-sm text-gray-700">
                {p.itens.map((item) => (
                  <li key={item} className="flex gap-2">
                    <i className="pi pi-check-circle mt-0.5 text-primary-600" aria-hidden />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={() => {
                  setPlano(p.nome);
                  setAberto(true);
                }}
                className="mt-5 inline-flex min-h-11 w-full items-center justify-center rounded-xl bg-primary-700 px-4 py-2.5 font-semibold text-white hover:bg-primary-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-400"
                aria-label={`Quero saber mais sobre o ${p.nome}`}
              >
                Quero saber mais
              </button>
            </div>
          </li>
        ))}
      </ul>
      <ConversaDeInteresse visivel={aberto} plano={plano} onFechar={() => setAberto(false)} />
    </>
  );
}
