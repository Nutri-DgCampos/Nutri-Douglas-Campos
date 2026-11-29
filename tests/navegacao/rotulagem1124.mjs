// SPEC Implementação completa do Módulo Tabela Nutricional (24/11/2026).
//
// Ponta a ponta com dados sintéticos: menu e acesso; clientes e receitas
// (salvar, reabrir, duplicar, arquivar); conversões e densidade; lacunas,
// traço e complementos sem mexer na base; o caso numérico da SPEC; lupa
// num líquido; finalização com versão imutável e PDF privado; duplo
// clique; reimpressão idêntica; alteração posterior que não muda a versão;
// substituição e revogação; PDF medido no arquivo (70 mm, fontes
// embutidas, A4) e layout que não cabe; autorização (paciente, educador,
// sem sessão); celular.
//
// Fontes (29/11/2026): Helvetica padrão do PDF na tabela e Liberation Sans
// Narrow (lib/rotulagem/fontes) na lupa, com o aviso de não comercialização
// no rodapé de todas as páginas. Rode com o next dev na 3100 e com
// ARQUIVOS_DIR exportado aqui também (o teste apaga os PDFs que criou).
import { chromium } from "playwright-core";
import { fecharBalaoDoAparelho } from "./balaoDoAparelho.mjs";
import { execSync } from "node:child_process";
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";

const B = "http://localhost:3100";
const ARQUIVOS = process.env.ARQUIVOS_DIR;
if (!ARQUIVOS) {
  console.error("Exporte ARQUIVOS_DIR (o mesmo do next dev).");
  process.exit(2);
}
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 900)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const MM = 72 / 25.4;
const EMAIL_EDUCADOR = "teste.educador.r1124@local.test";

function limpar() {
  const receitas = sql("select coalesce(string_agg(id::text, ','), '') from rotulagem_receitas where nome like '%R1124%';").split(",").filter(Boolean);
  for (const r of receitas) fs.rmSync(path.join(ARQUIVOS, "rotulagem", r), { recursive: true, force: true });
  // Só no banco local de teste: a trava de exclusão das versões (correta em uso real) fica desligada nesta sessão.
  sql(`set session_replication_role = replica;
       delete from rotulagem_versoes where receita_id in (select id from rotulagem_receitas where nome like '%R1124%');
       delete from rotulagem_receitas where nome like '%R1124%';
       delete from rotulagem_clientes where nome like '%R1124%';
       delete from medidas_caseiras where alimento_id in (select id from alimentos where nome like '%R1124%');
       delete from alimentos_nutrientes where alimento_id in (select id from alimentos where nome like '%R1124%');
       delete from alimentos where nome like '%R1124%';
       delete from treino_modelos_anamnese where criado_por in (select id from users where email = '${EMAIL_EDUCADOR}');
       delete from users where email = '${EMAIL_EDUCADOR}';`);
}
let concluido = false;
process.on("exit", () => {
  if (!concluido) limpar();
});
limpar();

// --- Alimentos sintéticos (fonte manual) ---------------------------------------
function alimento(nome, base, valores, densidade = null) {
  const id = sql(`insert into alimentos (nome, fonte, unidade_base, densidade_g_ml) values ('${nome}', 'manual', '${base}', ${densidade ?? "null"}) returning id;`).split("\n")[0];
  const linhas = Object.entries(valores).map(([n, v]) => (v === "Tr" ? `('${id}', '${n}', null, true, 'manual')` : `('${id}', '${n}', ${v}, false, 'manual')`));
  sql(`insert into alimentos_nutrientes (alimento_id, nutriente, valor, traco, fonte) values ${linhas.join(",")};`);
  return id;
}
const completo = (x) => ({ carboidratos: 0, proteinas: 0, lipidios: 0, ag_saturados: 0, ag_18_1_trans: 0, ag_18_2_trans: 0, fibras: 0, fibras_soluveis: 0, sodio: 0, ...x });
const A = alimento("Ingrediente A R1124", "g", completo({ proteinas: 10, sodio: 200, carboidratos: 20, lipidios: 5, ag_saturados: 1, fibras: 2, fibras_soluveis: 0.5 }));
const BB = alimento("Ingrediente B R1124", "g", completo({ proteinas: 5, sodio: 400, carboidratos: 10, lipidios: 2, ag_saturados: 0.5, fibras: 1, fibras_soluveis: 0.2 }));
const MOLHO = alimento("Molho C R1124", "ml", completo({ proteinas: 1, sodio: 500, carboidratos: 5, lipidios: 8, ag_saturados: 4, fibras: 0, fibras_soluveis: 0 }), 1.1);
const TRACO = alimento("Tempero com traço R1124", "g", completo({ sodio: "Tr" }));
const MEDIDA = sql(`insert into medidas_caseiras (alimento_id, nome_singular, nome_plural, quantidade) values ('${BB}', 'colher R1124', 'colheres R1124', 15) returning id;`).split("\n")[0];
const baseAntes = sql("select md5(string_agg(alimento_id::text || nutriente || coalesce(valor::text, '') || traco::text, ',' order by alimento_id, nutriente)) from alimentos_nutrientes where alimento_id in (select id from alimentos where nome like '%R1124%');");

