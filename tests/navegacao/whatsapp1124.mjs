// SPEC WhatsApp nas listas de relatórios não enviados (24/11/2026).
//
// Nutrição: rota de preparo (situação conferida no servidor: prazo
// encerrado desta semana e de semana anterior, próximo já aberto, último sem
// sucessor, liberação válida, relatório recebido entre a carga e o clique),
// telefones (formatado, com 55, internacional, ausente, inválido),
// autorização e a tela "Pacientes com relatório atrasado" (botão fora do
// link, nova aba, nada marcado como enviado, dois pacientes sem reaproveitar
// dados, teclado, celular, cópia com e sem falha).
//
// Treino: devolutiva pendente não ganha botão; a falta de registros sim, com
// a semana certa; baixa adesão não; pausa respeitada; vínculo exigido.
//
// Só dados sintéticos: cria e apaga os pacientes "... W1124" e os usuários
// teste.*.w1124@local.test. Nenhuma mensagem real é enviada: o wa.me é
// interceptado no navegador. Rode com o next dev na 3100 (LEIA-ME.md).
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { mensagemDePrazoEncerrado, mensagemDeTreinoSemRegistros } from "../../lib/whatsapp.ts";

const B = "http://localhost:3100";
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 700)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const texto = (link) => new URL(link).searchParams.get("text");
const numero = (link) => new URL(link).pathname.slice(1);

const EMAIL_EDUCADOR = "teste.educador.w1124@local.test";
const EMAIL_OUTRO = "teste.outro.w1124@local.test";
const EMAILS_ALUNOS = ["teste.agata.w1124@local.test", "teste.bruno.w1124@local.test"];
function limpar() {
  sql(`create temp table w as select id from patients where name like '% W1124';
       delete from notification_queue where patient_id in (select id from w);
       delete from notificacoes_profissionais where patient_id in (select id from w)
          or usuario_id in (select id from users where email in ('${EMAIL_EDUCADOR}', '${EMAIL_OUTRO}'));
       delete from treino_pausas where patient_id in (select id from w);
       delete from treino_relatorios where patient_id in (select id from w);
       delete from treino_acompanhamentos where patient_id in (select id from w);
       delete from patient_reports where patient_id in (select id from w);
       delete from payments where cycle_id in (select id from diet_cycles where patient_id in (select id from w));
       delete from renewal_requests where patient_id in (select id from w);
       delete from nutricao_encerramentos where cycle_id in (select id from diet_cycles where patient_id in (select id from w));
       delete from diet_cycles where patient_id in (select id from w);
       delete from patients where id in (select id from w);
       delete from users where email in ('${EMAIL_EDUCADOR}', '${EMAIL_OUTRO}', ${EMAILS_ALUNOS.map((e) => `'${e}'`).join(", ")});`);
}
let concluido = false;
process.on("exit", () => {
  if (!concluido) limpar();
});
limpar();

const hoje = sql("select to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD');");
const dia = Number(sql(`select extract(isodow from '${hoje}'::date);`)); // 1 = segunda ... 7 = domingo
const SEG = sql(`select to_char(date_trunc('week', '${hoje}'::date)::date, 'YYYY-MM-DD');`);
const d = (base, dias) => sql(`select to_char('${base}'::date + ${dias}, 'YYYY-MM-DD');`);
const NO_PERIODO_DE_ATRASO = dia >= 3; // a lista da tela aparece de quarta a domingo
console.log(`hoje ${hoje} (dia ${dia}), segunda da semana ${SEG}`);

// --- Pacientes sintéticos da clínica -------------------------------------------
const W1_NOME = "Zoë Mária da Conceição W1124";
const W2_NOME = "Ana Clara W1124";
const paciente = (nome, telefone) => sql(`insert into patients (name, plan, phone) values ('${nome}', 'Semanal', ${telefone ? `'${telefone}'` : "null"}) returning id;`).split("\n")[0];
const ciclo = (patientId, inicio) =>
  sql(`insert into diet_cycles (patient_id, start_date, end_date, followup_frequency, cycle_number, status)
       values ('${patientId}', '${inicio}', '${inicio}'::date + 34, 'Semanal', 1, 'ativo') returning id;`).split("\n")[0];
