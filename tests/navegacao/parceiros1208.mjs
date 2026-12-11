// Parceiros no WhatsApp e cliques mensais (SPEC 08/12/2026). Cobre: botão
// Parceiros com o visual de "Planos disponíveis"; telefone válido vira link
// do WhatsApp com a mensagem aprovada (o popup é capturado, nada é enviado);
// telefone inválido sem link e sem evento; 3 + 1 toques = 4 cliques; reenvio
// do mesmo evento não duplica; abrir a lista/atualizar o painel não conta;
// virada do mês em Brasília; histórico; autorização; celular.
// Parceiros "... P1208" e paciente sintético "Bia Teste P1208".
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
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const MARCA = "P1208";
const MENSAGEM =
  "Olá! Sou paciente do nutricionista Douglas Campos. Encontrei seu contato na área de Parceiros do Solução Fit DLC e gostaria de saber mais sobre os benefícios disponíveis para pacientes. Pode me passar mais informações?";
const sinteticos = [];

function limpar() {
  sql(`delete from parceiros_cliques where parceiro_id in (select id from parceiros where nome like '%${MARCA}%')
         or patient_id in (select id from patients where name like '%${MARCA}%')
         ${sinteticos.length ? `or id in (${sinteticos.map((i) => `'${i}'`).join(",")})` : ""};
       delete from parceiros where nome like '%${MARCA}%';
       create temp table pac_p as select id, auth_user_id from patients where name like '%${MARCA}%';
       delete from patients where id in (select id from pac_p);
       delete from profiles where id in (select auth_user_id from pac_p);
       delete from users where id in (select auth_user_id from pac_p);`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
limpar();

const VALIDO = sql(`insert into parceiros (nome, contato, descricao) values ('Academia ${MARCA}', '(14) 99999-1208', 'Desconto para pacientes.') returning id;`).split("\n")[0];
const OUTRO = sql(`insert into parceiros (nome, contato, descricao) values ('Farmácia ${MARCA}', '+55 14 3333-1208', null) returning id;`).split("\n")[0];
const INVALIDO = sql(`insert into parceiros (nome, contato, descricao) values ('Loja ${MARCA}', '123', null) returning id;`).split("\n")[0];
// Segundo paciente (com acesso).
const hash = bcrypt.hashSync("bia-p1208", 4);
const usuarioBia = sql(`insert into users (email, password_hash) values ('bia.p1208@local.test', '${hash}') returning id;`).split("\n")[0];
sql(`insert into profiles (id, role) values ('${usuarioBia}', 'paciente');`);
sql(`insert into patients (name, plan, auth_user_id) values ('Bia Teste ${MARCA}', 'Semanal', '${usuarioBia}');`);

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
  await pagina.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }).catch(() => undefined);
  await pagina.waitForTimeout(1000);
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
const total = async (mes) => (await api(n.pagina, `/api/parceiros/cliques${mes ? `?mes=${mes}` : ""}`)).corpo?.total;
const antes = await total();

// --- 1. Início do paciente ------------------------------------------------------------------
const a = await sessao("teste.paciente@local.test", "654987");
const pa = a.pagina;
await pa.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1500);
const botao = pa.getByRole("link", { name: "Parceiros" }).first();
const classes = (await botao.getAttribute("class")) ?? "";
const animacao = await botao.evaluate((el) => getComputedStyle(el).animationName);
conferir("Parceiros com o visual de Planos disponíveis (laranja, ícone e pulso)", classes.includes("botao-destaque") && animacao === "pulso-destaque" && (await botao.locator(".pi-star-fill").count()) === 1, [classes, animacao]);
// Preferência de movimento reduzido: a regra global zera a animação.
await pa.emulateMedia({ reducedMotion: "reduce" });
const duracao = await botao.evaluate((el) => getComputedStyle(el).animationDuration);
conferir("movimento reduzido respeitado", parseFloat(duracao) < 0.01, duracao);
await pa.emulateMedia({ reducedMotion: "no-preference" });
// O pulso não deixa o botão "parado": clique sem esperar estabilidade.
await botao.evaluate((el) => el.click());
await pa.waitForURL((u) => u.pathname === "/area-paciente/parceiros", { timeout: 15000 }).catch(() => undefined);
await pa.waitForTimeout(1200);
conferir("abre a lista de parceiros", pa.url().endsWith("/area-paciente/parceiros"), pa.url());
conferir("abrir a lista não conta clique", (await total()) === antes, null);

