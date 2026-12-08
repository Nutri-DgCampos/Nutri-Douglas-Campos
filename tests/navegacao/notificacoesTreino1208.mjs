// Central de notificações do Treino (SPEC 08/12/2026, parte 2). Cobre:
// educador com sino e contador; anamnese de treino respondida gera um aviso
// (rascunho não gera) com aluno, evento e horário; Abrir leva à ficha
// respondida e marca como lido; Marcar como visto reduz o contador e
// persiste; relatório semanal de treino gera aviso que abre o relatório, sem
// duplicar ao reprocessar; leitura individual por educador; sem vínculo, o
// aviso some e não pode ser lido nem aberto; Configurar do Treino; Nutrição
// como antes; celular. Dados sintéticos "... N1208".
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const B = "http://localhost:3100";
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
const navegador = await chromium.launch({ channel: "msedge", headless: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 700)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const EMAIL_E1 = "teste.educador.n1208@local.test";
const EMAIL_E2 = "teste.educador2.n1208@local.test";
const NOME = "Aluna Teste N1208";

function limpar() {
  sql(`set session_replication_role = replica;
       delete from notificacoes_profissionais where patient_id in (select id from patients where name = '${NOME}')
          or usuario_id in (select id from users where email in ('${EMAIL_E1}', '${EMAIL_E2}'));
       delete from treino_relatorios where patient_id in (select id from patients where name = '${NOME}');
       delete from treino_acompanhamentos where patient_id in (select id from patients where name = '${NOME}');
       delete from anamneses where patient_id in (select id from patients where name = '${NOME}');
       delete from treino_vinculos where patient_id in (select id from patients where name = '${NOME}');
       delete from patients where name = '${NOME}';
       delete from educadores_fisicos where usuario_id in (select id from users where email in ('${EMAIL_E1}', '${EMAIL_E2}'));
       delete from profiles where id in (select id from users where email in ('${EMAIL_E1}', '${EMAIL_E2}'));
       delete from users where email in ('${EMAIL_E1}', '${EMAIL_E2}');
       set session_replication_role = origin;`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
limpar();

async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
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
  await pagina.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }).catch(() => undefined);
  await pagina.waitForTimeout(1200);
  return { contexto, pagina, erros };
}
const api = (pagina, url, metodo = "GET", corpo) =>
  pagina.evaluate(
    async ([u, m, c]) => {
      const r = await fetch(u, { method: m, headers: { "Content-Type": "application/json" }, body: c ? JSON.stringify(c) : undefined, redirect: "manual" });
      return { status: r.status, corpo: await r.json().catch(() => null) };
    },
    [url, metodo, corpo]
  );

// --- Preparação -------------------------------------------------------------------------
const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Educador Teste N1208", email: EMAIL_E1, senha: "inicial-123", cref: "000777-G/SP" });
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Educadora Teste N1208", email: EMAIL_E2, senha: "inicial-123", cref: "000888-G/SP" });
sql(`update users set must_change_password = false where email in ('${EMAIL_E1}', '${EMAIL_E2}');`);
const E1 = sql(`select id from users where email = '${EMAIL_E1}';`);
const E2 = sql(`select id from users where email = '${EMAIL_E2}';`);
const A = sql(`insert into patients (name, plan) values ('${NOME}', 'Semanal') returning id;`).split("\n")[0];
sql(`insert into treino_vinculos (patient_id, profissional_id, criado_por) values ('${A}', '${E1}', '${E1}'), ('${A}', '${E2}', '${E2}');`);
const nutriAntes = (await api(n.pagina, "/api/avisos")).corpo?.naoLidos;

const e1 = await sessao(EMAIL_E1, "inicial-123");
const p1 = e1.pagina;
await p1.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await p1.waitForTimeout(1200);
const sinoLateral = p1.locator("aside.menu-lateral").getByRole("button", { name: /^Notificações/ });
conferir("barra lateral do Treino com Notificações e contador zerado", (await sinoLateral.isVisible()) && (await sinoLateral.getAttribute("aria-label")) === "Notificações", await sinoLateral.getAttribute("aria-label").catch(() => null));

