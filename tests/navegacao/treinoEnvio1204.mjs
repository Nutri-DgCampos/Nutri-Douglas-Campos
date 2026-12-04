// Envio de treino e fotos pelo aluno no Módulo de Treino (SPEC 04/12/2026),
// com IA simulada. Cobre: aluno só do Treino envia texto e arquivo, acompanha
// a leitura e abre a análise de cada envio (volume 3×10×20 = 600 kg, kcal
// parcial, peso da avaliação física com origem); falha e nova tentativa sem
// novo upload; leitura em andamento não duplica; resposta atrasada de
// tentativa antiga não sobrescreve a nova; anexo com prescrição do
// profissional não a substitui; fotos (menu, rota, upload, duplicada, tipo
// inválido, histórico preservado); permissões (outro educador, outro aluno,
// exames); ficha do educador com histórico e comparativo; atalho na
// renovação; Nutrição com o fluxo de antes; celular.
// Exige IA_SIMULADA_REGISTRO exportado (o mesmo arquivo do next dev).
// Ver LEIA-ME.md.
import { chromium } from "playwright-core";
import { fecharBalaoDoAparelho } from "./balaoDoAparelho.mjs";
import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const B = "http://localhost:3100";
const PASTA = path.join(import.meta.dirname, "visual");
fs.mkdirSync(PASTA, { recursive: true });
const REGISTRO_IA = process.env.IA_SIMULADA_REGISTRO;
if (!REGISTRO_IA) {
  console.error("Exporte IA_SIMULADA_REGISTRO (o mesmo arquivo do next dev).");
  process.exit(2);
}
const navegador = await chromium.launch({ channel: "msedge", headless: true });
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 700)}`);
};
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const esperar = (ms) => new Promise((r) => setTimeout(r, ms));
const hoje = sql("select (now() at time zone 'America/Sao_Paulo')::date;");

const EMAIL_E1 = "teste.educador.e1204@local.test";
const EMAIL_E2 = "teste.educador2.e1204@local.test";
const EMAIL_ALUNO = "teste.aluno.e1204@local.test";
const NOME_ALUNO = "Aluno Teste E1204";

function limpar() {
  sql(`delete from notificacoes_profissionais where usuario_id in (select id from users where email in ('${EMAIL_E1}', '${EMAIL_E2}'));
       delete from patients where name like '${NOME_ALUNO}%';
       delete from users where email in ('${EMAIL_ALUNO}', '${EMAIL_E1}', '${EMAIL_E2}');
       delete from treinos where patient_id = (select p.id from patients p join users u on u.id = p.auth_user_id where u.email = 'teste.paciente@local.test')
         and texto_enviado like '%E1204%';`);
}
let limpo = false;
process.on("exit", () => {
  if (!limpo) limpar();
});
limpar();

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
  await pagina.waitForTimeout(1500);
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
// Upload cru, como o lib/api faz.
const enviarArquivo = (pagina, bucket, caminho, conteudo, tipo) =>
  pagina.evaluate(
    async ([b, c, t, tp]) => {
      const r = await fetch(`/api/arquivos?${new URLSearchParams({ bucket: b, caminho: c, substituir: "nao" })}`, {
        method: "PUT",
        headers: { "Content-Type": tp },
        body: new Blob([t], { type: tp }),
      });
      return r.status;
    },
    [bucket, caminho, conteudo, tipo]
  );

async function aguardarLeitura(id, segundos = 25) {
  for (let i = 0; i < segundos * 2; i++) {
    const s = sql(`select status from treinos where id = '${id}';`);
    if (s !== "pendente" && s !== "processando") return s;
    await esperar(500);
  }
  return sql(`select status from treinos where id = '${id}';`);
}
const ultimoEnvio = (paciente) => sql(`select id from treinos where patient_id = '${paciente}' order by created_at desc limit 1;`);
const entradasDaIa = () => (fs.existsSync(REGISTRO_IA) ? fs.readFileSync(REGISTRO_IA, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);

// --- Preparação: dois educadores e um aluno próprio do primeiro --------------
const n = await sessao("teste.nutri@local.test", "teste-nutri-123");
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Educador Teste E1204", email: EMAIL_E1, senha: "inicial-123", cref: "000555-G/SP" });
await api(n.pagina, "/api/treino/educadores", "POST", { nome: "Outro Educador E1204", email: EMAIL_E2, senha: "inicial-123", cref: "000666-G/SP" });
sql(`update users set must_change_password = false where email in ('${EMAIL_E1}', '${EMAIL_E2}');`);
const E1 = sql(`select id from users where email = '${EMAIL_E1}';`);
const e1 = await sessao(EMAIL_E1, "inicial-123");
const criado = await api(e1.pagina, "/api/treino/alunos", "POST", { nome: NOME_ALUNO, email: EMAIL_ALUNO, senha: "aluno-123" });
const ALUNO = criado.corpo?.id;
conferir("aluno próprio criado", Boolean(ALUNO), criado);
sql(`update users set must_change_password = false where email = '${EMAIL_ALUNO}';`);

// --- 1. Início e menu do aluno ----------------------------------------------------
const al = await sessao(EMAIL_ALUNO, "aluno-123", 390);
const pa = al.pagina;
await pa.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1200);
conferir("início: atalho Fotos de evolução", await pa.getByRole("button", { name: /Fotos de evolução/ }).isVisible().catch(() => false), null);
conferir("início: cartão Enviar treino", await pa.getByRole("heading", { name: "Enviar treino" }).isVisible().catch(() => false), null);
conferir("menu: Fotos", await pa.locator("nav.barra-inferior").getByRole("link", { name: "Fotos" }).isVisible().catch(() => false), null);

// --- 2. Texto colado: leitura e análise -----------------------------------------
await pa.getByRole("button", { name: "Colar texto" }).click();
await pa.getByLabel("Texto do treino").fill("Treino A E1204\nSupino reto 3x10 20kg\nCrucifixo 3x8 a 12 10kg\nTreino B\nRemada baixa 4x12");
await pa.locator(".p-dialog").getByRole("button", { name: "Enviar" }).click();
await pa.waitForTimeout(1500);
const T1 = ultimoEnvio(ALUNO);
conferir("envio registrado com contexto do Treino", sql(`select contexto_envio || '|' || status from treinos where id = '${T1}';`).startsWith("treino|"), null);
conferir("leitura concluída", (await aguardarLeitura(T1)) === "concluido", sql(`select status, erro from treinos where id = '${T1}';`));
const linhaT1 = sql(`select coalesce(peso_usado::text, '-') || '|' || dias_estimados || '|' || array_length(lacunas, 1) from treinos where id = '${T1}';`);
conferir("sem peso registrado: não inventa; dias estimados e lacunas guardados", linhaT1 === "-|true|1", linhaT1);
const pedido1 = entradasDaIa().filter((e) => e.recurso === "treino").at(-1)?.texto ?? "";
conferir("pedido à IA: contexto do aluno do Treino e peso não informado", pedido1.includes("aluno do acompanhamento de treino") && pedido1.includes("Peso do aluno: não informado"), pedido1.slice(0, 200));
conferir(
  "sem prescrição do profissional: treino lido vira a externa (regra de antes)",
  sql(`select count(*) from treino_prescricoes where patient_id = '${ALUNO}' and origem = 'externa';`) === "1",
  null
);

await pa.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1500);
await pa.getByRole("link", { name: "Ver análise" }).click();
await pa.waitForURL((u) => u.pathname === "/area-paciente/treinos-enviados", { timeout: 15000 }).catch(() => undefined);
await pa.waitForTimeout(1500);
conferir("Ver análise abre os treinos enviados no envio certo", pa.url().includes(`id=${T1}`), pa.url());
const volume = pa.locator('section[aria-label="Volume"]');
const peito = (await volume.locator("tr", { hasText: "Peito" }).innerText().catch(() => "")).replace(/\s+/g, " ");
conferir("volume do peito: 6 séries, 60 reps (≈ faixa), 900 kg", /6\s+60≈\s+900 kg/.test(peito), peito);
const costas = (await volume.locator("tr", { hasText: "Costas" }).innerText().catch(() => "")).replace(/\s+/g, " ");
conferir("carga ausente: não informado", /não informado/.test(costas), costas);
conferir("exercício 3×10×20 mostra volume 600 kg", (await pa.getByText("volume 600 kg").count()) >= 1, null);
const kcal = await pa.locator('section[aria-label="Gasto calórico estimado"]').innerText();
conferir("kcal: 320 na semana, parcial, estimativa e sem peso", /320 kcal na semana/.test(kcal) && /Parcial/.test(kcal) && /Sem peso registrado/.test(kcal) && /não é gasto medido/.test(kcal), kcal);
conferir("dias distribuídos por convenção sinalizados", (await pa.getByText("distribuídos por convenção").count()) === 1, null);
const largura = await pa.evaluate(() => document.documentElement.scrollWidth);
conferir("celular: análise sem rolagem lateral", largura <= 392, largura);
await pa.screenshot({ path: path.join(PASTA, "e1204-analise-celular.png"), fullPage: true });

// --- 3. Peso da avaliação física do Treino, com origem e data --------------------
sql(`insert into avaliacoes_fisicas (patient_id, consulta_id, data, status, documento, resultados, criada_por, finalizada_em)
     values ('${ALUNO}', null, '2026-11-20', 'finalizada', '{"peso": 72.5}'::jsonb, '{}'::jsonb, '${E1}', now());`);
const r2 = await api(pa, "/api/treinos", "POST", { texto: "Treino E1204 com peso\nAgachamento 4x10 40kg", contexto: "nutricao" });
await aguardarLeitura(r2.corpo.id);
const peso2 = sql(`select peso_usado || '|' || peso_origem || '|' || peso_data || '|' || contexto_envio from treinos where id = '${r2.corpo.id}';`);
conferir("peso da avaliação física registrado com origem e data; contexto forçado ao Treino", peso2 === "72.5|Avaliação física|2026-11-20|treino", peso2);
conferir("pedido à IA usa o peso registrado", (entradasDaIa().filter((e) => e.recurso === "treino").at(-1)?.texto ?? "").includes("Peso do aluno: 72.5 kg"), null);
sql(`update avaliacoes_fisicas set documento = '{"peso": 90}'::jsonb where patient_id = '${ALUNO}';`);
conferir("mudança posterior do peso não reescreve a análise antiga", sql(`select peso_usado from treinos where id = '${r2.corpo.id}';`) === "72.5", null);
conferir("envio anterior continua guardado", sql(`select count(*) from treinos where patient_id = '${ALUNO}';`) === "2", null);

// --- 4. Arquivo anexado ------------------------------------------------------------
await pa.goto(`${B}/area-paciente/treinos-enviados`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1200);
const arquivoTxt = path.join(PASTA, "e1204-treino.txt");
fs.writeFileSync(arquivoTxt, "Treino E1204 por arquivo\nLeg press 3x12 100kg\n");
await pa.locator('input[aria-label="Arquivo do treino"]').setInputFiles(arquivoTxt);
await pa.waitForTimeout(2000);
const T3 = ultimoEnvio(ALUNO);
const arquivo3 = sql(`select file_name || '|' || (storage_path like '${ALUNO}/%') from treinos where id = '${T3}';`);
conferir("arquivo enviado e registrado na pasta do aluno", arquivo3 === "e1204-treino.txt|true", arquivo3);
await aguardarLeitura(T3);
const caminho3 = sql(`select storage_path from treinos where id = '${T3}';`);
const assinar = await api(pa, "/api/arquivos/assinar", "POST", { bucket: "treinos", caminho: caminho3, segundos: 60 });
conferir("aluno abre o próprio arquivo original", assinar.status === 200 && Boolean(assinar.corpo?.endereco), assinar);
const repetidoArquivo = await api(pa, "/api/treinos", "POST", { caminho: caminho3, nome: "e1204-treino.txt" });
conferir("mesmo arquivo reenviado não vira outro envio", repetidoArquivo.corpo?.repetido === true && sql(`select count(*) from treinos where patient_id = '${ALUNO}';`) === "3", repetidoArquivo);
conferir("formato inválido recusado no servidor", (await api(pa, "/api/treinos", "POST", { caminho: `${ALUNO}/x.exe`, nome: "x.exe" })).status === 400, null);
conferir("arquivo de outra pasta recusado", (await api(pa, "/api/treinos", "POST", { caminho: `b95d6aa9-ea74-4584-9d7d-f22031b042a0/x.pdf`, nome: "x.pdf" })).status === 400, null);
conferir("texto longo demais recusado", (await api(pa, "/api/treinos", "POST", { texto: "x".repeat(30001) })).status === 413, null);

// Histórico: a análise de um envio antigo abre aquele envio.
await pa.goto(`${B}/area-paciente/treinos-enviados`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1500);
const itens = pa.locator('section[aria-label="Histórico de envios"] li');
conferir("histórico com os três envios", (await itens.count()) === 3, await itens.count());
await itens.nth(2).locator("button").click();
await pa.waitForTimeout(800);
conferir("envio antigo abre a análise dele", pa.url().includes(`id=${T1}`) && (await pa.getByText("Texto colado").count()) >= 1, pa.url());

// --- 5. Falha e nova tentativa sem novo upload ----------------------------------------
const r4 = await api(pa, "/api/treinos", "POST", { texto: "Treino E1204 FALHAR-IA\nRosca 3x10" });
conferir("falha da IA: envio guardado", (await aguardarLeitura(r4.corpo.id)) === "falhou" && sql(`select texto_enviado is not null from treinos where id = '${r4.corpo.id}';`) === "t", null);
sql(`update treinos set texto_enviado = replace(texto_enviado, 'FALHAR-IA', 'ok') where id = '${r4.corpo.id}';`);
await pa.goto(`${B}/area-paciente/treinos-enviados?id=${r4.corpo.id}`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1500);
const totalAntes = sql(`select count(*) from treinos where patient_id = '${ALUNO}';`);
await pa.locator('section[aria-label="Análise do envio"]').getByRole("button", { name: "Tentar novamente" }).click();
for (let i = 0; i < 20 && sql(`select tentativa from treinos where id = '${r4.corpo.id}';`) === "1"; i++) await esperar(500);
conferir(
  "tentar novamente conclui sem novo envio",
  (await aguardarLeitura(r4.corpo.id)) === "concluido" && sql(`select count(*) from treinos where patient_id = '${ALUNO}';`) === totalAntes && sql(`select tentativa from treinos where id = '${r4.corpo.id}';`) === "2",
  sql(`select status, tentativa from treinos where id = '${r4.corpo.id}';`)
);

// --- 6. Leitura em andamento não duplica ---------------------------------------------
const r5 = await api(pa, "/api/treinos", "POST", { texto: "Treino E1204 DEMORAR-IA\nRemada 3x10" });
await esperar(700);
const [d1, d2] = await Promise.all([api(pa, `/api/treinos/${r5.corpo.id}/analisar`, "POST"), api(pa, `/api/treinos/${r5.corpo.id}/analisar`, "POST")]);
await aguardarLeitura(r5.corpo.id);
conferir("retry concorrente durante a leitura: 409 e uma tentativa só", d1.status === 409 && d2.status === 409 && sql(`select tentativa from treinos where id = '${r5.corpo.id}';`) === "1", [d1.status, d2.status]);

// --- 7. Resposta atrasada de tentativa antiga não sobrescreve ------------------------
const r6 = await api(pa, "/api/treinos", "POST", { texto: "Treino E1204 DEMORAR-IA\nPulley 3x10" });
await esperar(700);
// Simula leitura interrompida; a nova tentativa falha rápido.
sql(`update treinos set processando_desde = now() - interval '11 minutes', texto_enviado = 'Treino E1204 FALHAR-IA' where id = '${r6.corpo.id}';`);
const nova = await api(pa, `/api/treinos/${r6.corpo.id}/analisar`, "POST");
await esperar(4500);
conferir(
  "resultado atrasado da tentativa 1 não sobrescreve a tentativa 2",
  nova.status === 202 && sql(`select status || '|' || tentativa from treinos where id = '${r6.corpo.id}';`) === "falhou|2",
  sql(`select status, tentativa from treinos where id = '${r6.corpo.id}';`)
);

// --- 8. Prescrição do profissional não é substituída ------------------------------------
const PRESC = sql(`insert into treino_prescricoes (patient_id, programa_id, origem, versao, plano, status, criada_por, titulo)
     values ('${ALUNO}', gen_random_uuid(), 'profissional', 1, '{"dias":[{"dia":"ter","titulo":"Prescrito E1204","kcal_estimadas":null,"exercicios":[]}]}'::jsonb, 'publicada', '${E1}', 'Programa E1204') returning id;`).split("\n")[0];
const externasAntes = sql(`select count(*) from treino_prescricoes where patient_id = '${ALUNO}' and origem = 'externa';`);
const r7 = await api(pa, "/api/treinos", "POST", { texto: "Treino E1204 com prescrição ativa\nSupino 3x10 20kg" });
await aguardarLeitura(r7.corpo.id);
const resumo = await api(pa, "/api/area-paciente/treino/resumo");
conferir(
  "com prescrição do profissional: anexo analisado, sem nova externa, prescrição vigente mantida",
  sql(`select status from treinos where id = '${r7.corpo.id}';`) === "concluido" &&
    sql(`select count(*) from treino_prescricoes where patient_id = '${ALUNO}' and origem = 'externa';`) === externasAntes &&
    resumo.corpo?.musculacao?.origem === "profissional" &&
    sql(`select arquivada_em is null from treino_prescricoes where id = '${PRESC}';`) === "t",
  resumo.corpo
);
await pa.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1500);
conferir(
  "com prescrição ativa: Ver análise e Ver meu treino separados",
  (await pa.getByRole("link", { name: "Ver análise" }).getAttribute("href")) === `/area-paciente/treinos-enviados?id=${r7.corpo.id}` &&
    (await pa.getByRole("link", { name: "Ver meu treino" }).isVisible().catch(() => false)),
  null
);

// --- 9. Fotos ---------------------------------------------------------------------------
await pa.goto(`${B}/area-paciente/fotos`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1200);
conferir("rota de fotos abre sem voltar ao início", pa.url().endsWith("/area-paciente/fotos") && (await pa.getByRole("heading", { name: "Fotos de evolução" }).isVisible()), pa.url());
const foto = path.join(import.meta.dirname, "..", "..", "public", "home", "retrato.webp");
async function anexar(rotulo, arquivo) {
  const [escolha] = await Promise.all([pa.waitForEvent("filechooser"), pa.getByRole("button", { name: `Anexar foto de ${rotulo}` }).click()]);
  await escolha.setFiles(arquivo);
  await pa.waitForTimeout(2500);
}
await anexar("frente", foto);
conferir("frente enviada ao profissional", (await pa.getByText("Foto enviada ao seu profissional.").count()) >= 1, null);
await anexar("costas", foto);
const fotosHoje = sql(`select string_agg(perfil, ',' order by perfil) from fotos_evolucao where patient_id = '${ALUNO}' and data = '${hoje}';`);
conferir("frente e costas registradas hoje (lado opcional)", fotosHoje === "costas,frente", fotosHoje);
conferir("miniaturas na tela", (await pa.locator('img[alt="Foto de frente"]').count()) === 1 && (await pa.locator('img[alt="Foto de costas"]').count()) === 1, null);
// Tipo inválido: avisado na tela, nada gravado.
const [escolhaTxt] = await Promise.all([pa.waitForEvent("filechooser"), pa.getByRole("button", { name: "Anexar foto de lado" }).click()]);
await escolhaTxt.setFiles(arquivoTxt);
await pa.waitForTimeout(800);
conferir("tipo inválido avisado", (await pa.getByText("Escolha uma foto em JPG, PNG ou WEBP.").count()) >= 1, null);
// Duplicada no mesmo dia: o servidor recusa sem substituir.
const caminhoDup = `${ALUNO}/${hoje}-frente-dup.jpg`;
await enviarArquivo(pa, "fotos", caminhoDup, "x", "image/jpeg");
const dup = await api(pa, "/api/fotos", "POST", { perfil: "frente", caminho: caminhoDup });
conferir("frente repetida no dia: 409, a anterior fica", dup.status === 409 && sql(`select count(*) from fotos_evolucao where patient_id = '${ALUNO}' and perfil = 'frente';`) === "1", dup);
// Outra data: histórico preservado.
sql(`insert into fotos_evolucao (patient_id, perfil, data, storage_path) values ('${ALUNO}', 'lado', '2026-11-01', '${ALUNO}/2026-11-01-lado-x.jpg');`);
await pa.reload({ waitUntil: "networkidle" });
await pa.waitForTimeout(1200);
conferir("conjunto de outra data no histórico", (await pa.getByText("01/11/2026").count()) >= 1, null);
conferir("foto de outro cadastro recusada", (await api(pa, "/api/fotos", "POST", { perfil: "lado", caminho: `b95d6aa9-ea74-4584-9d7d-f22031b042a0/${hoje}-lado.jpg` })).status === 400, null);
await pa.screenshot({ path: path.join(PASTA, "e1204-fotos-celular.png"), fullPage: true });

// --- 10. Permissões do aluno ------------------------------------------------------------
conferir("aluno não grava exames", (await enviarArquivo(pa, "exames", `${ALUNO}/exame.pdf`, "%PDF", "application/pdf")) === 403, null);
conferir("aluno não lê pasta de exames", (await api(pa, "/api/arquivos/assinar", "POST", { bucket: "exames", caminho: `${ALUNO}/x.pdf`, segundos: 60 })).status !== 200, null);
conferir("aluno não lê treino de outro cadastro", (await api(pa, "/api/arquivos/assinar", "POST", { bucket: "treinos", caminho: `b95d6aa9-ea74-4584-9d7d-f22031b042a0/x.pdf`, segundos: 60 })).status !== 200, null);
conferir("aluno continua sem a Dieta", await (async () => {
  await pa.goto(`${B}/area-paciente/dietas`, { waitUntil: "networkidle" });
  await pa.waitForTimeout(1200);
  return pa.url().endsWith("/area-paciente");
})(), pa.url());

// --- 11. Profissionais ------------------------------------------------------------------
const ficha = await api(e1.pagina, `/api/treino/alunos/${ALUNO}`);
conferir("educador vinculado vê o histórico de envios", ficha.status === 200 && ficha.corpo?.envios?.length === sql(`select count(*) from treinos where patient_id = '${ALUNO}';`) * 1, ficha.corpo?.envios?.length);
conferir("educador abre o arquivo original", (await api(e1.pagina, "/api/arquivos/assinar", "POST", { bucket: "treinos", caminho: caminho3, segundos: 60 })).status === 200, null);
const fotosE1 = await api(e1.pagina, `/api/treino/alunos/${ALUNO}/fotos`);
conferir("comparativo do educador recebe as fotos novas", fotosE1.status === 200 && JSON.stringify(fotosE1.corpo).includes(hoje), fotosE1.status);
await e1.pagina.goto(`${B}/treino/alunos/${ALUNO}`, { waitUntil: "networkidle" });
await e1.pagina.waitForTimeout(2000);
const secao = e1.pagina.locator('section[aria-label="Treinos enviados pelo aluno"]');
conferir("ficha: treinos enviados com aviso de que não substitui a prescrição", (await secao.getByText("Não substitui o treino vigente").count()) === 1, null);
await secao.getByLabel("Envio do aluno").selectOption(T1);
await e1.pagina.waitForTimeout(800);
conferir("ficha: envio escolhido mostra a análise dele", (await secao.getByText("volume 600 kg").count()) >= 1, null);
await e1.pagina.screenshot({ path: path.join(PASTA, "e1204-ficha-educador.png"), fullPage: true });

const e2 = await sessao(EMAIL_E2, "inicial-123");
conferir("outro educador: ficha 404", (await api(e2.pagina, `/api/treino/alunos/${ALUNO}`)).status === 404, null);
conferir("outro educador: reanálise 404", (await api(e2.pagina, `/api/treinos/${T1}/analisar`, "POST")).status === 404, null);
conferir("outro educador: fotos 404", (await api(e2.pagina, `/api/treino/alunos/${ALUNO}/fotos`)).status === 404, null);
conferir("outro educador: arquivo recusado", (await api(e2.pagina, "/api/arquivos/assinar", "POST", { bucket: "treinos", caminho: caminho3, segundos: 60 })).status !== 200, null);

// --- 12. Renovação: atalho discreto ------------------------------------------------------
const PLANO = sql(`insert into treino_planos (profissional_id, nome, preco_centavos, duracao_dias, modalidades) values ('${E1}', 'Plano E1204', 15000, 30, '{musculacao}') returning id;`).split("\n")[0];
sql(`insert into treino_contratos (patient_id, profissional_id, plano_id, plano_nome, preco_centavos, modalidades, inicio, vencimento, tolerancia_dias, forma_pagamento, confirmado_em, confirmado_por)
     values ('${ALUNO}', '${E1}', '${PLANO}', 'Plano E1204', 15000, '{musculacao}', '${hoje}'::date - 26, '${hoje}'::date + 3, 7, 'dinheiro', now(), '${E1}');`);
await pa.goto(`${B}/area-paciente`, { waitUntil: "networkidle" });
await pa.waitForTimeout(1500);
const atalho = pa.getByRole("link", { name: "Atualizar treino e fotos" });
conferir("renovação: atalho Atualizar treino e fotos (opcional)", (await atalho.isVisible().catch(() => false)) && (await pa.getByText("Opcional: não é preciso para renovar.").count()) >= 1, null);
await atalho.click();
await pa.waitForURL((u) => u.pathname === "/area-paciente/treinos-enviados", { timeout: 15000 }).catch(() => undefined);
conferir("atalho abre os envios", pa.url().includes("/area-paciente/treinos-enviados"), pa.url());

// --- 13. Nutrição: fluxo de antes ----------------------------------------------------------
const pac = await sessao("teste.paciente@local.test", "654987", 390);
const rn = await api(pac.pagina, "/api/treinos", "POST", { texto: "Treino E1204 da Nutrição\nSupino 3x10 20kg" });
await aguardarLeitura(rn.corpo?.id);
const linhaN = sql(`select contexto_envio || '|' || status from treinos where id = '${rn.corpo?.id}';`);
conferir("paciente da Nutrição: contexto nutricao, leitura concluída", linhaN === "nutricao|concluido", linhaN);
conferir("pedido à IA da Nutrição: texto de antes", (entradasDaIa().filter((e) => e.recurso === "treino").at(-1)?.texto ?? "").includes("um paciente de nutrição") , null);
const listaPac = await api(pac.pagina, "/api/treinos");
conferir("paciente só vê os próprios envios", listaPac.status === 200 && listaPac.corpo.envios.every((e) => e.id !== T1), null);
await pac.pagina.goto(`${B}/area-paciente/treinos-enviados?id=${rn.corpo?.id}`, { waitUntil: "networkidle" });
await pac.pagina.waitForTimeout(1500);
conferir("paciente da Nutrição abre a análise", (await pac.pagina.getByText("volume 600 kg").count()) >= 1, null);
sql(`delete from treinos where id = '${rn.corpo?.id}';`);

// --- 14. Conta desativada ---------------------------------------------------------------
await api(e1.pagina, `/api/treino/alunos/${ALUNO}`, "PATCH", { acao: "desativar" });
conferir("conta desativada não envia", (await api(pa, "/api/treinos", "POST", { texto: "Treino E1204 desativado" })).status >= 400, null);
await api(e1.pagina, `/api/treino/alunos/${ALUNO}`, "PATCH", { acao: "reativar" });

conferir("sem erros de página ou 5xx", [...al.erros, ...e1.erros, ...e2.erros, ...pac.erros].length === 0, [...al.erros, ...e1.erros, ...e2.erros, ...pac.erros]);

await navegador.close();
limpar();
limpo = true;
console.log(falhas ? `\n${falhas} falha(s).` : "\nTudo certo.");
process.exit(falhas ? 1 : 0);
