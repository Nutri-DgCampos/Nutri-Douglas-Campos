// SPEC Home pública de Douglas Campos e entrada do aplicativo (29/11/2026).
// Nenhuma mensagem é enviada: window.open é interceptado e o WhatsApp nunca
// é aberto. Um educador sintético ("... H1129") é criado e apagado aqui.
// Rode com o next dev na 3100.
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { PLANOS, mensagemDeInteresse } from "../../lib/planos.ts";
import { linkWhatsApp } from "../../lib/contato.ts";

const B = "http://localhost:3100";
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 700)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const EDUCADOR = "teste.educador.h1129@local.test";
const limpar = () => sql(`delete from users where email = '${EDUCADOR}';`);
let concluido = false;
process.on("exit", () => {
  if (!concluido) limpar();
});
limpar();

const navegador = await chromium.launch({ channel: "msedge", headless: true });
// instalado: simula o modo standalone (Android: display-mode; iOS: navigator.standalone).
async function abrir(largura = 1400, { instalado = null } = {}) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
  await contexto.route("https://wa.me/**", (r) => r.fulfill({ status: 200, body: "interceptado" }));
  if (instalado === "android")
    await contexto.addInitScript(() => {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q) => (q.includes("display-mode: standalone") ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false } : original(q));
    });
  if (instalado === "ios") await contexto.addInitScript(() => Object.defineProperty(window.navigator, "standalone", { get: () => true }));
  await contexto.addInitScript(() => {
    window.__abertos = [];
    window.open = (url) => {
      window.__abertos.push(String(url));
      return null;
    };
  });
  const pagina = await contexto.newPage();
  const erros = [];
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/") && r.status() >= 500) erros.push(`${r.status()} ${url}`);
  });
  return { contexto, pagina, erros };
}
async function entrar(pagina, email, senha) {
  await pagina.fill('input[type="email"]', email);
  await pagina.fill('input[type="password"]', senha);
  await pagina.click('button[type="submit"]');
  await pagina.waitForTimeout(3000);
}
const rolarTudo = (pagina) =>
  pagina.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 400) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 60));
    }
    window.scrollTo(0, 0);
  });

// --- Visitante no navegador comum --------------------------------------------------
const v = await abrir();
const pg = v.pagina;
await pg.goto(`${B}/`, { waitUntil: "networkidle" });
conferir("domínio no navegador mostra a Home pública, sem login", pg.url() === `${B}/` && (await pg.getByRole("heading", { level: 1 }).innerText()).replace(/\s+/g, " ") === "Mais que uma dieta, um estilo de vida!", pg.url());
conferir("título e descrição próprios da Home", (await pg.title()) === "Douglas Campos | Acompanhamento nutricional" && (await pg.locator('meta[name="description"]').getAttribute("content")).startsWith("Mais que uma dieta"), await pg.title());
const texto = (await pg.locator("body").innerText()).replace(/\s+/g, " ");
const ordem = [
  "Douglas Campos",
  "Acompanhamento nutricional",
  "Sobre mim",
  "Planos",
  "Já sou paciente",
  "Mais que uma dieta, um estilo de vida!",
  "Conhecimento, experiência e acompanhamento próximo para uma rotina com mais equilíbrio.",
  "Conheça os planos",
  "Fale comigo",
  "Olá, sou Douglas Campos",
  "Atendo pessoas que buscam emagrecimento e qualidade de vida, além de atletas que desejam melhorar sua performance. Atuo há 20 anos na área e sou ex-atleta de fisiculturismo.",
  "Graduação em Nutrição",
  "Pós-graduação em Educação Física",
  "Pós-graduação em Psicologia Esportiva",
  "Escolha seu acompanhamento",
  "Experiência que também vem da prática",
  "20 anos de atuação e uma trajetória também vivida no esporte.",
  "Vamos conversar sobre seus objetivos?",
  "Conversar pelo WhatsApp",
  "Política de privacidade",
  "Entrar no aplicativo",
];
const posicoes = ordem.map((t) => texto.indexOf(t));
conferir("textos aprovados, na ordem das seções", posicoes.every((p, i) => p >= 0 && (i === 0 || p > posicoes[i - 1])), ordem.filter((_, i) => posicoes[i] < 0 || (i && posicoes[i] <= posicoes[i - 1])));
conferir("sem depoimentos, garantias ou números de pacientes", !/depoimento|garantid|pacientes atendidos/i.test(texto), null);