const navegador = await chromium.launch({ channel: "msedge", headless: true });
async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  const pagina = await contexto.newPage();
  await fecharBalaoDoAparelho(pagina);
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/rotulagem") && r.status() >= 500) erros.push(`${r.status()} ${url}`);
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
      const tipo = r.headers.get("content-type") ?? "";
      return { status: r.status, corpo: tipo.includes("json") ? await r.json().catch(() => null) : null };
    },
    [url, metodo, corpo]
  );
const baixar = (pagina, url) =>
  pagina.evaluate(async (u) => {
    const r = await fetch(u);
    const b = new Uint8Array(await r.arrayBuffer());
    return { status: r.status, tipo: r.headers.get("content-type"), bytes: Array.from(b) };
  }, url);

async function lerPdf(bytes) {
  const doc = await pdfjs.getDocument({ data: new Uint8Array(bytes), useSystemFonts: false, disableFontFace: true }).promise;
  const paginas = [];
  for (let i = 1; i <= doc.numPages; i++) {
    const p = await doc.getPage(i);
    const [x0, y0, x1, y1] = p.view;
    const texto = (await p.getTextContent()).items.map((t) => t.str).join(" ");
    paginas.push({ largura: x1 - x0, altura: y1 - y0, texto });
  }
  return paginas;
}

const n = await sessao("teste.nutri@local.test", "teste-nutri-123");

// =================================================================================
// Menu e acesso
// =================================================================================
await n.pagina.goto(`${B}/inicio`, { waitUntil: "networkidle" });
const itens = await n.pagina.locator("aside.menu-lateral nav a").allInnerTexts();
const i = (t) => itens.findIndex((x) => x.trim() === t);
conferir("menu: “Módulo Tabela Nutricional” logo acima do Treino e depois da Nutrição", i("Módulo Tabela Nutricional") === i("Módulo de Treino") - 1 && i("Módulo de Nutrição") === i("Módulo Tabela Nutricional") - 1, itens);
await n.pagina.goto(`${B}/tabela-nutricional`, { waitUntil: "networkidle" });
await n.pagina.getByRole("heading", { name: "Módulo Tabela Nutricional" }).waitFor({ timeout: 20000 });
conferir("rota abre o módulo funcional e destaca o item", (await n.pagina.locator('aside.menu-lateral a[aria-current="page"]').innerText()).includes("Tabela Nutricional"), null);

// =================================================================================
// Cliente e receita
// =================================================================================
const cliente = await api(n.pagina, "/api/rotulagem/clientes", "POST", { nome: "Padaria Teste R1124", documento: "00.000.000/0001-00", telefone: "(11) 3333-0000" });
conferir("cliente comercial opcional criado", cliente.status === 200 && cliente.corpo.id, cliente);
const r1 = (await api(n.pagina, "/api/rotulagem/receitas", "POST", { nome: "Hambúrguer R1124", clienteId: cliente.corpo.id })).corpo.id;
const sem = await api(n.pagina, "/api/rotulagem/receitas", "POST", { nome: "Sem cliente R1124" });
conferir("receita com e sem cliente", Boolean(r1) && sem.status === 200, sem);

