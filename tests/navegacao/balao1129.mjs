// SPEC Instalação e notificações para pacientes e alunos (28/11/2026, v1.1).
// CENÁRIO SIMULADO: permissão de notificações, service worker/inscrição push,
// modo instalado e evento de instalação são falsificados no navegador de
// teste (addInitScript). Isso comprova a lógica, os textos e o servidor; o
// comportamento real de cada plataforma (Android/Chrome, iPhone em aba e pelo
// ícone, desktop) precisa de conferência em aparelho. Nenhum push é enviado:
// as inscrições apontam para push.invalid. Paciente sintético "... B1129".
// Rode com o next dev na 3100.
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
const EMAIL = "teste.paciente.b1129@local.test";
const SENHA = "paciente-b1129";
function limpar() {
  sql(`delete from push_subscriptions where endpoint like 'https://push.invalid/b1129/%';
       delete from patients where name like '% B1129';
       delete from users where email = '${EMAIL}';`);
}
let concluido = false;
process.on("exit", () => {
  if (!concluido) limpar();
});
limpar();

const P = sql("insert into patients (name, plan, payment_status) values ('Paciente B1129', 'Semanal', 'Ativo') returning id;").split("\n")[0];
const OUTRO = sql("insert into patients (name, plan, payment_status) values ('Outra Pessoa B1129', 'Semanal', 'Ativo') returning id;").split("\n")[0];
const chaves = () => {
  const ecdh = crypto.createECDH("prime256v1");
  ecdh.generateKeys();
  return { p256dh: ecdh.getPublicKey().toString("base64url"), auth: crypto.randomBytes(16).toString("base64url") };
};

const navegador = await chromium.launch({ channel: "msedge", headless: true });
const TODOS_OS_ERROS = [];
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";

// Simulação: { permissao, resposta, endpoint (inscrição local; null = nenhuma), instalado, ios }.
async function abrir(sim, largura = 390) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 820 }, locale: "pt-BR", ...(sim.ios ? { userAgent: IPHONE } : {}) });
  await contexto.addInitScript((s) => {
    window.__sim = { pedidos: 0, inscricoes: 0, prompts: 0, ...s };
    if (s.ios) {
      delete window.Notification;
      delete window.PushManager;
    } else {
      class NotificacaoFalsa {
        static get permission() {
          return window.__sim.permissao;
        }
        static async requestPermission() {
          window.__sim.pedidos++;
          window.__sim.permissao = window.__sim.resposta;
          return window.__sim.resposta;
        }
      }
      window.Notification = NotificacaoFalsa;
      if (!("PushManager" in window)) window.PushManager = function () {};
      const inscricao = (endpoint) => ({ endpoint, toJSON: () => ({ endpoint, keys: s.chaves }) });
      const registro = {
        pushManager: {
          getSubscription: async () => (window.__sim.endpoint ? inscricao(window.__sim.endpoint) : null),
          subscribe: async () => {
            window.__sim.inscricoes++;
            window.__sim.endpoint = window.__sim.novoEndpoint;
            return inscricao(window.__sim.endpoint);
          },
        },
      };
      try {
        Object.defineProperty(navigator.serviceWorker, "ready", { get: () => Promise.resolve(registro), configurable: true });
      } catch {}
    }
    if (s.instalado) {
      const original = window.matchMedia.bind(window);
      window.matchMedia = (q) =>
        q.includes("display-mode: standalone") ? { matches: true, media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, onchange: null, dispatchEvent: () => false } : original(q);
    }
  }, { ...sim, chaves: chaves() });
  const pagina = await contexto.newPage();
  const erros = TODOS_OS_ERROS;
  pagina.on("pageerror", (e) => erros.push(e.message));
  pagina.on("response", (r) => {
    const url = r.url().replace(B, "");
    if (url.startsWith("/api/") && r.status() >= 500 && !url.includes("/api/area-paciente/notificacoes")) erros.push(`${r.status()} ${url}`);
  });
  await pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
  await pagina.fill('input[type="email"]', EMAIL);
  await pagina.fill('input[type="password"]', SENHA);
  await pagina.click('button[type="submit"]');
  await pagina.waitForURL("**/area-paciente", { timeout: 20000 });
  await pagina.waitForTimeout(2500);
  return { contexto, pagina, erros };
}
const balao = (pg) => pg.getByRole("dialog");
const sim = (pg) => pg.evaluate(() => window.__sim);
const linhas = (endpoint) => sql(`select coalesce(string_agg(patient_id::text, ','), '') from push_subscriptions where endpoint = '${endpoint}';`);

