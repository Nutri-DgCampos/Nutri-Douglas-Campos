// SPEC Semana atual no ciclo de acompanhamento (29/11/2026): o cartão da
// ficha mostra "Semana N" e o tempo até o término, pelas datas gravadas e o
// dia de Brasília, em vez do número histórico do ciclo. Só dados sintéticos
// (paciente "... S1129", criado e apagado aqui). Rode com o next dev na 3100.
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const B = "http://localhost:3100";
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 600)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
function limpar() {
  sql(`set session_replication_role = replica;
       delete from payments where patient_id in (select id from patients where name = 'Paciente S1129');
       delete from diet_cycles where patient_id in (select id from patients where name = 'Paciente S1129');
       delete from patients where name = 'Paciente S1129';`);
}
let concluido = false;
process.on("exit", () => {
  if (!concluido) limpar();
});
limpar();

const hoje = sql("select to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD');");
const P = sql("insert into patients (name, plan, payment_status) values ('Paciente S1129', 'Semanal', 'Ativo') returning id;").split("\n")[0];
// Ciclo nº 2 (renovação) iniciado há 7 dias: Semana 2; término em início + 33.
const C = sql(`set session_replication_role = replica;
  insert into diet_cycles (patient_id, start_date, end_date, followup_frequency, cycle_number, status)
  values ('${P}', '${hoje}'::date - 7, '${hoje}'::date + 26, 'Semanal', 2, 'ativo') returning id;`).split("\n").find((l) => /^[0-9a-f-]{36}$/.test(l));

const navegador = await chromium.launch({ channel: "msedge", headless: true });
async function sessao(largura) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  await pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
  await pagina.fill('input[type="email"]', "teste.nutri@local.test");
  await pagina.fill('input[type="password"]', "teste-nutri-123");
  await pagina.click('button[type="submit"]');
  await pagina.waitForTimeout(2500);
  return { pagina, erros };
}
const n = await sessao(1400);
const cartao = n.pagina.locator('[aria-label="Ciclo de acompanhamento"]');
const abrir = async () => {
  await n.pagina.goto(`${B}/pacientes/${P}`, { waitUntil: "networkidle" });
  await cartao.waitFor({ timeout: 20000 });
  return cartao.innerText();
};

let t = await abrir();
const fmt = (d) => d.split("-").reverse().join("/");
const inicio = sql(`select to_char('${hoje}'::date - 7, 'YYYY-MM-DD');`);
const termino = sql(`select to_char('${hoje}'::date + 26, 'YYYY-MM-DD');`);
conferir(
  "renovação (ciclo nº 2) há 7 dias: Semana 2, 3 semanas e 5 dias, datas reais, sem “Ciclo 2”",
  t.includes("Semana 2") && t.includes("Tempo até o término: 3 semanas e 5 dias") && t.includes(`Início: ${fmt(inicio)} · Término: ${fmt(termino)}`) && !t.includes("Ciclo 2") && t.includes("Ativo"),
  t
);
await cartao.screenshot({ path: path.join(PASTA, "s1129-cartao.png") });

sql(`update diet_cycles set start_date = '${hoje}'::date - 33, end_date = '${hoje}' where id = '${C}';`);
t = await abrir();
conferir("no dia do término: “Termina hoje” e a semana parcial (Semana 5)", t.includes("Semana 5") && t.includes("Termina hoje"), t);

sql(`update diet_cycles set start_date = '${hoje}'::date - 40, end_date = '${hoje}'::date - 7 where id = '${C}';`);
t = await abrir();
conferir("depois do término: “Prazo do ciclo encerrado”, sem Semana 6", t.includes("Prazo do ciclo encerrado") && !/Semana \d/.test(t), t);

sql(`update diet_cycles set start_date = '${hoje}'::date + 3, end_date = '${hoje}'::date + 36 where id = '${C}';`);
t = await abrir();
conferir("início futuro: “Início previsto em”, sem Semana 1 antecipada", t.includes(`Início previsto em ${fmt(sql(`select to_char('${hoje}'::date + 3, 'YYYY-MM-DD');`))}`) && !/Semana \d/.test(t), t);

sql(`set session_replication_role = replica; delete from diet_cycles where id = '${C}';`);
t = await abrir();
conferir("sem ciclo: “Sem acompanhamento vigente”", t.includes("Sem acompanhamento vigente"), t);

// Falha de consulta não vira "sem ciclo".
await n.pagina.route("**/api/dados", (r) => (r.request().postData()?.includes("diet_cycles") ? r.fulfill({ status: 500, body: "{}" }) : r.continue()));
t = await abrir();
conferir("falha de consulta: erro com nova tentativa (não é “sem ciclo”)", t.includes("Não foi possível carregar o ciclo") && t.includes("Tentar de novo"), t);
await n.pagina.unroute("**/api/dados");

const cel = await sessao(390);
sql(`set session_replication_role = replica; insert into diet_cycles (patient_id, start_date, end_date, followup_frequency, cycle_number, status) values ('${P}', '${hoje}', '${hoje}'::date + 33, 'Semanal', 1, 'ativo');`);
await cel.pagina.goto(`${B}/pacientes/${P}`, { waitUntil: "networkidle" });
const cartaoCel = cel.pagina.locator('[aria-label="Ciclo de acompanhamento"]');
await cartaoCel.waitFor({ timeout: 20000 });
conferir("celular: Semana 1 no primeiro dia, sem rolagem lateral", (await cartaoCel.innerText()).includes("Semana 1") && (await cel.pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)), await cartaoCel.innerText());
await cartaoCel.screenshot({ path: path.join(PASTA, "s1129-cartao-celular.png") });
conferir("sem erros de tela", !n.erros.length && !cel.erros.length, [...n.erros, ...cel.erros]);

await navegador.close();
limpar();
concluido = true;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
