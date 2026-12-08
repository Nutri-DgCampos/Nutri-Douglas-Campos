// Aviso de dieta disponível pelo WhatsApp (SPEC 05/12/2026). Nenhuma
// mensagem real: window.open é interceptado. Pacientes sintéticos "... W1205":
// A (senha provisória conhecida), B (senha própria), C (sem telefone),
// D (sem acesso). Cobre: botão antigo fora; dieta não publicada desabilita o
// aviso; publicação cria o aviso sem tirar o cartão; conferência; mensagem nas
// três versões; abrir não conclui (nem recarregar); "Ainda não enviei";
// falha na confirmação mantém o cartão; confirmação idempotente; nova versão
// entre abrir e confirmar; nova dieta após aviso; cadastro incompleto;
// permissão; senha fora do banco e dos logs; PDFs antigos; celular.
import { chromium } from "playwright-core";
import bcrypt from "bcryptjs";
import { execSync } from "node:child_process";
import { randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const B = "http://localhost:3100";
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
const LOG_DO_DEV = process.env.LOG_DO_DEV ?? "";
const navegador = await chromium.launch({ channel: "msedge", headless: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 700)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const literal = (valor) => `'${JSON.stringify(valor).replaceAll("'", "''")}'::jsonb`;
const MARCA = "W1205";
const SENHA = "prov-W1205&x";

function limpar() {
  sql(`set session_replication_role = replica;
       create temp table pac_w as select id, auth_user_id from patients where name like '%${MARCA}%';
       delete from dieta_avisos_whatsapp where patient_id in (select id from pac_w);
       delete from dietas_versoes where patient_id in (select id from pac_w);
       delete from diet_delivery_files where delivery_id in (select id from diet_deliveries where patient_id in (select id from pac_w));
       delete from diet_deliveries where patient_id in (select id from pac_w);
       delete from diet_cycles where patient_id in (select id from pac_w);
       delete from dietas where patient_id in (select id from pac_w);
       delete from consultas where patient_id in (select id from pac_w);
       delete from notification_queue where patient_id in (select id from pac_w);
       delete from patients where id in (select id from pac_w);
       delete from profiles where id in (select auth_user_id from pac_w);
       delete from users where id in (select auth_user_id from pac_w);
       set session_replication_role = origin;`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
try {
  limpar();
} catch {
  // Primeira execução: tabelas auxiliares podem não existir no banco local.
  sql(`set session_replication_role = replica; delete from patients where name like '%${MARCA}%'; set session_replication_role = origin;`);
}

const ALIMENTO = sql("select id from alimentos where not arquivado order by nome limit 1;");
const MEDIDA = { id: randomUUID(), singular: "porção", plural: "porções", quantidade: 50 };

function paciente(nome, { telefone = "(14) 99999-1205", acesso = "provisoria" } = {}) {
  let usuario = "null";
  if (acesso) {
    const hash = bcrypt.hashSync(acesso === "provisoria" ? SENHA : "propria-W1205", 4);
    const email = `${nome.toLowerCase().replace(/[^a-z0-9]+/g, ".")}@local.test`;
    const id = sql(`insert into users (email, password_hash, must_change_password) values ('${email}', '${hash}', ${acesso === "provisoria"}) returning id;`).split("\n")[0];
    sql(`insert into profiles (id, role) values ('${id}', 'paciente');`);
    usuario = `'${id}'`;
  }
  return sql(
    `insert into patients (name, plan, phone, auth_user_id, created_at) values ('${nome}', 'Semanal', ${telefone ? `'${telefone}'` : "null"}, ${usuario}, now()) returning id;`
  ).split("\n")[0];
}

function dietaPronta(p) {
  const consulta = sql(`insert into consultas (patient_id, data, tipo, status, finalizada_em) values ('${p}', current_date, 'retorno', 'finalizada', now()) returning id;`).split("\n")[0];
  const opcao = { id: randomUUID(), itens: [{ id: randomUUID(), alimentoId: ALIMENTO, nomeOriginal: "Alimento", nomeExibido: "Alimento", unidade: "g", medida: MEDIDA, numeroMedidas: 2, quantidadeAjustada: null, substituicoes: [], referencia: false }] };
  const doc = {
    esquema: 1,
    titulo: `Dieta ${MARCA}`,
    objetivo: "",
    refeicoes: [{ id: randomUUID(), nome: "Café da manhã", horario: "07:00", observacao: null, opcaoReferencia: opcao.id, opcoes: [opcao] }],
    observacoes: [],
    hidratacao: { mlPorKg: null, observacoes: "" },
    pesoReferencia: { valor: 70, origem: "Teste", data: "2026-12-01" },
    nutrientesAcompanhados: [],
  };
  return sql(`insert into dietas (patient_id, consulta_id, rascunho) values ('${p}', '${consulta}', ${literal(doc)}) returning id;`).split("\n")[0];
}

async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  // WhatsApp nunca abre de verdade: guarda o link pedido.
  await contexto.addInitScript(() => {
    window.__abertos = [];
    window.open = (url) => {
      window.__abertos.push(String(url));
      return { opener: null, closed: false, close() {} };
    };
  });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/") && r.status() >= 500 && !url.includes("avisos-dieta")) erros.push(`${r.status()} ${url}`);
  });
  await pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
  await pagina.fill('input[type="email"]', email);
  await pagina.fill('input[type="password"]', senha);
  await pagina.click('button[type="submit"]');
  await pagina.waitForURL((u) => !u.pathname.startsWith("/login"), { timeout: 60000 }).catch(() => undefined);
  await pagina.waitForTimeout(800);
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
async function publicar(pagina, dietaId) {
  const revisao = Number(sql(`select revisao from dietas where id = '${dietaId}';`));
  return api(pagina, `/api/nutricao/dietas/${dietaId}/enviar`, "POST", { revisao, modelo: "simples", novoCiclo: true });
}
const avisoDe = (p) => sql(`select id || '|' || estado || '|' || entrega_id from dieta_avisos_whatsapp where patient_id = '${p}' order by criado_em desc limit 1;`).split("|");

const A = paciente(`Ana Teste ${MARCA}`);
const PB = paciente(`Bruno Teste ${MARCA}`, { acesso: "propria" });
const PC = paciente(`Carla Teste ${MARCA}`, { telefone: null });
const PD = paciente(`Davi Teste ${MARCA}`, { acesso: null });
const DA = dietaPronta(A);

const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
const pg = n.pagina;
const cartao = (nome) => pg.locator("div.rounded-xl", { hasText: nome }).filter({ has: pg.getByRole("button", { name: "Módulo de Nutrição" }) }).first();
async function abrirDietas() {
  await pg.goto(`${B}/dietas`, { waitUntil: "networkidle" });
  await pg.waitForTimeout(1500);
}
const contador = async () => Number(((await pg.getByRole("heading", { name: /Dietas pendentes/ }).innerText()).match(/\((\d+)\)/) ?? [])[1]);

// --- 1. Antes de publicar ----------------------------------------------------------------
await abrirDietas();
conferir("botão antigo Preparar dieta fora da lista", (await pg.getByRole("button", { name: "Preparar dieta" }).count()) === 0, null);
const cA = cartao(`Ana Teste ${MARCA}`);
conferir("rascunho: Aguardando elaboração e aviso desabilitado com explicação",
  (await cA.getByText("Aguardando elaboração").count()) === 1 &&
    (await cA.getByRole("button", { name: "Avisar pelo WhatsApp" }).isDisabled()) &&
    (await cA.getByText("Publique a dieta no Módulo de Nutrição para avisar o paciente.").count()) === 1 &&
    (await cA.getByRole("button", { name: "Módulo de Nutrição" }).isEnabled()),
  null
);
const antes = await contador();

// --- 2. Publicar: o cartão fica com o aviso pendente ------------------------------------
const pubA = await publicar(pg, DA);
conferir("publicação pelo Módulo de Nutrição", pubA.status === 200, pubA);
let [AV1, est1, ENT1] = avisoDe(A);
conferir("aviso criado pendente, separado da publicação", est1 === "pendente", est1);
await abrirDietas();
conferir("cartão continua: Dieta disponível · aviso pendente", (await cA.getByText("Dieta disponível · aviso pendente").count()) === 1 && (await contador()) === antes, await contador());
await pg.screenshot({ path: path.join(PASTA, "w1205-lista.png"), fullPage: true });

// --- 3. Conferência e mensagem com a senha provisória --------------------------------------
await cA.getByRole("button", { name: "Avisar pelo WhatsApp" }).click();
const janela = pg.locator(".p-dialog").filter({ hasText: "Avisar pelo WhatsApp" });
await janela.getByText("E-mail de acesso").waitFor({ timeout: 15000 });
const texto = await janela.innerText();
conferir("conferência: nome completo, telefone, e-mail do login e dieta", texto.includes(`Ana Teste ${MARCA}`) && texto.includes("(14) 99999-1205") && texto.includes(`ana.teste.w1205@local.test`) && texto.includes(`Dieta ${MARCA}`), texto.slice(0, 400));
await janela.getByLabel("Senha provisória").fill("errada-123");
await janela.getByRole("button", { name: "Usar na mensagem" }).click();
await janela.getByText("Esta não é a senha provisória atual do paciente.").waitFor({ timeout: 10000 }).catch(() => undefined);
conferir("senha errada recusada", (await janela.getByText("Esta não é a senha provisória atual do paciente.").count()) === 1, null);
await janela.getByLabel("Senha provisória").fill(SENHA);
await janela.getByRole("button", { name: "Usar na mensagem" }).click();
await janela.getByText("Senha conferida").waitFor({ timeout: 10000 }).catch(() => undefined);
const previa = await janela.getByLabel("Prévia da mensagem").innerText().catch(() => "");
conferir("4.1: mensagem com e-mail, senha provisória e troca", previa.startsWith("Olá, Ana! Tudo bem? 😊") && previa.includes(`Senha provisória: ${SENHA}`) && previa.includes("No primeiro acesso, troque") && previa.includes("instalar o aplicativo no celular"), previa.slice(0, 300));
await pg.screenshot({ path: path.join(PASTA, "w1205-conferencia.png") });
await janela.getByRole("button", { name: "Abrir WhatsApp" }).click();
await janela.getByText("Aguardando confirmação de envio").waitFor({ timeout: 10000 }).catch(() => undefined);
const abertos = await pg.evaluate(() => window.__abertos);
const decodificado = decodeURIComponent((abertos[0] ?? "").split("?text=")[1] ?? "");
conferir("WhatsApp com o contato certo e a mensagem codificada", (abertos[0] ?? "").startsWith("https://wa.me/5514999991205?text=") && decodificado === previa, abertos);
conferir("abrir não conclui: aguardando confirmação", avisoDe(A)[1] === "aguardando_confirmacao", avisoDe(A));
conferir("senha não vai para o banco", !sql(`select row_to_json(a)::text from dieta_avisos_whatsapp a where id = '${AV1}';`).includes(SENHA), null);

// Recarregar não confirma.
await abrirDietas();
conferir("recarregar: continua aguardando confirmação", (await cA.getByText("Aguardando confirmação de envio").count()) === 1, null);
await cA.getByRole("button", { name: "Ainda não enviei" }).click();
await pg.waitForTimeout(800);
conferir("Ainda não enviei: volta a pendente", avisoDe(A)[1] === "pendente" && (await cA.getByText("Dieta disponível · aviso pendente").count()) === 1, avisoDe(A));

// Falha ao salvar a confirmação: o cartão fica.
await api(pg, `/api/nutricao/avisos-dieta/${AV1}`, "POST", { acao: "abrir" });
await abrirDietas();
await pg.route("**/api/nutricao/avisos-dieta/*", (rota) =>
  rota.request().postData()?.includes('"confirmar"') ? rota.fulfill({ status: 500, contentType: "application/json", body: '{"erro":"falha simulada"}' }) : rota.continue()
);
await cA.getByRole("button", { name: "Confirmar envio e concluir" }).click();
await pg.waitForTimeout(1200);
conferir("falha na confirmação: cartão continua e estado preservado", (await cA.count()) === 1 && avisoDe(A)[1] === "aguardando_confirmacao", avisoDe(A));
await pg.unroute("**/api/nutricao/avisos-dieta/*");

// Confirmação: duas abas ao mesmo tempo, uma só efetiva.
const [c1, c2] = await Promise.all([
  api(pg, `/api/nutricao/avisos-dieta/${AV1}`, "POST", { acao: "confirmar", entregaId: ENT1 }),
  api(pg, `/api/nutricao/avisos-dieta/${AV1}`, "POST", { acao: "confirmar", entregaId: ENT1 }),
]);
const confirmado = sql(`select estado || '|' || (confirmado_por is not null) || '|' || modelo_mensagem || '|' || canal from dieta_avisos_whatsapp where id = '${AV1}';`);
conferir("confirmação idempotente e registrada", c1.status === 200 && c2.status === 200 && [c1, c2].filter((c) => c.corpo?.repetido).length === 1 && confirmado === "confirmado|true|dieta-disponivel-v1|whatsapp", [c1, c2, confirmado]);
await abrirDietas();
conferir("confirmado: cartão fora da lista e contador atualizado", (await cA.count()) === 0 && (await contador()) === antes - 1, await contador());

// Nova dieta depois do aviso confirmado: nova pendência.
const DA2 = dietaPronta(A);
await publicar(pg, DA2);
await abrirDietas();
conferir("nova publicação: novo aviso pendente", avisoDe(A)[1] === "pendente" && avisoDe(A)[0] !== AV1 && (await cA.getByText("Dieta disponível · aviso pendente").count()) === 1, avisoDe(A));

// --- 4. Senha própria e nova versão entre abrir e confirmar ---------------------------------
const DB1 = dietaPronta(PB);
await publicar(pg, DB1);
const [BV1, , BENT1] = avisoDe(PB);
const prepB = await api(pg, `/api/nutricao/avisos-dieta/${BV1}`, "POST", { acao: "preparar" });
conferir("acesso com senha própria", prepB.corpo?.acesso === "propria" && !JSON.stringify(prepB.corpo).includes("password"), prepB.corpo);
await abrirDietas();
await cartao(`Bruno Teste ${MARCA}`).getByRole("button", { name: "Avisar pelo WhatsApp" }).click();
await janela.getByLabel("Prévia da mensagem").waitFor({ timeout: 15000 });
conferir("4.2: mensagem com a senha já cadastrada", (await janela.getByLabel("Prévia da mensagem").innerText()).includes("Senha: utilize a senha que você já cadastrou"), null);
await janela.getByRole("button", { name: "Abrir WhatsApp" }).click();
await pg.waitForTimeout(800);
await pg.keyboard.press("Escape");
await publicar(pg, dietaPronta(PB));
const velha = await api(pg, `/api/nutricao/avisos-dieta/${BV1}`, "POST", { acao: "confirmar", entregaId: BENT1 });
const [BV2, estB2] = avisoDe(PB);
conferir("nova versão entre abrir e confirmar: recusa e nova pendência", velha.status === 409 && velha.corpo?.motivo === "substituido" && BV2 !== BV1 && estB2 === "pendente" && sql(`select estado from dieta_avisos_whatsapp where id = '${BV1}';`) === "substituido", [velha, estB2]);
await abrirDietas();
conferir("um cartão por paciente, na versão mais nova", (await pg.locator("div.rounded-xl", { hasText: `Bruno Teste ${MARCA}` }).filter({ has: pg.getByRole("button", { name: "Módulo de Nutrição" }) }).count()) === 1, null);

// --- 5. Cadastro incompleto ---------------------------------------------------------------
await publicar(pg, dietaPronta(PC));
await publicar(pg, dietaPronta(PD));
const [CV] = avisoDe(PC);
const [DV] = avisoDe(PD);
const prepC = await api(pg, `/api/nutricao/avisos-dieta/${CV}`, "POST", { acao: "preparar" });
const prepD = await api(pg, `/api/nutricao/avisos-dieta/${DV}`, "POST", { acao: "preparar" });
conferir("sem telefone: pendência e abertura recusada", prepC.corpo?.pendencias?.some((p) => p.campo === "telefone") && (await api(pg, `/api/nutricao/avisos-dieta/${CV}`, "POST", { acao: "abrir" })).status === 409, prepC.corpo?.pendencias);
conferir("sem acesso: pendência de acesso", prepD.corpo?.pendencias?.some((p) => p.campo === "acesso"), prepD.corpo?.pendencias);
await abrirDietas();
await cartao(`Carla Teste ${MARCA}`).getByRole("button", { name: "Avisar pelo WhatsApp" }).click();
await janela.getByText("Antes de avisar, corrija:").waitFor({ timeout: 15000 }).catch(() => undefined);
conferir("tela: pendência explicada, link ao cadastro e WhatsApp bloqueado",
  (await janela.getByRole("link", { name: "Abrir cadastro do paciente" }).count()) === 1 && (await janela.getByRole("button", { name: "Abrir WhatsApp" }).isDisabled()),
  null
);
await pg.keyboard.press("Escape");

// --- 6. PDFs antigos e permissão -------------------------------------------------------------
await pg.getByPlaceholder("Digite o nome do paciente...").fill(`Ana Teste ${MARCA}`);
await pg.getByRole("button", { name: `Ana Teste ${MARCA}` }).click();
await pg.waitForTimeout(1500);
conferir("histórico de PDFs continua acessível", (await pg.getByRole("button", { name: "Abrir PDF" }).count()) >= 1, null);
const pac = await sessao("teste.paciente@local.test", "654987");
conferir("paciente não acessa avisos nem dados de acesso", (await api(pac.pagina, "/api/nutricao/avisos-dieta")).status >= 401 && (await api(pac.pagina, `/api/nutricao/avisos-dieta/${BV2}`, "POST", { acao: "preparar" })).status >= 401, null);
await pac.contexto.close();

// --- 7. Celular -----------------------------------------------------------------------------
const cel = await sessao("teste.nutri@local.test", "teste-nutri-123", 390);
await cel.pagina.goto(`${B}/dietas`, { waitUntil: "networkidle" });
await cel.pagina.waitForTimeout(1500);
const larguraLista = await cel.pagina.evaluate(() => document.documentElement.scrollWidth);
await cel.pagina.locator("div.rounded-xl", { hasText: `Ana Teste ${MARCA}` }).getByRole("button", { name: "Avisar pelo WhatsApp" }).first().click();
await cel.pagina.locator(".p-dialog").getByText("E-mail de acesso").waitFor({ timeout: 15000 }).catch(() => undefined);
const larguraJanela = await cel.pagina.evaluate(() => document.documentElement.scrollWidth);
conferir("celular: lista e janela sem rolagem lateral", larguraLista <= 392 && larguraJanela <= 392, [larguraLista, larguraJanela]);
await cel.pagina.screenshot({ path: path.join(PASTA, "w1205-celular.png") });
await cel.contexto.close();

if (LOG_DO_DEV && fs.existsSync(LOG_DO_DEV)) conferir("senha fora dos logs do servidor", !fs.readFileSync(LOG_DO_DEV, "utf8").includes(SENHA), null);
conferir("sem erros de página ou 5xx", n.erros.length === 0, n.erros);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
