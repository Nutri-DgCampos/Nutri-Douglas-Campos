// SPEC Renovação e encerramento da Nutrição e do Treino (24/11/2026).
//
// Nutrição: com o último relatório do ciclo disponível, o paciente escolhe
// renovar ou não antes do formulário (tela inicial e acesso direto); a
// escolha fica salva e pode ser trocada; o servidor recusa o último relatório
// sem decisão; o envio conclui a decisão (um único pedido no "renovar", aviso
// no "não renovar"); o nutricionista vê a decisão no relatório e em Alertas.
// A regra da última semana no banco é a mesma de lib/cronograma.ts.
//
// Treino: formulário de encerramento por contrato nos sete dias finais, com
// observações livres e decisão juntas; sem decisão não envia; sem duplicar;
// um por contrato (várias modalidades, dois profissionais); contrato sucessor
// tira o formulário; plano arquivado vira "condições a confirmar"; outro
// paciente não responde pelo contrato de ninguém.
//
// Usa o paciente de teste da clínica (restaurado no fim) e cria e apaga
// teste.educador.e1124@local.test, teste.outro.e1124@local.test e
// teste.aluno.e1124@local.test. Rode com o next dev na 3100 (LEIA-ME.md).
import { chromium } from "playwright-core";
import { fecharBalaoDoAparelho } from "./balaoDoAparelho.mjs";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { segundasPrevistas } from "../../lib/cronograma.ts";

const B = "http://localhost:3100";
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 600)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();

// --- Regra da última semana: SQL igual ao TypeScript ------------------------------
{
  const casos = [];
  for (const freq of ["Semanal", "quinzenal", "MENSAL"])
    for (let d = 0; d < 21; d++) {
      const inicio = new Date(Date.UTC(2026, 9, 1 + d * 3)).toISOString().slice(0, 10);
      casos.push({ freq, inicio, retro: null, semanas: 0 });
      for (const semanas of [1, 2, 3]) casos.push({ freq, inicio, retro: new Date(Date.UTC(2026, 9, 5 + d * 2)).toISOString().slice(0, 10), semanas });
    }
  const valores = casos.map((c) => `('${c.freq}', '${c.inicio}'::date, ${c.retro ? `'${c.retro}'::date` : "null"}, ${c.semanas})`).join(",\n");
  const doBanco = sql(`select to_char(public.nutricao_ultima_semana_de(f, i, r, s), 'YYYY-MM-DD') from (values ${valores}) as t(f, i, r, s);`).split("\n");
  const divergentes = casos.filter((c, i) => {
    const js = segundasPrevistas({ start_date: c.inicio, followup_frequency: c.freq, retroactive_registered_at: c.retro }, c.semanas).at(-1)?.segunda;
    return js !== doBanco[i];
  });
  conferir(`última semana: banco = lib/cronograma.ts em ${casos.length} combinações`, divergentes.length === 0, divergentes.slice(0, 3));
}

const navegador = await chromium.launch({ channel: "msedge", headless: true });

async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  const pagina = await contexto.newPage();
  await fecharBalaoDoAparelho(pagina);
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/") && r.status() >= 500) erros.push(`${r.status()} ${url}`);
  });
  await pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
  await pagina.fill('input[type="email"]', email);
  await pagina.fill('input[type="password"]', senha);
  await pagina.click('button[type="submit"]');
  await pagina.waitForTimeout(2500);
  return { contexto, pagina, erros };
}

const api = (pagina, url, metodo = "GET", corpo) =>
  pagina.evaluate(
    async ([u, m, c]) => {
      const r = await fetch(u, { method: m, headers: { "Content-Type": "application/json" }, body: c ? JSON.stringify(c) : undefined });
      return { status: r.status, corpo: await r.json().catch(() => null) };
    },
    [url, metodo, corpo]
  );

// Inserção pela API genérica, como a tela do relatório faz.
const inserir = (pagina, tabela, valores) =>
  api(pagina, "/api/dados", "POST", {
    tabela, acao: "insert", colunas: "id", filtros: [], ordem: [], limite: null, deslocamento: null, contar: false,
    somenteContagem: false, formato: "unico", valores, conflito: null, ignorarDuplicados: false,
  });

const hoje = sql("select to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD');");

