// Importar rotina preservando alimentos (SPEC 02/12/2026). Cobre: prévia na
// janela com ação por refeição, aplicação sobre a dieta aberta (horários,
// alimentos preservados, refeição vazia com referências, refeição criada
// antes do almoço), resumo real, origem intacta, repetição sem duplicar
// (nova aplicação e mesma requisição), conflito de revisão e de origem,
// ambiguidade resolvida na prévia, cancelar sem alterar, "criar outra dieta"
// preservando a aberta, outras modalidades recusadas e celular.
// Ver LEIA-ME.md.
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

const P = "b95d6aa9-ea74-4584-9d7d-f22031b042a0";
const MARCA = "TESTE ROT1202";

function limpar() {
  sql(`set session_replication_role = replica;
       create temp table cons_rot as select distinct consulta_id as id from dietas where patient_id = '${P}' and rascunho->>'objetivo' = '${MARCA}';
       delete from dietas where consulta_id in (select id from cons_rot);
       delete from consultas where id in (select id from cons_rot);
       set session_replication_role = origin;`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
limpar();

const ALIMENTO = sql("select id from alimentos where not arquivado order by nome limit 1;");
const MEDIDA = { id: randomUUID(), singular: "porção", plural: "porções", quantidade: 50 };
const item = (nome, extra = {}) => ({
  id: randomUUID(),
  alimentoId: ALIMENTO,
  nomeOriginal: nome,
  nomeExibido: nome,
  unidade: "g",
  medida: MEDIDA,
  numeroMedidas: 2,
  quantidadeAjustada: null,
  substituicoes: [],
  referencia: false,
  ...extra,
});
const vazio = () => ({ ...item(""), alimentoId: null, nomeOriginal: null, nomeExibido: null, unidade: null, medida: null, numeroMedidas: null });
function refeicao(nome, horario, itens, opcoesExtras = []) {
  const opcao = { id: randomUUID(), itens };
  return { id: randomUUID(), nome, horario, observacao: null, opcaoReferencia: opcao.id, opcoes: [opcao, ...opcoesExtras] };
}
const documento = (titulo, refeicoes) => ({
  esquema: 1,
  titulo,
  objetivo: MARCA,
  refeicoes,
  observacoes: [{ id: randomUUID(), titulo: "Própria", texto: `Observação de ${titulo}` }],
  hidratacao: { mlPorKg: 35, observacoes: `Hidratação de ${titulo}` },
  pesoReferencia: { valor: 70, origem: "Teste", data: "2026-12-01" },
  nutrientesAcompanhados: [],
});

function novaConsulta(data) {
  return sql(`insert into consultas (patient_id, data, tipo, status, finalizada_em) values ('${P}', '${data}', 'retorno', 'finalizada', now()) returning id;`).split("\n")[0];
}
function novaDieta(consulta, doc) {
  return sql(
    `insert into dietas (patient_id, consulta_id, rascunho, criada_por)
     values ('${P}', '${consulta}', ${literal(doc)}, null) returning id;`
  ).split("\n")[0];
}
const rascunho = (id) => JSON.parse(sql(`select rascunho from dietas where id = '${id}';`));
const revisao = (id) => Number(sql(`select revisao from dietas where id = '${id}';`));

// Dieta anterior (origem) e dieta aberta (destino).
const origemDoc = documento("Rotina anterior ROT", [
  refeicao("Café da manhã", "07:30", [item("Pão ROT")]),
  refeicao("Lanche da manhã", "09:30", [item("Fruta ROT")]),
  refeicao("Segundo lanche", "11:00", [item("Iogurte ROT")]),
  refeicao("Almoço", "12:30", [item("Arroz ROT"), item("Feijão ROT")]),
  refeicao("Lanche da tarde", "16:00", [item("Castanhas ROT")]),
  refeicao("Jantar", "20:00", [item("Sopa ROT")]),
]);
const alternativa = { id: randomUUID(), itens: [item("Cuscuz NOVO")] };
const destinoDoc = documento("Dieta aberta ROT", [
  refeicao("café da  MANHÃ", "06:45", [item("Ovos NOVO", { quantidadeAjustada: 120 })], [alternativa]),
  refeicao("Lanche da manhã", null, [vazio()]),
  refeicao("Almoço", null, [item("Frango NOVO")]),
  refeicao("Jantar", "19:00", [item("Peixe NOVO")]),
]);
const CONSULTA_A = novaConsulta("2026-10-01");
const ORIGEM = novaDieta(CONSULTA_A, origemDoc);
const CONSULTA_B = novaConsulta("2026-12-02");
const DESTINO = novaDieta(CONSULTA_B, destinoDoc);
const origemAntes = sql(`select rascunho::text from dietas where id = '${ORIGEM}';`);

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

const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
const pg = n.pagina;
const URL_DESTINO = `${B}/nutricao/${P}/consultas/${CONSULTA_B}/dietas?dieta=${DESTINO}`;

async function abrirRotina(pagina) {
  await pagina.goto(URL_DESTINO, { waitUntil: "networkidle" });
  await pagina.getByRole("button", { name: "Importar rotina" }).click();
  const janela = pagina.locator(".p-dialog").filter({ hasText: "Importar rotina do paciente" });
  await janela.waitFor();
  await janela.getByText("Rotina anterior ROT").click();
  await janela.getByLabel("Prévia da rotina").waitFor({ timeout: 20000 });
  await pagina.waitForTimeout(300);
  return janela;
}
const linha = (janela, nome) => janela.locator(`li[data-origem="${nome}"]`);

// --- 1. Prévia ------------------------------------------------------------------------------
let janela = await abrirRotina(pg);
conferir("texto da aplicação principal", await janela.getByText("Aplicar horários e completar refeições vazias").isVisible(), null);
conferir(
  "explicação da aplicação principal",
  await janela.getByText("Os alimentos já inseridos serão mantidos. Refeições vazias ou ausentes receberão os alimentos anteriores em cinza, para sua revisão.").isVisible(),
  null
);
const acoes = {};
for (const nome of ["Café da manhã", "Lanche da manhã", "Segundo lanche", "Almoço", "Lanche da tarde", "Jantar"]) {
  acoes[nome] = (await linha(janela, nome).locator(".p-tag").innerText()).trim();
}
conferir(
  "ação por refeição na prévia",
  acoes["Café da manhã"] === "Manter alimentos" &&
    acoes["Lanche da manhã"] === "Trazer referências em cinza" &&
    acoes["Segundo lanche"] === "Criar refeição" &&
    acoes["Almoço"] === "Manter alimentos" &&
    acoes["Lanche da tarde"] === "Criar refeição" &&
    acoes["Jantar"] === "Manter alimentos",
  acoes
);
conferir("prévia mostra horário atual e o novo", /06:45\s*→\s*07:30/.test(await linha(janela, "Café da manhã").innerText()), await linha(janela, "Café da manhã").innerText());
await pg.screenshot({ path: path.join(PASTA, "rot1202-previa.png") });

// Cancelar não altera.
const revAntesCancelar = revisao(DESTINO);
await janela.getByRole("button", { name: "Cancelar" }).click();
await pg.waitForTimeout(500);
conferir("cancelar não altera o rascunho", revisao(DESTINO) === revAntesCancelar && rascunho(DESTINO).refeicoes.length === 4, revisao(DESTINO));

// --- 2. Aplicar -------------------------------------------------------------------------------
janela = await abrirRotina(pg);
await janela.getByRole("button", { name: "Aplicar rotina" }).click();
const aviso = pg.getByText(/^Rotina aplicada:/).first();
await aviso.waitFor({ timeout: 15000 }).catch(() => undefined);
const textoAviso = (await aviso.innerText().catch(() => "")).trim();
conferir(
  "resumo com os números reais",
  textoAviso === "Rotina aplicada: 4 horários atualizados, 1 refeição preenchida com referências e 2 refeições criadas. Os alimentos existentes foram mantidos.",
  textoAviso
);
const depois = rascunho(DESTINO);
const nomes = depois.refeicoes.map((r) => r.nome);
conferir(
  "refeições na ordem da prescrição; segundo lanche antes do almoço",
  JSON.stringify(nomes) === JSON.stringify(["café da  MANHÃ", "Lanche da manhã", "Segundo lanche", "Almoço", "Lanche da tarde", "Jantar"]),
  nomes
);
const [cafe, lanche, segundo, almoco, tarde, jantar] = depois.refeicoes;
const cafeAntes = destinoDoc.refeicoes[0];
// jsonb reordena as chaves: compara pelo conteúdo.
const canonico = (v) =>
  Array.isArray(v) ? v.map(canonico) : v && typeof v === "object" ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, canonico(v[k])])) : v;