const W1 = paciente(W1_NOME, "(11) 98765-4321");
const W2 = paciente(W2_NOME, "+351 912 345 678");
// W1: relatórios nas segundas SEG-7, SEG, SEG+7 e SEG+14. W2: o último foi na semana passada.
const C1 = ciclo(W1, d(SEG, -14));
const C2 = ciclo(W2, d(SEG, -35));

const navegador = await chromium.launch({ channel: "msedge", headless: true });
async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  // Nenhuma conversa real: o wa.me responde localmente.
  await contexto.route("https://wa.me/**", (r) => r.fulfill({ status: 200, contentType: "text/html", body: "<p>wa.me interceptado</p>" }));
  const pagina = await contexto.newPage();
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
const nutricao = (pagina, cicloId, semana) => api(pagina, `/api/nutricao/relatorios/whatsapp?ciclo=${cicloId}&semana=${semana}`);
const estadoDoBanco = () =>
  sql(`select md5(coalesce(string_agg(t, '|' order by t), '')) from (
         select 'r' || id::text || coalesce(status, '') as t from patient_reports where patient_id in ('${W1}', '${W2}')
         union all select 'q' || id::text || status from notification_queue where patient_id in ('${W1}', '${W2}')
         union all select 'c' || id::text || status || end_date::text || coalesce(relatorio_liberado_semana::text, '') from diet_cycles where patient_id in ('${W1}', '${W2}')
       ) x;`);

const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
let antes = estadoDoBanco();

// =================================================================================
// Nutrição: rota de preparo
// =================================================================================
let r = await nutricao(n.pagina, C1, SEG);
if (NO_PERIODO_DE_ATRASO) {
  conferir(
    "desta semana, prazo encerrado: primeiro nome, texto da SPEC e telefone formatado com 55",
    r.status === 200 && r.corpo.estado === "pronto" && numero(r.corpo.link) === "5511987654321" &&
      texto(r.corpo.link) === mensagemDePrazoEncerrado(W1_NOME, "proximo_previsto", SEG, SEG) && r.corpo.mensagem === texto(r.corpo.link) &&
      r.corpo.mensagem.startsWith("Olá, Zoë! Tudo bem? O prazo para responder ao relatório de acompanhamento nutricional desta semana encerrou"),
    r
  );
} else {
  conferir("segunda ou terça: o relatório desta semana ainda está no prazo (sem mensagem)", r.corpo?.estado === "nao_aplicavel" && !r.corpo.mensagem, r);
}

r = await nutricao(n.pagina, C1, d(SEG, -7));
conferir(
  "semana anterior: 'da semana de dd/mm', nunca 'desta semana'",
  r.corpo?.estado === "pronto" && r.corpo.mensagem.includes(`da semana de ${d(SEG, -7).slice(8, 10)}/${d(SEG, -7).slice(5, 7)}`) && !r.corpo.mensagem.includes("desta semana") &&
    r.corpo.mensagem.includes(dia <= 2 ? "O próximo relatório já está disponível no aplicativo; responda apenas a ele." : "quando ele for liberado no aplicativo"),
  r
);

// Liberação válida do relatório desta semana: não diz que está indisponível, e
// para a semana anterior o próximo (liberado) já está aberto.
sql(`update diet_cycles set relatorio_liberado_semana = '${SEG}', relatorio_liberado_ate = '${hoje}' where id = '${C1}';`);
r = await nutricao(n.pagina, C1, SEG);
conferir("liberação válida: sem mensagem de prazo encerrado", r.corpo?.estado === "nao_aplicavel" && /ainda pode ser respondido/.test(r.corpo.motivo) && !r.corpo.mensagem, r);
r = await nutricao(n.pagina, C1, d(SEG, -7));
conferir("semana anterior com o próximo já aberto: 'responda apenas a ele'", r.corpo?.mensagem?.includes("O próximo relatório já está disponível no aplicativo; responda apenas a ele.") && !r.corpo.mensagem.includes("quando ele for liberado"), r);
sql(`update diet_cycles set relatorio_liberado_semana = null, relatorio_liberado_ate = null where id = '${C1}';`);

