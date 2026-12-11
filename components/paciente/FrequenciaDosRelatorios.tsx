"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import {
  DESCRICAO_DA_FREQUENCIA,
  EXPLICACAO_DA_FREQUENCIA,
  FREQUENCIAS,
  textoDaMudanca,
  type FrequenciaDoPlano,
} from "@/lib/frequenciaRelatorios";

type Estado = { atual: FrequenciaDoPlano | null; pedido: { id: string; frequencia: FrequenciaDoPlano | null } | null };

// Frequência dos relatórios no pedido de renovação (SPEC 09/12/2026): a
// explicação vem antes das opções; antes de salvar, mostra a frequência
// atual e a escolhida. O que aparece depois é o estado devolvido pelo
// servidor. Cancelar ou falhar não muda nada.
// - compacta: só mostra a frequência pedida e "Alterar frequência".
export default function FrequenciaDosRelatorios({
  compacta = false,
  onSalvo,
  onCancelar,
}: {
  compacta?: boolean;
  onSalvo?: () => void;
  onCancelar?: () => void;
}) {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [aberta, setAberta] = useState(!compacta);
  const [escolhida, setEscolhida] = useState<FrequenciaDoPlano | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  // Uma chave por confirmação: a repetição técnica não duplica o aviso.
  const chave = useRef<string | null>(null);

  useEffect(() => {
    let ativo = true;
    fetch("/api/area-paciente/frequencia", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Estado>) : null))
      .then((d) => ativo && d && setEstado(d))
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, []);

  // Frequência em vigor para o paciente: a do pedido pendente ou a do cadastro.
  const vigente = estado?.pedido?.frequencia ?? estado?.atual ?? null;

  function escolher(f: FrequenciaDoPlano) {
    setEscolhida(f);
    setErro(null);
    chave.current = crypto.randomUUID();
  }

  function cancelar() {
    setEscolhida(null);
    setErro(null);
    if (compacta) setAberta(false);
    onCancelar?.();
  }

  async function confirmar() {
    if (!escolhida || salvando) return;
    setSalvando(true);
    setErro(null);
    try {
      const r = await fetch("/api/area-paciente/frequencia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ frequencia: escolhida, chave: chave.current }),
      });
      const d = await r.json().catch(() => null);
      if (!r.ok) {
        setErro(d?.erro ?? "Não foi possível salvar a frequência dos relatórios. Tente novamente.");
        return;
      }
      setEstado(d as Estado);
      setEscolhida(null);
      if (compacta) setAberta(false);
      onSalvo?.();
    } catch {
      setErro("Sem conexão. Nada foi alterado; tente de novo.");
    } finally {
      setSalvando(false);
    }
  }

  if (compacta && !aberta) {
    return (
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-sm" aria-label="Frequência dos relatórios">
        <span className="text-gray-700">
          Frequência dos relatórios pedida: <strong className="text-gray-900">{vigente ?? "—"}</strong>
        </span>
        <Button type="button" label="Alterar frequência" text size="small" onClick={() => setAberta(true)} disabled={!estado} />
      </div>
    );
  }

  return (
    <section className="mt-4 border-t border-gray-200 pt-4" aria-label="Frequência dos relatórios">
      <h3 className="font-semibold text-gray-900">Frequência dos relatórios</h3>
      <p className="mt-1 text-sm text-gray-700">{EXPLICACAO_DA_FREQUENCIA}</p>
      {vigente ? (
        <p className="mt-2 text-sm text-gray-600">
          Frequência atual: <strong className="text-gray-900">{vigente}</strong>
        </p>
      ) : null}

      <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label="Escolha a frequência dos relatórios">
        {FREQUENCIAS.map((f) => (
          <button
            key={f}
            type="button"
            role="radio"
            aria-checked={escolhida === f}
            disabled={salvando}
            onClick={() => escolher(f)}
            className={`rounded-xl border px-4 py-3 text-left ${escolhida === f ? "border-primary-500 bg-primary-50" : "border-gray-200 hover:bg-gray-50"}`}
          >
            <span className="block font-semibold text-gray-900">
              {f}
              {vigente === f ? <span className="ml-2 text-xs font-medium text-gray-500">(atual)</span> : null}
            </span>
            <span className="block text-sm text-gray-600">{DESCRICAO_DA_FREQUENCIA[f]}</span>
          </button>
        ))}
      </div>

      {escolhida ? (
        <div className="mt-3 rounded-xl bg-primary-50 p-3 text-sm text-primary-900" role="status">
          <p>{textoDaMudanca(vigente, escolhida)}</p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:justify-end">
            <Button type="button" label="Cancelar" text onClick={cancelar} disabled={salvando} />
            <Button
              type="button"
              label={vigente && vigente === escolhida ? "Confirmar frequência dos relatórios" : "Confirmar mudança na frequência dos relatórios"}
              icon="pi pi-check"
              loading={salvando}
              onClick={confirmar}
            />
          </div>
        </div>
      ) : (
        <div className="mt-3 flex justify-end">
          <Button type="button" label="Cancelar" text size="small" onClick={cancelar} />
        </div>
      )}

      {erro ? (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">
          {erro}
        </p>
      ) : null}
    </section>
  );
}