// =================================================================================
// Nutrição
// =================================================================================
const P = "b95d6aa9-ea74-4584-9d7d-f22031b042a0";
const CICLO = sql(`select id from diet_cycles where patient_id = '${P}' and status = 'ativo';`);
const original = sql(
  `select start_date || '|' || end_date || '|' || followup_frequency || '|' || coalesce(retroactive_registered_at::text, '') from diet_cycles where id = '${CICLO}';`
).split("|");
const pedidosAntes = sql(`select coalesce(string_agg(id::text, ','), '') from renewal_requests where patient_id = '${P}';`);

function limparNutricao() {
  sql(`delete from nutricao_encerramentos where cycle_id = '${CICLO}';
       delete from notificacoes_profissionais where patient_id = '${P}' and (tipo = 'encerramento' or (tipo in ('renovacao', 'relatorio') and criada_em > now() - interval '1 hour'));
       delete from renewal_requests where patient_id = '${P}' ${pedidosAntes ? `and id not in (${pedidosAntes.split(",").map((i) => `'${i}'`).join(",")})` : ""};
       delete from patient_reports where cycle_id = '${CICLO}' and created_at > now() - interval '1 hour';`);
}
function restaurarNutricao() {
  limparNutricao();
  sql(`update diet_cycles set start_date = '${original[0]}', end_date = '${original[1]}', followup_frequency = '${original[2]}',
         retroactive_registered_at = ${original[3] ? `'${original[3]}'` : "null"}, relatorio_liberado_semana = null, relatorio_liberado_ate = null
        where id = '${CICLO}';`);
}
let restaurado = false;
process.on("exit", () => {
  if (!restaurado) {
    restaurarNutricao();
    limparTreino();
  }
});

// Ciclo semanal começando numa segunda, 4 semanas atrás: o último relatório
// cai na segunda desta semana ou da anterior. Liberação só hoje (regra
// existente), para o teste não depender do dia da semana.
const SEG = sql(`select to_char(date_trunc('week', '${hoje}'::date)::date, 'YYYY-MM-DD');`);
const INICIO = sql(`select to_char('${SEG}'::date - 28, 'YYYY-MM-DD');`);
const ULTIMA = segundasPrevistas({ start_date: INICIO, followup_frequency: "Semanal" }).at(-1).segunda;
const PRIMEIRA = segundasPrevistas({ start_date: INICIO, followup_frequency: "Semanal" })[0].segunda;
const FIM = sql(`select to_char('${INICIO}'::date + 34, 'YYYY-MM-DD');`);
limparNutricao();
sql(`update diet_cycles set start_date = '${INICIO}', end_date = '${FIM}', followup_frequency = 'Semanal', retroactive_registered_at = null,
       relatorio_liberado_semana = '${ULTIMA}', relatorio_liberado_ate = '${hoje}' where id = '${CICLO}';`);
conferir("cenário: última semana do ciclo pelo banco", sql(`select to_char(nutricao_ultima_semana('${CICLO}'), 'YYYY-MM-DD');`) === ULTIMA, ULTIMA);

const p = await sessao("teste.paciente@local.test", "654987", 420);
let etapa = (await api(p.pagina, "/api/area-paciente/nutricao/encerramento")).corpo;
conferir("etapa final identificada, sem resposta, com a data real de encerramento", etapa?.etapaFinal === true && etapa.estado === "sem_resposta" && etapa.encerramentoEm === FIM, etapa);

// Relatório intermediário não pede decisão.
const intermediario = await inserir(p.pagina, "patient_reports", { patient_id: P, cycle_id: CICLO, cycle_report_number: 1, scheduled_week_start: PRIMEIRA, general_notes: "Teste e1124" });
conferir("relatório intermediário é aceito sem decisão", intermediario.status === 200 && !intermediario.corpo?.error, intermediario);

// Servidor recusa o último relatório sem decisão.
const semDecisao = await inserir(p.pagina, "patient_reports", { patient_id: P, cycle_id: CICLO, cycle_report_number: 4, scheduled_week_start: ULTIMA, general_notes: "Teste e1124" });
conferir("servidor recusa o último relatório sem decisão; nada é gravado", (semDecisao.status >= 400 || semDecisao.corpo?.error) && sql(`select count(*) from patient_reports where cycle_id = '${CICLO}' and scheduled_week_start = '${ULTIMA}';`) === "0", semDecisao);

