// Frequência dos relatórios (SPEC 09/12/2026). Paciente sintético "Mariana
// Teste F1209" (plano Semanal, sem ciclo ativo: o cartão de renovação
// aparece). Cobre: explicação antes das opções; confirmação "de X para Y";
// cancelar, falha e mesma opção sem aviso; troca Semanal→Mensal e
// Mensal→Quinzenal com um aviso cada; requisição repetida sem duplicar;
// Abrir leva à ficha; Marcar como visto persiste; só nutricionistas recebem;
// regras de plano, ciclo e pagamento preservadas; celular.
import { chromium } from "playwright-core";
import bcrypt from "bcryptjs";
import { fecharBalaoDoAparelho } from "./balaoDoAparelho.mjs";
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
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
const NOME = "Mariana Teste F1209";
const EMAIL = "mariana.f1209@local.test";

function limpar() {
  sql(`set session_replication_role = replica;
       create temp table pac_f as select id, auth_user_id from patients where name = '${NOME}';
       delete from notificacoes_profissionais where patient_id in (select id from pac_f);
       delete from renewal_requests where patient_id in (select id from pac_f);
       delete from patients where id in (select id from pac_f);
       delete from profiles where id in (select auth_user_id from pac_f);
       delete from users where email = '${EMAIL}';
       set session_replication_role = origin;`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
limpar();

const usuario = sql(`insert into users (email, password_hash) values ('${EMAIL}', '${bcrypt.hashSync("mariana-f1209", 4)}') returning id;`).split("\n")[0];
sql(`insert into profiles (id, role) values ('${usuario}', 'paciente');`);
const P = sql(`insert into patients (name, plan, auth_user_id) values ('${NOME}', 'Semanal', '${usuario}') returning id;`).split("\n")[0];
const NUTRI = sql("select id from users where email = 'teste.nutri@local.test';");
// Avisos de frequência do nutricionista de teste (cada nutricionista recebe o seu).
const avisos = () => sql(`select count(*) from notificacoes_profissionais where patient_id = '${P}' and tipo = 'frequencia' and usuario_id = '${NUTRI}';`);
const pedidos = () => sql(`select count(*) || '|' || coalesce(max(requested_plan), '-') from renewal_requests where patient_id = '${P}' and status = 'pendente';`);
const ciclosAntes = sql(`select count(*) from diet_cycles where patient_id = '${P}';`);
const pagamentosAntes = sql(`select count(*) from payments where patient_id = '${P}';`);

async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  const pagina = await contexto.newPage();
  await fecharBalaoDoAparelho(pagina);
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/") && r.status() >= 500 && !url.includes("/frequencia")) erros.push(`${r.status()} ${url}`);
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
      const r = await fetch(u, { method: m, headers: { "Content-Type": "application/json" }, body: c ? JSON.stringify(c) : undefined });
      return { status: r.status, corpo: await r.json().catch(() => null) };
    },
    [url, metodo, corpo]
  );

const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
const naoLidosAntes = (await api(n.pagina, "/api/avisos")).corpo.naoLidos;

const m = await sessao(EMAIL, "mariana-f1209");
const pm = m.pagina;
await pm.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await pm.waitForTimeout(1500);
await pm.getByRole("button", { name: "Renovar acompanhamento" }).click();
const secao = pm.locator('section[aria-label="Frequência dos relatórios"]');
await secao.waitFor({ timeout: 10000 });
await pm.waitForTimeout(600);
const texto = await secao.innerText();
const pExplicacao = texto.indexOf("Semanal, quinzenal e mensal indicam a frequência dos seus relatórios");
const pOpcoes = texto.indexOf("Você preenche um relatório a cada semana.");
conferir("título, explicação antes das opções e descrições", texto.startsWith("Frequência dos relatórios") && pExplicacao > 0 && pExplicacao < pOpcoes && texto.includes("a cada 15 dias") && texto.includes("uma vez por mês") && texto.includes("Frequência atual: Semanal"), texto.slice(0, 400));