let leitura = (await api(n.pagina, `/api/rotulagem/receitas/${r1}`)).corpo;
const id = () => crypto.randomUUID();
const item = (extra) => ({ id: id(), tipo: "alimento", alimentoId: null, alimentoNome: "", quantidade: null, unidade: "g", medidaId: null, densidade: null, aguaSemNutrientes: false, evaporada: false, nomeNaLista: "", subingredientes: "", aditivo: null, carboidratoIncluiFibra: false, complementos: {}, ...extra });
const comp = (valor, fonte = "Ficha técnica do fornecedor (teste)") => ({ estado: "valor", valor, teto: null, fonte, justificativa: "" });
const porcaoHamburguer = (await import("../../lib/rotulagem/normas/porcoes.ts")).PORCOES_DO_ANEXO_V.find((p) => p.produto === "Hambúrguer à base de carnes").id;
const alergenicos = Object.fromEntries((await import("../../lib/rotulagem/normas/catalogo.ts")).ALERGENICOS.map((a) => [a.chave, { estado: "nao_contem", fonte: "Fichas técnicas dos ingredientes (teste)" }]));
const dados1 = {
  ...leitura.receita.dados,
  descricao: "Misturar e grelhar.",
  base: "g",
  rendimento: 400,
  porcao: { origem: "anexo_v", itemAnexoV: porcaoHamburguer, valor: null, medidaCaseira: "1 unidade", justificativa: "" },
  embalagem: { conteudo: 400, areaPainelPrincipalCm2: 120 },
  enquadramento: { categoria: "Hambúrguer sintético para teste", foraDoEscopo: [], prontoParaConsumo: true, lupaVedadaItem: null, lupaSomenteNutrientes: null, lupaOpcional: null },
  ingredientes: [
    item({ alimentoId: A, alimentoNome: "Ingrediente A R1124", quantidade: 100, nomeNaLista: "ingrediente A", complementos: { acucares_totais: comp(5), acucares_adicionados: comp(3) } }),
    item({ alimentoId: BB, alimentoNome: "Ingrediente B R1124", quantidade: 200, nomeNaLista: "ingrediente B", complementos: { acucares_totais: comp(1), acucares_adicionados: comp(0) } }),
    item({ tipo: "agua", alimentoNome: "Água", quantidade: 200, unidade: "g", aguaSemNutrientes: true, nomeNaLista: "água" }),
  ],
  declaracoes: { ...leitura.receita.dados.declaracoes, alergenicos, gluten: { estado: "nao_contem", fonte: "Fornecedores (teste)" }, lactose: { estado: "nao_contem", fonte: "Fornecedores (teste)" }, listaConfirmada: true, conferidoPeloNutricionista: true },
};
let salvo = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PUT", { nome: "Hambúrguer R1124", clienteId: cliente.corpo.id, dados: dados1, revisao: leitura.receita.revisao });
conferir("rascunho salvo com controle de revisão", salvo.status === 200 && salvo.corpo.revisao === leitura.receita.revisao + 1, salvo.corpo?.erro);
const conflito = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PUT", { nome: "Hambúrguer R1124", dados: dados1, revisao: leitura.receita.revisao });
conferir("edição concorrente (revisão antiga): 409, nada perdido", conflito.status === 409, conflito);
const invalido = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PUT", { nome: "Hambúrguer R1124", dados: { ...dados1, rendimento: -5 }, revisao: salvo.corpo.revisao });
conferir("número inválido recusado no servidor", invalido.status === 400, invalido.corpo);

const av = salvo.corpo.avaliacao;
const linha = (chave) => av.resultado.tabela.find((l) => l.chave === chave);
conferir(
  "caso da SPEC: 5 g e 250 mg por 100 g; 4 g e 200 mg na porção de 80 g; %VD 8 e 10",
  linha("proteinas").por100.texto === "5" && linha("proteinas").porPorcao.texto === "4" && linha("sodio").por100.texto === "250" && linha("sodio").porPorcao.texto === "200" && linha("proteinas").vd.texto === "8" && linha("sodio").vd.texto === "10",
  av.resultado.tabela.map((l) => [l.chave, l.por100.texto, l.porPorcao.texto, l.vd.texto])
);
conferir("memória: 20 g de proteína e 1.000 mg de sódio no lote, massa inicial 500 g", av.resultado.memoria.totais.proteinas.min === 20 && av.resultado.memoria.totais.sodio.min === 1000 && av.resultado.memoria.massaInicial === 500, av.resultado.memoria.totais);
conferir("pronta para revisão, sem pendências", av.situacao === "pronta", av.pendencias);
conferir("lista de ingredientes em ordem decrescente", av.lista.texto === "INGREDIENTES: ingrediente B, água, ingrediente A.", av.lista.texto);