// Tela inicial: aviso, duas opções e nenhum botão de preencher antes da escolha.
await p.pagina.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await p.pagina.getByText("Este é o último relatório do seu plano de nutrição.").waitFor({ timeout: 20000 });
const inicioTexto = await p.pagina.locator("main").innerText();
const radios = p.pagina.getByRole("radiogroup", { name: "Deseja renovar?" }).getByRole("radio");
conferir(
  "tela inicial: data real, duas opções sem marcação e sem 'Preencher' antes da escolha",
  inicioTexto.includes(`termina em ${FIM.split("-").reverse().join("/")}`) &&
    (await radios.count()) === 2 &&
    (await radios.nth(0).getAttribute("aria-checked")) === "false" &&
    (await radios.nth(1).getAttribute("aria-checked")) === "false" &&
    !(await p.pagina.getByRole("button", { name: "Preencher relatório nutricional" }).count()),
  inicioTexto.slice(0, 400)
);
await p.pagina.screenshot({ path: path.join(PASTA, "e1124-inicio-escolha.png"), fullPage: true });

// Acesso direto ao formulário também passa pela escolha.
await p.pagina.goto(`${B}/area-paciente/acompanhamento`, { waitUntil: "networkidle" });
await p.pagina.getByText("Último relatório do acompanhamento").waitFor({ timeout: 20000 });
conferir("acesso direto à URL mostra a escolha, sem o formulário", !(await p.pagina.getByRole("heading", { name: "Alimentação" }).count()), null);
await p.pagina.screenshot({ path: path.join(PASTA, "e1124-acesso-direto.png"), fullPage: true });

// Escolha pela tela inicial abre o relatório.
await p.pagina.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await p.pagina.getByRole("radio", { name: "Não desejo renovar o plano", exact: true }).click();
await p.pagina.waitForURL("**/area-paciente/acompanhamento", { timeout: 20000 });
await p.pagina.getByRole("heading", { name: "Alimentação" }).waitFor({ timeout: 20000 });
conferir("escolha salva e relatório aberto em seguida", sql(`select decisao || '|' || (enviado_em is null) from nutricao_encerramentos where cycle_id = '${CICLO}';`) === "nao_renovar|true", null);
conferir("aviso no formulário com a escolha registrada", (await p.pagina.locator("main").innerText()).includes("Sua escolha: não desejo renovar o plano"), null);

// Trocar antes de enviar; recarregar recupera sem perguntar de novo.
await p.pagina.getByRole("button", { name: "Trocar escolha" }).click();
await p.pagina.getByRole("radio", { name: "Desejo renovar o plano", exact: true }).click();
await p.pagina.waitForTimeout(1200);
await p.pagina.reload({ waitUntil: "networkidle" });
await p.pagina.getByRole("heading", { name: "Alimentação" }).waitFor({ timeout: 20000 });
conferir(
  "troca salva; ao reabrir, a escolha aparece e o formulário continua",
  sql(`select decisao from nutricao_encerramentos where cycle_id = '${CICLO}';`) === "renovar" && (await p.pagina.locator("main").innerText()).includes("Sua escolha: desejo renovar o plano"),
  null
);
await p.pagina.screenshot({ path: path.join(PASTA, "e1124-formulario-escolha.png"), fullPage: true });
for (let i = 0; i < 3; i++) await api(p.pagina, "/api/area-paciente/nutricao/encerramento", "PUT", { decisao: "renovar" });
conferir(
  "repetir a escolha não duplica nem cria pedido antes do envio",
  sql(`select count(*) from nutricao_encerramentos where cycle_id = '${CICLO}';`) === "1" &&
    sql(`select count(*) from renewal_requests where patient_id = '${P}' and cycle_id = '${CICLO}';`) === "0",
  null
);
conferir("decisão inválida é recusada", (await api(p.pagina, "/api/area-paciente/nutricao/encerramento", "PUT", { decisao: "talvez" })).status === 409, null);

