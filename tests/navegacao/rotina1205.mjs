// Importar rotina v1.1 (SPEC 05/12/2026): recordatório do paciente como
// fonte da rotina nas três aplicações. Cobre: paciente sem dieta anterior
// usa o recordatório; lista sem placeholders; prévia com a fonte; exemplo
// 11.5 (horários, segundo lanche criado antes do almoço, texto do paciente em
// cinza, refeição só com horário); recordatório intacto; assinatura estável;
// trocar a fonte limpa a prévia; recordatório de outro paciente recusado;
// criar outra dieta e substituir com repetição sem duplicar; Importar geral
// como antes; celular. Paciente sintético "Paciente Teste R1205".
import { chromium } from "playwright-core";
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
const literal = (valor) => `'${JSON.stringify(valor).replaceAll("'", "''")}'::jsonb`;
const NOME = "Paciente Teste R1205";

function limpar() {
  sql(`set session_replication_role = replica;
       delete from dietas where patient_id in (select id from patients where name like '${NOME}%');
       delete from recordatorios where patient_id in (select id from patients where name like '${NOME}%');
       delete from consultas where patient_id in (select id from patients where name like '${NOME}%');
       delete from patients where name like '${NOME}%';
       set session_replication_role = origin;`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
limpar();

const ALIMENTO = sql("select id from alimentos where not arquivado order by nome limit 1;");
const MEDIDA = { id: randomUUID(), singular: "porção", plural: "porções", quantidade: 50 };
const item = (nome) => ({ id: randomUUID(), alimentoId: ALIMENTO, nomeOriginal: nome, nomeExibido: nome, unidade: "g", medida: MEDIDA, numeroMedidas: 2, quantidadeAjustada: null, substituicoes: [], referencia: false });
function refeicao(nome, horario, itens) {
  const opcao = { id: randomUUID(), itens };
  return { id: randomUUID(), nome, horario, observacao: null, opcaoReferencia: opcao.id, opcoes: [opcao] };
}
const documento = (titulo, refeicoes) => ({
  esquema: 1,
  titulo,
  objetivo: "R1205",
  refeicoes,
  observacoes: [],
  hidratacao: { mlPorKg: null, observacoes: "Hidratação própria" },
  pesoReferencia: { valor: 70, origem: "Teste", data: "2026-12-01" },
  nutrientesAcompanhados: [],
});
const recRef = (nome, horario, itens) => ({
  id: randomUUID(),
  nome,
  horario,
  observacao: "comentário do paciente R1205",
  itens: itens.map(([alimento, quantidade]) => ({ id: randomUUID(), alimento, quantidade })),
});

const paciente = (nome) => sql(`insert into patients (name, plan) values ('${nome}', 'Semanal') returning id;`).split("\n")[0];
const consulta = (p, data) =>
  sql(`insert into consultas (patient_id, data, tipo, status, finalizada_em) values ('${p}', '${data}', 'retorno', 'finalizada', now()) returning id;`).split("\n")[0];
const dieta = (p, c, doc) => sql(`insert into dietas (patient_id, consulta_id, rascunho) values ('${p}', '${c}', ${literal(doc)}) returning id;`).split("\n")[0];
const recordatorio = (p, c, conteudo) => sql(`insert into recordatorios (patient_id, consulta_id, conteudo) values ('${p}', '${c}', ${literal(conteudo)}) returning id;`).split("\n")[0];
const rascunho = (id) => JSON.parse(sql(`select rascunho from dietas where id = '${id}';`));

const P = paciente(NOME);
const C_REC = consulta(P, "2026-11-01");
const conteudoRec = {
  observacoes: "observação geral R1205",
  refeicoes: [
    recRef("Café da manhã", "07:30", [["Pão com manteiga", "2 unidades"]]),
    recRef("Lanche da manhã", "09:30", [["Banana", "1"]]),
    recRef("Segundo lanche", "11:00", [["Iogurte", ""]]),
    recRef("Almoço", "12:30", [["Arroz, feijão e carne", "1 prato"]]),
    recRef("Ceia", "22:00", []),
  ],
};
const REC = recordatorio(P, C_REC, conteudoRec);
// Recordatório só com placeholders: não aparece.
recordatorio(P, C_REC, { observacoes: "", refeicoes: [recRef("", null, [["", ""]])] });
const recAntes = sql(`select conteudo::text || '|' || status || '|' || coalesce(lido_em::text, '-') from recordatorios where id = '${REC}';`);

const C = consulta(P, "2026-12-05");
const destinoDoc = documento("Dieta aberta R1205", [
  refeicao("Café da manhã", null, [item("Ovos R1205"), item("Aveia R1205")]),
  refeicao("Lanche da manhã", null, [item("Fruta R1205")]),
  refeicao("Almoço", null, [item("Frango R1205")]),
]);
const D = dieta(P, C, destinoDoc);

// Outro paciente com recordatório (para a recusa).
const P2 = paciente(`${NOME} outro`);
const REC2 = recordatorio(P2, consulta(P2, "2026-11-02"), { observacoes: "", refeicoes: [recRef("Café", "08:00", [["Pão", ""]])] });

async function sessao(largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/") && r.status() >= 500) erros.push(`${r.status()} ${url}`);
  });
  await pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
  await pagina.fill('input[type="email"]', "teste.nutri@local.test");
  await pagina.fill('input[type="password"]', "teste-nutri-123");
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

const n = await sessao();
const pg = n.pagina;
const URL_D = `${B}/nutricao/${P}/consultas/${C}/dietas?dieta=${D}`;

async function abrirJanela(pagina) {
  await pagina.goto(URL_D, { waitUntil: "networkidle" });
  await pagina.getByRole("button", { name: "Importar rotina" }).click();
  const janela = pagina.locator(".p-dialog").filter({ hasText: "Importar rotina do paciente" });
  await janela.waitFor();
  await pagina.waitForTimeout(500);
  return janela;
}

// --- 1. Sem dieta anterior: a fonte recordatório continua disponível ------------
let janela = await abrirJanela(pg);
conferir("dieta anterior vazia não bloqueia a janela", (await janela.getByText("Você pode usar o recordatório do paciente.").count()) === 1, null);
await janela.getByRole("radio", { name: "Recordatório do paciente" }).click();
await janela.getByLabel("Recordatórios do paciente").waitFor({ timeout: 15000 }).catch(() => undefined);
const itensLista = janela.locator('ul[aria-label="Recordatórios do paciente"] li');
conferir("lista só com o recordatório útil (placeholder fora)", (await itensLista.count()) === 1, await itensLista.count());
await itensLista.first().locator("label").click();
await janela.getByLabel("Prévia da rotina").waitFor({ timeout: 20000 }).catch(() => undefined);
await pg.waitForTimeout(300);
conferir("prévia identifica a fonte", /Fonte: Recordatório do paciente · consulta de 01\/11\/2026/.test(await janela.locator("[data-fonte]").innerText().catch(() => "")), null);
const acoes = Object.fromEntries(
  await Promise.all(
    ["Café da manhã", "Lanche da manhã", "Segundo lanche", "Almoço", "Ceia"].map(async (nome) => [nome, (await janela.locator(`li[data-origem="${nome}"] .p-tag`).innerText().catch(() => "")).trim()])
  )
);
conferir(
  "ações: manter, manter, criar antes do almoço, manter, criar",
  acoes["Café da manhã"] === "Manter alimentos" && acoes["Lanche da manhã"] === "Manter alimentos" && acoes["Segundo lanche"] === "Criar refeição" && acoes["Almoço"] === "Manter alimentos" && acoes["Ceia"] === "Criar refeição",
  acoes
);
conferir("textos neutros da fonte", (await janela.getByText("Criar outra dieta com a rotina do recordatório").count()) === 1, null);
await pg.screenshot({ path: path.join(PASTA, "rot1205-previa.png") });

// Trocar a fonte limpa a escolha e a prévia.
await janela.getByRole("radio", { name: "Dieta anterior do paciente" }).click();
await pg.waitForTimeout(400);
conferir("trocar a fonte limpa a prévia", (await janela.getByLabel("Prévia da rotina").count()) === 0 && (await janela.locator("[data-fonte]").count()) === 0, null);
await janela.getByRole("radio", { name: "Recordatório do paciente" }).click();
await itensLista.first().locator("label").click();
await janela.getByLabel("Prévia da rotina").waitFor({ timeout: 20000 });
await pg.waitForTimeout(300);

// --- 2. Aplicar ---------------------------------------------------------------------
await janela.getByRole("button", { name: "Aplicar rotina" }).click();
const aviso = pg.getByText(/^Rotina aplicada:/).first();
await aviso.waitFor({ timeout: 15000 }).catch(() => undefined);
const texto = (await aviso.innerText().catch(() => "")).trim();
conferir("resumo real", texto === "Rotina aplicada: 3 horários atualizados e 2 refeições criadas. Os alimentos existentes foram mantidos.", texto);
const depois = rascunho(D);
conferir("ordem: segundo lanche antes do almoço; ceia no fim", depois.refeicoes.map((r) => `${r.nome}@${r.horario}`).join() === "Café da manhã@07:30,Lanche da manhã@09:30,Segundo lanche@11:00,Almoço@12:30,Ceia@22:00", depois.refeicoes.map((r) => `${r.nome}@${r.horario}`));
conferir("alimentos prescritos mantidos", depois.refeicoes[0].opcoes[0].itens.map((i) => i.nomeExibido).join() === "Ovos R1205,Aveia R1205" && depois.refeicoes[1].opcoes[0].itens[0].nomeExibido === "Fruta R1205", null);
const iogurte = depois.refeicoes[2].opcoes[0].itens[0];
conferir("texto do paciente em cinza, sem alimento da base nem gramas", iogurte.informado === "Iogurte" && iogurte.referencia === true && iogurte.alimentoId === null && iogurte.quantidadeAjustada === null, iogurte);
conferir("refeição só com horário: sem alimento inventado", depois.refeicoes[4].opcoes[0].itens.length === 0, depois.refeicoes[4]);
conferir("observações do recordatório não viram orientação", depois.refeicoes.every((r) => !String(r.observacao ?? "").includes("R1205")) && depois.hidratacao.observacoes === "Hidratação própria", null);
conferir("recordatório intacto (conteúdo, estado e leitura)", sql(`select conteudo::text || '|' || status || '|' || coalesce(lido_em::text, '-') from recordatorios where id = '${REC}';`) === recAntes, null);
conferir("rastreabilidade registra recordatório, não dieta", sql(`select origens->-1->>'tipo' from dietas where id = '${D}';`) === "recordatorio", null);
await pg.waitForTimeout(800);
conferir(
  "texto informado aparece no editor",
  await pg.evaluate(() => document.body.innerText.includes("Iogurte") || [...document.querySelectorAll("input")].some((i) => i.value.includes("Iogurte"))),
  null
);

// --- 3. Assinatura estável e servidor ------------------------------------------------
const origemRec = { tipo: "recordatorio", id: REC };
const p1 = await api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: origemRec, modo: "previa_rotina" });
const p2 = await api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: origemRec, modo: "previa_rotina" });
conferir("assinatura estável entre conversões", p1.status === 200 && p1.corpo.assinatura === p2.corpo.assinatura, [p1.status, p1.corpo?.erro]);
conferir("segunda prévia: nada a criar", !p1.corpo.proposta.linhas.some((l) => l.acao === "criar"), p1.corpo.proposta.linhas.map((l) => l.acao));
const outro = { tipo: "recordatorio", id: REC2 };
const recusas = await Promise.all([
  api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: outro, modo: "previa_rotina" }),
  api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: outro, modo: "aplicar_rotina", revisao: 1, chave: randomUUID() }),
  api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: outro, modo: "nova", rotina: true, chave: randomUUID() }),
  api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: outro, modo: "substituir", rotina: true, revisao: 1, chave: randomUUID() }),
]);
conferir("recordatório de outro paciente recusado nas três aplicações", recusas.every((r) => r.status === 400), recusas.map((r) => r.status));
// Mudança real no recordatório invalida a prévia.
const p3 = await api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: origemRec, modo: "previa_rotina" });
sql(`update recordatorios set conteudo = jsonb_set(conteudo, '{refeicoes,0,horario}', '"07:45"') where id = '${REC}';`);
const velha = await api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: origemRec, modo: "aplicar_rotina", revisao: p3.corpo.revisao, assinatura: p3.corpo.assinatura, ajustes: {}, chave: randomUUID() });
conferir("recordatório alterado depois da prévia: 409", velha.status === 409 && velha.corpo?.conflito === "origem", velha);
sql(`update recordatorios set conteudo = jsonb_set(conteudo, '{refeicoes,0,horario}', '"07:30"') where id = '${REC}';`);

