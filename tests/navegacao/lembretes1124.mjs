// SPEC Quatro lembretes push do relatório nutricional (24/11/2026).
//
// Agendador e processador reais, contra o banco local, com relógio controlado
// e envio de push simulado: conta as tentativas de envio de verdade (não só as
// linhas da fila). Nenhum push real é enviado. Usa o ciclo do paciente de
// teste da clínica (restaurado no fim) e dois aparelhos fictícios.
//
// Rodar sem o servidor, com DATABASE_URL do banco local:
//   node --experimental-transform-types tests/navegacao/lembretes1124.mjs
import { execSync } from "node:child_process";
import { agendarLembretesPendentes } from "../../lib/servidor/lembretesRelatorio.ts";
import { processarFila } from "../../lib/servidor/filaDeNotificacoes.ts";
import { obterPool } from "../../lib/servidor/banco.ts";

let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 600)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();

const P = "b95d6aa9-ea74-4584-9d7d-f22031b042a0";
const CICLO = sql(`select id from diet_cycles where patient_id = '${P}' and status = 'ativo';`);
const original = sql(`select start_date || '|' || end_date || '|' || followup_frequency || '|' || status from diet_cycles where id = '${CICLO}';`).split("|");
const SEG = "2026-11-23"; // semana do teste (segunda); terça = 24/11
const ANTERIOR = "2026-11-16";

function limpar() {
  sql(`delete from notification_queue where reference_id = '${CICLO}' and (dedup_key like 'relatorio:%' or dedup_key like 'relatorio_liberado:%');
       delete from patient_reports where cycle_id = '${CICLO}' and general_notes = 'Teste lembretes 1124';
       delete from push_subscriptions where patient_id = '${P}' and endpoint like 'https://push.teste.local/%';`);
}
function restaurar() {
  limpar();
  sql(`update diet_cycles set start_date = '${original[0]}', end_date = '${original[1]}', followup_frequency = '${original[2]}', status = '${original[3]}',
         relatorio_liberado_semana = null, relatorio_liberado_ate = null where id = '${CICLO}';`);
}
let restaurado = false;
process.on("exit", () => {
  if (!restaurado) restaurar();
});

function cenario({ frequencia = "Semanal", inicio = ANTERIOR, status = "ativo" } = {}) {
  limpar();
  sql(`update diet_cycles set start_date = '${inicio}', end_date = '2026-12-20', followup_frequency = '${frequencia}', status = '${status}',
         relatorio_liberado_semana = null, relatorio_liberado_ate = null where id = '${CICLO}';
       insert into push_subscriptions (patient_id, endpoint, p256dh, auth_key)
       values ('${P}', 'https://push.teste.local/a', 'chave-a', 'auth-a'), ('${P}', 'https://push.teste.local/b', 'chave-b', 'auth-b');`);
  chamadas.length = 0;
  aoEnviar = null;
}

// Push simulado: registra cada tentativa de envio a um aparelho.
const chamadas = [];
let aoEnviar = null;
const enviar = async (dispositivo, mensagem) => {
  chamadas.push({ aparelho: dispositivo.endpoint, ...JSON.parse(mensagem) });
  if (aoEnviar) await aoEnviar(chamadas.length);
};
const em = (dataHora) => new Date(`${dataHora}:00-03:00`);
const agendar = (instante) => agendarLembretesPendentes(em(instante));
const processar = (instante) => processarFila(50, { agora: () => em(instante), enviar });
async function rodar(instante) {
  await agendar(instante);
  await processar(instante);
}
const responder = (semana = SEG) =>
  sql(`insert into patient_reports (patient_id, cycle_id, cycle_report_number, scheduled_week_start, general_notes)
       values ('${P}', '${CICLO}', 1, '${semana}', 'Teste lembretes 1124');`);
const linhas = () => sql(`select dedup_key || '=' || status from notification_queue where reference_id = '${CICLO}' and dedup_key like 'relatorio:%' order by scheduled_at;`);
const enviosPorTitulo = () => chamadas.map((c) => c.title);
// Cada lembrete vai aos dois aparelhos.
const lembretesEnviados = () => chamadas.length / 2;

// 1. Sem resposta: as quatro oportunidades, cada uma na sua janela.
cenario();
for (const instante of ["2026-11-23T08:59", "2026-11-23T10:00", "2026-11-23T17:59", "2026-11-23T19:00", "2026-11-24T08:59", "2026-11-24T10:00", "2026-11-24T17:59", "2026-11-24T19:00", "2026-11-25T09:30"]) {
  await rodar(instante);
}
conferir("fora das janelas (antes de 09h/18h, a partir de 10h/19h, quarta): nada criado", linhas() === "" && chamadas.length === 0, linhas());
for (const instante of ["2026-11-23T09:00", "2026-11-23T18:00", "2026-11-24T09:00", "2026-11-24T18:00"]) await rodar(instante);
const quatro = sql(`select string_agg(split_part(dedup_key, ':', 4) || '@' || to_char(scheduled_at at time zone 'America/Sao_Paulo', 'DD HH24:MI') || '=' || status, ' ')
                      from (select * from notification_queue where reference_id = '${CICLO}' and dedup_key like 'relatorio:%' order by scheduled_at) q;`);