// Último relatório sem sucessor.
r = await nutricao(n.pagina, C2, d(SEG, -7));
conferir(
  "último relatório sem sucessor: texto do último, sem prometer próximo; internacional preservado",
  r.corpo?.estado === "pronto" && numero(r.corpo.link) === "351912345678" &&
    r.corpo.mensagem === "Olá, Ana! Tudo bem? O prazo para responder ao último relatório do seu acompanhamento nutricional encerrou, e ele não está mais disponível para preenchimento. Se precisar de ajuda para os próximos passos do acompanhamento, estou à disposição!",
  r
);

// Relatório recebido depois da carga da lista.
sql(`insert into patient_reports (patient_id, cycle_id, cycle_report_number, scheduled_week_start, general_notes) values ('${W1}', '${C1}', 1, '${d(SEG, -7)}', 'Teste W1124');`);
r = await nutricao(n.pagina, C1, d(SEG, -7));
conferir("relatório recebido: sem cobrança", r.corpo?.estado === "nao_aplicavel" && /já foi recebido/.test(r.corpo.motivo) && !r.corpo.link, r);
sql(`delete from patient_reports where cycle_id = '${C1}' and general_notes = 'Teste W1124';
     delete from notificacoes_profissionais where patient_id = '${W1}';`);

// Telefones.
const comTelefone = async (telefone) => {
  sql(`update patients set phone = ${telefone === null ? "null" : `'${telefone}'`} where id = '${W1}';`);
  return (await nutricao(n.pagina, C1, d(SEG, -7))).corpo;
};
let c = await comTelefone("+55 (11) 98765-4321");
conferir("número já com 55 não duplica", c?.estado === "pronto" && numero(c.link) === "5511987654321", c);
c = await comTelefone("11 3456-7890");
conferir("fixo com DDD (10 dígitos) ganha 55", c?.estado === "pronto" && numero(c.link) === "551134567890", c);
for (const t of [null, "", "98765-4321", "123"]) {
  c = await comTelefone(t);
  conferir(
    `telefone ${JSON.stringify(t)}: sem conversa, com correção do cadastro e a mensagem para copiar`,
    c?.estado === "sem_telefone" && !("link" in c) && c.fichaUrl === `/pacientes/${W1}/editar` && c.mensagem?.startsWith("Olá, Zoë!"),
    c
  );
}
sql(`update patients set phone = '(11) 98765-4321' where id = '${W1}';`);

// Autorização e parâmetros.
conferir("ciclo inexistente: 404", (await nutricao(n.pagina, "00000000-0000-4000-8000-000000000000", SEG)).status === 404, null);
conferir("semana inválida: 404", (await nutricao(n.pagina, C1, "23-11-2026")).status === 404, null);
conferir("semana fora do calendário: sem mensagem", (await nutricao(n.pagina, C1, d(SEG, 1))).corpo?.estado === "nao_aplicavel", null);
const pac = await sessao("teste.paciente@local.test", "654987", 420);
const doPaciente = await nutricao(pac.pagina, C1, d(SEG, -7));
conferir("paciente conectado não obtém contato de ninguém", doPaciente.status === 403 && !doPaciente.corpo?.mensagem, doPaciente);
const anonimo = await fetch(`${B}/api/nutricao/relatorios/whatsapp?ciclo=${C1}&semana=${d(SEG, -7)}`);
conferir("sem sessão: recusado", anonimo.status === 401 || anonimo.status === 403, anonimo.status);

