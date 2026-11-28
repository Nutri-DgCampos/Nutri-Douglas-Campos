// SPEC Marcar notificações como vistas sem abrir (24/11/2026).
//
// Rota PATCH /api/avisos/[id] (sessão, origem, isolamento por conta,
// idempotência, contagem com mais de 30 avisos e aviso agrupado, nada além de
// lido_em muda) e o sino (barra e menu com o mesmo estado, foco, anúncio,
// carregamento por item, falha com e sem gravação, resposta antiga de
// consulta, duas abas, recarga, teclado, celular e o "Abrir" de sempre).
//
// Só dados sintéticos: avisos "Aviso V1124 ...", o paciente "Paciente V1124"
// e o usuário teste.educador.v1124@local.test, criados e apagados aqui. Os
// avisos entram como já enviados (status 'enviada'): nenhum push sai.
// Rode com o next dev na 3100 (LEIA-ME.md).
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
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 700)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));

const EMAIL_EDUCADOR = "teste.educador.v1124@local.test";
function limpar() {
  sql(`delete from notificacoes_profissionais where dedup_key like 'v1124:%';
       delete from patient_reports where patient_id in (select id from patients where name = 'Paciente V1124');
       delete from payments where patient_id in (select id from patients where name = 'Paciente V1124');
       delete from patients where name = 'Paciente V1124';
       delete from users where email = '${EMAIL_EDUCADOR}';`);
}
let concluido = false;
process.on("exit", () => {
  if (!concluido) limpar();
});
limpar();

const NUTRI = sql("select id from users where email = 'teste.nutri@local.test';");
const V = sql("insert into patients (name, plan) values ('Paciente V1124', 'Semanal') returning id;").split("\n")[0];
// Sem gatilhos nesta sessão do psql: o relatório não gera aviso nem push de verdade.
const RELATORIO = sql(`set session_replication_role = replica;
  insert into patient_reports (patient_id, general_notes, status) values ('${V}', 'Teste V1124', 'pendente') returning id;`)
  .split("\n")
  .find((l) => /^[0-9a-f-]{36}$/.test(l));

// 34 avisos não lidos do nutricionista de teste, os mais recentes da conta
// (o sino lista 30). O nº 0 é agrupado (quantidade 3).
const TOTAL = 34;
const valores = Array.from({ length: TOTAL }, (_, i) =>
  `('${NUTRI}', '${V}', 'relatorio', 'Aviso V1124 nº ${i}', 'Enviou o relatório.', '/alertas', '${RELATORIO}', 'v1124:${i}', 'enviada', now() + interval '1 day' - interval '${i} minutes', ${i === 0 ? 3 : 1})`
).join(",\n");
sql(`insert into notificacoes_profissionais (usuario_id, patient_id, tipo, titulo, corpo, destino, referencia_id, dedup_key, status, criada_em, quantidade) values ${valores};`);
const idDo = (i) => sql(`select id from notificacoes_profissionais where dedup_key = 'v1124:${i}';`);
const lidoDo = (i) => sql(`select coalesce(lido_em::text, '') from notificacoes_profissionais where dedup_key = 'v1124:${i}';`);
const naoLidasDoNutri = () => Number(sql(`select count(*) from notificacoes_profissionais where usuario_id = '${NUTRI}' and lido_em is null;`));
const outrosCampos = () =>
  sql(`select md5(string_agg(concat_ws('|', id, usuario_id, patient_id, tipo, titulo, corpo, destino, referencia_id, status, quantidade, criada_em), ',' order by id))
         from notificacoes_profissionais where dedup_key like 'v1124:%' and usuario_id = '${NUTRI}';`);
const camposAntes = outrosCampos();

const navegador = await chromium.launch({ channel: "msedge", headless: true });
async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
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
const marcar = (pagina, id, corpo = { acao: "marcar_como_visto" }) => api(pagina, `/api/avisos/${id}`, "PATCH", corpo);

const n = await sessao("teste.nutri@local.test", "teste-nutri-123");

