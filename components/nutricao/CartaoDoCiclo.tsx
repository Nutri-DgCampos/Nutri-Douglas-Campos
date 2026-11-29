"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Tag } from "primereact/tag";
import { api } from "@/lib/api";
import { hojeNoBrasil } from "@/lib/cronograma";
import { dataBr, situacaoDaSemana } from "@/lib/semanaDoAcompanhamento";

type Ciclo = { start_date: string; end_date: string };

// Cartão "Ciclo de acompanhamento" da ficha (SPEC Semana atual no ciclo,
// 29/11/2026): a semana do período vigente e o tempo até o término, pelas
// datas gravadas do ciclo e o dia de Brasília. O número histórico do ciclo
// (cycle_number) não é mais o destaque. Atualiza ao voltar para a aba, a
// cada minuto e na virada do dia.
export default function CartaoDoCiclo({ pacienteId }: { pacienteId: string }) {
  const [ciclo, setCiclo] = useState<Ciclo | null | "falha" | undefined>(undefined);
  const [hoje, setHoje] = useState(() => hojeNoBrasil());
  const consulta = useRef(0);

  const carregar = useCallback(async () => {
    const id = ++consulta.current;
    const { data, error } = await api.from("diet_cycles").select("start_date, end_date").eq("patient_id", pacienteId).eq("status", "ativo").maybeSingle();
    if (id !== consulta.current) return; // resposta antiga
    setHoje(hojeNoBrasil());
    setCiclo(error ? "falha" : ((data as Ciclo | null) ?? null));
  }, [pacienteId]);

  useEffect(() => {
    const ref = consulta;
    void carregar();
    const visivel = () => {
      if (document.visibilityState === "visible") void carregar();
    };
    const intervalo = setInterval(visivel, 60_000);
    window.addEventListener("focus", visivel);
    document.addEventListener("visibilitychange", visivel);
    return () => {
      ref.current++;
      clearInterval(intervalo);
      window.removeEventListener("focus", visivel);
      document.removeEventListener("visibilitychange", visivel);
    };
  }, [carregar]);

  if (ciclo === undefined) {
    return <div className="mb-6 h-28 animate-pulse rounded-2xl bg-primary-50" aria-label="Carregando o ciclo" />;
  }

  const s = ciclo === "falha" ? null : situacaoDaSemana(ciclo, hoje);
  const datas = s && "inicio" in s ? `Início: ${dataBr(s.inicio)} · Término: ${dataBr(s.termino)}` : null;
  const destaque =
    ciclo === "falha"
      ? "Não foi possível carregar o ciclo"
      : s!.tipo === "vigente"
        ? `Semana ${s!.semana}`
        : s!.tipo === "futuro"
          ? `Início previsto em ${dataBr(s!.inicio)}`
          : s!.tipo === "encerrado"
            ? "Prazo do ciclo encerrado"
            : s!.tipo === "invalido"
              ? "Não foi possível calcular a semana"
              : "Sem acompanhamento vigente";
  const selo =
    s?.tipo === "vigente" ? { valor: "Ativo", cor: "success" as const } : s?.tipo === "futuro" ? { valor: "Previsto", cor: "info" as const } : s?.tipo === "encerrado" ? { valor: "Prazo encerrado", cor: "warning" as const } : null;

  return (
    <div className="mb-6 rounded-2xl border border-primary-100 bg-primary-50 p-5" aria-label="Ciclo de acompanhamento">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-primary-600">Ciclo de acompanhamento</p>
          <p className="mt-1 text-lg font-bold text-gray-900">{destaque}</p>
          {s?.tipo === "vigente" ? <p className="text-sm text-gray-700">{s.restante}</p> : null}
          {datas ? <p className="mt-1 text-xs text-gray-600">{datas}</p> : null}
          {ciclo === "falha" ? <Button type="button" label="Tentar de novo" icon="pi pi-refresh" size="small" text className="mt-1 !px-0" onClick={() => void carregar()} /> : null}
        </div>
        {selo ? <Tag value={selo.valor} severity={selo.cor} className="selo-status" /> : null}
      </div>
    </div>
  );
}