// =================================================================================
// Finalização, imutabilidade e reimpressão
// =================================================================================
const fin = await api(n.pagina, `/api/rotulagem/receitas/${r1}/versoes`, "POST", { revisao: salvo.corpo.revisao });
conferir("finalizar: versão 1", fin.status === 200 && fin.corpo.numero === 1 && !fin.corpo.repetida, fin.corpo);
const dupla = await api(n.pagina, `/api/rotulagem/receitas/${r1}/versoes`, "POST", { revisao: salvo.corpo.revisao });
conferir("duplo clique: a mesma versão, sem duplicar", dupla.corpo?.numero === 1 && dupla.corpo.repetida && sql(`select count(*) from rotulagem_versoes where receita_id = '${r1}';`) === "1", dupla.corpo);
let imutavel = false;
try {
  sql(`update rotulagem_versoes set snapshot = '{}'::jsonb where receita_id = '${r1}';`);
} catch {
  imutavel = true;
}
conferir("versão imutável no banco", imutavel, null);
const caminho = path.join(ARQUIVOS, "rotulagem", sql(`select pdf_caminho from rotulagem_versoes where id = '${fin.corpo.id}';`));
const shaGravado = sql(`select pdf_sha256 from rotulagem_versoes where id = '${fin.corpo.id}';`);
conferir("PDF gravado na pasta privada com o hash registrado", fs.existsSync(caminho) && crypto.createHash("sha256").update(fs.readFileSync(caminho)).digest("hex") === shaGravado, caminho);

const pdf1 = await baixar(n.pagina, `/api/rotulagem/versoes/${fin.corpo.id}/pdf`);
conferir("reimpressão: os mesmos bytes do arquivo emitido", pdf1.status === 200 && crypto.createHash("sha256").update(Buffer.from(pdf1.bytes)).digest("hex") === shaGravado, pdf1.status);
const paginas = await lerPdf(pdf1.bytes);
conferir(
  "etiqueta medida no arquivo: 70 mm de largura, tabela, valores e rodapé do %VD",
  Math.abs(paginas[0].largura - 70 * MM) < 0.5 && paginas[0].texto.includes("INFORMAÇÃO NUTRICIONAL") && paginas[0].texto.includes("250") && paginas[0].texto.includes("Percentual de valores diários"),
  { largura: paginas[0].largura / MM, texto: paginas[0].texto.slice(0, 200) }
);
conferir("tabela em Helvetica padrão (sem fonte embutida) e sem lupa quando abaixo dos limites", !Buffer.from(pdf1.bytes).includes("FontFile2") && Buffer.from(pdf1.bytes).includes("/BaseFont /Helvetica") && paginas.length === 3, paginas.length);
conferir(
  "rodapé de todas as páginas: não pode ser comercializado (fonte da lupa)",
  paginas.every((p) => p.texto.replace(/\s+/g, " ").includes("Não pode ser comercializado devido à fonte da lupa (Arial) não estar de acordo com a ANVISA.")),
  paginas.map((p) => p.texto.slice(-160))
);
conferir("páginas de lista/advertências e de memória técnica", paginas[1].texto.includes("INGREDIENTES: ingrediente B, água, ingrediente A.") && paginas[1].texto.includes("NÃO CONTÉM GLÚTEN") && paginas[2].texto.includes("Memória técnica"), paginas[1].texto.slice(0, 300));
fs.writeFileSync(path.join(PASTA, "r1124-versao1.pdf"), Buffer.from(pdf1.bytes));

// Mudança posterior na base e na receita não altera a versão emitida.
sql(`update alimentos_nutrientes set valor = 99 where alimento_id = '${A}' and nutriente = 'proteinas';`);
const pdf1b = await baixar(n.pagina, `/api/rotulagem/versoes/${fin.corpo.id}/pdf`);
conferir("alterar a composição depois não muda a versão nem o PDF", crypto.createHash("sha256").update(Buffer.from(pdf1b.bytes)).digest("hex") === shaGravado && sql(`select snapshot->'avaliacao'->'resultado'->'memoria'->'totais'->'proteinas'->>'min' from rotulagem_versoes where id = '${fin.corpo.id}';`) === "20", null);
sql(`update alimentos_nutrientes set valor = 10 where alimento_id = '${A}' and nutriente = 'proteinas';`);
let lista = (await api(n.pagina, "/api/rotulagem/receitas")).corpo.receitas.find((x) => x.id === r1);
conferir("lista: finalizada (v1)", lista.situacao === "finalizada" && lista.ultima_versao === 1, lista);