const iguais = (a, b) => JSON.stringify(canonico(a)) === JSON.stringify(canonico(b));
conferir(
  "refeição preenchida: só o horário mudou (opções, alternativa, quantidade, ids)",
  iguais({ ...cafe, horario: cafeAntes.horario }, cafeAntes) && cafe.horario === "07:30",
  [cafe, cafeAntes]
);
conferir(
  "refeição vazia: mesmo id e nome, alimentos anteriores em cinza",
  lanche.id === destinoDoc.refeicoes[1].id && lanche.horario === "09:30" && lanche.opcoes[0].itens.map((i) => `${i.nomeExibido}:${i.referencia}`).join() === "Fruta ROT:true",
  lanche
);
conferir(
  "refeição criada: horário e referências",
  segundo.horario === "11:00" && segundo.opcoes.every((o) => o.itens.every((i) => i.referencia)) && segundo.observacao === null,
  segundo
);
conferir("almoço e jantar mantêm os próprios alimentos", almoco.opcoes[0].itens[0].nomeExibido === "Frango NOVO" && jantar.opcoes[0].itens[0].nomeExibido === "Peixe NOVO" && jantar.horario === "20:00", [almoco, jantar]);
conferir("lanche da tarde criado entre almoço e jantar", tarde.nome === "Lanche da tarde" && tarde.horario === "16:00", tarde);
conferir(
  "metadados da dieta aberta preservados",
  depois.titulo === "Dieta aberta ROT" && depois.hidratacao.observacoes === "Hidratação de Dieta aberta ROT" && depois.observacoes[0].texto === "Observação de Dieta aberta ROT" && depois.pesoReferencia.valor === 70,
  depois
);
conferir("origem intacta", sql(`select rascunho::text from dietas where id = '${ORIGEM}';`) === origemAntes, null);
const registro = JSON.parse(sql(`select origens->-1 from dietas where id = '${DESTINO}';`));
conferir(
  "rastreabilidade: origem, chave e correspondências",
  registro.aplicacao === "aplicar_rotina" && registro.id === ORIGEM && registro.correspondencias.length === 6 && registro.correspondencias.every((c) => c.destino),
  registro
);
const naTela = (texto) =>
  pg.evaluate((t) => document.body.innerText.includes(t) || [...document.querySelectorAll("input")].some((i) => i.value.includes(t)), texto);