conferir(
  "sem resposta: quatro lembretes nos horários de Brasília, enviados aos dois aparelhos",
  quatro === "segunda@23 09:00=enviada segunda_18@23 18:00=enviada terca_09@24 09:00=enviada terca@24 18:00=enviada" && lembretesEnviados() === 4,
  { quatro, chamadas: chamadas.length }
);
conferir(
  "textos e destino preservados (segunda nos dois horários, terça nos dois)",
  JSON.stringify(enviosPorTitulo()) ===
    JSON.stringify(["Seu relatório está disponível!", "Seu relatório está disponível!", "Seu relatório está disponível!", "Seu relatório está disponível!", "Lembrete do seu relatório", "Lembrete do seu relatório", "Lembrete do seu relatório", "Lembrete do seu relatório"]) &&
    chamadas.every((c) => c.url === "/area-paciente/acompanhamento"),
  chamadas
);
// Repetições e execuções simultâneas não duplicam nem reiniciam.
await Promise.all([rodar("2026-11-24T18:10"), rodar("2026-11-24T18:10"), agendar("2026-11-24T18:20")]);
conferir("execuções repetidas/simultâneas: nada duplicado nem reenviado", sql(`select count(*) from notification_queue where reference_id = '${CICLO}' and dedup_key like 'relatorio:%';`) === "4" && lembretesEnviados() === 4, linhas());

// 2. Respondido antes de segunda 09h: nenhum dos quatro.
cenario();
responder();
for (const instante of ["2026-11-23T09:05", "2026-11-23T18:05", "2026-11-24T09:05", "2026-11-24T18:05"]) await rodar(instante);
conferir("respondido antes de segunda 09h: nenhum lembrete criado ou enviado", linhas() === "" && chamadas.length === 0, linhas());

// 3, 4, 5. Resposta depois de cada lembrete: os seguintes são suprimidos.
for (const [respondeDepoisDe, esperados] of [[1, 1], [2, 2], [3, 3]]) {
  cenario();
  const instantes = ["2026-11-23T09:05", "2026-11-23T18:05", "2026-11-24T09:05", "2026-11-24T18:05"];
  for (const [i, instante] of instantes.entries()) {
    await rodar(instante);
    if (i + 1 === respondeDepoisDe) responder();
  }
  conferir(`resposta depois do ${respondeDepoisDe}º lembrete: só ${esperados} enviado(s)`, lembretesEnviados() === esperados, { enviados: lembretesEnviados(), linhas: linhas() });
}

// Resposta entre o agendamento e o consumo: o banco cancela as pendentes.
cenario();
await agendar("2026-11-23T18:05");
responder();
await processar("2026-11-23T18:06");
conferir(
  "resposta gravada entre agendamento e envio: lembrete cancelado no banco, sem push",
  linhas() === `relatorio:${CICLO}:${SEG}:segunda_18=cancelada` && chamadas.length === 0 &&
    sql(`select last_error from notification_queue where dedup_key = 'relatorio:${CICLO}:${SEG}:segunda_18';`) === "Relatório da semana enviado.",
  linhas()
);

// O processador também confere: lembrete que voltou à fila depois da resposta.
cenario();
await agendar("2026-11-24T18:05");
responder();
sql(`update notification_queue set status = 'pendente', last_error = null where dedup_key = 'relatorio:${CICLO}:${SEG}:terca';`);
await processar("2026-11-24T18:06");
conferir("lembrete na fila com o relatório já gravado: o processador cancela sem enviar", linhas() === `relatorio:${CICLO}:${SEG}:terca=cancelada` && chamadas.length === 0, linhas());

// Resposta durante o envio aos aparelhos: não inicia o envio ao aparelho seguinte.
cenario();
aoEnviar = (n) => {
  if (n === 1) responder();
};
await rodar("2026-11-23T09:05");
conferir("resposta gravada durante o envio: o segundo aparelho não recebe", chamadas.length === 1, chamadas);

// Falha ao verificar a resposta: não envia; volta à fila e confere de novo.
cenario();
await agendar("2026-11-23T09:05");
sql("alter table patient_reports rename to patient_reports_indisponivel;");
try {
  await processar("2026-11-23T09:06");
} finally {
  sql("alter table patient_reports_indisponivel rename to patient_reports;");
}
const depoisDaFalha = linhas();
await processar("2026-11-23T09:07");
conferir(
  "falha na verificação: sem push, lembrete volta à fila e sai na nova tentativa (dentro da janela)",
  depoisDaFalha === `relatorio:${CICLO}:${SEG}:segunda=enviada` ? false : depoisDaFalha === `relatorio:${CICLO}:${SEG}:segunda=pendente` && lembretesEnviados() === 1,
  { depoisDaFalha, chamadas: chamadas.length }
);

