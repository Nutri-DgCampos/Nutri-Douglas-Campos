// SPEC Início da Nutrição e do Educador Físico (28/11/2026). Só dados
// sintéticos (nomes "... I1129", criados e apagados aqui); inscrições push
// apontam para push.invalid (nenhum aparelho real recebe nada). Rode com o
// next dev na 3100.
//
// Cenário do educador E1 (Iara) e da educadora E2 (Olga):
//   A1 próprio de E1 ............ ativo; 4 relatórios pendentes (musculação e
//                                 corrida, 2 semanas sem registro = atenção
//                                 nas duas modalidades) + 1 com devolutiva;
//                                 2 contratos com comprovante, 1 confirmado,
//                                 1 cancelado; 2 aparelhos
//   A2 da clínica, E1 e E2 ...... ativo nos dois; 1 pendente com rascunho
//                                 (E1) e 1 pendente de E2; contrato de E2
//                                 com comprovante; 1 aparelho
//   A3 da clínica, vínculo E1 encerrado; 1 aparelho
//   A4 próprio de E1, desativado; 1 pendente (histórico); 1 aparelho
//   A5 próprio de E2 ............ 1 aparelho
// Esperado E1: ativos 2 · relatórios 4 + 1 + 1 = 6 · atenção 1 · comprovantes 2
//              mensagem: 2 alunos, 3 aparelhos
// Esperado E2: ativos 2 · relatórios 1 · atenção 0 · comprovantes 1
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import crypto from "node:crypto";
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
const linha = (saida) => saida.split("\n").find((l) => /^[0-9a-f-]{36}$/.test(l));

const E1_EMAIL = "teste.iara.i1129@local.test";
const E2_EMAIL = "teste.olga.i1129@local.test";
const ALUNOS_EMAILS = ["teste.a1.i1129@local.test", "teste.a4.i1129@local.test", "teste.a5.i1129@local.test"];
function limpar() {
  sql(`set session_replication_role = replica;
       create temp table i as select id from patients where name like '% I1129';
       delete from push_subscriptions where patient_id in (select id from i);
       delete from notificacoes_profissionais where patient_id in (select id from i)
          or usuario_id in (select id from users where email in ('${E1_EMAIL}', '${E2_EMAIL}'));
       delete from treino_relatorios where patient_id in (select id from i);
       delete from treino_acompanhamentos where patient_id in (select id from i);
       delete from treino_contratos where patient_id in (select id from i);
       delete from treino_vinculos where patient_id in (select id from i);
       delete from patients where id in (select id from i);
       delete from users where email in ('${E1_EMAIL}', '${E2_EMAIL}', ${ALUNOS_EMAILS.map((e) => `'${e}'`).join(", ")});`);
}
let concluido = false;
process.on("exit", () => {
  if (!concluido) limpar();
});
limpar();

const navegador = await chromium.launch({ channel: "msedge", headless: true });
async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/") && r.status() >= 500) erros.push(`${r.status()} ${url}`);
  });
  if (email) {
    await pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
    await pagina.fill('input[type="email"]', email);
    await pagina.fill('input[type="password"]', senha);
    await pagina.click('button[type="submit"]');
    await pagina.waitForTimeout(3000);
  }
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

// --- Cenário ---------------------------------------------------------------------
const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Iara Teste I1129", email: E1_EMAIL, senha: "inicial-123", cref: "000771-G/SP" });
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Olga Teste I1129", email: E2_EMAIL, senha: "inicial-123", cref: "000772-G/SP" });
sql(`update users set must_change_password = false where email in ('${E1_EMAIL}', '${E2_EMAIL}');`);
const E1 = sql(`select id from users where email = '${E1_EMAIL}';`);
const E2 = sql(`select id from users where email = '${E2_EMAIL}';`);

