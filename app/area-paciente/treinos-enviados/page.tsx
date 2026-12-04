"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Skeleton } from "primereact/skeleton";
import { Tag } from "primereact/tag";
import CabecalhoPagina from "@/components/CabecalhoPagina";
import EnvioTreino from "@/components/EnvioTreino";
import AnaliseDoTreinoEnviado, { dataHora, lendoEnvio, nomeDoEnvio, situacaoDoEnvio, type EnvioDeTreino } from "@/components/treino/AnaliseDoTreinoEnviado";
import { api } from "@/lib/api";
import { avisar } from "@/lib/avisos";

// Treinos enviados pelo próprio aluno/paciente (SPEC 04/12/2026): histórico
// por data, com o original e a análise de cada envio. A análise de um envio
// antigo abre aquele envio, nunca o mais recente nem a prescrição vigente.
export default function TreinosEnviadosPage() {
  return (
    <Suspense fallback={null}>
      <TreinosEnviados />
    </Suspense>
  );
}

function TreinosEnviados() {
  const router = useRouter();
  const escolhido = useSearchParams().get("id");
  const [pacienteId, setPacienteId] = useState<string | null>(null);
  const [somenteTreino, setSomenteTreino] = useState(false);
  const [envios, setEnvios] = useState<EnvioDeTreino[] | null>(null);

  const buscar = useCallback(
    () =>
      fetch("/api/treinos", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((dados) => ((dados?.envios ?? []) as EnvioDeTreino[]))
        .catch(() => [] as EnvioDeTreino[]),
    []
  );
  const carregar = useCallback(async () => setEnvios(await buscar()), [buscar]);

  useEffect(() => {
    api.auth.getUser().then(async ({ data: { user } }) => {
      setSomenteTreino(Boolean(user?.somenteTreino));
      const { data } = await api.from("patients").select("id").eq("auth_user_id", user?.id ?? "").maybeSingle();
      setPacienteId(data?.id ?? null);
    });
    buscar().then(setEnvios);
  }, [buscar]);

  const algumLendo = (envios ?? []).some(lendoEnvio);
  useEffect(() => {
    if (!algumLendo) return;
    const intervalo = setInterval(carregar, 4000);
    return () => clearInterval(intervalo);
  }, [algumLendo, carregar]);

  const atual = envios?.find((e) => e.id === escolhido) ?? envios?.[0] ?? null;

  async function tentarDeNovo(id: string) {
    const resposta = await fetch(`/api/treinos/${id}/analisar`, { method: "POST" });
    if (!resposta.ok && resposta.status !== 409) avisar("Não foi possível ler o treino novamente.", "error");
    await carregar();
  }

  return (
    <main className="px-4 pb-6 pt-[calc(1.25rem+env(safe-area-inset-top))] sm:px-6">
      <div className="mx-auto max-w-2xl">
        <CabecalhoPagina
          titulo="Treinos enviados"
          descricao="Os treinos que você anexou ou colou, com a leitura de cada um. Seu treino do dia a dia (prescrição e registros) fica em Meu treino."
        />

        <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          <Link href="/area-paciente/treino" className="text-primary-700 underline">
            Meu treino
          </Link>
          <Link href="/area-paciente/fotos" className="text-primary-700 underline">
            Fotos de evolução
          </Link>
        </p>

        {pacienteId ? <EnvioTreino pacienteId={pacienteId} contexto={somenteTreino ? "treino" : "nutricao"} onEnviado={carregar} compacto /> : null}

        <section className="mt-6" aria-label="Histórico de envios">
          <h2 className="font-bold text-gray-900">Histórico</h2>
          {envios === null ? (
            <Skeleton height="6rem" borderRadius="16px" className="mt-3" />
          ) : envios.length === 0 ? (
            <p className="mt-2 text-sm text-gray-500">Nenhum treino enviado ainda.</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {envios.map((envio) => {
                const situacao = situacaoDoEnvio(envio);
                const selecionado = envio.id === atual?.id;
                return (
                  <li key={envio.id}>
                    <button
                      type="button"
                      aria-current={selecionado ? "true" : undefined}
                      onClick={() => router.replace(`/area-paciente/treinos-enviados?id=${envio.id}`, { scroll: false })}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left ${selecionado ? "border-primary-400 bg-primary-50" : "border-gray-200 bg-white"}`}
                    >
                      <i className={`pi ${envio.storage_path ? "pi-file" : "pi-align-left"} text-gray-500`} aria-hidden />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-gray-900">{nomeDoEnvio(envio)}</span>
                        <span className="block text-sm text-gray-500">{dataHora(envio.created_at)}</span>
                      </span>
                      <Tag value={situacao.rotulo} severity={situacao.severidade} className="selo-status shrink-0" />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {atual ? (
          <section className="cartao mt-6 p-4" aria-label="Análise do envio">
            <AnaliseDoTreinoEnviado key={atual.id} envio={atual} onTentarDeNovo={() => tentarDeNovo(atual.id)} />
          </section>
        ) : null}
      </div>
    </main>
  );
}