await pg.waitForTimeout(800);
conferir("itens trazidos e preservados aparecem no editor", (await naTela("Iogurte ROT")) && (await naTela("Ovos NOVO")), null);
await pg.screenshot({ path: path.join(PASTA, "rot1202-aplicada.png"), fullPage: true });

// --- 3. Repetição ----------------------------------------------------------------------------
janela = await abrirRotina(pg);
const acoesDeNovo = await janela.locator("li[data-origem] .p-tag").allInnerTexts();
conferir("segunda prévia: nada a criar", !acoesDeNovo.includes("Criar refeição"), acoesDeNovo);
await janela.getByRole("button", { name: "Aplicar rotina" }).click();
const aviso2 = pg.getByText(/^Rotina aplicada: nada a alterar/).first();
conferir("aplicar de novo não muda nada", await aviso2.waitFor({ timeout: 15000 }).then(() => true).catch(() => false), null);
const segundaVez = rascunho(DESTINO);
conferir("sem refeições ou itens duplicados", JSON.stringify(segundaVez.refeicoes) === JSON.stringify(depois.refeicoes), segundaVez.refeicoes.length);

// Mesma requisição repetida (clique duplo / reenvio): resultado já gravado.
const previa = await api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", { origem: { tipo: "rotina", id: ORIGEM }, modo: "previa_rotina" });
const pedido = { origem: { tipo: "rotina", id: ORIGEM }, modo: "aplicar_rotina", revisao: previa.corpo.revisao, assinatura: previa.corpo.assinatura, ajustes: {}, chave: randomUUID() };
const [r1, r2] = await Promise.all([
  api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", pedido),
  api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", pedido),
]);
const r3 = await api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", pedido);
conferir(
  "mesma requisição: aplicada uma vez",
  r1.status === 200 && r2.status === 200 && r3.corpo?.repetido === true && [r1, r2].filter((r) => r.corpo?.repetido).length === 1 &&
    Number(sql(`select count(*) from dietas, jsonb_array_elements(origens) o where id = '${DESTINO}' and o->>'chave' = '${pedido.chave}';`)) === 1,
  [r1, r2, r3]
);