const e1 = await sessao(E1_EMAIL, "inicial-123");
conferir("educador entra pelo login direto no Início (/treino/inicio)", e1.pagina.url() === `${B}/treino/inicio`, e1.pagina.url());
const e2 = await sessao(E2_EMAIL, "inicial-123");
const A1 = (await api(e1.pagina, "/api/treino/alunos", "POST", { nome: "Aluno Um I1129", email: ALUNOS_EMAILS[0], senha: "inicial-123" })).corpo?.id;
const A4 = (await api(e1.pagina, "/api/treino/alunos", "POST", { nome: "Aluno Quatro I1129", email: ALUNOS_EMAILS[1], senha: "inicial-123" })).corpo?.id;
const A5 = (await api(e2.pagina, "/api/treino/alunos", "POST", { nome: "Aluno Cinco I1129", email: ALUNOS_EMAILS[2], senha: "inicial-123" })).corpo?.id;
const A2 = linha(sql("insert into patients (name, plan, payment_status) values ('Aluna Dois I1129', 'Semanal', 'Ativo') returning id;"));
const A3 = linha(sql("insert into patients (name, plan, payment_status) values ('Aluno Três I1129', 'Semanal', 'Ativo') returning id;"));
conferir("cenário: cinco alunos sintéticos", [A1, A2, A3, A4, A5].every(Boolean), { A1, A2, A3, A4, A5 });