// --- 1. Anamnese de treino ------------------------------------------------------------------
const AN = sql(`insert into anamneses (patient_id, titulo, perguntas, modulo, criado_por, status) values ('${A}', 'Anamnese do treino N1208', '[]'::jsonb, 'treino', '${E1}', 'rascunho') returning id;`).split("\n")[0];
sql(`update anamneses set enviado_em = now(), paciente_editou_em = now() where id = '${AN}';`);
conferir("rascunho do aluno não gera aviso", sql(`select count(*) from notificacoes_profissionais where referencia_id = '${AN}';`) === "0", null);
sql(`update anamneses set respondido_em = now() where id = '${AN}';`);
const L1 = await api(p1, "/api/avisos");
const avisoAn = L1.corpo?.avisos?.find((a) => a.tipo === "anamnese");
conferir("anamnese concluída: um aviso com aluno e evento; contador 1", L1.corpo?.naoLidos === 1 && avisoAn?.titulo === NOME && avisoAn?.corpo === "Enviou a anamnese.", L1.corpo);
conferir("aviso só para quem enviou a anamnese", (await api((await sessao(EMAIL_E2, "inicial-123")).pagina, "/api/avisos")).corpo?.naoLidos === 0, null);
// Reprocessar (mesmo respondido_em) não duplica.
sql(`update anamneses set atualizado_em = now() where id = '${AN}';`);
conferir("reprocessar a anamnese não duplica", sql(`select count(*) from notificacoes_profissionais where referencia_id = '${AN}' and usuario_id = '${E1}';`) === "1", null);

await p1.reload({ waitUntil: "networkidle" });
await p1.waitForTimeout(1200);
conferir("contador na barra lateral", (await sinoLateral.getAttribute("aria-label")) === "Notificações, 1 não lida", await sinoLateral.getAttribute("aria-label"));
await sinoLateral.click();
const painel = p1.getByLabel("Notificações", { exact: true }).last();
await p1.getByText("Enviou a anamnese.").first().waitFor({ timeout: 10000 }).catch(() => undefined);
const textoPainel = await p1.locator(".p-overlaypanel").innerText().catch(() => "");
conferir("painel: aluno, evento, data/hora e indicador de novo", textoPainel.includes(NOME) && textoPainel.includes("Enviou a anamnese.") && /\d{2}\/\d{2}/.test(textoPainel) && textoPainel.includes("Não lida"), textoPainel.slice(0, 300));
conferir("Configurar leva às preferências do Treino", (await p1.locator(".p-overlaypanel").getByRole("link", { name: "Configurar" }).getAttribute("href")) === "/treino/configuracoes/notificacoes", null);
await p1.screenshot({ path: path.join(PASTA, "n1208-painel.png") });
await p1.locator(".p-overlaypanel").getByRole("link", { name: `Abrir: ${NOME}` }).click();
await p1.waitForURL((u) => u.pathname.includes(`/anamnese/${AN}`), { timeout: 20000 }).catch(() => undefined);
conferir("Abrir leva à ficha respondida no Treino", p1.url().endsWith(`/treino/alunos/${A}/anamnese/${AN}`), p1.url());
conferir("Abrir marca como lido", (await api(p1, "/api/avisos")).corpo?.naoLidos === 0, null);
void painel;

// --- 2. Relatório semanal ---------------------------------------------------------------------
sql(`insert into treino_acompanhamentos (patient_id, profissional_id, inicio) values ('${A}', '${E1}', current_date - 21);`);
await api(p1, "/api/treino/inicio");
await esperar(800);
await api(p1, "/api/treino/inicio");
const relatorios = sql(`select count(*) from treino_relatorios where patient_id = '${A}' and profissional_id = '${E1}';`);
const avisosRel = sql(`select count(*) from notificacoes_profissionais where patient_id = '${A}' and usuario_id = '${E1}' and tipo = 'relatorio_treino';`);
conferir("relatório da última semana: um aviso por relatório, sem duplicar ao reprocessar", Number(relatorios) >= 1 && avisosRel === "1", [relatorios, avisosRel]);
const L2 = await api(p1, "/api/avisos");
const avisoRel = L2.corpo?.avisos?.find((a) => a.tipo === "relatorio_treino");
conferir("aviso de relatório no sino", L2.corpo?.naoLidos === 1 && /Relatório semanal de musculação/.test(avisoRel?.corpo ?? ""), L2.corpo);

// Marcar como visto: reduz o contador, fica no histórico e persiste.
await p1.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await p1.waitForTimeout(1200);
await sinoLateral.click();
const marcarBotao = p1.locator(".p-overlaypanel").getByRole("button", { name: /^Marcar como visto/ }).first();
await marcarBotao.waitFor({ timeout: 10000 });
await p1.waitForTimeout(400);
await marcarBotao.click();
for (let i = 0; i < 20 && (await sinoLateral.getAttribute("aria-label")) !== "Notificações"; i++) await p1.waitForTimeout(250);
conferir("marcar como visto: contador zera e o item fica como Visto", (await sinoLateral.getAttribute("aria-label")) === "Notificações" && (await p1.locator(".p-overlaypanel").getByText("Visto").count()) >= 2, await sinoLateral.getAttribute("aria-label"));
await p1.reload({ waitUntil: "networkidle" });
await p1.waitForTimeout(1200);
conferir("estado de leitura persiste ao recarregar", (await sinoLateral.getAttribute("aria-label")) === "Notificações", null);
const destinoRel = sql(`select destino from notificacoes_profissionais where id = '${avisoRel.id}';`);
await p1.goto(`${B}/avisos/${avisoRel.id}`, { waitUntil: "networkidle" });
conferir("aviso de relatório abre o relatório certo", p1.url().endsWith(destinoRel) && destinoRel.startsWith("/treino/relatorios/"), [p1.url(), destinoRel]);