// Nova revisão → nova versão; a anterior fica "substituída"; revogar preserva.
leitura = (await api(n.pagina, `/api/rotulagem/receitas/${r1}`)).corpo;
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PUT", { nome: "Hambúrguer R1124", clienteId: cliente.corpo.id, dados: { ...leitura.receita.dados, descricao: "Misturar, moldar e grelhar." }, revisao: leitura.receita.revisao });
lista = (await api(n.pagina, "/api/rotulagem/receitas")).corpo.receitas.find((x) => x.id === r1);
conferir("editar depois de finalizar: “alterada”, a versão 1 continua igual", lista.situacao === "alterada", lista);
const fin2 = await api(n.pagina, `/api/rotulagem/receitas/${r1}/versoes`, "POST", { revisao: salvo.corpo.revisao });
const situacoes = sql(`select string_agg(numero || '=' || situacao, ' ' order by numero) from rotulagem_versoes where receita_id = '${r1}';`);
conferir("versão 2 emitida e a 1 substituída (registro preservado)", fin2.corpo?.numero === 2 && situacoes === "1=substituida 2=emitida", situacoes);
const rev = await api(n.pagina, `/api/rotulagem/versoes/${fin2.corpo.id}`, "PATCH", { acao: "revogar", motivo: "Teste de revogação R1124" });
conferir("revogar: situação e motivo registrados, PDF continua disponível", rev.status === 200 && sql(`select situacao from rotulagem_versoes where id = '${fin2.corpo.id}';`) === "revogada" && (await baixar(n.pagina, `/api/rotulagem/versoes/${fin2.corpo.id}/pdf`)).status === 200, rev);

// Layout que não cabe: recusa com a largura necessária; a alternativa válida emite.
leitura = (await api(n.pagina, `/api/rotulagem/receitas/${r1}`)).corpo;
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PUT", { nome: "Hambúrguer R1124", clienteId: cliente.corpo.id, dados: { ...leitura.receita.dados, layout: { ...leitura.receita.dados.layout, larguraMm: 40 } }, revisao: leitura.receita.revisao });
const estreita = await api(n.pagina, `/api/rotulagem/receitas/${r1}/versoes`, "POST", { revisao: salvo.corpo.revisao });
conferir("40 mm não cabe: recusado com a largura necessária, sem versão nova", estreita.status === 409 && /precisa de \d+ mm/.test(estreita.corpo.erro) && sql(`select count(*) from rotulagem_versoes where receita_id = '${r1}';`) === "2", estreita.corpo);
const mmNecessarios = Number(/precisa de (\d+) mm/.exec(estreita.corpo?.erro ?? "")?.[1] ?? 0);
// A4 com várias cópias e marcas de corte.
leitura = (await api(n.pagina, `/api/rotulagem/receitas/${r1}`)).corpo;
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PUT", { nome: "Hambúrguer R1124", clienteId: cliente.corpo.id, dados: { ...leitura.receita.dados, layout: { formato: "a4", larguraMm: 70, copias: 12, margemMm: 10, espacamentoMm: 4, marcasDeCorte: true, incluirLupa: true } }, revisao: leitura.receita.revisao });
const a4 = await baixar(n.pagina, `/api/rotulagem/receitas/${r1}/previa`);
const pa4 = await lerPdf(a4.bytes);
conferir(
  "A4: página A4, 12 cópias em mais de uma página quando a altura pede, mesma largura real",
  a4.status === 200 && Math.abs(pa4[0].largura - 210 * MM) < 1 && pa4.filter((p) => p.texto.includes("INFORMAÇÃO NUTRICIONAL")).reduce((s, p) => s + (p.texto.match(/INFORMAÇÃO NUTRICIONAL/g) ?? []).length, 0) === 12,
  pa4.map((p) => [p.largura / MM, (p.texto.match(/INFORMAÇÃO NUTRICIONAL/g) ?? []).length])
);
fs.writeFileSync(path.join(PASTA, "r1124-a4.pdf"), Buffer.from(a4.bytes));
console.log(`      (largura mínima da tabela no modelo vertical: ${mmNecessarios} mm)`);