// --- Acesso do paciente sintético ---------------------------------------------------
const n = await navegador.newContext();
const np = await n.newPage();
await np.goto(`${B}/login`, { waitUntil: "networkidle" });
await np.fill('input[type="email"]', "teste.nutri@local.test");
await np.fill('input[type="password"]', "teste-nutri-123");
await np.click('button[type="submit"]');
await np.waitForTimeout(2500);
const acesso = await np.evaluate(([p, e, s]) => fetch("/api/acesso-paciente", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pacienteId: p, email: e, senha: s }) }).then((r) => r.status), [P, EMAIL, SENHA]);
sql(`update users set must_change_password = false where email = '${EMAIL}';`);
conferir("cenário: acesso do paciente sintético", acesso === 200 || acesso === 201, acesso);

// 1. Navegador, nada configurado: as duas etapas, sem prompt automático.
let s = await abrir({ permissao: "default", resposta: "granted", endpoint: null, novoEndpoint: "https://push.invalid/b1129/a" });
let pg = s.pagina;
await balao(pg).waitFor({ timeout: 15000 });
let t = await balao(pg).innerText();
conferir(
  "navegador sem nada: “Uma experiência melhor para você”, Como instalar + Ativar notificações + OK, orientação condicional",
  t.includes("Uma experiência melhor para você") && t.includes("Instale o Solução Fit DLC e ative as notificações") && t.includes("Como instalar") && t.includes("Ativar notificações") && t.includes("OK") && t.includes("Se você ainda não instalou o Solução Fit DLC"),
  t
);
conferir("nenhum pedido de permissão no carregamento", (await sim(pg)).pedidos === 0, await sim(pg));
const a11y = await balao(pg).evaluate((d) => ({ modal: d.getAttribute("aria-modal"), titulo: document.getElementById(d.getAttribute("aria-labelledby"))?.textContent, descricao: document.getElementById(d.getAttribute("aria-describedby"))?.textContent?.slice(0, 30), foco: document.activeElement?.textContent?.trim() }));
conferir("diálogo acessível: modal, título, descrição e foco inicial no primeiro botão", a11y.modal === "true" && a11y.titulo === "Uma experiência melhor para você" && a11y.descricao?.startsWith("Instale o Solução") && a11y.foco === "Como instalar", a11y);
conferir("sem botão “X”", (await balao(pg).getByRole("button", { name: /fechar|close|×/i }).count()) === 0, null);
await pg.screenshot({ path: path.join(PASTA, "b1129-balao-celular.png") });
await pg.mouse.click(10, 10);
await pg.waitForTimeout(300);
conferir("toque no fundo escurecido não fecha", await balao(pg).isVisible(), null);
for (let i = 0; i < 6; i++) await pg.keyboard.press("Tab");
conferir("foco contido no balão", await balao(pg).evaluate((d) => d.contains(document.activeElement)), null);
const larguraOk = await pg.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
conferir("cabe na largura do celular", larguraOk, null);

await balao(pg).getByRole("button", { name: "Como instalar" }).click();
t = await balao(pg).innerText();
conferir("“Como instalar” abre a orientação no próprio balão, com Voltar", t.includes("Como instalar") && t.includes("Voltar") && t.includes("OK"), t);
await balao(pg).getByRole("button", { name: "Voltar" }).click();
await pg.keyboard.press("Escape");
await balao(pg).waitFor({ state: "hidden", timeout: 5000 });
conferir("Escape = OK: fecha sem pedir permissão nem cadastrar", (await sim(pg)).pedidos === 0 && (await sim(pg)).inscricoes === 0 && linhas("https://push.invalid/b1129/a") === "", await sim(pg));
// Navegação interna (menu), não recarga.
await pg.locator("nav.barra-inferior a").nth(1).click();
await pg.waitForTimeout(1200);
const telaInterna = pg.url();
await pg.goBack();
await pg.waitForTimeout(1500);
conferir("navegação interna aconteceu", telaInterna !== `${B}/area-paciente` && pg.url() === `${B}/area-paciente`, telaInterna);
conferir("navegar entre telas não cria outro balão", (await balao(pg).count()) === 0, null);

