"use client";

import { useMemo, useState } from "react";
import { Button } from "primereact/button";
import { Tag } from "primereact/tag";
import { api } from "@/lib/api";
import { avisar } from "@/lib/avisos";
import { DIAS, analiseDoVolume, formatarNumero, kcalDaAnalise, volumeDoExercicio, type PlanoDeTreino } from "@/lib/treino";
import { abrirDocumento } from "@/lib/visualizador";

// Treino enviado pelo aluno/paciente (arquivo ou texto) e a análise daquele
// envio (SPEC 04/12/2026). Usado na área do aluno e na ficha do profissional.
export type EnvioDeTreino = {
  id: string;
  status: "pendente" | "processando" | "concluido" | "falhou";
  file_name: string | null;
  storage_path: string | null;
  texto_enviado: string | null;
  contexto_envio: "nutricao" | "treino" | null;
  created_at: string;
  analisado_em: string | null;
  plano: PlanoDeTreino | null;
  comentario_ia: string | null;
  lacunas: string[] | null;
  dias_estimados: boolean | null;
  peso_usado: number | null;
  peso_origem: string | null;
  peso_data: string | null;
  erro: string | null;
  interrompida: boolean;
};

const ROTULO_DO_STATUS: Record<EnvioDeTreino["status"], { rotulo: string; severidade: "info" | "warning" | "success" | "danger" }> = {
  pendente: { rotulo: "Aguardando leitura", severidade: "info" },
  processando: { rotulo: "Lendo", severidade: "info" },
  concluido: { rotulo: "Análise pronta", severidade: "success" },
  falhou: { rotulo: "Falhou", severidade: "danger" },
};

export function situacaoDoEnvio(envio: Pick<EnvioDeTreino, "status" | "interrompida">) {
  if (envio.interrompida) return { rotulo: "Leitura interrompida", severidade: "warning" as const };
  return ROTULO_DO_STATUS[envio.status];
}

export function lendoEnvio(envio: Pick<EnvioDeTreino, "status" | "interrompida">) {
  return (envio.status === "pendente" || envio.status === "processando") && !envio.interrompida;
}

export function nomeDoEnvio(envio: Pick<EnvioDeTreino, "file_name" | "storage_path">) {
  return envio.storage_path ? envio.file_name?.trim() || "Arquivo enviado" : "Texto colado";
}

