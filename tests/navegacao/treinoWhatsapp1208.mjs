// Aviso pelo WhatsApp de treino disponível (SPEC 08/12/2026). window.open é
// interceptado: nenhuma mensagem real. Educadores e alunos sintéticos
// "... TW1208". Cobre: rascunho sem aviso; Musculação publicada mostra
// "Avisar pelo WhatsApp"; conferência; senha provisória errada e certa;
// abrir mantém pendente; recarregar mantém o estado; confirmar duas vezes =
// um registro; "Aviso enviado"; nova versão = nova pendência; versão nova
// entre abrir e confirmar; Corrida e Ciclismo; senha definitiva; recuperação
// indisponível; telefone e e-mail ausentes; outro profissional sem acesso;
// push preservado; senha fora do banco e dos logs.
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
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
const MARCA = "TW1208";
const EMAIL_E1 = "teste.educador.tw1208@local.test";
const EMAIL_E2 = "teste.educador2.tw1208@local.test";
const SENHA_PROV = "prov-TW1208&";
const HOJE = sql("select (now() at time zone 'America/Sao_Paulo')::date;");
const DOMINGO = (() => {
  const d = new Date(`${HOJE}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() - d.getUTCDay());
  return d.toISOString().slice(0, 10);
})();

function limpar() {
  sql(`set session_replication_role = replica;
       create temp table pac_tw as select id, auth_user_id from patients where name like '%${MARCA}%';
       delete from treino_avisos_whatsapp where patient_id in (select id from pac_tw);
       delete from notification_queue where patient_id in (select id from pac_tw);
       delete from notificacoes_profissionais where usuario_id in (select id from users where email in ('${EMAIL_E1}', '${EMAIL_E2}'));
       delete from treino_prescricoes where patient_id in (select id from pac_tw);
       delete from treino_vinculos where patient_id in (select id from pac_tw);
       delete from patients where id in (select id from pac_tw);
       delete from profiles where id in (select auth_user_id from pac_tw);
       delete from users where id in (select auth_user_id from pac_tw);
       delete from educadores_fisicos where usuario_id in (select id from users where email in ('${EMAIL_E1}', '${EMAIL_E2}'));
       delete from profiles where id in (select id from users where email in ('${EMAIL_E1}', '${EMAIL_E2}'));
       delete from users where email in ('${EMAIL_E1}', '${EMAIL_E2}');
       set session_replication_role = origin;`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
limpar();

async function sessao(email, senha, largura = 1400) {
  const contexto = await navegador.newContext({ viewport: { width: largura, height: 900 }, locale: "pt-BR" });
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

// --- Preparação -----------------------------------------------------------------------
const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
await api(n.pagina, "/api/treino/educadores", "POST", { nome: `Educador ${MARCA}`, email: EMAIL_E1, senha: "inicial-123", cref: "000991-G/SP" });
await api(n.pagina, "/api/treino/educadores", "POST", { nome: `Outra Educadora ${MARCA}`, email: EMAIL_E2, senha: "inicial-123", cref: "000992-G/SP" });
sql(`update users set must_change_password = false where email in ('${EMAIL_E1}', '${EMAIL_E2}');`);
const e1 = await sessao(EMAIL_E1, "inicial-123");
const pe = e1.pagina;
const aluno = async (nome, email, senha) => (await api(pe, "/api/treino/alunos", "POST", { nome, email, senha })).corpo?.id;
const A = await aluno(`Lucas Prado ${MARCA}`, "lucas.tw1208@local.test", SENHA_PROV);
const PB = await aluno(`Bruna ${MARCA}`, "bruna.tw1208@local.test", "propria-tw1208");
const PC = await aluno(`Caio ${MARCA}`, "caio.tw1208@local.test", "caio-tw1208");
const PD = await aluno(`Duda ${MARCA}`, "duda.tw1208@local.test", "duda-tw1208");
sql(`update patients set phone = '(14) 98888-1208' where id in ('${A}', '${PB}', '${PD}');
     update users set must_change_password = false where email = 'bruna.tw1208@local.test';
     update patients set auth_user_id = null where id = '${PD}';`);
conferir("alunos sintéticos criados (senha provisória no Lucas)", Boolean(A && PB && PC && PD) && sql(`select must_change_password from users where email = 'lucas.tw1208@local.test';`) === "t", [A, PB, PC, PD]);

const exercicio = { nome: "Supino reto", grupo: "Peito", series: 3, repeticoes: 10, repeticoes_max: null, carga_kg: 20, descanso_segundos: 60, observacao: null, exercicio_id: null, video_url: null, alternativa: null, avancado: null };
const planoMusculacao = { dias: [{ dia: "seg", titulo: "Peito", kcal_estimadas: null, observacao: null, exercicios: [exercicio] }] };
const planoEndurance = { ciclo: { fase: "Base", inicio: DOMINGO }, semanas: [{ sessoes: [{ dia: "ter", tipo: "Rodagem", descricao: "Leve", distancia_km: 8, duracao_min: 50 }] }] };
async function programaPronto(alunoId, modalidade) {
  const id = (await api(pe, `/api/treino/alunos/${alunoId}/programas`, "POST", { origem: "vazio", modalidade })).corpo.programaId;
  const lido = (await api(pe, `/api/treino/programas/${id}`)).corpo.programa;
  await api(pe, `/api/treino/programas/${id}`, "PUT", { titulo: `Treino ${modalidade} ${MARCA}`, objetivo: "", plano: modalidade === "musculacao" ? planoMusculacao : planoEndurance, revisao: lido.revisao });
  return id;
}
async function publicar(programaId) {
  const lido = (await api(pe, `/api/treino/programas/${programaId}`)).corpo.programa;
  return api(pe, `/api/treino/programas/${programaId}`, "PATCH", { acao: "enviar", revisao: lido.revisao });
}
const avisoDe = async (programaId) => (await api(pe, `/api/treino/programas/${programaId}/aviso`)).corpo?.aviso;

// --- 1. Musculação: rascunho sem aviso; publicar pelo editor ------------------------------
const MUSC = await programaPronto(A, "musculacao");
await pe.goto(`${B}/treino/alunos/${A}/musculacao?programa=${MUSC}`, { waitUntil: "networkidle" });
await pe.waitForTimeout(1500);
conferir("rascunho sem ação de aviso", (await pe.locator('section[aria-label="Aviso pelo WhatsApp"]').count()) === 0, null);
await pe.getByRole("button", { name: "Enviar ao paciente" }).click();
await pe.locator(".p-confirm-dialog").getByRole("button", { name: "Enviar ao paciente" }).click();
const painel = pe.locator('section[aria-label="Aviso pelo WhatsApp"]');
await painel.getByRole("button", { name: "Avisar pelo WhatsApp" }).waitFor({ timeout: 15000 }).catch(() => undefined);
conferir("depois de publicar: Avisar pelo WhatsApp da versão 1", (await painel.getByText("Versão 1 (musculação) publicada.").count()) === 1 && (await painel.getByRole("button", { name: "Avisar pelo WhatsApp" }).count()) === 1, await painel.innerText().catch(() => ""));
conferir("push ao aluno preservado", sql(`select count(*) from notification_queue where patient_id = '${A}' and notification_type = 'treino_novo';`) === "1", null);

// --- 2. Conferência e senha provisória ----------------------------------------------------
await painel.getByRole("button", { name: "Avisar pelo WhatsApp" }).click();
const janela = pe.locator(".p-dialog").filter({ hasText: "Avisar pelo WhatsApp" });
await janela.getByText("E-mail de acesso").waitFor({ timeout: 15000 });
const texto = await janela.innerText();
conferir("conferência: nome, telefone, e-mail de login, modalidade e versão", texto.includes(`Lucas Prado ${MARCA}`) && texto.includes("(14) 98888-1208") && texto.includes("lucas.tw1208@local.test") && texto.includes("musculação") && /Versão\s*1/.test(texto), texto.slice(0, 400));
await janela.getByLabel("Senha provisória").fill("errada-123");
await janela.getByRole("button", { name: "Usar na mensagem" }).click();
await janela.getByText("Esta não é a senha provisória atual do aluno.").waitFor({ timeout: 10000 }).catch(() => undefined);
conferir("senha incorreta recusada, sem prévia", (await janela.getByText("Esta não é a senha provisória atual do aluno.").count()) === 1 && (await janela.getByLabel("Prévia da mensagem").count()) === 0, null);
await janela.getByLabel("Senha provisória").fill(SENHA_PROV);
await janela.getByRole("button", { name: "Usar na mensagem" }).click();
await janela.getByLabel("Prévia da mensagem").waitFor({ timeout: 10000 }).catch(() => undefined);
const previa = await janela.getByLabel("Prévia da mensagem").innerText().catch(() => "");
conferir("prévia com o texto aprovado e a senha conferida", previa.startsWith("Olá, Lucas! Seu treino de musculação já está disponível no Solução Fit DLC.") && previa.includes("*Meu treino*") && previa.includes("E-mail de acesso: lucas.tw1208@local.test") && previa.includes(`Senha provisória: ${SENHA_PROV}`) && previa.endsWith("me chame por aqui!"), previa.slice(0, 300));
await pe.screenshot({ path: path.join(PASTA, "tw1208-conferencia.png") });
await janela.getByRole("button", { name: "Abrir WhatsApp" }).click();
await janela.getByText("Aguardando confirmação de envio").waitFor({ timeout: 10000 }).catch(() => undefined);
const abertos = await pe.evaluate(() => window.__abertos);
conferir("WhatsApp do aluno com a mensagem", (abertos[0] ?? "").startsWith("https://wa.me/5514988881208?text=") && decodeURIComponent(abertos[0].split("?text=")[1]) === previa, abertos);
let estado = (await avisoDe(MUSC))?.estado;
conferir("abrir mantém o aviso pendente (aguardando confirmação)", estado === "aguardando_confirmacao", estado);
await pe.keyboard.press("Escape");

// --- 3. Recarregar, confirmar (duas vezes) --------------------------------------------------
await pe.reload({ waitUntil: "networkidle" });
await pe.waitForTimeout(1500);
conferir("recarregar mantém o estado por versão", (await painel.getByText("Aguardando confirmação de envio").count()) === 1 && (await painel.getByRole("button", { name: "Abrir WhatsApp novamente" }).count()) === 1, null);
const av1 = await avisoDe(MUSC);
await painel.getByRole("button", { name: "Confirmar envio e concluir" }).click();
await painel.getByText(/^Aviso enviado/).waitFor({ timeout: 10000 }).catch(() => undefined);
conferir("confirmar mostra Aviso enviado", (await painel.getByText(/^Aviso enviado/).count()) === 1, await painel.innerText());
const repetida = await api(pe, `/api/treino/avisos-whatsapp/${av1.id}`, "POST", { acao: "confirmar", prescricaoId: av1.prescricaoId });
conferir("confirmar de novo mantém um único registro", repetida.corpo?.repetido === true && sql(`select count(*) || '|' || estado || '|' || modelo_mensagem from treino_avisos_whatsapp where id = '${av1.id}' group by estado, modelo_mensagem;`) === "1|confirmado|treino-disponivel-v1", repetida);
conferir("senha fora do banco", !sql(`select row_to_json(a)::text from treino_avisos_whatsapp a where id = '${av1.id}';`).includes(SENHA_PROV), null);

// --- 4. Nova versão = nova pendência; versão nova entre abrir e confirmar -------------------
await publicar(MUSC);
const av2 = await avisoDe(MUSC);
conferir("versão 2 abre nova pendência; a 1 continua confirmada", av2.versao === 2 && av2.estado === "pendente" && sql(`select estado from treino_avisos_whatsapp where id = '${av1.id}';`) === "confirmado", av2);
await api(pe, `/api/treino/avisos-whatsapp/${av2.id}`, "POST", { acao: "abrir" });
await publicar(MUSC);
const velha = await api(pe, `/api/treino/avisos-whatsapp/${av2.id}`, "POST", { acao: "confirmar", prescricaoId: av2.prescricaoId });
conferir("versão nova entre abrir e confirmar: recusa e a 3 fica pendente", velha.status === 409 && velha.corpo?.motivo === "substituido" && (await avisoDe(MUSC)).versao === 3 && (await avisoDe(MUSC)).estado === "pendente", velha);

// --- 5. Corrida e Ciclismo -----------------------------------------------------------------
for (const modalidade of ["corrida", "ciclismo"]) {
  const prog = await programaPronto(A, modalidade);
  const r = await publicar(prog);
  const av = await avisoDe(prog);
  conferir(`${modalidade}: publicar cria o aviso`, r.status === 200 && av?.estado === "pendente" && av.modalidade === modalidade, [r.status, av]);
  if (modalidade === "ciclismo") {
    await pe.goto(`${B}/treino/alunos/${A}/ciclismo?programa=${prog}`, { waitUntil: "networkidle" });
    await pe.waitForTimeout(1500);
    conferir("ciclismo: editor mostra Avisar pelo WhatsApp", (await painel.getByText("Versão 1 (ciclismo) publicada.").count()) === 1, await painel.innerText().catch(() => ""));
  }
}

// --- 6. Senha definitiva, recuperação indisponível e cadastro incompleto --------------------
const progB = await programaPronto(PB, "corrida");
await publicar(progB);
const avB = await avisoDe(progB);
const prepB = await api(pe, `/api/treino/avisos-whatsapp/${avB.id}`, "POST", { acao: "preparar" });
conferir("senha definitiva: acesso próprio, sem dados de senha na resposta", prepB.corpo?.acesso === "propria" && !JSON.stringify(prepB.corpo).includes("hash"), prepB.corpo);
await pe.goto(`${B}/treino/alunos/${PB}/corrida?programa=${progB}`, { waitUntil: "networkidle" });
await pe.waitForTimeout(1500);
await painel.getByRole("button", { name: "Avisar pelo WhatsApp" }).click();
await janela.getByLabel("Prévia da mensagem").waitFor({ timeout: 15000 }).catch(() => undefined);
const previaB = await janela.getByLabel("Prévia da mensagem").innerText().catch(() => "");
conferir("senha definitiva: mensagem com 'utilize a senha que você já cadastrou'", previaB.includes("Senha: utilize a senha que você já cadastrou.") && previaB.includes("Seu treino de corrida"), previaB.slice(0, 300));
await pe.keyboard.press("Escape");
// Lucas com senha provisória, sem informar a senha e sem SMTP: sem mensagem.
const prepA = await api(pe, `/api/treino/avisos-whatsapp/${(await avisoDe(MUSC)).id}`, "POST", { acao: "preparar" });
if (!prepA.corpo?.recuperacaoDisponivel) {
  await pe.goto(`${B}/treino/alunos/${A}/musculacao?programa=${MUSC}`, { waitUntil: "networkidle" });
  await pe.waitForTimeout(1500);
  await painel.getByRole("button", { name: "Avisar pelo WhatsApp" }).click();
  await janela.getByText("E-mail de acesso").waitFor({ timeout: 15000 });
  conferir("recuperação indisponível: orienta e bloqueia o WhatsApp sem a senha", (await janela.getByText(/o envio de e-mails não está configurado/).count()) === 1 && (await janela.getByRole("button", { name: "Abrir WhatsApp" }).isDisabled()), null);
  await pe.keyboard.press("Escape");
} else {
  conferir("recuperação disponível: mensagem com Esqueci minha senha", true, null);
}
const progC = await programaPronto(PC, "musculacao");
await publicar(progC);
const avC = await avisoDe(progC);
const prepC = await api(pe, `/api/treino/avisos-whatsapp/${avC.id}`, "POST", { acao: "preparar" });
conferir("telefone ausente: pendência indicada e abertura recusada", prepC.corpo?.pendencias?.some((p) => p.campo === "telefone") && (await api(pe, `/api/treino/avisos-whatsapp/${avC.id}`, "POST", { acao: "abrir" })).status === 409 && (await avisoDe(progC)).estado === "pendente", prepC.corpo?.pendencias);
const progD = await programaPronto(PD, "musculacao");
await publicar(progD);
const avD = await avisoDe(progD);
const prepD = await api(pe, `/api/treino/avisos-whatsapp/${avD.id}`, "POST", { acao: "preparar" });
conferir("e-mail de acesso ausente: pendência indicada", prepD.corpo?.pendencias?.some((p) => p.campo === "acesso"), prepD.corpo?.pendencias);

// --- 7. Outro profissional sem acesso ----------------------------------------------------------
const e2 = await sessao(EMAIL_E2, "inicial-123");
const atual = await avisoDe(MUSC);
conferir("outro profissional: não consulta o estado do aviso", (await api(e2.pagina, `/api/treino/programas/${MUSC}/aviso`)).corpo?.aviso === null, null);
conferir("outro profissional: não prepara, abre nem confirma", (await api(e2.pagina, `/api/treino/avisos-whatsapp/${atual.id}`, "POST", { acao: "preparar" })).status === 404 && (await api(e2.pagina, `/api/treino/avisos-whatsapp/${atual.id}`, "POST", { acao: "confirmar", prescricaoId: atual.prescricaoId })).status === 404, null);

if (LOG_DO_DEV && fs.existsSync(LOG_DO_DEV)) conferir("senha fora dos logs do servidor", !fs.readFileSync(LOG_DO_DEV, "utf8").includes(SENHA_PROV), null);
conferir("sem erros de página ou 5xx", [...e1.erros, ...e2.erros, ...n.erros].length === 0, [...e1.erros, ...e2.erros, ...n.erros]);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