// Volta rápida ao primeiro plano: não é novo acesso; volta depois de 2 min: é.
const visibilidade = (estado, avancoMs = 0) =>
  pg.evaluate(
    ([e, ms]) => {
      if (ms) {
        const real = Date.now.bind(Date);
        Date.now = () => real() + ms;
      }
      Object.defineProperty(document, "visibilityState", { get: () => e, configurable: true });
      document.dispatchEvent(new Event("visibilitychange"));
    },
    [estado, avancoMs]
  );
await visibilidade("hidden");
await visibilidade("visible");
await pg.waitForTimeout(1200);
conferir("voltar logo ao app não reabre", (await balao(pg).count()) === 0, null);
await visibilidade("hidden");
await visibilidade("visible", 120000);
await balao(pg).waitFor({ timeout: 10000 }).catch(() => undefined);
conferir("retorno real ao primeiro plano (2 min depois) é novo acesso: reavalia e mostra", (await balao(pg).count()) === 1, null);

// 2. Ativar no navegador: pede permissão no clique, inscreve, cadastra no servidor; resta a instalação.
await balao(pg).getByRole("button", { name: "Ativar notificações" }).click();
await balao(pg).getByText("Suas notificações já estão configuradas neste navegador.", { exact: false }).waitFor({ timeout: 15000 });
const depois = await sim(pg);
conferir("ativar: uma permissão pedida no clique e uma inscrição criada", depois.pedidos === 1 && depois.inscricoes === 1, depois);
conferir("inscrição cadastrada no servidor para a conta da sessão", linhas("https://push.invalid/b1129/a") === P, linhas("https://push.invalid/b1129/a"));
t = await balao(pg).innerText();
conferir("balão passa a mostrar só a etapa restante (instalação)", !t.includes("Ativar notificações") && t.includes("Como instalar"), t);
await balao(pg).getByRole("button", { name: "OK" }).click();
await s.contexto.close();

// 3. Recarga (novo acesso) com o adiamento antigo de 7 dias gravado: o balão volta.
s = await abrir({ permissao: "default", resposta: "default", endpoint: null, novoEndpoint: "https://push.invalid/b1129/b" });
pg = s.pagina;
await balao(pg).waitFor({ timeout: 15000 });
await pg.keyboard.press("Escape");
await pg.evaluate(() => localStorage.setItem("aviso-instalacao-adiado", String(Date.now() + 7 * 864e5)));
await pg.reload({ waitUntil: "networkidle" });
await balao(pg).waitFor({ timeout: 15000 }).catch(() => undefined);
conferir("recarga = novo acesso; o adiamento antigo não suprime e é removido", (await balao(pg).count()) === 1 && (await pg.evaluate(() => localStorage.getItem("aviso-instalacao-adiado"))) === null, null);
await balao(pg).getByRole("button", { name: "Ativar notificações" }).click();
await pg.waitForTimeout(1000);
t = await balao(pg).innerText();
conferir("permissão ignorada (sem decisão): sem sucesso falso", t.includes("não foram autorizadas") && linhas("https://push.invalid/b1129/b") === "", t);
await s.contexto.close();

// 4. Instalado, permissão concedida, inscrição local cadastrada: nenhum convite.
s = await abrir({ instalado: true, permissao: "granted", endpoint: "https://push.invalid/b1129/a" });
pg = s.pagina;
await pg.waitForTimeout(1500);
conferir("instalado + permissão + inscrição + cadastro confirmados: nenhum balão", (await balao(pg).count()) === 0, null);
conferir("cartão: “Notificações configuradas neste aparelho.”", (await pg.getByText("Notificações configuradas neste aparelho.").count()) === 1, null);
await s.contexto.close();