// =================================================================================
// Rota
// =================================================================================
let antes = naoLidasDoNutri();
const lista = await api(n.pagina, "/api/avisos");
conferir("listar não marca nada; a contagem é a da conta inteira (mais que os 30 da lista)", naoLidasDoNutri() === antes && lista.corpo.naoLidos === antes && lista.corpo.avisos.length === 30 && antes >= TOTAL, { antes, n: lista.corpo?.naoLidos });

let r = await marcar(n.pagina, idDo(1));
const primeiraLeitura = lidoDo(1);
conferir("marcar como visto: 200, lido_em gravado e contagem do servidor", r.status === 200 && primeiraLeitura && r.corpo.aviso.id === idDo(1) && r.corpo.naoLidos === antes - 1 && r.corpo.naoLidos === naoLidasDoNutri(), r);
r = await marcar(n.pagina, idDo(1));
conferir("repetir não muda o primeiro horário nem a contagem", r.status === 200 && lidoDo(1) === primeiraLeitura && r.corpo.naoLidos === antes - 1, r);

// Agrupado conta como um registro (não pela quantidade).
r = await marcar(n.pagina, idDo(0));
conferir("aviso agrupado (quantidade 3) baixa a contagem em 1", r.corpo?.naoLidos === antes - 2 && naoLidasDoNutri() === antes - 2, r);

// Dois cliques ao mesmo tempo.
const [c1, c2] = await Promise.all([marcar(n.pagina, idDo(2)), marcar(n.pagina, idDo(2))]);
conferir("dois pedidos simultâneos: um só decremento e o mesmo horário", c1.status === 200 && c2.status === 200 && naoLidasDoNutri() === antes - 3 && c1.corpo.aviso.lido_em === c2.corpo.aviso.lido_em, [c1, c2]);

conferir("ação inválida: 400, nada muda", (await marcar(n.pagina, idDo(3), { acao: "excluir" })).status === 400 && !lidoDo(3), null);
conferir("corpo vazio: 400", (await api(n.pagina, `/api/avisos/${idDo(3)}`, "PATCH")).status === 400, null);
r = await marcar(n.pagina, idDo(3), { acao: "marcar_como_visto", titulo: "Trocado", destino: "https://exemplo.invalid", usuario_id: "x", lido_em: "2000-01-01" });
conferir("campos extras são ignorados: só a leitura muda", r.status === 200 && outrosCampos() === camposAntes && !lidoDo(3).startsWith("2000"), r);

// Isolamento entre contas.
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Educador Teste V1124", email: EMAIL_EDUCADOR, senha: "inicial-123", cref: "000777-G/SP" });
sql(`update users set must_change_password = false where email = '${EMAIL_EDUCADOR}';`);
const EDUCADOR = sql(`select id from users where email = '${EMAIL_EDUCADOR}';`);
const DO_EDUCADOR = sql(`insert into notificacoes_profissionais (usuario_id, patient_id, tipo, titulo, corpo, destino, dedup_key, status)
                         values ('${EDUCADOR}', '${V}', 'vinculo', 'Aviso V1124 do educador', 'Teste.', '/treino', 'v1124:educador', 'enviada') returning id;`).split("\n")[0];