// =================================================================================
// Líquido com lupa, conversões e lacunas
// =================================================================================
const r2 = (await api(n.pagina, "/api/rotulagem/receitas", "POST", { nome: "Molho R1124" })).corpo.id;
leitura = (await api(n.pagina, `/api/rotulagem/receitas/${r2}`)).corpo;
const porcaoSuco = (await import("../../lib/rotulagem/normas/porcoes.ts")).PORCOES_DO_ANEXO_V.find((p) => p.produto === "Sucos de vegetais, frutas e sojas").id;
const criterios = { sem_acucares_adicionados: true, sem_ingredientes_com_acucares_adicionados: true, sem_substitutos_de_acucar: true, sem_processo_que_aumente_acucares: true };
const dados2 = (ingredientes) => ({
  ...dados1,
  base: "ml",
  rendimento: 1000,
  porcao: { origem: "anexo_v", itemAnexoV: porcaoSuco, valor: null, medidaCaseira: "1 copo", justificativa: "" },
  embalagem: { conteudo: 500, areaPainelPrincipalCm2: 150 },
  semAdicaoDeAcucares: criterios,
  ingredientes,
});
const molho = item({ alimentoId: MOLHO, alimentoNome: "Molho C R1124", quantidade: 1000, unidade: "ml", nomeNaLista: "molho C", complementos: { acucares_totais: comp(0), acucares_adicionados: comp(0) } });
// A em ml sem densidade: só essa conversão fica pendente (nunca 1 g = 1 ml).
const aEmMl = item({ alimentoId: A, alimentoNome: "Ingrediente A R1124", quantidade: 10, unidade: "ml", nomeNaLista: "ingrediente A", complementos: { acucares_totais: comp(0), acucares_adicionados: comp(0) } });
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r2}`, "PUT", { nome: "Molho R1124", dados: dados2([molho, aEmMl]), revisao: leitura.receita.revisao });
conferir("ml num ingrediente em g sem densidade: pendência de conversão", salvo.corpo.avaliacao.pendencias.some((p) => p.onde === "Ingrediente A R1124" && /densidade/.test(p.motivo)), salvo.corpo.avaliacao.pendencias.slice(0, 4));
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r2}`, "PUT", { nome: "Molho R1124", dados: dados2([molho, { ...aEmMl, densidade: { gPorMl: 1.2, fonte: "Medição própria (teste)" } }]), revisao: salvo.corpo.revisao });
const conv = salvo.corpo.avaliacao.composicaoUsada.find((c) => c.nome === "Ingrediente A R1124");
conferir("com densidade e fonte: 10 ml × 1,2 = 12 g, com a conversão na memória", conv.quantidade === 12 && /densidade 1,2 g\/ml/.test(conv.conversao), conv);
// Medida caseira do ingrediente B (15 g cada).
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r2}`, "PUT", {
  nome: "Molho R1124",
  dados: dados2([molho, { ...aEmMl, densidade: { gPorMl: 1.2, fonte: "Medição própria (teste)" } }, item({ alimentoId: BB, alimentoNome: "Ingrediente B R1124", quantidade: 2, unidade: "medida", medidaId: MEDIDA, nomeNaLista: "ingrediente B", complementos: { acucares_totais: comp(0), acucares_adicionados: comp(0) } })]),
  revisao: salvo.corpo.revisao,
});
conferir("medida caseira: 2 × 15 g = 30 g", salvo.corpo.avaliacao.composicaoUsada.find((c) => c.nome === "Ingrediente B R1124")?.quantidade === 30, null);
const lupa = salvo.corpo.avaliacao.resultado.lupa;
conferir("líquido: sódio e gordura saturada altos (limites de 300 mg e 3 g por 100 ml); açúcar adicionado 0 pelos critérios", lupa.find((l) => l.nutriente === "sodio").estado === "alto" && lupa.find((l) => l.nutriente === "gorduras_saturadas").estado === "alto" && lupa.find((l) => l.nutriente === "acucares_adicionados").estado === "abaixo", lupa);
const pr2 = await baixar(n.pagina, `/api/rotulagem/receitas/${r2}/previa`);
const p2 = await lerPdf(pr2.bytes);
conferir("prévia com a lupa num bloco próprio (ALTO EM, GORDURA SATURADA, SÓDIO), sem marca-d'água", p2.some((p) => p.texto.includes("ALTO EM") && p.texto.includes("SÓDIO") && p.texto.includes("GORDURA")) && !p2[0].texto.includes("ALTO EM"), p2.map((p) => p.texto.slice(0, 80)));
fs.writeFileSync(path.join(PASTA, "r1124-lupa.pdf"), Buffer.from(pr2.bytes));
conferir("lupa com a Liberation Sans Narrow negrito embutida", Buffer.from(pr2.bytes).includes("LiberationSansNarrow-Bold") && Buffer.from(pr2.bytes).includes("FontFile2"), null);
conferir("PDF com lupa também traz o aviso em todas as páginas", p2.every((p) => p.texto.replace(/\s+/g, " ").includes("Não pode ser comercializado")), p2.map((p) => p.texto.slice(-120)));

// Traço sem limite conhecido e lacuna.
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r2}`, "PUT", { nome: "Molho R1124", dados: dados2([molho, item({ alimentoId: TRACO, alimentoNome: "Tempero com traço R1124", quantidade: 5, nomeNaLista: "tempero" })]), revisao: salvo.corpo.revisao });
const sodio = salvo.corpo.avaliacao.resultado.tabela.find((l) => l.chave === "sodio");
conferir("traço sem teto e açúcares ausentes: pendentes, nunca zero", sodio.por100.estado === "pendente" && salvo.corpo.avaliacao.situacao === "com_pendencias" && salvo.corpo.avaliacao.pendencias.some((p) => /Tempero com traço R1124 · Açúcares totais/.test(p.onde)), sodio);
const prRasc = await lerPdf((await baixar(n.pagina, `/api/rotulagem/receitas/${r2}/previa`)).bytes);
conferir("prévia com pendências marcada como rascunho", prRasc[0].texto.includes("RASCUNHO"), prRasc[0].texto.slice(0, 120));
const recusa = await api(n.pagina, `/api/rotulagem/receitas/${r2}/versoes`, "POST", { revisao: salvo.corpo.revisao });
conferir("com pendências: finalização recusada, sem versão", recusa.status === 409 && sql(`select count(*) from rotulagem_versoes where receita_id = '${r2}';`) === "0", recusa.corpo);
conferir("complementos não mexem na base de alimentos", sql("select md5(string_agg(alimento_id::text || nutriente || coalesce(valor::text, '') || traco::text, ',' order by alimento_id, nutriente)) from alimentos_nutrientes where alimento_id in (select id from alimentos where nome like '%R1124%');") === baseAntes, null);