// =================================================================================
// Nutrição: tela
// =================================================================================
if (!NO_PERIODO_DE_ATRASO) {
  console.log("AVISO a lista 'Pacientes com relatório atrasado' só aparece de quarta a domingo: parte da tela não verificada hoje.");
} else {
  // W2 também com o relatório desta semana pendente (dois pacientes na lista).
  sql(`update diet_cycles set start_date = '${d(SEG, -14)}', end_date = '${d(SEG, 20)}' where id = '${C2}';`);
  antes = estadoDoBanco();
  await n.contexto.grantPermissions(["clipboard-read", "clipboard-write"], { origin: B });
  const pg = n.pagina;
  await pg.goto(`${B}/relatorios`, { waitUntil: "networkidle" });
  await pg.getByText("Pacientes com relatório atrasado").waitFor({ timeout: 20000 });
  const linha1 = pg.locator("li", { hasText: W1_NOME });
  const linha2 = pg.locator("li", { hasText: W2_NOME });
  const botao1 = linha1.getByRole("button", { name: `Abrir WhatsApp de ${W1_NOME}` });
  conferir(
    "linha preservada (nome, número, 'Não enviado') e botão com identificação do paciente",
    (await linha1.count()) === 1 && (await linha1.innerText()).includes("Relatório nº 2") && (await linha1.getByText("Não enviado").count()) === 1 && (await botao1.count()) === 1 &&
      (await botao1.innerText()).includes("Abrir WhatsApp"),
    await linha1.innerText().catch(() => null)
  );
  conferir("botão fora de qualquer link", await botao1.evaluate((b) => !b.closest("a")), null);

  await botao1.click();
  const janela = pg.getByRole("dialog", { name: `WhatsApp de ${W1_NOME}` });
  await janela.getByRole("link", { name: `Abrir conversa de ${W1_NOME} no WhatsApp` }).waitFor({ timeout: 20000 });
  const link1 = janela.getByRole("link", { name: `Abrir conversa de ${W1_NOME} no WhatsApp` });
  const href1 = await link1.getAttribute("href");
  const esperado1 = mensagemDePrazoEncerrado(W1_NOME, "proximo_previsto", SEG, SEG);
  conferir(
    "janela: mensagem para revisar e link pronto em nova aba (sem envio automático)",
    numero(href1) === "5511987654321" && texto(href1) === esperado1 && (await janela.getByLabel(`Mensagem para ${W1_NOME}`).inputValue()) === esperado1 &&
      (await link1.getAttribute("target")) === "_blank" && (await link1.getAttribute("rel")).includes("noopener"),
    href1
  );
  await janela.screenshot({ path: path.join(PASTA, "w1124-janela-nutricao.png") });
  const [aba] = await Promise.all([pg.waitForEvent("popup"), link1.click()]);
  conferir("o clique abre o wa.me noutra aba; a lista continua na tela", aba.url().startsWith("https://wa.me/5511987654321?text=") && pg.url() === `${B}/relatorios`, [aba.url(), pg.url()]);
  await aba.close();
  conferir("nada diz 'Mensagem enviada'", !(await pg.getByText(/mensagem enviada/i).count()), null);
  await pg.keyboard.press("Escape");
  await janela.waitFor({ state: "hidden" });
  conferir("depois do clique a linha continua 'Não enviado' e o banco não mudou", (await linha1.getByText("Não enviado").count()) === 1 && estadoDoBanco() === antes, null);

  // Copiar: com sucesso e com falha (seleção manual).
  await botao1.click();
  await janela.getByRole("button", { name: "Copiar mensagem" }).click();
  await pg.getByText("Mensagem copiada.").waitFor({ timeout: 10000 });
  conferir("copiar mensagem", (await pg.evaluate(() => navigator.clipboard.readText())) === esperado1, null);
  await pg.evaluate(() => {
    navigator.clipboard.writeText = () => Promise.reject(new Error("bloqueado"));
  });
  await janela.getByRole("button", { name: "Copiar mensagem" }).click();
  await pg.getByText(/Não foi possível copiar/).first().waitFor({ timeout: 10000 });
  const selecao = await pg.evaluate(() => {
    const a = document.activeElement;
    return a?.tagName === "TEXTAREA" ? a.value.slice(a.selectionStart, a.selectionEnd) : null;
  });
  conferir("falha na cópia: a mensagem fica selecionada para copiar à mão", selecao === esperado1, selecao);
  await pg.keyboard.press("Escape");

  // Segundo paciente, pelo teclado: nada da linha anterior.
  await linha2.getByRole("button", { name: `Abrir WhatsApp de ${W2_NOME}` }).focus();
  await pg.keyboard.press("Enter");
  const janela2 = pg.getByRole("dialog", { name: `WhatsApp de ${W2_NOME}` });
  const link2 = janela2.getByRole("link", { name: `Abrir conversa de ${W2_NOME} no WhatsApp` });
  await link2.waitFor({ timeout: 20000 });
  const href2 = await link2.getAttribute("href");
  conferir("teclado; segundo paciente com o próprio nome, número e mensagem", numero(href2) === "351912345678" && texto(href2).startsWith("Olá, Ana! Tudo bem?") && !texto(href2).includes("Zoë"), href2);
  await pg.keyboard.press("Escape");

  // Revalidação: relatório recebido depois da carga da lista.
  sql(`insert into patient_reports (patient_id, cycle_id, cycle_report_number, scheduled_week_start, general_notes) values ('${W1}', '${C1}', 2, '${SEG}', 'Teste W1124');`);
  await botao1.click();
  await janela.getByText(/já foi recebido/).waitFor({ timeout: 20000 });
  conferir("recebido entre a carga e o clique: aviso, sem link nem mensagem", !(await janela.getByRole("link").count()) && !(await janela.locator("textarea").count()), null);
  await pg.keyboard.press("Escape");
  sql(`delete from patient_reports where cycle_id = '${C1}' and general_notes = 'Teste W1124';
       delete from notificacoes_profissionais where patient_id = '${W1}';`);

  // Sem telefone: correção do cadastro e cópia.
  sql(`update patients set phone = null where id = '${W1}';`);
  await botao1.click();
  await janela.getByText(/Telefone ausente ou inválido/).waitFor({ timeout: 20000 });
  conferir(
    "sem telefone: 'Cadastrar/corrigir telefone' para a ficha e 'Copiar mensagem', sem conversa",
    (await janela.getByRole("link", { name: "Cadastrar/corrigir telefone" }).getAttribute("href")) === `/pacientes/${W1}/editar` &&
      (await janela.getByRole("button", { name: "Copiar mensagem" }).count()) === 1 && !(await janela.locator('a[href^="https://wa.me"]').count()),
    null
  );
  await janela.screenshot({ path: path.join(PASTA, "w1124-sem-telefone.png") });
  await pg.keyboard.press("Escape");
  sql(`update patients set phone = '(11) 98765-4321' where id = '${W1}';`);

  // Celular.
  const cel = await sessao("teste.nutri@local.test", "teste-nutri-123", 390);
  await cel.pagina.goto(`${B}/relatorios`, { waitUntil: "networkidle" });
  await cel.pagina.getByText("Pacientes com relatório atrasado").waitFor({ timeout: 20000 });
  const linhaCel = cel.pagina.locator("li", { hasText: W1_NOME });
  const caixaBotao = await linhaCel.getByRole("button", { name: `Abrir WhatsApp de ${W1_NOME}` }).boundingBox();
  const caixaTag = await linhaCel.getByText("Não enviado").boundingBox();
  const sobrepoe = caixaBotao && caixaTag && !(caixaBotao.x >= caixaTag.x + caixaTag.width || caixaTag.x >= caixaBotao.x + caixaBotao.width || caixaBotao.y >= caixaTag.y + caixaTag.height || caixaTag.y >= caixaBotao.y + caixaBotao.height);
  const larguraOk = await cel.pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
  conferir("celular: sem rolagem lateral e o botão não cobre o status", larguraOk && caixaBotao && !sobrepoe && caixaBotao.x + caixaBotao.width <= 390, { larguraOk, caixaBotao, caixaTag });
  await linhaCel.screenshot({ path: path.join(PASTA, "w1124-linha-celular.png") });
  await linhaCel.getByRole("button", { name: `Abrir WhatsApp de ${W1_NOME}` }).click();
  await cel.pagina.getByRole("link", { name: `Abrir conversa de ${W1_NOME} no WhatsApp` }).waitFor({ timeout: 20000 });
  await cel.pagina.getByRole("dialog").screenshot({ path: path.join(PASTA, "w1124-janela-celular.png") });
  conferir("celular: sem erros", !cel.erros.length, cel.erros);
  await cel.contexto.close();
}
conferir("Nutrição: nenhuma alteração de relatório, ciclo ou fila", estadoDoBanco() === antes, null);