// 6. Rascunho ou tela aberta não cancelam: só o relatório gravado conta.
cenario();
await rodar("2026-11-23T09:05");
await rodar("2026-11-23T18:05");
conferir("sem relatório gravado, os lembretes seguem", lembretesEnviados() === 2, linhas());

// 7. Relatório de outra semana não impede; a semana seguinte volta a ser elegível.
cenario();
responder(ANTERIOR);
await rodar("2026-11-23T09:05");
await rodar("2026-11-30T09:05");
// (o lembrete de 30/11 fica na fila: a reserva compara com o relógio real do banco)
conferir(
  "relatório de outra semana não impede; a próxima semana prevista recebe o seu",
  lembretesEnviados() === 1 && sql(`select count(*) from notification_queue where reference_id = '${CICLO}' and dedup_key like 'relatorio:%:2026-11-30:segunda';`) === "1",
  linhas()
);

// 8. Semana sem relatório (quinzenal), ciclo inativo: nada.
cenario({ frequencia: "Quinzenal", inicio: "2026-11-16" }); // quinzenal: 30/11 e 14/12
await rodar("2026-11-23T09:05");
conferir("quinzenal em semana sem relatório: nada", linhas() === "" && chamadas.length === 0, linhas());
cenario({ status: "encerrado" });
await rodar("2026-11-23T09:05");
conferir("ciclo inativo: nada", linhas() === "" && chamadas.length === 0, linhas());

// 9. Chaves antigas já enviadas não são recriadas nem reenviadas.
cenario();
sql(`insert into notification_queue (patient_id, notification_type, title, body, target_url, scheduled_at, reference_id, dedup_key, status, sent_at)
     values ('${P}', 'lembrete_relatorio', 'Seu relatório está disponível!', 'x', '/area-paciente/acompanhamento', '${SEG}T12:00:00Z', '${CICLO}', 'relatorio:${CICLO}:${SEG}:segunda', 'enviada', now()),
            ('${P}', 'lembrete_relatorio', 'Lembrete do seu relatório', 'x', '/area-paciente/acompanhamento', '2026-11-24T21:00:00Z', '${CICLO}', 'relatorio:${CICLO}:${SEG}:terca', 'enviada', now());`);
for (const instante of ["2026-11-23T09:05", "2026-11-23T18:05", "2026-11-24T09:05", "2026-11-24T18:05"]) await rodar(instante);
conferir("chaves antigas já enviadas: só as duas oportunidades novas saem", lembretesEnviados() === 2 && sql(`select count(*) from notification_queue where reference_id = '${CICLO}' and dedup_key like 'relatorio:%';`) === "4", linhas());

// 10. Correção do plano substitui só segunda 09h.
cenario();
sql(`insert into notification_queue (patient_id, notification_type, title, body, target_url, scheduled_at, reference_id, dedup_key, status, sent_at)
     values ('${P}', 'relatorio', 'Relatório liberado', 'x', '/area-paciente/acompanhamento', now(), '${CICLO}', 'relatorio_liberado:${CICLO}:${SEG}', 'enviada', now());`);
for (const instante of ["2026-11-23T09:05", "2026-11-23T18:05", "2026-11-24T09:05", "2026-11-24T18:05"]) await rodar(instante);
conferir("correção do plano: segunda 09h substituída; os outros três saem", lembretesEnviados() === 3 && !linhas().includes(":segunda="), linhas());

// 11. Expirados e semanas anteriores: cancelados, sem envio acumulado.
cenario();
await agendar("2026-11-23T09:05");
await processar("2026-11-23T10:00"); // a janela fechou antes do consumo
await rodar("2026-11-23T18:05");
conferir(
  "oportunidade expirada é cancelada; a seguinte sai sozinha, sem acumular",
  linhas() === `relatorio:${CICLO}:${SEG}:segunda=cancelada relatorio:${CICLO}:${SEG}:segunda_18=enviada`.replace(" ", "\n") && lembretesEnviados() === 1,
  linhas()
);
cenario();
await agendar("2026-11-23T09:05");
await processar("2026-11-30T09:05");
conferir("lembrete da semana anterior consumido depois: cancelado", linhas().endsWith(":segunda=cancelada") && chamadas.length === 0, linhas());

// Outros avisos do paciente não são tocados pelo cancelamento.
cenario();
sql(`insert into notification_queue (patient_id, notification_type, title, body, target_url, scheduled_at, reference_id, dedup_key, status)
     values ('${P}', 'dieta', 'Dieta', 'x', '/area-paciente', now() + interval '1 day', '${CICLO}', 'relatorio_teste_outro:${CICLO}', 'pendente');`);
responder();
conferir("outros avisos do paciente seguem pendentes", sql(`select status from notification_queue where dedup_key = 'relatorio_teste_outro:${CICLO}';`) === "pendente", null);
sql(`delete from notification_queue where dedup_key = 'relatorio_teste_outro:${CICLO}';`);

restaurar();
restaurado = true;
await obterPool().end();
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
