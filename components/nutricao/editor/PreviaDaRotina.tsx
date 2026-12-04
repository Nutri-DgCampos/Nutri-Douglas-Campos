"use client";

import { Tag } from "primereact/tag";
import type { AcaoDaRotina, LinhaDaRotina, PropostaDaRotina } from "@/lib/nutricao/rotina";

export type DestinoDaPrevia = { id: string; nome: string; horario: string | null; vazia: boolean };

const ACOES: Record<AcaoDaRotina, { rotulo: string; severidade: "success" | "info" | "warning" | "secondary" }> = {
  manter: { rotulo: "Manter alimentos", severidade: "success" },
  referencias: { rotulo: "Trazer referências em cinza", severidade: "info" },
  criar: { rotulo: "Criar refeição", severidade: "warning" },
  horario: { rotulo: "Aplicar horário", severidade: "secondary" },
};

function nomeOuSemNome(nome: string | null | undefined) {
  return nome?.trim() || "Refeição sem nome";
}

function Horario({ linha }: { linha: LinhaDaRotina }) {
  const { horarioAtual, horarioNovo, destinoId } = linha;
  if (!horarioNovo) return <span className="text-gray-500">sem horário</span>;
  if (destinoId && horarioAtual && horarioAtual !== horarioNovo) {
    return (
      <span>
        <span className="text-gray-500 line-through">{horarioAtual}</span> → <strong>{horarioNovo}</strong>
      </span>
    );
  }
  return <strong>{horarioNovo}</strong>;
}

// Prévia compacta da rotina: origem, destino (ajustável), horário e ação.
// As linhas marcadas pedem a escolha do destino antes de aplicar.
export default function PreviaDaRotina({
  proposta,
  destinos,
  carregando,
  onAjustar,
}: {
  proposta: PropostaDaRotina;
  destinos: DestinoDaPrevia[];
  carregando: boolean;
  onAjustar: (origemId: string, destino: string) => void;
}) {
  const usadoPor = new Map(proposta.linhas.filter((l) => l.destinoId).map((l) => [l.destinoId!, l.origemNome]));

  if (proposta.linhas.length === 0) {
    return <p className="text-sm text-gray-600">A dieta escolhida não tem refeições.</p>;
  }

  return (
    <div className={carregando ? "opacity-60" : undefined} aria-busy={carregando}>
      <ul className="space-y-2" aria-label="Prévia da rotina">
        {proposta.linhas.map((linha) => {
          const pendente = linha.ambigua && !linha.escolhida;
          const acao = ACOES[linha.acao];
          const sugestao = linha.destinoId ? nomeOuSemNome(linha.destinoNome) : "criar nova refeição";
          return (
            <li
              key={linha.origemId}
              data-origem={linha.origemNome}
              className={`rounded-lg border p-2 text-sm ${pendente ? "border-amber-400 bg-amber-50" : "border-gray-200"}`}
            >
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="font-semibold text-gray-900">
                  {nomeOuSemNome(linha.origemNome)}
                  {linha.origemHorario ? <span className="font-normal text-gray-600"> · {linha.origemHorario}</span> : null}
                </span>
                {pendente ? (
                  <Tag value="Escolha o destino" severity="warning" className="selo-status" />
                ) : (
                  <Tag value={acao.rotulo} severity={acao.severidade} className="selo-status" />
                )}
              </div>
              <div className="mt-1 grid gap-2 sm:grid-cols-[1fr_auto] sm:items-center">
                <label className="flex min-w-0 flex-col gap-1 text-gray-700 sm:flex-row sm:items-center">
                  <span className="shrink-0">Na dieta aberta:</span>
                  <select
                    className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-2 py-1.5"
                    aria-label={`Destino de ${nomeOuSemNome(linha.origemNome)}`}
                    value={pendente ? "" : (linha.destinoId ?? "nova")}
                    disabled={carregando}
                    onChange={(e) => e.target.value && onAjustar(linha.origemId, e.target.value)}
                  >
                    {pendente ? <option value="">Escolha… (sugestão: {sugestao})</option> : null}
                    {destinos.map((d) => {
                      const outro = usadoPor.get(d.id);
                      const ocupado = outro !== undefined && d.id !== linha.destinoId;
                      return (
                        <option key={d.id} value={d.id}>
                          {nomeOuSemNome(d.nome)}
                          {d.horario ? ` (${d.horario})` : ""}
                          {d.vazia ? " · vazia" : ""}
                          {ocupado ? ` · hoje com ${nomeOuSemNome(outro)}` : ""}
                        </option>
                      );
                    })}
                    <option value="nova">Criar nova refeição neste ponto</option>
                  </select>
                </label>
                <span className="text-gray-700">
                  Horário: <Horario linha={linha} />
                </span>
              </div>
              {linha.motivo && pendente ? <p className="mt-1 text-xs text-amber-800">{linha.motivo}</p> : null}
            </li>
          );
        })}
      </ul>
      {proposta.mantidas.length ? (
        <p className="mt-2 text-xs text-gray-600">
          Só na dieta aberta, ficam como estão: {proposta.mantidas.map((m) => nomeOuSemNome(m.nome)).join(", ")}.
        </p>
      ) : null}
      {proposta.avisos.map((aviso) => (
        <p key={aviso} className="mt-1 text-xs text-amber-800">
          {aviso}
        </p>
      ))}
    </div>
  );
}