// --- 4. Criar outra dieta e substituir, com repetição ----------------------------------
const chaveNova = randomUUID();
const [n1, n2] = await Promise.all([
  api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: origemRec, modo: "nova", rotina: true, chave: chaveNova }),
  api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: origemRec, modo: "nova", rotina: true, chave: chaveNova }),
]);
const criadas = Number(sql(`select count(*) from dietas where consulta_id = '${C}';`));
conferir("criar outra dieta repetido: uma aba só", n1.corpo?.id === n2.corpo?.id && criadas === 2, [n1, n2, criadas]);
const nova = rascunho(n1.corpo.id);
conferir(
  "outra dieta com a rotina do recordatório (com a ceia e o texto do paciente)",
  nova.titulo === "Nova dieta (recordatório)" && nova.refeicoes.length === 5 && nova.refeicoes[2].opcoes[0].itens[0].informado === "Iogurte" && nova.refeicoes.every((r) => r.opcoes.every((o) => o.itens.every((i) => i.referencia))),
  nova.refeicoes.map((r) => r.nome)
);
conferir("ids novos na cópia", !nova.refeicoes.some((r) => conteudoRec.refeicoes.some((x) => x.id === r.id)), null);
conferir("dieta aberta intacta ao criar outra", JSON.stringify(rascunho(D)) === JSON.stringify(depois), null);
const revisao = Number(sql(`select revisao from dietas where id = '${n1.corpo.id}';`));
const chaveSub = randomUUID();
const s1 = await api(pg, `/api/nutricao/dietas/${n1.corpo.id}/importar`, "POST", { origem: origemRec, modo: "substituir", rotina: true, revisao, chave: chaveSub });
const s2 = await api(pg, `/api/nutricao/dietas/${n1.corpo.id}/importar`, "POST", { origem: origemRec, modo: "substituir", rotina: true, revisao, chave: chaveSub });
conferir("substituir repetido: aplicado uma vez", s1.status === 200 && s2.corpo?.repetido === true && Number(sql(`select revisao from dietas where id = '${n1.corpo.id}';`)) === revisao + 1, [s1, s2]);