// Cancelar não muda nada.
await secao.getByRole("radio", { name: /^Mensal/ }).click();
conferir("confirmação de X para Y antes de salvar", (await secao.getByText("Você está mudando de relatórios semanais para relatórios mensais.").count()) === 1 && (await secao.getByRole("button", { name: "Confirmar mudança na frequência dos relatórios" }).count()) === 1, null);
await pm.screenshot({ path: path.join(PASTA, "f1209-confirmacao.png"), fullPage: true });
await secao.getByRole("button", { name: "Cancelar" }).first().click();
await pm.waitForTimeout(500);
conferir("cancelar: nenhum pedido e nenhum aviso", pedidos() === "0|-" && avisos() === "0", [pedidos(), avisos()]);

// Falha no salvamento: erro e nada muda.
await pm.getByRole("button", { name: "Renovar acompanhamento" }).click();
await secao.getByRole("radio", { name: /^Mensal/ }).click();
await pm.route("**/api/area-paciente/frequencia", (rota) =>
  rota.request().method() === "POST" ? rota.fulfill({ status: 500, contentType: "application/json", body: '{"erro":"Falha simulada."}' }) : rota.continue()
);
await secao.getByRole("button", { name: "Confirmar mudança na frequência dos relatórios" }).click();
await pm.waitForTimeout(800);
conferir("falha: erro mostrado, frequência e contador iguais", (await secao.getByText("Falha simulada.").count()) === 1 && pedidos() === "0|-" && avisos() === "0", null);
await pm.unroute("**/api/area-paciente/frequencia");

// Semanal -> Mensal.
await secao.getByRole("button", { name: "Confirmar mudança na frequência dos relatórios" }).click();
await pm.getByText("Frequência dos relatórios pedida: Mensal").waitFor({ timeout: 10000 }).catch(() => undefined);
const aviso1 = sql(`select corpo from notificacoes_profissionais where patient_id = '${P}' and tipo = 'frequencia' and usuario_id = '${NUTRI}' limit 1;`);
conferir("troca salva: pedido Mensal e aviso com os valores", pedidos() === "1|Mensal" && aviso1 === "Mariana alterou a frequência dos relatórios de Semanal para Mensal.", [pedidos(), aviso1]);
conferir("tela mostra o estado devolvido pelo servidor", (await pm.getByText("Frequência dos relatórios pedida: Mensal").count()) === 1, null);
const naoLidos1 = (await api(n.pagina, "/api/avisos")).corpo.naoLidos;
// +1 da frequência e +1 do pedido de renovação (aviso que já existia).
conferir("contador do nutricionista: aviso de frequência (+ o de renovação de antes)", naoLidos1 === naoLidosAntes + 2 && sql(`select count(*) from notificacoes_profissionais where patient_id = '${P}' and tipo = 'renovacao' and usuario_id = '${NUTRI}';`) === "1", [naoLidosAntes, naoLidos1]);

// Mensal -> Quinzenal (troca sucessiva).
await pm.getByRole("button", { name: "Alterar frequência" }).click();
await secao.getByRole("radio", { name: /^Quinzenal/ }).click();
conferir("segunda confirmação com a frequência pedida", (await secao.getByText("Você está mudando de relatórios mensais para relatórios quinzenais.").count()) === 1, null);
await secao.getByRole("button", { name: "Confirmar mudança na frequência dos relatórios" }).click();
await pm.getByText("Frequência dos relatórios pedida: Quinzenal").waitFor({ timeout: 10000 }).catch(() => undefined);
conferir("segunda troca: outro aviso com Mensal → Quinzenal", avisos() === "2" && sql(`select count(*) from notificacoes_profissionais where patient_id = '${P}' and usuario_id = '${NUTRI}' and corpo like '%de Mensal para Quinzenal.';`) === "1" && pedidos() === "1|Quinzenal", [avisos(), pedidos()]);