const deOutraConta = await marcar(n.pagina, DO_EDUCADOR);
const inexistente = await marcar(n.pagina, "00000000-0000-4000-8000-000000000000");
conferir(
  "aviso de outra conta: mesma resposta de inexistente, nada gravado",
  deOutraConta.status === 404 && inexistente.status === 404 && JSON.stringify(deOutraConta.corpo) === JSON.stringify(inexistente.corpo) &&
    !sql(`select coalesce(lido_em::text, '') from notificacoes_profissionais where id = '${DO_EDUCADOR}';`),
  [deOutraConta, inexistente]
);
conferir("id malformado: 404", (await marcar(n.pagina, "abc")).status === 404, null);
const e = await sessao(EMAIL_EDUCADOR, "inicial-123");
conferir("educador não marca aviso do nutricionista", (await marcar(e.pagina, idDo(4))).status === 404 && !lidoDo(4), null);
r = await marcar(e.pagina, DO_EDUCADOR);
conferir("educador marca o próprio aviso", r.status === 200 && r.corpo.naoLidos === Number(sql(`select count(*) from notificacoes_profissionais where usuario_id = '${EDUCADOR}' and lido_em is null;`)), r);
const pac = await sessao("teste.paciente@local.test", "654987", 420);
conferir("paciente: recusado", (await marcar(pac.pagina, idDo(4))).status === 403 && !lidoDo(4), null);
const anonimo = await fetch(`${B}/api/avisos/${idDo(4)}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "marcar_como_visto" }) });
conferir("sem sessão: 401", anonimo.status === 401 && !lidoDo(4), anonimo.status);
const cookies = (await n.contexto.cookies()).map((c) => `${c.name}=${c.value}`).join("; ");
const outroSite = await fetch(`${B}/api/avisos/${idDo(4)}`, {
  method: "PATCH",
  headers: { "Content-Type": "application/json", Origin: "https://outro-site.invalid", Cookie: cookies },
  body: JSON.stringify({ acao: "marcar_como_visto" }),
});
conferir("outra origem, mesmo com o cookie: 403", outroSite.status === 403 && !lidoDo(4), outroSite.status);

// =================================================================================
// Sino
// =================================================================================
const pg = n.pagina;
await pg.goto(`${B}/relatorios`, { waitUntil: "networkidle" });
const sinoMenu = pg.locator("aside.menu-lateral").getByRole("button", { name: /^Notificações/ });
// No computador a barra fica oculta, mas montada: o estado tem de ser o mesmo.
const sinoBarra = pg.locator("header.barra-superior").getByRole("button", { name: /^Notificações/, includeHidden: true });
const rotuloEsperado = () => {
  const k = naoLidasDoNutri();
  return `Notificações, ${k} não ${k === 1 ? "lida" : "lidas"}`;
};
antes = naoLidasDoNutri();
await sinoMenu.click();
const painel = pg.locator(".p-overlaypanel");
await painel.getByText("Aviso V1124 nº 5", { exact: true }).waitFor({ timeout: 20000 });
await esperar(800);
conferir("abrir o sino não marca nada", naoLidasDoNutri() === antes, null);
const item = (i) => painel.locator("li", { has: pg.getByText(`Aviso V1124 nº ${i}`, { exact: true }) });
conferir(
  "aviso não lido: 'Abrir' e 'Marcar como visto' separados, botão fora do link",
  (await item(5).getByRole("link", { name: "Abrir: Aviso V1124 nº 5" }).count()) === 1 &&
    (await item(5).getByRole("button", { name: "Marcar como visto: Aviso V1124 nº 5" }).evaluate((b) => !b.closest("a"))) &&
    (await item(5).getByText("Não lida").count()) === 1,
  null
);
conferir("aviso já marcado pela rota aparece como 'Visto', com 'Abrir'", (await item(1).getByText("Visto", { exact: true }).count()) === 1 && (await item(1).getByRole("link", { name: /^Abrir/ }).count()) === 1, null);

// Gravação lenta: carregamento só no item acionado.
await pg.route("**/api/avisos/*", async (rota) => {
  if (rota.request().method() !== "PATCH") return rota.continue();
  await esperar(1200);
  return rota.continue();
});
const botao5 = item(5).getByRole("button", { name: "Marcar como visto: Aviso V1124 nº 5" });
await botao5.click();
await item(5).getByText("Marcando...").waitFor({ timeout: 5000 });
conferir("durante a gravação: só este item carrega e fica bloqueado", (await botao5.isDisabled()) && (await item(6).getByRole("button", { name: /^Marcar como visto/ }).isEnabled()), null);
await item(5).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
await pg.unroute("**/api/avisos/*");
const focado = await pg.evaluate(() => document.activeElement?.getAttribute("aria-label"));
conferir(
  "visto: sem bolinha, painel aberto, mesma tela, foco no 'Abrir' do item e anúncio",
  !(await item(5).getByText("Não lida").count()) && (await painel.isVisible()) && pg.url() === `${B}/relatorios` && focado === "Abrir: Aviso V1124 nº 5" &&
    (await painel.getByRole("status").innerText()) === "Aviso marcado como visto." && Boolean(lidoDo(5)),
  { focado, url: pg.url() }
);
conferir("contador do sino = servidor, igual nas variantes barra e menu", (await sinoMenu.getAttribute("aria-label")) === rotuloEsperado() && (await sinoBarra.getAttribute("aria-label")) === rotuloEsperado(), [await sinoMenu.getAttribute("aria-label"), rotuloEsperado()]);
await painel.screenshot({ path: path.join(PASTA, "v1124-painel.png") });

// Teclado.
await item(6).getByRole("button", { name: /^Marcar como visto/ }).focus();
await pg.keyboard.press("Enter");
await item(6).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
conferir("pelo teclado", Boolean(lidoDo(6)) && (await painel.isVisible()), null);

// Falha do servidor sem gravação: continua não lido e permite tentar de novo.
await pg.route("**/api/avisos/*", (rota) => (rota.request().method() === "PATCH" ? rota.fulfill({ status: 500, body: "{}" }) : rota.continue()));
await item(7).getByRole("button", { name: /^Marcar como visto/ }).click();
await pg.getByText("Não foi possível marcar como visto. Tente de novo.").first().waitFor({ timeout: 10000 });
conferir("erro sem gravação: segue não lido, botão disponível", !lidoDo(7) && (await item(7).getByRole("button", { name: /^Marcar como visto/ }).isEnabled()) && (await item(7).getByText("Não lida").count()) === 1, null);
await pg.unroute("**/api/avisos/*");
await item(7).getByRole("button", { name: /^Marcar como visto/ }).click();
await item(7).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
conferir("nova tentativa funciona", Boolean(lidoDo(7)), null);

// Gravou, mas a resposta se perdeu: confere no servidor e mostra "Visto".
await pg.route("**/api/avisos/*", async (rota) => {
  if (rota.request().method() !== "PATCH") return rota.continue();
  await rota.fetch();
  return rota.abort("failed");
});
await item(8).getByRole("button", { name: /^Marcar como visto/ }).click();
await item(8).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
conferir("resposta perdida após gravar: reconciliado pelo servidor", Boolean(lidoDo(8)), null);
await pg.unroute("**/api/avisos/*");

// Resposta antiga de consulta chegando depois da marcação não desfaz o "Visto".
let liberar;
const segurada = new Promise((ok) => (liberar = ok));
await pg.route(
  "**/api/avisos",
  async (rota) => {
    const resposta = await rota.fetch(); // estado de antes da marcação
    await segurada;
    await rota.fulfill({ response: resposta });
  },
  { times: 1 }
);
await pg.evaluate(() => window.dispatchEvent(new Event("focus")));
await esperar(1000);
await item(9).getByRole("button", { name: /^Marcar como visto/ }).click();
await item(9).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
liberar();
await esperar(2000);
conferir("consulta antiga não restaura o estado ultrapassado", (await item(9).getByText("Visto", { exact: true }).count()) === 1 && (await sinoMenu.getAttribute("aria-label")) === rotuloEsperado(), await sinoMenu.getAttribute("aria-label"));

// Outra aba: vê o que esta marcou na consulta seguinte, e vice-versa.
const aba2 = await n.contexto.newPage();
await aba2.goto(`${B}/relatorios`, { waitUntil: "networkidle" });
await aba2.locator("aside.menu-lateral").getByRole("button", { name: /^Notificações/ }).click();
const painel2 = aba2.locator(".p-overlaypanel");
const item2 = (i) => painel2.locator("li", { has: aba2.getByText(`Aviso V1124 nº ${i}`, { exact: true }) });
await item2(5).getByText("Visto", { exact: true }).waitFor({ timeout: 20000 });
await item2(10).getByRole("button", { name: /^Marcar como visto/ }).click();
await item2(10).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
await pg.evaluate(() => window.dispatchEvent(new Event("focus")));
await item(10).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
conferir("duas abas: estado refletido na reconsulta e contador igual nas duas", (await sinoMenu.getAttribute("aria-label")) === rotuloEsperado(), await sinoMenu.getAttribute("aria-label"));
await aba2.close();

// Recarga mantém.
await pg.reload({ waitUntil: "networkidle" });
await sinoMenu.click();
await item(5).getByText("Visto", { exact: true }).waitFor({ timeout: 20000 });
conferir("depois de recarregar continua 'Visto'", (await item(9).getByText("Visto", { exact: true }).count()) === 1, null);

// "Abrir" continua: marca só aquele e vai ao destino.
const antesDoAbrir = naoLidasDoNutri();
await item(11).getByRole("link", { name: "Abrir: Aviso V1124 nº 11" }).click();
await pg.waitForURL(`${B}/alertas`, { timeout: 20000 });
conferir("'Abrir' marca só o aviso aberto e leva ao destino", Boolean(lidoDo(11)) && !lidoDo(12) && naoLidasDoNutri() === antesDoAbrir - 1, null);

// Nada além da leitura mudou.
conferir(
  "a pendência de origem, os demais campos e a fila de push ficam como estavam",
  sql(`select status from patient_reports where id = '${RELATORIO}';`) === "pendente" && outrosCampos() === camposAntes &&
    sql("select count(*) from notificacoes_profissionais where dedup_key like 'v1124:%' and status <> 'enviada';") === "0",
  {
    relatorio: sql(`select status from patient_reports where id = '${RELATORIO}';`),
    campos: outrosCampos() === camposAntes,
    fila: sql("select string_agg(dedup_key || '=' || status, ' ') from notificacoes_profissionais where dedup_key like 'v1124:%' and status <> 'enviada';"),
  }
);

// Área do Treino (mesmo sino para a clínica).
await pg.goto(`${B}/treino`, { waitUntil: "networkidle" });
await pg.locator("aside.menu-lateral").getByRole("button", { name: /^Notificações/ }).click();
await item(12).getByRole("button", { name: /^Marcar como visto/ }).click();
await item(12).getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
conferir("na área do Treino também", Boolean(lidoDo(12)) && pg.url() === `${B}/treino`, null);

// Celular: sino da barra.
const cel = await sessao("teste.nutri@local.test", "teste-nutri-123", 390);
await cel.pagina.goto(`${B}/relatorios`, { waitUntil: "networkidle" });
await cel.pagina.locator("header.barra-superior").getByRole("button", { name: /^Notificações/ }).click();
const painelCel = cel.pagina.locator(".p-overlaypanel");
const itemCel = painelCel.locator("li", { has: cel.pagina.getByText("Aviso V1124 nº 13", { exact: true }) });
await itemCel.scrollIntoViewIfNeeded();
const caixaAbrir = await itemCel.getByRole("link", { name: /^Abrir/ }).boundingBox();
const caixaMarcar = await itemCel.getByRole("button", { name: /^Marcar como visto/ }).boundingBox();
const caixaPainel = await painelCel.boundingBox();
const separados = caixaAbrir && caixaMarcar && (caixaAbrir.x + caixaAbrir.width <= caixaMarcar.x || caixaAbrir.y + caixaAbrir.height <= caixaMarcar.y);
conferir(
  "celular: os dois controles visíveis, sem sobreposição, dentro do painel e da tela, com alvo de toque",
  separados && caixaPainel.x >= 0 && caixaPainel.x + caixaPainel.width <= 390 && caixaMarcar.x + caixaMarcar.width <= caixaPainel.x + caixaPainel.width && caixaMarcar.height >= 36 &&
    (await cel.pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)),
  { caixaAbrir, caixaMarcar, caixaPainel }
);
await itemCel.getByRole("button", { name: /^Marcar como visto/ }).tap().catch(() => itemCel.getByRole("button", { name: /^Marcar como visto/ }).click());
await itemCel.getByText("Visto", { exact: true }).waitFor({ timeout: 10000 });
conferir("celular: marcado sem fechar o painel", Boolean(lidoDo(13)) && (await painelCel.isVisible()), null);
await painelCel.screenshot({ path: path.join(PASTA, "v1124-painel-celular.png") });

conferir("telas sem erro", !n.erros.length && !cel.erros.length && !e.erros.length, [...n.erros, ...cel.erros, ...e.erros]);

await navegador.close();
limpar();
concluido = true;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
