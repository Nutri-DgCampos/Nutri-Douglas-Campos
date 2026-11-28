import { hojeNoBrasil } from "@/lib/cronograma";
import { decidirRelatorioNaoEnviado } from "@/lib/relatorioNaoEnviado";
import { mensagemDePrazoEncerrado, mensagemDeTreinoSemRegistros, prepararContato, type ContatoPreparado } from "@/lib/whatsapp";
import { obterPool } from "./banco";
import { UUID } from "./dietas";
import { podeAcompanharAluno, type ProfissionalDeTreino } from "./treinoAcesso";
import { alunosEmAtencao, type Modalidade } from "./treinoRelatorios";

// Contato preparado para o atalho de WhatsApp (SPEC WhatsApp nas listas de
// relatórios não enviados, 24/11/2026). A situação é conferida de novo no
// servidor a cada preparo: a lista da tela pode estar desatualizada. O
// paciente vem sempre da pendência autorizada (ciclo da clínica ou lista de
// atenção do próprio profissional), nunca só de um ID enviado pelo navegador.
// Nada aqui altera relatório, prazo ou pendência.

const DATA = /^\d{4}-\d{2}-\d{2}$/;
const MODALIDADES: Modalidade[] = ["musculacao", "corrida", "ciclismo"];

// Nutrição: relatório previsto (ciclo + segunda-feira) de paciente da clínica.
// null: ciclo inexistente ou de paciente fora da clínica.
export async function contatoDoRelatorioNutricional(cicloId: string, semana: string, hoje = hojeNoBrasil()): Promise<ContatoPreparado | null> {
  if (!UUID.test(cicloId) || !DATA.test(semana)) return null;
  const pool = obterPool();
  const r = await pool.query<{
    patient_id: string;
    name: string | null;
    phone: string | null;
    start_date: string;
    followup_frequency: string | null;
    retroactive_registered_at: string | null;
    relatorio_liberado_semana: string | null;
    relatorio_liberado_ate: string | null;
    retroactive_registration: boolean | null;
    retroactive_completed_weeks: number | null;
    outro_ciclo_posterior: boolean;
  }>(
    `select dc.patient_id, p.name, p.phone, to_char(dc.start_date, 'YYYY-MM-DD') as start_date, dc.followup_frequency,
            to_char(dc.retroactive_registered_at, 'YYYY-MM-DD') as retroactive_registered_at,
            to_char(dc.relatorio_liberado_semana, 'YYYY-MM-DD') as relatorio_liberado_semana,
            to_char(dc.relatorio_liberado_ate, 'YYYY-MM-DD') as relatorio_liberado_ate,
            p.retroactive_registration, p.retroactive_completed_weeks,
            exists (select 1 from public.diet_cycles o
                     where o.patient_id = dc.patient_id and o.id <> dc.id and o.status = 'ativo' and o.start_date > dc.start_date) as outro_ciclo_posterior
       from public.diet_cycles dc
       join public.patients p on p.id = dc.patient_id
      where dc.id = $1 and p.educador_dono_id is null`,
    [cicloId]
  );
  const ciclo = r.rows[0];
  if (!ciclo) return null;

  const relatorios = await pool.query<{ semana: string | null; numero: number | null }>(
    "select to_char(scheduled_week_start, 'YYYY-MM-DD') as semana, cycle_report_number as numero from public.patient_reports where cycle_id = $1",
    [cicloId]
  );
  const decisao = decidirRelatorioNaoEnviado({
    ciclo,
    semanasConcluidas: ciclo.retroactive_registration ? Number(ciclo.retroactive_completed_weeks ?? 0) : 0,
    semana,
    hoje,
    semanasRespondidas: new Set(relatorios.rows.flatMap((l) => (l.semana ? [l.semana] : []))),
    numerosRespondidos: new Set(relatorios.rows.flatMap((l) => (!l.semana && l.numero != null ? [l.numero] : []))),
    outroCicloPosterior: ciclo.outro_ciclo_posterior,
  });
  const nome = ciclo.name ?? "";
  if (decisao.tipo === "nao_aplicavel") return { estado: "nao_aplicavel", nome, motivo: decisao.motivo };
  const mensagem = mensagemDePrazoEncerrado(nome, decisao.proximo, decisao.semana, decisao.semanaAtual);
  return prepararContato(nome, ciclo.phone, mensagem, `/pacientes/${ciclo.patient_id}/editar`);
}

// Treino: aluno na lista de atenção do profissional com a causa "sem
// registros". Devolutiva pendente não é falta do aluno e não passa por aqui.
// null: aluno sem vínculo ativo com o profissional (ou fora da clínica, para
// o administrador).
export async function contatoDaAtencaoDoTreino(
  profissional: ProfissionalDeTreino,
  patientId: string,
  modalidade: string
): Promise<ContatoPreparado | null> {
  if (!UUID.test(patientId) || !MODALIDADES.includes(modalidade as Modalidade)) return null;
  if (!(await podeAcompanharAluno(profissional, patientId))) return null;
  const paciente = await obterPool().query<{ name: string | null; phone: string | null }>("select name, phone from public.patients where id = $1", [patientId]);
  if (!paciente.rows[0]) return null;
  const nome = paciente.rows[0].name ?? "";

  const item = (await alunosEmAtencao(profissional, patientId)).find((a) => a.modalidade === modalidade);
  if (!item) return { estado: "nao_aplicavel", nome, motivo: "O aluno não está mais na lista de atenção desta modalidade." };
  if (!item.causas.includes("sem_registros")) {
    return { estado: "nao_aplicavel", nome, motivo: "A causa atual não é falta de registros; a mensagem padrão não se aplica." };
  }
  // Semana mais recente das duas seguidas sem registros (semana de domingo).
  const semana = [...item.semanas].sort().at(-1) as string;
  // Só o administrador corrige o cadastro do paciente.
  const fichaUrl = profissional.admin ? `/pacientes/${patientId}/editar` : null;
  return prepararContato(nome, paciente.rows[0].phone, mensagemDeTreinoSemRegistros(nome, semana), fichaUrl);
}