// 5. Instalado, inscrição local que o servidor não tem (ou de outra conta): reparo sem novo pedido.
const k = chaves();
sql(`insert into push_subscriptions (patient_id, endpoint, p256dh, auth_key) values ('${OUTRO}', 'https://push.invalid/b1129/c', '${k.p256dh}', '${k.auth}');`);
s = await abrir({ instalado: true, permissao: "granted", endpoint: "https://push.invalid/b1129/c" }, 1280);
pg = s.pagina;
await balao(pg).waitFor({ timeout: 15000 });
t = await balao(pg).innerText();
conferir(
  "instalado e inscrição de outra conta: só ativação, com “Seu aplicativo já está instalado!”",
  t.includes("Ative as notificações do aplicativo") && t.includes("Seu aplicativo já está instalado!") && !t.includes("Como instalar") && !t.includes("Instalar aplicativo"),
  t
);
await pg.screenshot({ path: path.join(PASTA, "b1129-balao-desktop.png") });
await balao(pg).getByRole("button", { name: "Ativar notificações" }).click();
await balao(pg).getByText("Seu aplicativo e as notificações estão configurados neste aparelho.", { exact: false }).waitFor({ timeout: 15000 });
const reparo = await sim(pg);
conferir("reparo sem pedir a permissão de novo; aparelho passa para a conta da sessão, sem duplicar", reparo.pedidos === 0 && reparo.inscricoes === 0 && linhas("https://push.invalid/b1129/c") === P, { reparo, linhas: linhas("https://push.invalid/b1129/c") });
conferir("“Tudo pronto!” com OK", (await balao(pg).getByRole("heading", { name: "Tudo pronto!" }).count()) === 1 && (await balao(pg).getByRole("button", { name: "OK" }).count()) === 1, null);
await balao(pg).getByRole("button", { name: "OK" }).click();
await pg.reload({ waitUntil: "networkidle" });
await pg.waitForTimeout(1500);
conferir("acesso seguinte com tudo confirmado: nenhum balão", (await balao(pg).count()) === 0, null);
await s.contexto.close();

// 6. Instalado, permissão concedida, sem inscrição local: reparo cria e cadastra.
s = await abrir({ instalado: true, permissao: "granted", endpoint: null, novoEndpoint: "https://push.invalid/b1129/d" });
pg = s.pagina;
await balao(pg).waitFor({ timeout: 15000 });
await balao(pg).getByRole("button", { name: "Ativar notificações" }).click();
await balao(pg).getByRole("heading", { name: "Tudo pronto!" }).waitFor({ timeout: 15000 });
conferir("sem inscrição local: cria e cadastra sem novo pedido", (await sim(pg)).pedidos === 0 && linhas("https://push.invalid/b1129/d") === P, await sim(pg));
await s.contexto.close();

// 7. Permissão bloqueada: orientação e “Verificar novamente”; nunca pede de novo.
s = await abrir({ instalado: true, permissao: "denied", endpoint: null });
pg = s.pagina;
await balao(pg).waitFor({ timeout: 15000 });
await balao(pg).getByRole("button", { name: "Como habilitar notificações" }).click();
t = await balao(pg).innerText();
conferir("bloqueada: passos de configuração + Verificar novamente, sem reinstalação", t.includes("bloqueadas") && t.includes("Verificar novamente") && !/reinstal/i.test(t), t);
await balao(pg).getByRole("button", { name: "Verificar novamente" }).click();
await pg.waitForTimeout(800);
conferir("verificar de novo não chama o pedido nativo", (await sim(pg)).pedidos === 0 && (await balao(pg).innerText()).includes("continuam bloqueadas"), await sim(pg));
await s.contexto.close();

// 8. iPhone em aba: instalar primeiro; Ativar mostra a orientação, sem permissão impossível.
s = await abrir({ ios: true });
pg = s.pagina;
await balao(pg).waitFor({ timeout: 15000 });
t = await balao(pg).innerText();
conferir("iPhone em aba: as duas etapas com “Como instalar”", t.includes("Uma experiência melhor para você") && t.includes("Como instalar") && t.includes("Ativar notificações"), t);
await balao(pg).getByRole("button", { name: "Ativar notificações" }).click();
t = await balao(pg).innerText();
conferir("Ativar no iPhone em aba orienta adicionar à Tela de Início e abrir pelo ícone", t.includes("Notificações no iPhone e iPad") && t.includes("Adicionar à Tela de Início") && t.includes("16.4"), t);
await balao(pg).getByRole("button", { name: "Como instalar" }).count();
await s.contexto.close();