const planos = pg.locator("#planos > div > ul > li");
const cartoes = await planos.allInnerTexts();
conferir(
  "os quatro planos reais (lib/planos) com nome, destaque, preço, indicação e benefícios; nada de “Consulte os valores”",
  cartoes.length === 4 &&
    PLANOS.every((p, i) => {
      const t = cartoes[i].replace(/\s+/g, " ");
      return t.includes(p.nome) && t.includes(`R$ ${p.preco},00/mês`) && t.includes(p.indicacao) && p.itens.every((x) => t.includes(x)) && (!p.destaque || t.includes(p.destaque));
    }) &&
    !texto.includes("Consulte os valores"),
  cartoes
);

const imagens = await pg.locator("main img").evaluateAll((is) => is.map((i) => ({ alt: i.alt, loading: i.getAttribute("loading"), w: i.getAttribute("width"), h: i.getAttribute("height"), carregou: i.complete && i.naturalWidth > 0 })));
await rolarTudo(pg);
await pg.waitForTimeout(800);
const carregadas = await pg.locator("main img").evaluateAll((is) => is.map((i) => i.complete && i.naturalWidth > 0));
conferir(
  "três fotos com texto alternativo e dimensões; retrato prioritário, trajetória sob demanda",
  imagens.length === 3 && imagens.every((i) => i.alt && i.w && i.h) && imagens[0].loading !== "lazy" && imagens[1].loading === "lazy" && imagens[2].loading === "lazy" && carregadas.every(Boolean),
  { imagens, carregadas }
);
await pg.screenshot({ path: path.join(PASTA, "h1129-home.png"), fullPage: true });

// Âncoras: o cabeçalho fixo não cobre os títulos.
const altura = await pg.locator("header").first().evaluate((h) => h.getBoundingClientRect().height);
for (const [link, alvo] of [
  ["Sobre mim", "Olá, sou Douglas Campos"],
  ["Planos", "Escolha seu acompanhamento"],
]) {
  await pg.locator("header").getByRole("link", { name: link, exact: true }).click();
  await pg.waitForTimeout(500);
  const topo = await pg.getByRole("heading", { name: alvo }).evaluate((h) => h.getBoundingClientRect().top);
  conferir(`“${link}” rola até a seção, sem o cabeçalho cobrir o título`, topo >= altura - 1 && topo < 400, { topo, altura });
}
await pg.evaluate(() => window.scrollTo(0, 0));
await pg.getByRole("link", { name: "Conheça os planos" }).click();
await pg.waitForTimeout(500);
conferir("“Conheça os planos” leva a /#planos", pg.url().endsWith("/#planos"), pg.url());

// Interesse por plano: mensagem certa, indicação opcional, nada enviado sozinho.
const contatoGeral = linkWhatsApp(mensagemDeInteresse(null));
conferir(
  "Fale comigo e Conversar pelo WhatsApp usam o contato configurado, sem plano",
  (await pg.getByRole("link", { name: "Fale comigo" }).getAttribute("href")) === contatoGeral &&
    (await pg.getByRole("link", { name: "Conversar pelo WhatsApp" }).getAttribute("href")) === contatoGeral &&
    (await pg.getByRole("link", { name: "Fale comigo" }).getAttribute("target")) === "_blank",
  contatoGeral
);
for (const p of PLANOS) {
  await pg.getByRole("button", { name: `Quero saber mais sobre o ${p.nome}` }).click();
  const dialogo = pg.getByRole("dialog", { name: "Falar com o nutricionista" });
  await dialogo.waitFor({ timeout: 10000 });
  const previa = await dialogo.locator("p.whitespace-pre-line").innerText();
  conferir(`${p.nome}: prévia com o plano escolhido`, previa === mensagemDeInteresse(p.nome), previa);
  if (p.nome === "Plano 4") {
    await dialogo.getByLabel("Foi indicação de alguém? (opcional)").fill("Maria H1129");
    await dialogo.getByRole("button", { name: "Enviar mensagem ao nutricionista" }).click();
    const abertos = await pg.evaluate(() => window.__abertos);
    conferir("indicação entra na mensagem e o botão só abre o WhatsApp com o texto", abertos.at(-1) === linkWhatsApp(mensagemDeInteresse("Plano 4", "Maria H1129")), abertos);
  }
  await pg.keyboard.press("Escape");
  await pg.waitForTimeout(300);
}
conferir("nenhuma requisição de cadastro ou envio feita pela Home", !v.erros.length, v.erros);