// =================================================================================
// Treino
// =================================================================================
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Educador Teste W1124", email: EMAIL_EDUCADOR, senha: "inicial-123", cref: "000555-G/SP" });
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Outra Educadora W1124", email: EMAIL_OUTRO, senha: "inicial-123", cref: "000666-G/SP" });
sql(`update users set must_change_password = false where email in ('${EMAIL_EDUCADOR}', '${EMAIL_OUTRO}');`);
const EDUCADOR = sql(`select id from users where email = '${EMAIL_EDUCADOR}';`);
const e = await sessao(EMAIL_EDUCADOR, "inicial-123");
const A_NOME = "Ágata Lima W1124";
const B_NOME = "Bruno Reis W1124";
const A = (await api(e.pagina, "/api/treino/alunos", "POST", { nome: A_NOME, email: EMAILS_ALUNOS[0], senha: "inicial-123" })).corpo?.id;
const BB = (await api(e.pagina, "/api/treino/alunos", "POST", { nome: B_NOME, email: EMAILS_ALUNOS[1], senha: "inicial-123" })).corpo?.id;
conferir("cenário: dois alunos do educador", Boolean(A && BB), { A, BB });

// Semanas fechadas (domingo a sábado): S1 e S2 = a mais recente.
const DOMINGO = d(hoje, -(dia % 7));
const S2 = d(DOMINGO, -7);
const S1 = d(DOMINGO, -14);
sql(`update patients set phone = '(31) 99876-5432' where id = '${A}';
     update patients set phone = '(41) 91234-5678' where id = '${BB}';
     insert into treino_acompanhamentos (patient_id, profissional_id, adesao_minima, inicio, ativo) values
       ('${A}', '${EDUCADOR}', 60, '${S1}', true), ('${BB}', '${EDUCADOR}', 60, '${S1}', true)
       on conflict (patient_id, profissional_id) do update set ativo = true, inicio = excluded.inicio;
     insert into treino_relatorios (patient_id, profissional_id, semana_inicio, semana_fim, dados, sem_registros, adesao, adesao_minima, modalidade) values
       ('${A}', '${EDUCADOR}', '${S1}', '${S1}'::date + 6, '{}', true, null, 60, 'musculacao'),
       ('${A}', '${EDUCADOR}', '${S2}', '${S2}'::date + 6, '{}', true, null, 60, 'musculacao'),
       ('${BB}', '${EDUCADOR}', '${S1}', '${S1}'::date + 6, '{}', false, 20, 60, 'musculacao'),
       ('${BB}', '${EDUCADOR}', '${S2}', '${S2}'::date + 6, '{}', false, 20, 60, 'musculacao');`);