// 9. Falha técnica (servidor fora): mensagem de verificação, não recusa.
s = await (async () => {
  const x = await abrir({ instalado: true, permissao: "granted", endpoint: "https://push.invalid/b1129/a" });
  await x.pagina.route("**/api/area-paciente/notificacoes", (r) => r.fulfill({ status: 500, body: "{}" }));
  await x.pagina.reload({ waitUntil: "networkidle" });
  return x;
})();
pg = s.pagina;
await balao(pg).waitFor({ timeout: 15000 });
t = await balao(pg).innerText();
conferir("falha de verificação: “Não foi possível verificar/configurar…”, não “bloqueadas”", t.includes("Não foi possível verificar/configurar as notificações agora.") && !t.includes("bloqueadas"), t);
await s.contexto.close();

// 10. Instalação nativa (Android/Chrome simulado): evento guardado para o clique; appinstalled confirma.
s = await abrir({ permissao: "granted", endpoint: "https://push.invalid/b1129/a" });
pg = s.pagina;
await pg.evaluate(() => {
  const e = new Event("beforeinstallprompt");
  e.prompt = async () => {
    window.__sim.prompts++;
  };
  e.userChoice = Promise.resolve({ outcome: "accepted" });
  window.dispatchEvent(e);
});
await balao(pg).getByRole("button", { name: "Instalar aplicativo" }).waitFor({ timeout: 15000 });
t = await balao(pg).innerText();
conferir("notificações já configuradas + evento nativo: só “Instalar aplicativo”, sem orientação condicional", t.includes("Suas notificações já estão configuradas neste navegador.") && !t.includes("Se você ainda não instalou"), t);
await balao(pg).getByRole("button", { name: "Instalar aplicativo" }).click();
await balao(pg).getByText("Instalação iniciada", { exact: false }).waitFor({ timeout: 10000 });
conferir("o clique usa o prompt nativo uma vez; aceitar não é confirmação", (await sim(pg)).prompts === 1 && (await balao(pg).getByRole("heading", { name: "Tudo pronto!" }).count()) === 0, await sim(pg));
await pg.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
await pg.waitForTimeout(500);
conferir("appinstalled sem etapas pendentes: o balão fecha o convite", (await balao(pg).count()) === 0 || (await balao(pg).innerText()).includes("Tudo pronto"), null);
await s.contexto.close();

// --- API: identidade da sessão --------------------------------------------------------------
const anonimo = await fetch(`${B}/api/area-paciente/notificacoes`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "verificar", endpoint: "https://push.invalid/b1129/a" }) });
conferir("API sem sessão: 401", anonimo.status === 401, anonimo.status);
const doNutri = await np.evaluate(() => fetch("/api/area-paciente/notificacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "verificar", endpoint: "https://push.invalid/b1129/a" }) }).then((r) => r.status));
conferir("API para profissional: 403 (inscrições de profissionais ficam separadas)", doNutri === 403, doNutri);
s = await abrir({ instalado: true, permissao: "granted", endpoint: "https://push.invalid/b1129/a" });
const kk = chaves();
const chamar = (corpo) => s.pagina.evaluate((c) => fetch("/api/area-paciente/notificacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(c) }).then((r) => r.status), corpo);
conferir("endpoint sem https recusado (400)", (await chamar({ acao: "cadastrar", endpoint: "http://x/y", p256dh: kk.p256dh, auth: kk.auth })) === 400, null);
await chamar({ acao: "cadastrar", endpoint: "https://push.invalid/b1129/e", p256dh: kk.p256dh, auth: kk.auth, patient_id: OUTRO, patientId: OUTRO });
conferir("patient_id vindo do navegador é ignorado (fica na conta da sessão)", linhas("https://push.invalid/b1129/e") === P, linhas("https://push.invalid/b1129/e"));
await s.contexto.close();

conferir("sem erros de tela em nenhum cenário", TODOS_OS_ERROS.length === 0, TODOS_OS_ERROS);
await navegador.close();
limpar();
concluido = true;
console.log(falhas ? `\n${falhas} FALHA(S)` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