// --- 5. Importar geral (fora da rotina): como antes ------------------------------------
const geral = await api(pg, `/api/nutricao/dietas/${D}/importar`, "POST", { origem: origemRec, modo: "nova" });
const docGeral = rascunho(geral.corpo.id);
conferir("Importar geral do recordatório: só refeições com alimentos (regra de antes)", docGeral.refeicoes.length === 4 && !docGeral.refeicoes.some((r) => r.nome === "Ceia"), docGeral.refeicoes.map((r) => r.nome));

// --- 6. Celular ----------------------------------------------------------------------------
const cel = await sessao(390);
janela = await abrirJanela(cel.pagina);
await janela.getByRole("radio", { name: "Recordatório do paciente" }).click();
await janela.locator('ul[aria-label="Recordatórios do paciente"] li').first().locator("label").click();
await janela.getByLabel("Prévia da rotina").waitFor({ timeout: 20000 }).catch(() => undefined);
const largura = await cel.pagina.evaluate(() => document.documentElement.scrollWidth);
conferir("celular: escolha da fonte e prévia sem rolagem lateral", largura <= 392 && (await janela.getByLabel("Prévia da rotina").count()) === 1, largura);
await cel.pagina.screenshot({ path: path.join(PASTA, "rot1205-celular.png") });
await cel.contexto.close();

conferir("sem erros de página ou 5xx", n.erros.length === 0 && cel.erros.length === 0, [...n.erros, ...cel.erros]);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