// Mesma opção: nada de aviso.
await pm.getByRole("button", { name: "Alterar frequência" }).click();
await secao.getByRole("radio", { name: /^Quinzenal/ }).click();
await secao.getByRole("button", { name: "Confirmar frequência dos relatórios" }).click();
await pm.waitForTimeout(1000);
conferir("confirmar a mesma opção não avisa", avisos() === "2" && pedidos() === "1|Quinzenal", [avisos(), pedidos()]);

// Requisição repetida (mesma chave): uma troca, um aviso.
const chave = randomUUID();
const [r1, r2] = await Promise.all([
  api(pm, "/api/area-paciente/frequencia", "POST", { frequencia: "Semanal", chave }),
  api(pm, "/api/area-paciente/frequencia", "POST", { frequencia: "Semanal", chave }),
]);
conferir("requisição repetida mantém um único aviso", r1.status === 200 && r2.status === 200 && avisos() === "3" && pedidos() === "1|Semanal", [avisos(), pedidos()]);
conferir("frequência inválida recusada", (await api(pm, "/api/area-paciente/frequencia", "POST", { frequencia: "Anual", chave: randomUUID() })).status === 400, null);

// --- Central do nutricionista -----------------------------------------------------------
const lista = (await api(n.pagina, "/api/avisos")).corpo;
const doPaciente = lista.avisos.filter((a) => a.tipo === "frequencia" && a.titulo === NOME);
conferir("avisos com nome, troca e data/hora", doPaciente.length === 3 && doPaciente.every((a) => a.criada_em && !a.lido_em), doPaciente);
await n.pagina.goto(`${B}/avisos/${doPaciente[0].id}`, { waitUntil: "networkidle" });
conferir("Abrir leva à ficha do paciente", n.pagina.url().endsWith(`/pacientes/${P}`), n.pagina.url());
const marcado = await api(n.pagina, `/api/avisos/${doPaciente[1].id}`, "PATCH", { acao: "marcar_como_visto" });
await n.pagina.reload({ waitUntil: "networkidle" });
const depois = (await api(n.pagina, "/api/avisos")).corpo;
// 1 renovação + 3 frequências, menos o aberto e o marcado.
conferir("Marcar como visto reduz o contador e fica no histórico", marcado.status === 200 && depois.naoLidos === naoLidosAntes + 2 && depois.avisos.some((a) => a.id === doPaciente[1].id && a.lido_em), depois.naoLidos);
conferir("só nutricionistas recebem o aviso", sql(`select count(*) from notificacoes_profissionais n join profiles pr on pr.id = n.usuario_id where n.patient_id = '${P}' and n.tipo = 'frequencia' and pr.role <> 'nutricionista';`) === "0", null);

// --- Regras preservadas ------------------------------------------------------------------
conferir("plano, ciclo e pagamento sem mudança (vale no próximo ciclo)", sql(`select plan from patients where id = '${P}';`) === "Semanal" && sql(`select count(*) from diet_cycles where patient_id = '${P}';`) === ciclosAntes && sql(`select count(*) from payments where patient_id = '${P}';`) === pagamentosAntes, null);

// --- Celular -----------------------------------------------------------------------------
const cel = await sessao(EMAIL, "mariana-f1209", 390);
await cel.pagina.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await cel.pagina.waitForTimeout(1500);
await cel.pagina.getByRole("button", { name: "Alterar frequência" }).click();
const s2 = cel.pagina.locator('section[aria-label="Frequência dos relatórios"]');
await s2.waitFor({ timeout: 10000 });
const t2 = await s2.innerText();
const largura = await cel.pagina.evaluate(() => document.documentElement.scrollWidth);
conferir("celular: explicação antes das opções e sem rolagem lateral", t2.indexOf("indicam a frequência") < t2.indexOf("a cada semana") && largura <= 392, largura);
await cel.pagina.screenshot({ path: path.join(PASTA, "f1209-celular.png"), fullPage: true });
await cel.contexto.close();

conferir("sem erros de página ou 5xx", [...n.erros, ...m.erros].length === 0, [...n.erros, ...m.erros]);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