// Envio do último relatório conclui: um pedido, associado ao ciclo.
const envio = await inserir(p.pagina, "patient_reports", { patient_id: P, cycle_id: CICLO, cycle_report_number: 4, scheduled_week_start: ULTIMA, weight: 71.4, general_notes: "Teste e1124" });
const RELATORIO = envio.corpo?.data?.id;
const concluido = sql(
  `select e.decisao || '|' || (e.enviado_em is not null) || '|' || (e.relatorio_id = '${RELATORIO}') || '|' || r.cycle_id || '|' || r.requested_plan || '|' || r.last_weight::float8
     from nutricao_encerramentos e join renewal_requests r on r.id = e.renewal_request_id where e.cycle_id = '${CICLO}';`
);
conferir("envio final: decisão concluída e um pedido de renovação do ciclo (Semanal, último peso)", concluido === `renovar|true|true|${CICLO}|Semanal|71.4`, concluido);
conferir("nutricionista avisado da renovação (um aviso)", sql(`select count(distinct referencia_id) from notificacoes_profissionais where patient_id = '${P}' and tipo = 'renovacao' and criada_em > now() - interval '1 hour';`) === "1", null);
etapa = (await api(p.pagina, "/api/area-paciente/nutricao/encerramento")).corpo;
conferir("depois do envio: estado 'enviado', e não há nova escolha", etapa?.estado === "enviado" && (await api(p.pagina, "/api/area-paciente/nutricao/encerramento", "PUT", { decisao: "nao_renovar" })).status === 409, etapa);

const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
await n.pagina.goto(`${B}/pacientes/${P}/relatorio/${RELATORIO}`, { waitUntil: "networkidle" });
await n.pagina.getByText("Último relatório do acompanhamento").waitFor({ timeout: 20000 });
conferir("nutricionista vê a decisão no relatório", (await n.pagina.locator("main").innerText()).includes("Decisão de renovação: deseja renovar"), null);
await n.pagina.screenshot({ path: path.join(PASTA, "e1124-relatorio-nutricionista.png"), fullPage: true });

// Pedido pendente já existente do mesmo ciclo: associa, não cria outro.
limparNutricao();
sql(`update diet_cycles set relatorio_liberado_semana = '${ULTIMA}', relatorio_liberado_ate = '${hoje}' where id = '${CICLO}';`);
const PEDIDO = sql(`insert into renewal_requests (patient_id, cycle_id, requested_plan, status) values ('${P}', '${CICLO}', 'Mensal', 'pendente') returning id;`).split("\n")[0];
await api(p.pagina, "/api/area-paciente/nutricao/encerramento", "PUT", { decisao: "renovar" });
await inserir(p.pagina, "patient_reports", { patient_id: P, cycle_id: CICLO, cycle_report_number: 4, scheduled_week_start: ULTIMA, general_notes: "Teste e1124" });
conferir(
  "pedido pendente do mesmo ciclo é associado, sem outro pedido",
  sql(`select renewal_request_id from nutricao_encerramentos where cycle_id = '${CICLO}';`) === PEDIDO &&
    sql(`select count(*) from renewal_requests where patient_id = '${P}' and cycle_id = '${CICLO}';`) === "1",
  null
);

// Não renovar: relatório aceito, aviso próprio, visível em Alertas.
limparNutricao();
sql(`update diet_cycles set relatorio_liberado_semana = '${ULTIMA}', relatorio_liberado_ate = '${hoje}' where id = '${CICLO}';`);
await api(p.pagina, "/api/area-paciente/nutricao/encerramento", "PUT", { decisao: "nao_renovar" });
const negativo = await inserir(p.pagina, "patient_reports", { patient_id: P, cycle_id: CICLO, cycle_report_number: 4, scheduled_week_start: ULTIMA, general_notes: "Teste e1124" });
const avisoNegativo = sql(`select coalesce(string_agg(distinct corpo, ' / '), '') from notificacoes_profissionais where patient_id = '${P}' and tipo = 'encerramento';`);
const pedidosNegativo = sql(`select count(*) from renewal_requests where patient_id = '${P}' and cycle_id = '${CICLO}';`);
conferir(
  "não renovar: relatório enviado, nenhum pedido, aviso 'não deseja renovar'",
  !negativo.corpo?.error && pedidosNegativo === "0" && avisoNegativo === "Enviou o último relatório e não deseja renovar.",
  { erro: negativo.corpo?.error, pedidosNegativo, avisoNegativo }
);
conferir("vigência do ciclo intacta após 'não renovar'", sql(`select end_date || '|' || status from diet_cycles where id = '${CICLO}';`) === `${FIM}|ativo`, null);
await n.pagina.goto(`${B}/alertas`, { waitUntil: "networkidle" });
await n.pagina.getByText("Último relatório sem renovação").waitFor({ timeout: 20000 });
conferir("Alertas mostra quem não deseja renovar", (await n.pagina.locator("#sem-renovacao").innerText()).includes("Paciente Teste Dieta"), null);
await n.pagina.locator("#sem-renovacao").screenshot({ path: path.join(PASTA, "e1124-alertas-sem-renovacao.png") });
conferir("telas da Nutrição sem erro", !p.erros.length && !n.erros.length, [...p.erros, ...n.erros]);