const hoje = sql("select to_char((now() at time zone 'America/Sao_Paulo')::date, 'YYYY-MM-DD');");
const dia = Number(sql(`select extract(isodow from '${hoje}'::date);`));
const d = (base, dias) => sql(`select to_char('${base}'::date + ${dias}, 'YYYY-MM-DD');`);
const DOMINGO = d(hoje, -(dia % 7));
const S2 = d(DOMINGO, -7); // última semana fechada
const S1 = d(DOMINGO, -14);
const S0 = d(DOMINGO, -21);
const chave = () => {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return { p256dh: ecdh.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") };
};
const inscricao = (aluno, n) => {
  const k = chave();
  return `('${aluno}', 'https://push.invalid/i1129/${aluno}/${n}', '${k.p256dh}', '${k.auth}')`;
};
sql(`set session_replication_role = replica;
     update patients set desativado_em = now() where id = '${A4}';
     insert into treino_vinculos (patient_id, profissional_id) values ('${A2}', '${E1}'), ('${A2}', '${E2}');
     insert into treino_vinculos (patient_id, profissional_id, inicio, fim) values ('${A3}', '${E1}', now() - interval '30 days', now() - interval '1 day');
     insert into treino_acompanhamentos (patient_id, profissional_id, adesao_minima, inicio, ativo) values ('${A1}', '${E1}', 60, '${S1}', true)
       on conflict (patient_id, profissional_id) do update set ativo = true, inicio = excluded.inicio;
     insert into treino_relatorios (patient_id, profissional_id, semana_inicio, semana_fim, dados, sem_registros, adesao, adesao_minima, modalidade, rascunho, devolutiva, devolutiva_enviada_em) values
       ('${A1}', '${E1}', '${S1}', '${S1}'::date + 6, '{}', true, null, 60, 'musculacao', '', null, null),
       ('${A1}', '${E1}', '${S2}', '${S2}'::date + 6, '{}', true, null, 60, 'musculacao', '', null, null),
       ('${A1}', '${E1}', '${S1}', '${S1}'::date + 6, '{}', true, null, 60, 'corrida', '', null, null),
       ('${A1}', '${E1}', '${S2}', '${S2}'::date + 6, '{}', true, null, 60, 'corrida', '', null, null),
       ('${A1}', '${E1}', '${S0}', '${S0}'::date + 6, '{}', false, 90, 60, 'musculacao', '', 'Ótima semana.', now()),
       ('${A2}', '${E1}', '${S2}', '${S2}'::date + 6, '{}', false, 80, 60, 'musculacao', 'Rascunho ainda não enviado', null, null),
       ('${A2}', '${E2}', '${S2}', '${S2}'::date + 6, '{}', false, 80, 60, 'musculacao', '', null, null),
       ('${A4}', '${E1}', '${S2}', '${S2}'::date + 6, '{}', false, 70, 60, 'musculacao', '', null, null);
     insert into treino_contratos (patient_id, profissional_id, plano_nome, preco_centavos, inicio, vencimento, tolerancia_dias, comprovante_path, comprovante_em, forma_pagamento, confirmado_em, cancelado_em) values
       ('${A1}', '${E1}', 'Plano Mensal I1129', 20000, '${hoje}', '${hoje}'::date + 30, 5, 'sintetico/a1-1.pdf', now() - interval '2 hours', null, null, null),
       ('${A1}', '${E1}', 'Plano Corrida I1129', 15000, '${hoje}', '${hoje}'::date + 30, 5, 'sintetico/a1-2.pdf', now() - interval '1 hour', null, null, null),
       ('${A1}', '${E1}', 'Plano Antigo I1129', 15000, '${hoje}'::date - 60, '${hoje}'::date - 30, 5, 'sintetico/a1-3.pdf', now() - interval '40 days', 'comprovante', now() - interval '39 days', null),
       ('${A1}', '${E1}', 'Plano Cancelado I1129', 15000, '${hoje}', '${hoje}'::date + 30, 5, 'sintetico/a1-4.pdf', now(), null, null, now()),
       ('${A2}', '${E2}', 'Plano da Olga I1129', 18000, '${hoje}', '${hoje}'::date + 30, 5, 'sintetico/a2-1.pdf', now(), null, null, null);
     insert into push_subscriptions (patient_id, endpoint, p256dh, auth_key) values
       ${[inscricao(A1, 1), inscricao(A1, 2), inscricao(A2, 1), inscricao(A3, 1), inscricao(A4, 1), inscricao(A5, 1)].join(",\n       ")};`);

// --- Indicadores pela API (escopo da sessão) ---------------------------------------
const ind1 = (await api(e1.pagina, "/api/treino/inicio")).corpo;
conferir("E1: ativos 2 (próprio + clínica; sem encerrado, desativado ou de outro)", ind1?.alunosAtivos === 2, ind1);
conferir("E1: relatórios contados por relatório (4 de A1 + rascunho de A2 + histórico de A4 = 6)", ind1?.relatoriosPendentes === 6, ind1);
conferir("E1: atenção conta aluno distinto (A1 em duas modalidades = 1)", ind1?.alunosEmAtencao === 1, ind1);
conferir("E1: comprovantes contados por contrato (2; sem confirmado e cancelado)", ind1?.comprovantes === 2, ind1);
const painel = (await api(e1.pagina, "/api/treino/relatorios")).corpo;
conferir(
  "lista de atenção mantém as duas modalidades de A1",
  ["musculacao", "corrida"].every((m) => painel?.atencao?.some((a) => a.patient_id === A1 && a.modalidade === m)),
  painel?.atencao
);
const ind2 = (await api(e2.pagina, "/api/treino/inicio")).corpo;
conferir("E2 isolada: ativos 2, relatórios 1, atenção 0, comprovantes 1", ind2?.alunosAtivos === 2 && ind2.relatoriosPendentes === 1 && ind2.alunosEmAtencao === 0 && ind2.comprovantes === 1, ind2);
conferir("nutricionista não usa o início do educador (403)", (await api(n.pagina, "/api/treino/inicio")).status === 403, null);
conferir("parâmetro do navegador não amplia o escopo", (await api(e2.pagina, `/api/treino/inicio?profissional=${E1}`)).corpo?.comprovantes === 1, null);

sql(`update patients set payment_status = 'Cancelado' where id = '${A2}';`);
conferir("status financeiro da Nutrição não muda o Treino", (await api(e1.pagina, "/api/treino/inicio")).corpo?.alunosAtivos === 2, null);
sql(`update patients set payment_status = 'Ativo' where id = '${A2}';`);

// --- Tela do educador --------------------------------------------------------------
const pg = e1.pagina;
await pg.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await pg.locator('[aria-label="Alunos ativos: 2"]').waitFor({ timeout: 20000 });
const rotulos = await pg.locator('section[aria-label="Indicadores"] a').evaluateAll((as) => as.map((a) => a.getAttribute("aria-label")));
conferir(
  "tela: saudação, Novo aluno e os quatro cartões na ordem",
  (await pg.getByRole("heading", { name: "Olá, Iara" }).count()) === 1 &&
    (await pg.getByText("Aqui está o resumo dos seus alunos.").count()) === 1 &&
    (await pg.getByRole("button", { name: "Novo aluno" }).count()) === 1 &&
    JSON.stringify(rotulos) === JSON.stringify(["Alunos ativos: 2", "Relatórios aguardando devolutiva: 6", "Alunos na lista de atenção: 1", "Comprovantes a conferir: 2"]) &&
    (await pg.getByText("Não responderam").count()) === 0,
  rotulos
);
const atuais = await pg.locator('nav [aria-current="page"]').evaluateAll((as) => as.map((a) => a.textContent?.trim()));
conferir("menu: só Início marcado em /treino/inicio", atuais.length >= 1 && atuais.every((t) => t === "Início"), atuais);
await pg.screenshot({ path: path.join(PASTA, "i1129-inicio-educador.png"), fullPage: true });

await pg.getByRole("button", { name: "Novo aluno" }).click();
const cadastro = pg.locator(".p-dialog", { hasText: "Cadastrar aluno" });
conferir("Novo aluno abre o cadastro do Treino", await cadastro.waitFor({ timeout: 10000 }).then(() => true, () => false), null);
await pg.keyboard.press("Escape");
await cadastro.waitFor({ state: "hidden", timeout: 10000 });

await pg.locator('[aria-label="Alunos ativos: 2"]').click();
await pg.waitForURL("**/treino?filtro=ativos", { timeout: 20000 });
const listaAlunos = pg.locator('section[aria-label="Alunos"]');
await listaAlunos.waitFor({ timeout: 20000 });
let t = await listaAlunos.innerText();
conferir("Alunos ativos abre a lista filtrada (A1 e A2, sem A4 desativado)", t.includes("Aluno Um I1129") && t.includes("Aluna Dois I1129") && !t.includes("Aluno Quatro I1129") && t.includes("Só ativos"), t);
const atuaisLista = await pg.locator('nav [aria-current="page"]').evaluateAll((as) => as.map((a) => a.textContent?.trim()));
conferir("menu: só Alunos marcado em /treino", atuaisLista.length >= 1 && atuaisLista.every((x) => x === "Alunos"), atuaisLista);
await pg.getByRole("button", { name: "Remover filtro: só alunos ativos" }).click();
await pg.waitForURL(`${B}/treino`, { timeout: 20000 });
await pg.waitForTimeout(500);
t = await listaAlunos.innerText();
conferir("filtro removível: lista completa volta a mostrar o desativado", t.includes("Aluno Quatro I1129") && !t.includes("Só ativos"), t);
// Remover o filtro substitui a entrada do histórico: um "voltar" leva ao Início.
await pg.goBack();
await pg.waitForURL("**/treino/inicio", { timeout: 20000 });
conferir("voltar do navegador retorna ao Início", pg.url().endsWith("/treino/inicio"), pg.url());

await pg.locator('[aria-label="Relatórios aguardando devolutiva: 6"]').click();
await pg.waitForURL("**/treino#relatorios", { timeout: 20000 });
await pg.locator("#relatorios").waitFor({ timeout: 20000 });
t = await pg.locator("#relatorios").innerText();
conferir("Relatórios abre o painel de pendentes com os alunos contados", t.includes("Aluno Um I1129") && t.includes("Aluna Dois I1129") && t.includes("Aluno Quatro I1129") && t.includes("4 pendentes"), t);
await pg.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await pg.locator('[aria-label="Alunos na lista de atenção: 1"]').click();
await pg.waitForURL("**/treino#atencao", { timeout: 20000 });
await pg.locator("#atencao").waitFor({ timeout: 20000 });
t = await pg.locator("#atencao").innerText();
conferir("Atenção abre a lista com as causas e modalidades", t.includes("Aluno Um I1129"), t);

await pg.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await pg.locator('[aria-label="Comprovantes a conferir: 2"]').click();
await pg.waitForURL("**/treino/comprovantes", { timeout: 20000 });
const fila = pg.locator('section[aria-label="Comprovantes a conferir"]');
await fila.getByText("Plano Mensal I1129").waitFor({ timeout: 20000 });
t = await fila.innerText();
const links = await fila.locator("a").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
conferir(
  "Comprovantes lista os 2 contratos (sem confirmado, cancelado ou de E2) com link aos contratos do aluno",
  t.includes("Plano Corrida I1129") && !t.includes("Plano Antigo") && !t.includes("Plano Cancelado") && !t.includes("Plano da Olga") && links.length === 2 && links.every((h) => h === `/treino/alunos/${A1}#contratos`),
  { t, links }
);
const atuaisComp = await pg.locator('nav [aria-current="page"]').evaluateAll((as) => as.map((a) => a.textContent?.trim()));
conferir("menu: Início marcado em /treino/comprovantes", atuaisComp.length >= 1 && atuaisComp.every((x) => x === "Início"), atuaisComp);
await pg.screenshot({ path: path.join(PASTA, "i1129-comprovantes.png"), fullPage: true });

// Confirmar o pagamento tira o contrato da fila, sem apagar o histórico.
sql(`update treino_contratos set forma_pagamento = 'comprovante', confirmado_em = now() where plano_nome = 'Plano Corrida I1129';`);
await pg.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await pg.locator('[aria-label="Comprovantes a conferir: 1"]').waitFor({ timeout: 20000 });
conferir("pagamento confirmado sai da fila (2 → 1) e o contrato continua no banco", sql("select count(*) from treino_contratos where plano_nome = 'Plano Corrida I1129';") === "1", null);

// Devolutiva enviada resolve a pendência; rascunho não.
sql(`update treino_relatorios set devolutiva = 'Bom trabalho.', devolutiva_enviada_em = now() where patient_id = '${A4}';`);
await pg.evaluate(() => window.dispatchEvent(new Event("focus")));
await pg.locator('[aria-label="Relatórios aguardando devolutiva: 5"]').waitFor({ timeout: 20000 });
conferir("devolutiva enviada atualiza o cartão ao recuperar o foco (6 → 5)", true, null);

// --- Mensagem personalizada ----------------------------------------------------------
const alvo1 = (await api(pg, "/api/treino/notificacao-personalizada")).corpo;
conferir("destinatários de E1: 2 alunos, 3 aparelhos (sem encerrado, desativado ou de outro)", alvo1?.alunos === 2 && alvo1.dispositivos === 3, alvo1);
const alvo2 = (await api(e2.pagina, "/api/treino/notificacao-personalizada")).corpo;
conferir("destinatários de E2: 2 alunos, 2 aparelhos", alvo2?.alunos === 2 && alvo2.dispositivos === 2, alvo2);
conferir("texto vazio recusado (400)", (await api(pg, "/api/treino/notificacao-personalizada", "POST", { mensagem: "  " })).status === 400, null);
conferir("texto acima de 300 caracteres recusado (400)", (await api(pg, "/api/treino/notificacao-personalizada", "POST", { mensagem: "x".repeat(301) })).status === 400, null);
conferir("nutricionista não envia pela rota do educador (403)", (await api(n.pagina, "/api/treino/notificacao-personalizada", "POST", { mensagem: "Oi" })).status === 403, null);

const campo = pg.getByLabel("Mensagem");
conferir("campo começa vazio com o placeholder", (await campo.inputValue()) === "" && (await campo.getAttribute("placeholder")) === "Digite sua mensagem...", null);
await campo.fill("Lembrete I1129: registre o treino desta semana.");
await pg.getByRole("button", { name: "Enviar para meus alunos" }).click();
const confirmacao = pg.locator(".p-dialog, .p-confirm-dialog", { hasText: "Enviar notificação" });
await confirmacao.waitFor({ timeout: 20000 });
const textoConfirmacao = await confirmacao.innerText();
conferir("confirmação mostra alunos, aparelhos e a mensagem", textoConfirmacao.includes("2 alunos ativos (3 aparelhos)") && textoConfirmacao.includes("Lembrete I1129"), textoConfirmacao);
await pg.screenshot({ path: path.join(PASTA, "i1129-confirmacao.png") });
const resposta = pg.waitForResponse((r) => r.url().endsWith("/api/treino/notificacao-personalizada") && r.request().method() === "POST", { timeout: 60000 });
await confirmacao.getByRole("button", { name: "Enviar" }).click();
const envio = await (await resposta).json();
conferir("envio: 3 aparelhos tentados, nenhum aceito (push.invalid), sem afirmar leitura", envio.alunos === 2 && envio.dispositivos === 3 && envio.aceitos === 0 && envio.falhas === 3, envio);
await pg.getByText("Isso não confirma a leitura", { exact: false }).waitFor({ timeout: 20000 });
conferir("inscrições com falha de rede não são apagadas (só 404/410)", sql(`select count(*) from push_subscriptions where endpoint like 'https://push.invalid/i1129/%';`) === "6", null);

// Sem destinatários: avisa e não envia.
sql(`set session_replication_role = replica; delete from push_subscriptions where patient_id in ('${A1}', '${A2}');`);
let postou = false;
const ouvir = (r) => {
  if (r.url().endsWith("/api/treino/notificacao-personalizada") && r.method() === "POST") postou = true;
};
pg.on("request", ouvir);
await campo.fill("Mensagem sem destinatários I1129");
await pg.getByRole("button", { name: "Enviar para meus alunos" }).click();
await pg.getByText("Nenhum aluno ativo seu tem notificações ativadas", { exact: false }).waitFor({ timeout: 20000 });
conferir("sem destinatários: avisa o motivo e não faz envio vazio", !postou, null);
pg.off("request", ouvir);

// Falha parcial: "—", mensagem curta e nova tentativa; nunca zero.
await pg.route("**/api/treino/inicio", (r) => r.fulfill({ status: 500, body: "{}" }));
await pg.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await pg.getByText("Não foi possível atualizar todos os indicadores.").waitFor({ timeout: 20000 });
const valores = await pg.locator('section[aria-label="Indicadores"] a p:first-of-type').allInnerTexts();
conferir("falha: cartões com “—” (não zero) e Tentar de novo", valores.length === 4 && valores.every((v) => v === "—") && (await pg.getByRole("button", { name: "Tentar de novo" }).count()) === 1, valores);
await pg.unroute("**/api/treino/inicio");
await pg.getByRole("button", { name: "Tentar de novo" }).click();
await pg.locator('[aria-label="Alunos ativos: 2"]').waitFor({ timeout: 20000 });
conferir("Tentar de novo recupera os números", true, null);

// --- Link de retorno pedido antes do login ---------------------------------------------
const REL = sql(`select id from treino_relatorios where patient_id = '${A1}' and devolutiva is null order by semana_inicio, modalidade limit 1;`);
const anonimo = await sessao(null);
await anonimo.pagina.goto(`${B}/treino/relatorios/${REL}`, { waitUntil: "networkidle" });
conferir("sem sessão: login guarda o link pedido", anonimo.pagina.url() === `${B}/login?voltar=${encodeURIComponent(`/treino/relatorios/${REL}`)}`, anonimo.pagina.url());
await anonimo.pagina.fill('input[type="email"]', E1_EMAIL);
await anonimo.pagina.fill('input[type="password"]', "inicial-123");
await anonimo.pagina.click('button[type="submit"]');
await anonimo.pagina.waitForURL(`**/treino/relatorios/${REL}`, { timeout: 20000 }).catch(() => undefined);
conferir("depois do login, volta ao relatório (não ao início)", anonimo.pagina.url() === `${B}/treino/relatorios/${REL}`, anonimo.pagina.url());
await anonimo.contexto.close();
const externo = await sessao(null);
await externo.pagina.goto(`${B}/login?voltar=${encodeURIComponent("//exemplo.com/x")}`, { waitUntil: "networkidle" });
await externo.pagina.fill('input[type="email"]', E1_EMAIL);
await externo.pagina.fill('input[type="password"]', "inicial-123");
await externo.pagina.click('button[type="submit"]');
await externo.pagina.waitForURL("**/treino/inicio", { timeout: 20000 }).catch(() => undefined);
conferir("retorno externo é ignorado: entrada padrão", externo.pagina.url() === `${B}/treino/inicio`, externo.pagina.url());
await externo.contexto.close();

// --- Nutrição: Pacientes ativos -------------------------------------------------------------
const ATIVOS = sql("select count(*) from patients where payment_status = 'Ativo' and educador_dono_id is null;");
const np = n.pagina;
await np.goto(`${B}/inicio`, { waitUntil: "networkidle" });
await np.locator(`[aria-label="Pacientes ativos: ${ATIVOS}"]`).waitFor({ timeout: 20000 });
conferir(`Nutrição: cartão “Pacientes ativos” = ${ATIVOS} (só Ativo, sem alunos próprios de educador)`, true, null);
conferir("Nutrição: Novo paciente e “Enviar para todos os pacientes” continuam", (await np.getByRole("link", { name: "Novo paciente" }).count()) === 1 && (await np.getByRole("button", { name: "Enviar para todos os pacientes" }).count()) === 1 && (await np.getByLabel("Mensagem").inputValue()).startsWith("Olá! Seu relatório nutricional"), null);
await np.screenshot({ path: path.join(PASTA, "i1129-inicio-nutricao.png"), fullPage: true });
await np.locator(`[aria-label="Pacientes ativos: ${ATIVOS}"]`).click();
await np.waitForURL("**/pacientes?status=Ativo", { timeout: 20000 });
await np.getByRole("button", { name: "Remover filtro: status Ativo" }).waitFor({ timeout: 20000 });
await np.waitForTimeout(1500);
const itens = await np.locator("main ul.cartao > li").count();
conferir("lista filtrada por Ativo com o mesmo total do cartão", String(itens) === ATIVOS, { itens, ATIVOS });
await np.getByRole("button", { name: "Remover filtro: status Ativo" }).click();
await np.waitForURL(`${B}/pacientes`, { timeout: 20000 });
await np.waitForTimeout(800);
const todos = await np.locator("main ul.cartao > li").count();
conferir("filtro removível: lista com todos os status", todos >= itens && !(await np.getByRole("button", { name: "Remover filtro: status Ativo" }).count()), { todos, itens });
sql(`update patients set payment_status = 'Pendente' where id = '${A3}';`);
await np.goto(`${B}/inicio`, { waitUntil: "networkidle" });
await np.locator(`[aria-label="Pacientes ativos: ${Number(ATIVOS) - 1}"]`).waitFor({ timeout: 20000 });
conferir("alterar um status e voltar ao início atualiza o total", true, null);

// --- Celular -------------------------------------------------------------------------------
const cel = await sessao(E1_EMAIL, "inicial-123", 390);
await cel.pagina.goto(`${B}/treino/inicio`, { waitUntil: "networkidle" });
await cel.pagina.locator('[aria-label="Alunos ativos: 2"]').waitFor({ timeout: 20000 });
const caixas = await cel.pagina.locator('section[aria-label="Indicadores"] a').evaluateAll((as) => as.map((a) => Math.round(a.getBoundingClientRect().top)));
const semRolagem = await cel.pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const abaInicio = await cel.pagina.locator('nav a[aria-current="page"]').evaluateAll((as) => as.map((a) => a.textContent?.trim()));
conferir("celular: duas colunas, sem rolagem lateral, aba Início marcada", caixas[0] === caixas[1] && caixas[2] === caixas[3] && caixas[2] > caixas[0] && semRolagem && abaInicio.includes("Início"), { caixas, semRolagem, abaInicio });
await cel.pagina.screenshot({ path: path.join(PASTA, "i1129-inicio-celular.png"), fullPage: true });

conferir("sem erros de tela", ![...n.erros, ...e1.erros, ...e2.erros, ...cel.erros].filter((x) => !x.includes("/api/treino/inicio")).length, [...n.erros, ...e1.erros, ...e2.erros, ...cel.erros]);

await navegador.close();
limpar();
concluido = true;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
