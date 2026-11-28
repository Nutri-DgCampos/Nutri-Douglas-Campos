import { segundaDaSemana, segundasPrevistas } from "../cronograma.ts";
import {
  chaveDaLiberacao,
  chaveDoLembrete,
  DESTINO_DO_LEMBRETE,
  horarioDoLembrete,
  LEMBRETES_DO_RELATORIO,
  momentoNoBrasil,
  oportunidadeAberta,
  SUBSTITUIDA_PELA_LIBERACAO,
  TIPO_DO_LEMBRETE,
} from "../lembretesRelatorio.ts";
import { obterPool } from "./banco.ts";

// Agendamento dos lembretes do relatório nutricional (SPEC Quatro lembretes,
// 24/11/2026). Chamado pelo cron a cada 5 minutos: durante a janela de uma
// das quatro oportunidades (segunda 09h e 18h, terça 09h e 18h, Brasília),
// enfileira o lembrete de cada ciclo ativo com relatório previsto nesta
// semana e ainda não respondido. A chave única (ciclo, semana, oportunidade)
// impede duplicar em execuções repetidas ou simultâneas, e um lembrete já
// enviado ou cancelado nunca volta a "pendente". Fora das janelas, nada é
// criado: uma oportunidade perdida não é recuperada depois.

type Ciclo = {
  id: string;
  patient_id: string;
  start_date: string;
  end_date: string | null;
  followup_frequency: string;
  retroactive_registered_at: string | null;
  retroactive_registration: boolean;
  retroactive_completed_weeks: number;
};

export async function agendarLembretesPendentes(agora: Date = new Date()) {
  const oportunidade = oportunidadeAberta(agora);
  if (!oportunidade) return { agendados: 0, motivo: "Fora do horário de agendamento." };

  const { hoje, segunda } = momentoNoBrasil(agora);
  const pool = obterPool();
  const ciclos = await pool.query<Ciclo>(
    `select dc.id, dc.patient_id, to_char(dc.start_date, 'YYYY-MM-DD') as start_date, to_char(dc.end_date, 'YYYY-MM-DD') as end_date,
            dc.followup_frequency, to_char(dc.retroactive_registered_at, 'YYYY-MM-DD') as retroactive_registered_at,
            p.retroactive_registration, p.retroactive_completed_weeks
       from public.diet_cycles dc
       join public.patients p on p.id = dc.patient_id
      where dc.status = 'ativo' and dc.start_date <= $1::date and (dc.end_date is null or dc.end_date >= $1::date)`,
    [hoje]
  );

  const c = LEMBRETES_DO_RELATORIO[oportunidade];
  let agendados = 0;
  for (const ciclo of ciclos.rows) {
    const retroativo = ciclo.retroactive_registration;
    const previsto = segundasPrevistas(
      {
        start_date: ciclo.start_date,
        followup_frequency: ciclo.followup_frequency,
        retroactive_registered_at: retroativo ? ciclo.retroactive_registered_at : null,
      },
      retroativo ? Number(ciclo.retroactive_completed_weeks ?? 0) : 0
    ).find((p) => p.segunda === segunda);
    // Semana sem relatório previsto (quinzenal, mensal ou fora do ciclo).
    if (!previsto) continue;
    // Semanas anteriores ao cadastro de quem entrou com o acompanhamento em andamento.
    if (ciclo.retroactive_registered_at && previsto.segunda < segundaDaSemana(ciclo.retroactive_registered_at)) continue;

    // Já respondido: não cria a oportunidade (1ª proteção).
    const respondido = await pool.query(
      "select 1 from public.patient_reports where cycle_id = $1 and scheduled_week_start = $2 limit 1",
      [ciclo.id, previsto.segunda]
    );
    if (respondido.rowCount) continue;

    // O aviso da correção do plano substitui só a oportunidade de segunda 09h.
    if (oportunidade === SUBSTITUIDA_PELA_LIBERACAO) {
      const liberado = await pool.query("select 1 from public.notification_queue where dedup_key = $1 limit 1", [
        chaveDaLiberacao(ciclo.id, previsto.segunda),
      ]);
      if (liberado.rowCount) continue;
    }

    const r = await pool.query(
      `insert into public.notification_queue
         (patient_id, notification_type, title, body, target_url, scheduled_at, reference_id, dedup_key, status)
       values ($1, $2, $3, $4, $5, $6, $7, $8, 'pendente')
       on conflict (dedup_key) do nothing`,
      [
        ciclo.patient_id,
        TIPO_DO_LEMBRETE,
        c.titulo,
        c.corpo,
        DESTINO_DO_LEMBRETE,
        horarioDoLembrete(previsto.segunda, oportunidade),
        ciclo.id,
        chaveDoLembrete(ciclo.id, previsto.segunda, oportunidade),
      ]
    );
    agendados += r.rowCount ?? 0;
  }
  return { agendados, tipo: oportunidade };
}