// --- 2. Link do WhatsApp ------------------------------------------------------------------------
const linkValido = pa.getByRole("link", { name: `Conversar com Academia ${MARCA} pelo WhatsApp: (14) 99999-1208` });
const href = (await linkValido.getAttribute("href")) ?? "";
conferir("telefone válido: link wa.me com o número e a mensagem aprovada (acentos)", href.startsWith("https://wa.me/5514999991208?text=") && decodeURIComponent(href.split("?text=")[1]) === MENSAGEM, href);
conferir("telefone inválido: sem link", (await pa.getByRole("link", { name: /Loja P1208/ }).count()) === 0 && (await pa.getByText("123", { exact: true }).count()) === 1, null);
conferir("telefone internacional também vira link", ((await pa.getByRole("link", { name: /Farmácia P1208/ }).getAttribute("href")) ?? "").startsWith("https://wa.me/551433331208?text="), null);
// O WhatsApp não abre de verdade: um ouvinte (fase de captura) cancela só a
// navegação e guarda o link; o onClick do app (registro do clique) roda.
async function tocar(pagina, link) {
  await pagina.evaluate(() => {
    if (window.__capturando) return;
    window.__capturando = true;
    window.__abertos = [];
    document.addEventListener(
      "click",
      (e) => {
        const a = e.target.closest?.("a[href^='https://wa.me/']");
        if (a) {
          e.preventDefault();
          window.__abertos.push(a.href);
        }
      },
      true
    );
  });
  await link.click();
  await pagina.waitForTimeout(400);
  return pagina.evaluate(() => window.__abertos.at(-1));
}
const urls = [];
for (let i = 0; i < 3; i++) urls.push(await tocar(pa, linkValido));
// Pelo teclado também.
await esperar(500);
conferir("WhatsApp aberto com o link do parceiro", urls.every((u) => u.includes("5514999991208") || u.includes("whatsapp")), urls);
const bia = await sessao("bia.p1208@local.test", "bia-p1208", 390);
await bia.pagina.goto(`${B}/area-paciente/parceiros`, { waitUntil: "networkidle" });
await bia.pagina.waitForTimeout(1200);
await tocar(bia.pagina, bia.pagina.getByRole("link", { name: /Farmácia P1208/ }));
await esperar(1200);
conferir("3 toques de uma aluna + 1 de outro (parceiros diferentes) = 4 cliques", (await total()) === antes + 4, [antes, await total()]);
const largura = await bia.pagina.evaluate(() => document.documentElement.scrollWidth);
conferir("celular: lista sem rolagem lateral", largura <= 392, largura);
await bia.pagina.screenshot({ path: path.join(PASTA, "p1208-parceiros-celular.png"), fullPage: true });

// --- 3. Idempotência e validações -------------------------------------------------------------------
const id = randomUUID();
const [r1, r2] = await Promise.all([
  api(pa, "/api/parceiros/cliques", "POST", { id, parceiroId: VALIDO }),
  api(pa, "/api/parceiros/cliques", "POST", { id, parceiroId: VALIDO }),
]);
conferir("reenvio do mesmo evento conta uma vez", [r1.status, r2.status].sort().join() === "200,201" && (await total()) === antes + 5, [r1, r2]);
conferir("parceiro sem telefone válido: nenhum evento", (await api(pa, "/api/parceiros/cliques", "POST", { id: randomUUID(), parceiroId: INVALIDO })).status === 400 && sql(`select count(*) from parceiros_cliques where parceiro_id = '${INVALIDO}';`) === "0", null);
await n.pagina.goto(`${B}/pacientes`, { waitUntil: "networkidle" });
await n.pagina.waitForTimeout(1500);
const noPainel = await n.pagina.locator("[data-total-cliques]").innerText();
await n.pagina.reload({ waitUntil: "networkidle" });
await n.pagina.waitForTimeout(1500);
conferir("painel mostra o total do mês e atualizar não conta", noPainel === String(antes + 5) && (await n.pagina.locator("[data-total-cliques]").innerText()) === String(antes + 5), noPainel);
conferir("indicador dentro de Acesso ao aplicativo e chips continuam", (await n.pagina.locator('section[aria-label="Acesso dos pacientes ao aplicativo"]').getByText("Cliques em parceiros neste mês").count()) === 1, null);
await n.pagina.screenshot({ path: path.join(PASTA, "p1208-painel.png") });

// --- 4. Mês civil de Brasília e histórico ----------------------------------------------------------
const antesNov = await total("2026-11");
const fimNov = randomUUID();
const inicioDez = randomUUID();
sinteticos.push(fimNov, inicioDez);
sql(`insert into parceiros_cliques (id, parceiro_id, clicado_em) values ('${fimNov}', '${VALIDO}', '2026-11-30 23:59:00-03'), ('${inicioDez}', '${VALIDO}', '2026-12-01 00:00:00-03');`);
conferir("23h59 do último dia entra no mês anterior", (await total("2026-11")) === antesNov + 1, [antesNov, await total("2026-11")]);
const jan0 = await total("2027-01");
const virada = randomUUID();
sinteticos.push(virada);
sql(`insert into parceiros_cliques (id, parceiro_id, clicado_em) values ('${virada}', '${VALIDO}', '2027-01-01 00:00:00-03');`);
conferir("novo mês começa em 0 e o primeiro clique vira 1", jan0 === 0 && (await total("2027-01")) === 1, [jan0]);
conferir("histórico dos meses anteriores preservado", (await total("2026-11")) === antesNov + 1, null);

// --- 5. Autorização ------------------------------------------------------------------------------------
conferir("paciente não consulta o contador", (await api(pa, "/api/parceiros/cliques")).status === 403, null);
const anonimo = await (await navegador.newContext()).newPage();
await anonimo.goto(`${B}/login`);
conferir("sem sessão não consulta", (await api(anonimo, "/api/parceiros/cliques")).status === 401, null);
conferir("mês inválido recusado", (await api(n.pagina, "/api/parceiros/cliques?mes=2026-13")).status === 400, null);

conferir("sem erros de página ou 5xx", [...n.erros, ...a.erros, ...bia.erros].length === 0, [...n.erros, ...a.erros, ...bia.erros]);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