restaurarNutricao();

// =================================================================================
// Treino
// =================================================================================
const EMAIL_EDUCADOR = "teste.educador.e1124@local.test";
const EMAIL_OUTRO = "teste.outro.e1124@local.test";
const EMAIL_ALUNO = "teste.aluno.e1124@local.test";
function limparTreino() {
  sql(`delete from notificacoes_profissionais where usuario_id in (select id from users where email in ('${EMAIL_EDUCADOR}', '${EMAIL_OUTRO}'));
       delete from patients where name like 'Aluno Teste E1124%';
       delete from users where email in ('${EMAIL_ALUNO}', '${EMAIL_EDUCADOR}', '${EMAIL_OUTRO}');`);
}
limparTreino();

await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Educador Teste E1124", email: EMAIL_EDUCADOR, senha: "inicial-123", cref: "000333-G/SP" });
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Outra Educadora E1124", email: EMAIL_OUTRO, senha: "inicial-123", cref: "000444-G/SP" });
sql(`update users set must_change_password = false where email in ('${EMAIL_EDUCADOR}', '${EMAIL_OUTRO}');`);
const EDUCADOR = sql(`select id from users where email = '${EMAIL_EDUCADOR}';`);
const OUTRO = sql(`select id from users where email = '${EMAIL_OUTRO}';`);
const e = await sessao(EMAIL_EDUCADOR, "inicial-123");
const criado = await api(e.pagina, "/api/treino/alunos", "POST", { nome: "Aluno Teste E1124", email: EMAIL_ALUNO, senha: "inicial-123" });
const A = criado.corpo?.id;
sql(`update users set must_change_password = false where email = '${EMAIL_ALUNO}';
     insert into treino_vinculos (patient_id, profissional_id) values ('${A}', '${OUTRO}') on conflict do nothing;`);
const plano = (dono, nome) =>
  sql(`insert into treino_planos (profissional_id, nome, preco_centavos, duracao_dias, modalidades) values ('${dono}', '${nome}', 15000, 30, '{musculacao,corrida,ciclismo}') returning id;`).split("\n")[0];
const PLANO = plano(EDUCADOR, "Completo E1124");
const PLANO_OUTRO = plano(OUTRO, "Corrida E1124");
const contrato = (dono, planoId, nome, vencimentoEmDias) =>
  sql(`insert into treino_contratos (patient_id, profissional_id, plano_id, plano_nome, preco_centavos, modalidades, inicio, vencimento, tolerancia_dias, forma_pagamento, confirmado_em, confirmado_por)
       values ('${A}', '${dono}', '${planoId}', '${nome}', 15000, '{musculacao,corrida,ciclismo}', '${hoje}'::date + ${vencimentoEmDias} - 29, '${hoje}'::date + ${vencimentoEmDias}, 7, 'dinheiro', now(), '${dono}')
       returning id;`).split("\n")[0];

// Fora da janela: nada aparece. Dentro (vence em 6 dias = abre hoje): aparece.
const C1 = contrato(EDUCADOR, PLANO, "Completo E1124", 7);
const al = await sessao(EMAIL_ALUNO, "inicial-123", 420);
let enc = (await api(al.pagina, "/api/area-paciente/treino/encerramento")).corpo;
conferir("fora dos sete dias finais, sem formulário", enc?.pendentes.length === 0, enc);
sql(`update treino_contratos set vencimento = '${hoje}'::date + 6 where id = '${C1}';`);
enc = (await api(al.pagina, "/api/area-paciente/treino/encerramento")).corpo;
conferir("vencimento em 6 dias: o formulário abre hoje, um só para as três modalidades", enc?.pendentes.length === 1 && enc.pendentes[0].contrato_id === C1, enc);