// --- 3. Leitura individual e autorização ---------------------------------------------------------
const e2 = await sessao(EMAIL_E2, "inicial-123");
conferir("outro educador não marca o aviso de E1", (await api(e2.pagina, `/api/avisos/${avisoAn.id}`, "PATCH", { acao: "marcar_como_visto" })).status === 404, null);
// Novo aviso para E1; E2 recebe o próprio (dedup por destinatário).
const AN2 = sql(`insert into anamneses (patient_id, titulo, perguntas, modulo, criado_por, status) values ('${A}', 'Anamnese 2 N1208', '[]'::jsonb, 'treino', '${E2}', 'rascunho') returning id;`).split("\n")[0];
sql(`update anamneses set enviado_em = now(), respondido_em = now() where id = '${AN2}';`);
const deE2 = (await api(e2.pagina, "/api/avisos")).corpo;
await api(e2.pagina, `/api/avisos/${deE2.avisos[0].id}`, "PATCH", { acao: "marcar_como_visto" });
conferir("leitura de E2 não muda a de E1", sql(`select count(*) from notificacoes_profissionais where usuario_id = '${E1}' and lido_em is null;`) === "0" && (await api(e2.pagina, "/api/avisos")).corpo.naoLidos === 0, null);
// Vínculo encerrado: some da lista e do contador; não marca nem abre.
sql(`update notificacoes_profissionais set lido_em = null where usuario_id = '${E1}';`);
sql(`update treino_vinculos set fim = now() where patient_id = '${A}' and profissional_id = '${E1}';`);
const semVinculo = (await api(p1, "/api/avisos")).corpo;
conferir("sem vínculo: avisos do aluno fora da lista e do contador", semVinculo.naoLidos === 0 && !semVinculo.avisos.some((a) => a.id === avisoAn.id), semVinculo);
conferir("sem vínculo: marcar como visto recusado", (await api(p1, `/api/avisos/${avisoAn.id}`, "PATCH", { acao: "marcar_como_visto" })).status === 404, null);
await p1.goto(`${B}/avisos/${avisoAn.id}`, { waitUntil: "networkidle" });
conferir("sem vínculo: abrir não leva à ficha", !p1.url().includes(`/anamnese/${AN}`) && sql(`select lido_em is null from notificacoes_profissionais where id = '${avisoAn.id}';`) === "t", p1.url());
sql(`update treino_vinculos set fim = null where patient_id = '${A}' and profissional_id = '${E1}';`);

// --- 4. Configurar e Nutrição -----------------------------------------------------------------------
await p1.goto(`${B}/treino/configuracoes/notificacoes`, { waitUntil: "networkidle" });
await p1.waitForTimeout(1000);
conferir("preferências do Treino: este aparelho e aparelhos cadastrados", (await p1.getByRole("heading", { name: "Este aparelho" }).count()) === 1 && (await p1.getByRole("heading", { name: "Aparelhos cadastrados" }).count()) === 1, null);
const nutriDepois = (await api(n.pagina, "/api/avisos")).corpo?.naoLidos;
conferir("central da Nutrição continua igual", nutriDepois === nutriAntes && (await n.pagina.goto(`${B}/nutricao/configuracoes/notificacoes`, { waitUntil: "networkidle" }), (await n.pagina.getByText("Avisos quando o paciente envia a anamnese").count()) === 1), [nutriAntes, nutriDepois]);

// --- 5. Celular ------------------------------------------------------------------------------------
const cel = await sessao(EMAIL_E1, "inicial-123", 390);
await cel.pagina.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await cel.pagina.waitForTimeout(1200);
const sinoBarra = cel.pagina.locator("header.barra-superior").getByRole("button", { name: /^Notificações/ });
await sinoBarra.click();
await cel.pagina.locator(".p-overlaypanel").getByText(NOME).first().waitFor({ timeout: 10000 }).catch(() => undefined);
const largura = await cel.pagina.evaluate(() => document.documentElement.scrollWidth);
conferir("celular: sino na barra superior, painel e sem rolagem lateral", (await sinoBarra.isVisible()) && (await cel.pagina.locator(".p-overlaypanel").getByText(NOME).count()) >= 1 && largura <= 392, largura);
await cel.pagina.screenshot({ path: path.join(PASTA, "n1208-celular.png") });
await cel.contexto.close();

conferir("sem erros de página ou 5xx", e1.erros.length === 0 && e2.erros.length === 0 && n.erros.length === 0, [...e1.erros, ...e2.erros, ...n.erros]);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