const treino = (pagina, aluno, modalidade = "musculacao") => api(pagina, `/api/treino/relatorios/whatsapp?aluno=${aluno}&modalidade=${modalidade}`);

const painel = (await api(e.pagina, "/api/treino/relatorios")).corpo;
const atA = painel?.atencao.find((x) => x.patient_id === A);
const atB = painel?.atencao.find((x) => x.patient_id === BB);
conferir(
  "cenário: os dois com devolutiva pendente; atenção por falta de registros (Ágata) e por baixa adesão (Bruno)",
  painel?.pendentes.some((p) => p.patient_id === A) && painel.pendentes.some((p) => p.patient_id === BB) &&
    atA?.causas.join() === "sem_registros" && atB?.causas.join() === "baixa_adesao",
  painel
);

r = await treino(e.pagina, A);
const dm = `${S2.slice(8, 10)}/${S2.slice(5, 7)}`;
conferir(
  "sem registros: texto da SPEC com a semana mais recente da pendência e o telefone do aluno",
  r.corpo?.estado === "pronto" && numero(r.corpo.link) === "5531998765432" && texto(r.corpo.link) === mensagemDeTreinoSemRegistros(A_NOME, S2) &&
    r.corpo.mensagem.startsWith(`Olá, Ágata! Tudo bem? Não encontrei registros dos seus treinos referentes à semana de ${dm} no aplicativo.`) && r.corpo.fichaUrl === null,
  r
);
r = await treino(e.pagina, BB);
conferir("baixa adesão não vira falta de registros", r.corpo?.estado === "nao_aplicavel" && !r.corpo.mensagem, r);
r = await treino(e.pagina, A, "corrida");
conferir("modalidade sem pendência: sem mensagem", r.corpo?.estado === "nao_aplicavel", r);
conferir("modalidade inválida: 404", (await treino(e.pagina, A, "natacao")).status === 404, null);
sql(`insert into treino_pausas (patient_id, inicio, fim, motivo) values ('${A}', '${S2}', '${S2}'::date + 6, 'Teste W1124');`);
r = await treino(e.pagina, A);
conferir("pausa registrada: semana não conta, sem mensagem", r.corpo?.estado === "nao_aplicavel", r);
sql(`delete from treino_pausas where patient_id = '${A}';`);
sql(`update patients set phone = null where id = '${A}';`);
r = await treino(e.pagina, A);
conferir("educador sem telefone do aluno: cópia, sem ficha (só a clínica corrige)", r.corpo?.estado === "sem_telefone" && r.corpo.fichaUrl === null && !("link" in r.corpo), r);
sql(`update patients set phone = '(31) 99876-5432' where id = '${A}';`);