// Dois profissionais: um formulário por contrato, identificando cada um.
const C2 = contrato(OUTRO, PLANO_OUTRO, "Corrida E1124", 2);
enc = (await api(al.pagina, "/api/area-paciente/treino/encerramento")).corpo;
conferir("dois profissionais: dois formulários, cada um com o seu profissional", enc?.pendentes.length === 2 && new Set(enc.pendentes.map((x) => x.profissional)).size === 2, enc);

// Tela: sem escolha não envia e o texto fica; com escolha, envia.
await al.pagina.goto(`${B}/area-paciente/treino`, { waitUntil: "networkidle" });
const cartao = al.pagina.locator('section[aria-label="Encerramento do plano de treino"]', { hasText: "Completo E1124" });
await cartao.waitFor({ timeout: 20000 });
const TEXTO = "Gostei muito.\n\nNo próximo plano quero mais corrida. <b>sem negrito</b>";
await cartao.getByLabel("Observações e apontamentos sobre o treino").fill(TEXTO);
await cartao.getByRole("button", { name: "Enviar observações e decisão" }).click();
await al.pagina.waitForTimeout(600);
conferir(
  "sem escolha: não envia, avisa e mantém o texto",
  (await cartao.innerText()).includes("Informe se deseja renovar o plano para enviar.") &&
    (await cartao.getByLabel("Observações e apontamentos sobre o treino").inputValue()) === TEXTO &&
    sql(`select count(*) from treino_encerramentos where contrato_id = '${C1}';`) === "0",
  null
);
await al.pagina.screenshot({ path: path.join(PASTA, "e1124-treino-sem-escolha.png"), fullPage: true });
await cartao.getByRole("radio", { name: "Desejo renovar o plano", exact: true }).click();
await cartao.getByRole("button", { name: "Enviar observações e decisão" }).click();
await al.pagina.getByText("Observações e decisão enviadas ao seu profissional em").first().waitFor({ timeout: 20000 });
const gravado = sql(`select decisao || '|' || (observacoes = E'${TEXTO.replace(/\n/g, "\\n")}') || '|' || (treino_renovacao_id is not null) from treino_encerramentos where contrato_id = '${C1}';`);
conferir("enviado: decisão, texto com parágrafos e um pedido de renovação", gravado === "renovar|true|true", gravado);
await al.pagina.screenshot({ path: path.join(PASTA, "e1124-treino-enviado.png"), fullPage: true });

// Repetição e troca depois do envio.
const repetido = await api(al.pagina, "/api/area-paciente/treino/encerramento", "POST", { contratoId: C1, decisao: "renovar", observacoes: TEXTO });
conferir(
  "repetir o mesmo envio não duplica encerramento, pedido ou aviso",
  repetido.status === 200 &&
    sql(`select count(*) from treino_encerramentos where contrato_id = '${C1}';`) === "1" &&
    sql(`select count(*) from treino_renovacoes where patient_id = '${A}' and profissional_id = '${EDUCADOR}';`) === "1" &&
    sql(`select count(*) from notificacoes_profissionais where usuario_id = '${EDUCADOR}' and tipo = 'encerramento_treino';`) === "1",
  repetido
);
conferir("trocar a decisão depois do envio é recusado", (await api(al.pagina, "/api/area-paciente/treino/encerramento", "POST", { contratoId: C1, decisao: "nao_renovar" })).status === 409, null);
conferir("aviso só para o profissional do contrato", sql(`select count(*) from notificacoes_profissionais where usuario_id = '${OUTRO}' and tipo = 'encerramento_treino';`) === "0", null);