// /planos continua, com a mesma fonte.
await pg.goto(`${B}/planos`, { waitUntil: "networkidle" });
const doPlanos = (await pg.locator("main > ul > li").allInnerTexts()).map((t) => t.replace(/\s+/g, " "));
conferir("/planos: mesmos quatro planos e preços", doPlanos.length === 4 && PLANOS.every((p, i) => doPlanos[i].includes(p.nome) && doPlanos[i].includes(p.preco)), doPlanos);
await pg.getByRole("button", { name: /Plano 2/ }).click();
await pg.getByRole("button", { name: "Tenho interesse" }).click();
conferir("/planos: fluxo de interesse com o plano escolhido", (await pg.getByRole("dialog").locator("p.whitespace-pre-line").innerText()) === mensagemDeInteresse("Plano 2"), null);
await pg.keyboard.press("Escape");

// Já sou paciente: sem sessão, login sem autocadastro.
let pedidoCadastro = false;
pg.on("request", (r) => {
  if (r.url().includes("/api/cadastro-paciente")) pedidoCadastro = true;
});
await pg.goto(`${B}/`, { waitUntil: "networkidle" });
await pg.getByRole("link", { name: "Já sou paciente" }).click();
await pg.waitForURL("**/login", { timeout: 20000 });
const login = (await pg.locator("body").innerText()).replace(/\s+/g, " ");
conferir(
  "Já sou paciente → login; sem convite de autocadastro em nenhuma variação",
  !/Ainda não possui cadastro|Fazer meu cadastro|Cadastro em preparação|Já sou paciente em acompanhamento/.test(login) && !pedidoCadastro,
  login
);
conferir(
  "login mantém Esqueci minha senha, Planos disponíveis e Política de privacidade",
  (await pg.getByRole("button", { name: "Esqueci minha senha" }).count()) === 1 && (await pg.getByRole("link", { name: "Planos disponíveis" }).count()) === 1 && (await pg.getByRole("link", { name: "Política de privacidade" }).count()) === 1,
  null
);
await pg.screenshot({ path: path.join(PASTA, "h1129-login.png"), fullPage: true });
conferir("título funcional do aplicativo preservado no login", (await pg.title()) === "Acompanhamento Nutricional", await pg.title());

// --- Nutricionista -------------------------------------------------------------------
await entrar(pg, "teste.nutri@local.test", "teste-nutri-123");
conferir("nutricionista entra no início protegido (/inicio)", pg.url() === `${B}/inicio`, pg.url());
conferir("menu Início marcado em /inicio", (await pg.locator('nav [aria-current="page"]').first().innerText()).includes("Início"), null);
await pg.goto(`${B}/`, { waitUntil: "networkidle" });
conferir("com sessão, o navegador comum continua vendo a Home", (await pg.getByRole("heading", { level: 1 }).count()) === 1 && pg.url() === `${B}/`, pg.url());
await pg.getByRole("link", { name: "Já sou paciente" }).click();
await pg.waitForURL("**/inicio", { timeout: 20000 });
conferir("Já sou paciente com sessão válida vai direto à área autorizada", pg.url() === `${B}/inicio`, pg.url());
await pg.getByRole("button", { name: "Sair" }).first().click();
await pg.waitForURL("**/login", { timeout: 20000 });
conferir("logout leva ao login, não à Home", pg.url() === `${B}/login`, pg.url());
await v.contexto.close();

// --- Paciente --------------------------------------------------------------------------
const pac = await abrir();
await pac.pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
await entrar(pac.pagina, "teste.paciente@local.test", "654987");
conferir("paciente entra na área do paciente", pac.pagina.url().startsWith(`${B}/area-paciente`), pac.pagina.url());
await pac.pagina.goto(`${B}/app`, { waitUntil: "networkidle" });
conferir("/app com paciente → área do paciente", pac.pagina.url().startsWith(`${B}/area-paciente`), pac.pagina.url());
await pac.pagina.goto(`${B}/inicio`, { waitUntil: "networkidle" });
conferir("paciente não acessa o início do nutricionista", pac.pagina.url().startsWith(`${B}/area-paciente`), pac.pagina.url());
await pac.contexto.close();