const o = await sessao(EMAIL_OUTRO, "inicial-123");
const doOutro = await treino(o.pagina, A);
conferir("outro educador, sem vínculo: 404, sem contato", doOutro.status === 404 && !doOutro.corpo?.mensagem, doOutro);
const doAdmin = await treino(n.pagina, A);
conferir("administrador fora da pendência: nenhum contato exposto", !doAdmin.corpo?.link && !doAdmin.corpo?.mensagem, doAdmin);
conferir("paciente conectado: recusado", [401, 403].includes((await treino(pac.pagina, A)).status), null);
// Aluno de educador: a rota da Nutrição não expõe o contato.
const dono = sql(`select coalesce(educador_dono_id::text, '') from patients where id = '${A}';`);
if (dono) {
  const CA = ciclo(A, d(SEG, -14));
  conferir("Nutrição: ciclo de paciente fora da clínica dá 404", (await nutricao(n.pagina, CA, d(SEG, -7))).status === 404, null);
}

// Tela do Treino.
const t = e.pagina;
await t.goto(`${B}/treino`, { waitUntil: "networkidle" });
const atencao = t.locator('section[aria-label="Lista de atenção"]');
await atencao.getByText(A_NOME).waitFor({ timeout: 20000 });
const botaoA = atencao.locator("li", { hasText: A_NOME }).getByRole("button", { name: `Abrir WhatsApp de ${A_NOME}` });
conferir(
  "lista de atenção: botão só para a falta de registros e fora do link da ficha",
  (await botaoA.count()) === 1 && (await botaoA.evaluate((b) => !b.closest("a"))) &&
    !(await atencao.locator("li", { hasText: B_NOME }).getByRole("button").count()),
  null
);
conferir(
  "devolutiva pendente do profissional não ganha botão de cobrança",
  !(await t.locator('section[aria-label="Relatórios semanais pendentes"]').getByRole("button", { name: /WhatsApp/ }).count()),
  null
);
const urlAntes = t.url();
await botaoA.click();
const janelaA = t.getByRole("dialog", { name: `WhatsApp de ${A_NOME}` });
const linkA = janelaA.getByRole("link", { name: `Abrir conversa de ${A_NOME} no WhatsApp` });
await linkA.waitFor({ timeout: 20000 });
conferir("o clique no WhatsApp não abre a ficha do aluno", t.url() === urlAntes, t.url());
conferir("janela do Treino com a semana da pendência", texto(await linkA.getAttribute("href")).includes(`semana de ${dm}`), null);
await janelaA.screenshot({ path: path.join(PASTA, "w1124-janela-treino.png") });
await t.keyboard.press("Escape");
await atencao.screenshot({ path: path.join(PASTA, "w1124-lista-atencao.png") });

conferir("telas sem erro", !n.erros.length && !e.erros.length && !o.erros.length && !pac.erros.length, [...n.erros, ...e.erros, ...o.erros, ...pac.erros]);

await navegador.close();
limpar();
concluido = true;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