// Outro profissional: não renovar, sem texto, plano arquivado não importa.
const semTexto = await api(al.pagina, "/api/area-paciente/treino/encerramento", "POST", { contratoId: C2, decisao: "nao_renovar", observacoes: "   " });
conferir(
  "não renovar com texto vazio: enviado, sem pedido, observações não informadas",
  semTexto.status === 200 &&
    sql(`select decisao || '|' || coalesce(observacoes, 'nulo') || '|' || (treino_renovacao_id is null) from treino_encerramentos where contrato_id = '${C2}';`) === "nao_renovar|nulo|true" &&
    sql(`select count(*) from treino_renovacoes where patient_id = '${A}' and profissional_id = '${OUTRO}';`) === "0",
  semTexto
);
conferir("vigência do contrato intacta", sql(`select (vencimento = '${hoje}'::date + 2) and cancelado_em is null from treino_contratos where id = '${C2}';`) === "t", null);

// Profissional vê o texto completo e a decisão; o outro não vê o que não é dele.
await e.pagina.goto(`${B}/treino/alunos/${A}`, { waitUntil: "networkidle" });
const painel = e.pagina.locator('section[aria-label="Plano e pagamento"]');
await painel.waitFor({ timeout: 20000 });
await painel.getByText("Encerramento do plano Completo E1124").waitFor({ timeout: 20000 });
const textoPainel = await painel.innerText();
conferir(
  "profissional lê decisão, data e o texto como texto simples",
  textoPainel.includes("deseja renovar") && textoPainel.includes("No próximo plano quero mais corrida. <b>sem negrito</b>") && !(await painel.locator("b").count()),
  textoPainel.slice(0, 500)
);
await painel.screenshot({ path: path.join(PASTA, "e1124-ficha-profissional.png") });
const o = await sessao(EMAIL_OUTRO, "inicial-123");
const doOutro = (await api(o.pagina, `/api/treino/alunos/${A}/contratos`)).corpo;
conferir(
  "cada profissional vê só o encerramento do próprio contrato ('observações não informadas' quando vazio)",
  doOutro?.encerramentos?.length === 1 && doOutro.encerramentos[0].contrato_id === C2 && doOutro.encerramentos[0].observacoes === null,
  doOutro?.encerramentos
);

// Contrato sucessor tira o formulário; contrato vencido sem sucessor continua disponível.
sql(`delete from treino_encerramentos where contrato_id = '${C1}';`);
const C3 = contrato(EDUCADOR, PLANO, "Completo E1124", 36);
enc = (await api(al.pagina, "/api/area-paciente/treino/encerramento")).corpo;
conferir("com contrato seguinte do mesmo profissional, o anterior não insiste", !enc.pendentes.some((x) => x.contrato_id === C1), enc.pendentes);
sql(`delete from treino_contratos where id = '${C3}';
     update treino_contratos set vencimento = '${hoje}'::date - 3, inicio = '${hoje}'::date - 32 where id = '${C1}';
     update treino_renovacoes set atendida_em = now() where patient_id = '${A}';
     update treino_planos set arquivado_em = now() where id = '${PLANO}';`);
enc = (await api(al.pagina, "/api/area-paciente/treino/encerramento")).corpo;
conferir("vencido sem sucessor: o encerramento continua disponível", enc.pendentes.some((x) => x.contrato_id === C1), enc.pendentes);
const arquivado = await api(al.pagina, "/api/area-paciente/treino/encerramento", "POST", { contratoId: C1, decisao: "renovar" });
conferir(
  "plano arquivado: pedido sem plano, como 'condições a confirmar'",
  arquivado.status === 200 &&
    sql(`select t.condicoes_a_confirmar || '|' || (r.plano_id is null) from treino_encerramentos t join treino_renovacoes r on r.id = t.treino_renovacao_id where t.contrato_id = '${C1}';`) === "true|true",
  arquivado
);

// Outra pessoa não responde pelo contrato do aluno.
const intruso = await api(p.pagina, "/api/area-paciente/treino/encerramento", "POST", { contratoId: C2, decisao: "renovar" });
conferir("outro paciente não responde pelo contrato de ninguém", intruso.status === 409 && sql(`select count(*) from treino_encerramentos where patient_id = '${P}';`) === "0", intruso);
conferir("telas do Treino sem erro", !al.erros.length && !e.erros.length && !o.erros.length, [...al.erros, ...e.erros, ...o.erros]);

limparTreino();
restaurado = true;
await navegador.close();
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