// --- 4. Conflitos ----------------------------------------------------------------------------
const p2 = await api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", { origem: { tipo: "rotina", id: ORIGEM }, modo: "previa_rotina" });
const atual = rascunho(DESTINO);
atual.refeicoes[0].observacao = "editada em outra janela";
const put = await api(pg, `/api/nutricao/dietas/${DESTINO}`, "PUT", { documento: atual, revisao: p2.corpo.revisao, salvar: false });
const velha = await api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", {
  origem: { tipo: "rotina", id: ORIGEM }, modo: "aplicar_rotina", revisao: p2.corpo.revisao, assinatura: p2.corpo.assinatura, ajustes: {}, chave: randomUUID(),
});
conferir("prévia desatualizada pela revisão: 409 sem gravar", put.status === 200 && velha.status === 409 && velha.corpo?.conflito === "revisao" && rascunho(DESTINO).refeicoes[0].observacao === "editada em outra janela", velha);
const p3 = await api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", { origem: { tipo: "rotina", id: ORIGEM }, modo: "previa_rotina" });
sql(`update dietas set rascunho = jsonb_set(rascunho, '{refeicoes,0,horario}', '"07:40"') where id = '${ORIGEM}';`);
const mudouOrigem = await api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", {
  origem: { tipo: "rotina", id: ORIGEM }, modo: "aplicar_rotina", revisao: p3.corpo.revisao, assinatura: p3.corpo.assinatura, ajustes: {}, chave: randomUUID(),
});
conferir("origem alterada depois da prévia: 409", mudouOrigem.status === 409 && mudouOrigem.corpo?.conflito === "origem", mudouOrigem);
sql(`update dietas set rascunho = jsonb_set(rascunho, '{refeicoes,0,horario}', '"07:30"') where id = '${ORIGEM}';`);

// Conflito pela tela: prévia aberta, outra janela grava, aplicar avisa e pede nova prévia.
janela = await abrirRotina(pg);
const outra = rascunho(DESTINO);
outra.refeicoes[0].observacao = "outra janela de novo";
await api(pg, `/api/nutricao/dietas/${DESTINO}`, "PUT", { documento: outra, revisao: revisao(DESTINO), salvar: false });
await janela.getByRole("button", { name: "Aplicar rotina" }).click();
await janela.getByText("A dieta mudou depois da prévia").waitFor({ timeout: 10000 }).catch(() => undefined);
conferir(
  "tela: conflito avisado e prévia para refazer",
  (await janela.getByText("A dieta mudou depois da prévia").isVisible().catch(() => false)) && (await janela.getByRole("button", { name: "Atualizar prévia" }).isVisible()),
  null
);
await janela.getByRole("button", { name: "Cancelar" }).click();

// --- 5. Outras modalidades e validações -----------------------------------------------------
const modelo = await api(pg, `/api/nutricao/dietas/${DESTINO}/importar`, "POST", { origem: { tipo: "dieta", id: ORIGEM }, modo: "aplicar_rotina", revisao: 1, chave: randomUUID() });
conferir("aplicar_rotina só para a rotina", modelo.status === 400, modelo);