export function dataHora(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

function dataCurta(iso: string) {
  return iso.slice(0, 10).split("-").reverse().join("/");
}

const NAO_INFORMADO = <span className="text-gray-400">não informado</span>;

export default function AnaliseDoTreinoEnviado({
  envio,
  onTentarDeNovo,
  permitirReler = false,
}: {
  envio: EnvioDeTreino;
  // Nova leitura sem novo upload (falha ou leitura interrompida).
  onTentarDeNovo?: () => Promise<void>;
  // Profissional: "Ler novamente" também com a análise pronta.
  permitirReler?: boolean;
}) {
  const [tentando, setTentando] = useState(false);
  const situacao = situacaoDoEnvio(envio);
  const lendo = lendoEnvio(envio);
  const plano = envio.status === "concluido" ? envio.plano : null;
  const volume = useMemo(() => (plano ? analiseDoVolume(plano) : null), [plano]);
  const kcal = useMemo(() => (plano ? kcalDaAnalise(plano) : null), [plano]);

  async function abrirOriginal() {
    if (!envio.storage_path) return;
    const { data, error } = await api.storage.from("treinos").createSignedUrl(envio.storage_path, 300);
    if (error || !data) {
      avisar("Não foi possível abrir o arquivo.", "error");
      return;
    }
    abrirDocumento(data.signedUrl);
  }

  async function tentar() {
    if (!onTentarDeNovo || tentando) return;
    setTentando(true);
    try {
      await onTentarDeNovo();
    } finally {
      setTentando(false);
    }
  }

  return (
    <article className="space-y-4" aria-label={`Envio de ${dataHora(envio.created_at)}`}>
      <header className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-gray-900">{nomeDoEnvio(envio)}</p>
          <p className="text-sm text-gray-500">
            Enviado em {dataHora(envio.created_at)}
            {envio.contexto_envio === "treino" ? " · pela área do Treino" : envio.contexto_envio === "nutricao" ? " · pela área da Nutrição" : ""}
          </p>
        </div>
        <Tag value={situacao.rotulo} severity={situacao.severidade} className="selo-status" />
      </header>

      <div className="flex flex-wrap gap-2">
        {envio.storage_path ? <Button type="button" icon="pi pi-file" label="Abrir arquivo original" size="small" outlined onClick={abrirOriginal} /> : null}
        {(envio.status === "falhou" || envio.interrompida) && onTentarDeNovo ? (
          <Button type="button" icon="pi pi-refresh" label="Tentar novamente" size="small" loading={tentando} onClick={tentar} />
        ) : permitirReler && envio.status === "concluido" && onTentarDeNovo ? (
          <Button type="button" icon="pi pi-refresh" label="Ler novamente" size="small" outlined loading={tentando} onClick={tentar} />
        ) : null}
      </div>

      {envio.texto_enviado ? (
        <details className="rounded-xl border border-gray-200 p-3">
          <summary className="cursor-pointer text-sm font-semibold text-gray-900">Texto enviado</summary>
          <pre className="mt-2 max-h-80 overflow-auto whitespace-pre-wrap font-sans text-sm text-gray-700">{envio.texto_enviado}</pre>
        </details>
      ) : null}

      {lendo ? (
        <p className="flex items-center gap-2 rounded-xl bg-gray-50 p-3 text-sm text-gray-600" role="status">
          <i className="pi pi-spin pi-spinner" aria-hidden />
          Lendo o treino, isso leva alguns segundos. Pode sair desta tela: a leitura continua.
        </p>
      ) : envio.interrompida ? (
        <p className="rounded-xl bg-amber-50 p-3 text-sm text-amber-900" role="status">
          A leitura foi interrompida. O envio está guardado: tente novamente.
        </p>
      ) : envio.status === "falhou" ? (
        <p className="rounded-xl bg-red-50 p-3 text-sm text-red-800" role="status">
          Não conseguimos ler este treino. O arquivo ou texto continua guardado e você pode tentar de novo sem enviar outra vez.
        </p>
      ) : null}

      {plano && volume && kcal ? (
        <>
          {envio.comentario_ia ? (
            <section className="cartao p-4">
              <h3 className="font-bold text-gray-900">Leitura da IA</h3>
              <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{envio.comentario_ia}</p>
              {envio.dias_estimados ? (
                <p className="mt-2 text-xs text-gray-600">
                  Os dias da semana foram distribuídos por convenção (o treino enviado não indicava os dias). Confira o original.
                </p>
              ) : null}
              {envio.lacunas?.length ? (
                <div className="mt-2">
                  <p className="text-xs font-semibold text-gray-700">Não identificado na leitura:</p>
                  <ul className="ml-4 list-disc text-xs text-gray-600">
                    {envio.lacunas.map((l) => (
                      <li key={l}>{l}</li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}

          <section className="cartao p-4" aria-label="Gasto calórico estimado">
            <h3 className="font-bold text-gray-900">Gasto calórico estimado</h3>
            <p className="mt-1 text-2xl font-bold text-gray-900">
              {kcal.semanal !== null ? `${formatarNumero(kcal.semanal)} kcal na semana` : "Estimativa não disponível"}
            </p>
            {kcal.parcial ? (
              <p className="text-xs text-amber-800">Parcial: há sessões sem estimativa, que não entram no total.</p>
            ) : null}
            <ul className="mt-2 space-y-0.5 text-sm text-gray-700">
              {kcal.porDia.map((d) => (
                <li key={d.dia}>
                  {DIAS.find((x) => x.chave === d.dia)?.rotulo} · {d.titulo}: {d.kcal !== null ? `~${formatarNumero(d.kcal)} kcal` : NAO_INFORMADO}
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-gray-500">
              Estimativa da leitura do treino: não é gasto medido nem as calorias informadas nos registros de execução.{" "}
              {envio.peso_usado
                ? `Peso usado: ${formatarNumero(envio.peso_usado)} kg (${envio.peso_origem ?? "registro"}${envio.peso_data ? `, ${dataCurta(envio.peso_data)}` : ""}).`
                : "Sem peso registrado: a estimativa não considerou o peso."}
            </p>
          </section>

          <section className="cartao overflow-x-auto p-4" aria-label="Volume">
            <h3 className="font-bold text-gray-900">Volume na semana</h3>
            <table className="mt-2 w-full text-sm">
              <thead>
                <tr className="text-left text-gray-500">
                  <th className="py-1 pr-2 font-medium">Grupo</th>
                  <th className="py-1 pr-2 text-right font-medium">Séries</th>
                  <th className="py-1 pr-2 text-right font-medium">Repetições</th>
                  <th className="py-1 text-right font-medium">Volume de carga</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {volume.grupos.map((g) => (
                  <tr key={g.grupo}>
                    <td className="py-1 pr-2 text-gray-900">{g.grupo}</td>
                    <td className="py-1 pr-2 text-right">
                      {formatarNumero(g.series)}
                      {g.semSeries ? "*" : ""}
                    </td>
                    <td className="py-1 pr-2 text-right">
                      {formatarNumero(g.repeticoes)}
                      {g.semRepeticoes || g.semSeries ? "*" : ""}
                      {g.aproximado ? "≈" : ""}
                    </td>
                    <td className="py-1 text-right">
                      {g.semCarga === g.exercicios ? NAO_INFORMADO : `${formatarNumero(g.cargaKg)} kg${g.semCarga || g.semSeries || g.semRepeticoes ? "*" : ""}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="mt-2 space-y-0.5 text-xs text-gray-500">
              <p>Repetições = séries × repetições. Volume de carga = séries × repetições × carga (ex.: 3 × 10 × 20 kg = 600 kg). Não é o peso corporal nem gasto energético.</p>
              {volume.parcial || volume.cargaParcial ? <p className="text-amber-800">* Parcial: algum exercício do grupo não informou séries, repetições ou carga.</p> : null}
              {volume.aproximado ? <p>≈ Repetições em faixa no original: o total usa a média da faixa (aproximação).</p> : null}
              {volume.foraDosGrupos ? <p>Cardio e outros exercícios não entram no volume por grupo muscular.</p> : null}
            </div>
          </section>

          <section className="cartao p-4" aria-label="Exercícios organizados">
            <h3 className="font-bold text-gray-900">Exercícios por sessão</h3>
            <div className="mt-2 space-y-3">
              {plano.dias.map((dia) => (
                <div key={dia.dia}>
                  <p className="text-sm font-semibold text-gray-900">
                    {DIAS.find((d) => d.chave === dia.dia)?.nome} · {dia.titulo}
                  </p>
                  <ul className="mt-1 space-y-1 text-sm text-gray-700">
                    {dia.exercicios.map((e, i) => {
                      const v = volumeDoExercicio(e);
                      return (
                        <li key={i} className="rounded-lg bg-gray-50 px-2 py-1">
                          <span className="font-medium text-gray-900">{e.nome}</span>{" "}
                          <span className="text-gray-500">({e.grupo})</span>
                          <br />
                          {e.series ?? "?"} × {e.repeticoes ?? "?"}
                          {e.repeticoes_faixa ? ` (faixa ${e.repeticoes_faixa})` : ""} · carga {e.carga_kg !== null ? `${formatarNumero(e.carga_kg)} kg` : NAO_INFORMADO}
                          {e.descanso_segundos !== null ? ` · descanso ${e.descanso_segundos} s` : ""}
                          {v.cargaKg !== null ? <span className="text-gray-500"> · volume {formatarNumero(v.cargaKg)} kg</span> : null}
                          {e.observacao ? <span className="block text-xs text-gray-500">{e.observacao}</span> : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </>
      ) : null}
    </article>
  );
}