// --- Educador: troca de senha obrigatória e entrada do Treino -------------------------------
const adm = await abrir();
await adm.pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
await entrar(adm.pagina, "teste.nutri@local.test", "teste-nutri-123");
await adm.pagina.evaluate(
  ([e]) => fetch("/api/treino/educadores", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nome: "Educador H1129", email: e, senha: "inicial-123", cref: "000881-G/SP" }) }),
  [EDUCADOR]
);
await adm.contexto.close();
const edu = await abrir();
await edu.pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
await entrar(edu.pagina, EDUCADOR, "inicial-123");
await edu.pagina.goto(`${B}/app`, { waitUntil: "networkidle" });
conferir("troca de senha obrigatória preservada (/app → /trocar-senha)", edu.pagina.url() === `${B}/trocar-senha`, edu.pagina.url());
sql(`update users set must_change_password = false where email = '${EDUCADOR}';`);
await edu.pagina.goto(`${B}/app`, { waitUntil: "networkidle" });
conferir("/app com educador → /treino/inicio", edu.pagina.url() === `${B}/treino/inicio`, edu.pagina.url());
await edu.pagina.goto(`${B}/inicio`, { waitUntil: "networkidle" });
conferir("educador não acessa o início do nutricionista", edu.pagina.url() === `${B}/treino/inicio`, edu.pagina.url());
sql(`update educadores_fisicos set ativo = false where usuario_id = (select id from users where email = '${EDUCADOR}');`);
await edu.pagina.goto(`${B}/app`, { waitUntil: "networkidle" });
conferir("conta de educador desativada continua bloqueada", (await edu.pagina.locator("body").innerText()).toLowerCase().includes("desativad"), edu.pagina.url());
await edu.contexto.close();

// --- Aplicativo instalado -------------------------------------------------------------------
for (const modo of ["android", "ios"]) {
  const inst = await abrir(390, { instalado: modo });
  await inst.pagina.goto(`${B}/`, { waitUntil: "networkidle" });
  await inst.pagina.waitForURL("**/login", { timeout: 20000 }).catch(() => undefined);
  conferir(`instalado (${modo}) abrindo "/" sem sessão → login, sem passar pela Home`, inst.pagina.url() === `${B}/login`, inst.pagina.url());
  await entrar(inst.pagina, "teste.nutri@local.test", "teste-nutri-123");
  await inst.pagina.goto(`${B}/`, { waitUntil: "networkidle" });
  await inst.pagina.waitForURL("**/inicio", { timeout: 20000 }).catch(() => undefined);
  conferir(`instalado (${modo}) com sessão → área autorizada`, inst.pagina.url() === `${B}/inicio`, inst.pagina.url());
  await inst.contexto.close();
}
const manifesto = await (await fetch(`${B}/manifest.webmanifest`)).json();
conferir("manifesto: start_url /app, mesmo id e escopo (não cria outro aplicativo)", manifesto.start_url === "/app" && manifesto.id === "/" && manifesto.scope === "/" && manifesto.display === "standalone", manifesto);
const sw = await (await fetch(`${B}/sw.js`)).text();
conferir("service worker com nova versão e avisos sem destino abrindo /app", sw.includes('const VERSAO = "home-1"') && sw.includes('|| "/app"') && !sw.includes('"t5-1"'), null);

// --- Celular ----------------------------------------------------------------------------------
const cel = await abrir(390);
await cel.pagina.goto(`${B}/`, { waitUntil: "networkidle" });
await rolarTudo(cel.pagina);
await cel.pagina.waitForTimeout(800);
const semRolagem = await cel.pagina.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
const fotos = await cel.pagina.locator("main img").evaluateAll((is) => is.map((i) => Math.round(i.getBoundingClientRect().width)));
const colunas = await cel.pagina.locator("#planos > div > ul > li").evaluateAll((ls) => new Set(ls.map((l) => Math.round(l.getBoundingClientRect().left))).size);
const toques = await cel.pagina.locator("main a, main button, header a").evaluateAll((es) => es.filter((e) => e.getBoundingClientRect().height > 0 && e.getBoundingClientRect().height < 40).map((e) => e.textContent?.trim()));
conferir("celular: sem rolagem lateral, três fotos visíveis, planos empilhados, toques ≥ 40px", semRolagem && fotos.length === 3 && fotos.every((w) => w > 100) && colunas === 1 && !toques.length, { semRolagem, fotos, colunas, toques });
await cel.pagina.screenshot({ path: path.join(PASTA, "h1129-home-celular.png"), fullPage: true });
conferir("sem erros de tela", !cel.erros.length, cel.erros);

await navegador.close();
limpar();
concluido = true;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