// Ambiguidade: nomes livres com quantidades diferentes.
const CONSULTA_C = novaConsulta("2026-12-03");
const LIVRE = novaDieta(CONSULTA_C, documento("Livre ROT", [refeicao("Primeira", null, [item("Ovos NOVO")]), refeicao("Segunda", null, [item("Queijo NOVO")])]));
const origemLivre = novaDieta(CONSULTA_A, documento("Livre anterior ROT", [refeicao("Refeição A", "08:00", [item("Pão ROT")]), refeicao("Refeição B", "10:00", [item("Fruta ROT")]), refeicao("Refeição C", "15:00", [item("Leite ROT")])]));
const pl = await api(pg, `/api/nutricao/dietas/${LIVRE}/importar`, "POST", { origem: { tipo: "rotina", id: origemLivre }, modo: "previa_rotina" });
const semEscolha = await api(pg, `/api/nutricao/dietas/${LIVRE}/importar`, "POST", {
  origem: { tipo: "rotina", id: origemLivre }, modo: "aplicar_rotina", revisao: pl.corpo.revisao, assinatura: pl.corpo.assinatura, ajustes: {}, chave: randomUUID(),
});
conferir("ambígua não é aplicada por posição", pl.corpo.proposta.linhas.some((l) => l.ambigua) && semEscolha.status === 400 && rascunho(LIVRE).refeicoes.length === 2, semEscolha);

// Resolver na tela.
await pg.goto(`${B}/nutricao/${P}/consultas/${CONSULTA_C}/dietas?dieta=${LIVRE}`, { waitUntil: "networkidle" });
await pg.getByRole("button", { name: "Importar rotina" }).click();
janela = pg.locator(".p-dialog").filter({ hasText: "Importar rotina do paciente" });
await janela.getByText("Livre anterior ROT").click();
await janela.getByLabel("Prévia da rotina").waitFor({ timeout: 20000 });
const aplicarBotao = janela.getByRole("button", { name: "Aplicar rotina" });
conferir("aplicar bloqueado até escolher", await aplicarBotao.isDisabled(), null);
const escolhas = [
  ["Refeição A", "Primeira"],
  ["Refeição B", "Criar nova refeição neste ponto"],
  ["Refeição C", "Segunda"],
];
for (const [origemNome, destinoNome] of escolhas) {
  const select = janela.getByLabel(`Destino de ${origemNome}`);
  const valor = await select.locator("option:not([value=''])", { hasText: destinoNome }).first().getAttribute("value");
  await select.selectOption(valor);
  await pg.waitForTimeout(700);
}
conferir("aplicar liberado depois das escolhas", await aplicarBotao.isEnabled(), await janela.getByLabel("Prévia da rotina").innerText());
await aplicarBotao.click();
await pg.getByText(/^Rotina aplicada:/).first().waitFor({ timeout: 15000 }).catch(() => undefined);
const livre = rascunho(LIVRE);
conferir(
  "escolhas aplicadas: A→Primeira, B criada, C→Segunda",
  livre.refeicoes.map((r) => `${r.nome}@${r.horario}`).join() === "Primeira@08:00,Refeição B@10:00,Segunda@15:00",
  livre.refeicoes.map((r) => `${r.nome}@${r.horario}`)
);

// --- 6. Criar outra dieta preserva a aberta -------------------------------------------------
const antesNova = sql(`select rascunho::text from dietas where id = '${DESTINO}';`);
janela = await abrirRotina(pg);
await janela.getByText("Criar outra dieta com a rotina anterior").click();
await janela.getByRole("button", { name: "Criar outra dieta" }).click();
await pg.waitForTimeout(2500);
conferir(
  "criar outra dieta: nova aba e a aberta intacta",
  sql(`select rascunho::text from dietas where id = '${DESTINO}';`) === antesNova && Number(sql(`select count(*) from dietas where consulta_id = '${CONSULTA_B}';`)) === 2,
  null
);
// Substituir continua explícito.
janela = await abrirRotina(pg);
await janela.getByText("Substituir todo o conteúdo pela rotina anterior").click();
conferir("substituir pede confirmação destrutiva", await janela.getByRole("button", { name: "Substituir…" }).isVisible(), null);
await janela.getByRole("button", { name: "Cancelar" }).click();

// --- 7. Celular -------------------------------------------------------------------------------
const cel = await sessao("teste.nutri@local.test", "teste-nutri-123", 390);
janela = await abrirRotina(cel.pagina);
const largura = await cel.pagina.evaluate(() => document.documentElement.scrollWidth);
conferir("celular: prévia sem rolagem lateral", largura <= 392, largura);
await cel.pagina.screenshot({ path: path.join(PASTA, "rot1202-celular.png") });
await cel.contexto.close();

conferir("sem erros de página ou 5xx", n.erros.length === 0 && cel.erros.length === 0, [...n.erros, ...cel.erros]);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