// Fora do escopo.
leitura = (await api(n.pagina, `/api/rotulagem/receitas/${r2}`)).corpo;
salvo = await api(n.pagina, `/api/rotulagem/receitas/${r2}`, "PUT", { nome: "Molho R1124", dados: { ...leitura.receita.dados, enquadramento: { ...leitura.receita.dados.enquadramento, foraDoEscopo: ["suplemento"] } }, revisao: leitura.receita.revisao });
conferir("suplemento: fora do escopo validado, sem rótulo final", salvo.corpo.avaliacao.pendencias.some((p) => /Fora do escopo validado/.test(p.motivo)), null);

// Duplicar e arquivar.
const dup = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PATCH", { acao: "duplicar" });
const copia = (await api(n.pagina, `/api/rotulagem/receitas/${dup.corpo.id}`)).corpo;
conferir("duplicar: cópia sem versões e sem a conferência marcada", copia.receita.nome === "Hambúrguer R1124 (cópia)" && copia.versoes.length === 0 && copia.receita.dados.declaracoes.conferidoPeloNutricionista === false, copia.receita.nome);
await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PATCH", { acao: "arquivar" });
const arquivada = await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PUT", { nome: "x R1124", dados: dados1, revisao: (await api(n.pagina, `/api/rotulagem/receitas/${r1}`)).corpo.receita.revisao });
conferir("arquivar: não edita e mantém as versões", arquivada.status === 409 && sql(`select count(*) from rotulagem_versoes where receita_id = '${r1}';`) === "2", arquivada.corpo);
await api(n.pagina, `/api/rotulagem/receitas/${r1}`, "PATCH", { acao: "desarquivar" });

