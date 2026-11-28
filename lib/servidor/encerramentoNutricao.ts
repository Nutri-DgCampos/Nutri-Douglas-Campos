import { hojeNoBrasil, relatorioAbertoHoje, segundasPrevistas } from "@/lib/cronograma";
import { DECISOES_DE_RENOVACAO, type DecisaoDeRenovacao } from "@/lib/encerramento";
import { obterPool } from "./banco";

// Encerramento da Nutrição (SPEC Renovação e encerramento, 24/11/2026).
//
// Antes do último relatório previsto do ciclo, o paciente escolhe se deseja
// renovar. A intenção fica salva por ciclo (nutricao_encerramentos) e pode
// ser trocada até o envio. O envio do relatório conclui a decisão no banco
// (gatilho nutricao_concluir_encerramento, migração 039): "renovar" cria ou
// associa um único pedido; "não renovar" avisa os nutricionistas. O banco
// recusa o último relatório sem decisão (nutricao_relatorio_permitido).

export class EncerramentoInvalido extends Error {}

export type EtapaFinalDaNutricao = {
  // O último relatório previsto está disponível hoje (janela ou liberação).
  etapaFinal: boolean;
  cicloId: string | null;
  // Data real de encerramento do acompanhamento (AAAA-MM-DD).
  encerramentoEm: string | null;
  decisao: DecisaoDeRenovacao | null;
  // sem_resposta: nada escolhido; aguardando_envio: intenção salva, relatório
  // ainda não enviado; enviado: decisão concluída com o último relatório.
  estado: "sem_resposta" | "aguardando_envio" | "enviado";
  enviadoEm: string | null;
  // Pedido de renovação pendente do mesmo ciclo (feito antes ou no envio).
  pedidoPendente: boolean;
};

type Ciclo = {
  id: string;
  start_date: string;
  end_date: string;
  followup_frequency: string;
  retroactive_registered_at: string | null;
  relatorio_liberado_semana: string | null;
  relatorio_liberado_ate: string | null;
};

export async function etapaFinalDaNutricao(patientId: string, hoje = hojeNoBrasil()): Promise<EtapaFinalDaNutricao> {
  const pool = obterPool();
  const r = await pool.query<Ciclo & { retroactive_registration: boolean; retroactive_completed_weeks: number }>(
    `select dc.id, to_char(dc.start_date, 'YYYY-MM-DD') as start_date, to_char(dc.end_date, 'YYYY-MM-DD') as end_date,
            dc.followup_frequency, to_char(dc.retroactive_registered_at, 'YYYY-MM-DD') as retroactive_registered_at,
            to_char(dc.relatorio_liberado_semana, 'YYYY-MM-DD') as relatorio_liberado_semana,
            to_char(dc.relatorio_liberado_ate, 'YYYY-MM-DD') as relatorio_liberado_ate,
            p.retroactive_registration, p.retroactive_completed_weeks
       from public.diet_cycles dc
       join public.patients p on p.id = dc.patient_id
      where dc.patient_id = $1 and dc.status = 'ativo'
      order by dc.created_at desc limit 1`,
    [patientId]
  );
  const ciclo = r.rows[0];
  if (!ciclo) {
    return { etapaFinal: false, cicloId: null, encerramentoEm: null, decisao: null, estado: "sem_resposta", enviadoEm: null, pedidoPendente: false };
  }

  const semanasConcluidas = ciclo.retroactive_registration ? Number(ciclo.retroactive_completed_weeks ?? 0) : 0;
  const previstos = segundasPrevistas(ciclo, semanasConcluidas);
  const [respondidos, encerramento, pedido] = await Promise.all([
    pool.query<{ semana: string }>(
      "select to_char(scheduled_week_start, 'YYYY-MM-DD') as semana from public.patient_reports where cycle_id = $1 and scheduled_week_start is not null",
      [ciclo.id]
    ),
    pool.query<{ decisao: DecisaoDeRenovacao; enviado_em: string | null }>(
      "select decisao, enviado_em from public.nutricao_encerramentos where cycle_id = $1",
      [ciclo.id]
    ),
    pool.query("select 1 from public.renewal_requests where cycle_id = $1 and status = 'pendente' limit 1", [ciclo.id]),
  ]);
  const aberto = relatorioAbertoHoje(
    previstos,
    hoje,
    new Set(respondidos.rows.map((l) => l.semana)),
    ciclo.retroactive_registered_at,
    ciclo
  );
  const ultimo = previstos.at(-1);
  const e = encerramento.rows[0];
  return {
    etapaFinal: Boolean(aberto && ultimo && aberto.numero === ultimo.numero),
    cicloId: ciclo.id,
    encerramentoEm: ciclo.end_date,
    decisao: e?.decisao ?? null,
    estado: !e ? "sem_resposta" : e.enviado_em ? "enviado" : "aguardando_envio",
    enviadoEm: e?.enviado_em ?? null,
    pedidoPendente: (pedido.rowCount ?? 0) > 0,
  };
}

// Salva (ou troca) a intenção enquanto o último relatório não foi enviado.
// Repetir a mesma escolha não cria nada novo; nenhum pedido sai daqui.
export async function salvarDecisaoDaNutricao(patientId: string, decisao: unknown, hoje = hojeNoBrasil()) {
  if (typeof decisao !== "string" || !DECISOES_DE_RENOVACAO.includes(decisao as DecisaoDeRenovacao)) {
    throw new EncerramentoInvalido("Escolha se deseja renovar o plano.");
  }
  const etapa = await etapaFinalDaNutricao(patientId, hoje);
  if (etapa.estado === "enviado") throw new EncerramentoInvalido("Sua decisão já foi enviada com o último relatório.");
  if (!etapa.etapaFinal || !etapa.cicloId) throw new EncerramentoInvalido("O último relatório não está disponível agora.");

  const r = await obterPool().query(
    `insert into public.nutricao_encerramentos (patient_id, cycle_id, decisao) values ($1, $2, $3)
     on conflict (cycle_id) do update set decisao = excluded.decisao, atualizado_em = now()
      where nutricao_encerramentos.enviado_em is null
     returning id`,
    [patientId, etapa.cicloId, decisao]
  );
  if (!r.rowCount) throw new EncerramentoInvalido("Sua decisão já foi enviada com o último relatório.");
  return etapaFinalDaNutricao(patientId, hoje);
}