// =================================================================================
// Autorização
// =================================================================================
const pac = await sessao("teste.paciente@local.test", "654987", 420);
conferir("paciente: APIs recusadas", (await api(pac.pagina, "/api/rotulagem/receitas")).status === 403 && (await baixar(pac.pagina, `/api/rotulagem/versoes/${fin.corpo.id}/pdf`)).status === 403, null);
await pac.pagina.goto(`${B}/tabela-nutricional`, { waitUntil: "networkidle" });
conferir("paciente: a página leva à área do paciente", pac.pagina.url().includes("/area-paciente"), pac.pagina.url());
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Educador Teste R1124", email: EMAIL_EDUCADOR, senha: "inicial-123", cref: "000123-G/SP" });
sql(`update users set must_change_password = false where email = '${EMAIL_EDUCADOR}';`);
const edu = await sessao(EMAIL_EDUCADOR, "inicial-123");
conferir("educador: APIs e PDF recusados", (await api(edu.pagina, `/api/rotulagem/receitas/${r1}`)).status === 403 && (await baixar(edu.pagina, `/api/rotulagem/versoes/${fin.corpo.id}/pdf`)).status === 403, null);
await edu.pagina.goto(`${B}/tabela-nutricional/receitas/${r1}`, { waitUntil: "networkidle" });
conferir("educador: a página leva ao início do Treino", edu.pagina.url().endsWith("/treino/inicio"), edu.pagina.url());
const anonimo = await fetch(`${B}/api/rotulagem/versoes/${fin.corpo.id}/pdf`);
conferir("sem sessão: recusado", anonimo.status === 401, anonimo.status);

// =================================================================================
// Tela (computador e celular)
// =================================================================================
const pg = n.pagina;
await pg.goto(`${B}/tabela-nutricional`, { waitUntil: "networkidle" });
await pg.getByText("Hambúrguer R1124", { exact: true }).waitFor({ timeout: 20000 });
await pg.locator("main").screenshot({ path: path.join(PASTA, "r1124-lista.png") });
await pg.goto(`${B}/tabela-nutricional/receitas/${r1}`, { waitUntil: "networkidle" });
await pg.getByRole("region", { name: "Resultado" }).getByText("INFORMAÇÃO NUTRICIONAL").waitFor({ timeout: 20000 });
conferir("editor: prévia da tabela com os valores calculados no servidor", (await pg.getByRole("region", { name: "Resultado" }).innerText()).includes("250"), null);
await pg.screenshot({ path: path.join(PASTA, "r1124-editor.png"), fullPage: true });
// Editar pela tela: salva e recalcula.
await pg.getByLabel("Nome do produto ou receita").fill("Hambúrguer R1124 editado");
await pg.getByText("Salvo", { exact: true }).waitFor({ timeout: 20000 });
conferir("edição pela tela salva sozinha", sql(`select nome from rotulagem_receitas where id = '${r1}';`) === "Hambúrguer R1124 editado", null);

const cel = await sessao("teste.nutri@local.test", "teste-nutri-123", 390);
await cel.pagina.goto(`${B}/tabela-nutricional`, { waitUntil: "networkidle" });
await cel.pagina.getByText("Hambúrguer R1124 editado").waitFor({ timeout: 20000 });
const larguraOk = await cel.pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
await cel.pagina.getByRole("button", { name: /Mais/ }).click().catch(() => {});
await cel.pagina.waitForTimeout(600);
const mais = await cel.pagina.locator(".p-sidebar a").allInnerTexts().catch(() => []);
const im = (t) => mais.findIndex((x) => x.trim() === t);
conferir("celular: lista sem rolagem lateral e “Mais” na ordem Nutrição, Tabela, Treino", larguraOk && im("Módulo Tabela Nutricional") === im("Módulo de Treino") - 1 && im("Módulo de Nutrição") === im("Módulo Tabela Nutricional") - 1, { larguraOk, mais });
await cel.pagina.keyboard.press("Escape");
await cel.pagina.goto(`${B}/tabela-nutricional/receitas/${r1}`, { waitUntil: "networkidle" });
await cel.pagina.getByText("INFORMAÇÃO NUTRICIONAL").first().waitFor({ timeout: 20000 });
conferir("celular: editor sem rolagem lateral da página", await cel.pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), null);
await cel.pagina.screenshot({ path: path.join(PASTA, "r1124-editor-celular.png") });

conferir("telas sem erro", !n.erros.length && !cel.erros.length && !pac.erros.length && !edu.erros.length, [...n.erros, ...cel.erros, ...pac.erros, ...edu.erros]);

await navegador.close();
limpar();
concluido = true;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
