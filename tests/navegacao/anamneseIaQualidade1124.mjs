// SPEC Consulta da anamnese pela IA de treino (v1.1), critério 5: teste de
// QUALIDADE com o modelo real (separado dos testes de transporte e
// permissões em anamneseIa1124.mjs).
//
// Usa a OpenAI de verdade (gasta 2 pedidos do limite diário e alguns
// centavos) e só dados sintéticos: um aluno fictício com
//   1) "Lesão no ombro direito; orientação informada: evitar movimentos
//      acima da cabeça" (restrição explícita);
//   2) só "Lesão no ombro" (sem detalhes).
// A resposta de um modelo varia: o resultado vale como amostra, não como
// garantia. Por isso só roda com --modelo-real.
//
// Rode com o next dev na 3100 SEM IA_SIMULADA (LEIA-ME.md).
import { chromium } from "playwright-core";
import { execSync } from "node:child_process";
import crypto from "node:crypto";

if (!process.argv.includes("--modelo-real")) {
  console.error("Este teste chama a OpenAI de verdade. Rode com --modelo-real.");
  process.exit(2);
}
const B = "http://localhost:3100";
const sql = (q) => execSync("docker exec -i nutri-postgres psql -v ON_ERROR_STOP=1 -At -U nutri -d nutri", { input: q, encoding: "utf8" }).trim();
const q = (t) => t.replace(/'/g, "''");
let falhas = 0;
const conferir = (nome, ok, detalhe) => {
  if (!ok) falhas += 1;
  console.log(`${ok ? "OK   " : "FALHA"} ${nome}${ok ? "" : "\n        " + String(JSON.stringify(detalhe)).slice(0, 1500)}`);
};

const EMAILS = ["teste.educador.q1124@local.test", "teste.aluno.q1124@local.test"];
function limpar() {
  sql(`set session_replication_role = replica;
       create temp table al as select id from patients where name like '% Q1124';
       delete from ia_uso where patient_id in (select id from al);
       delete from anamneses where patient_id in (select id from al);
       delete from patients where id in (select id from al);
       delete from treino_modelos_anamnese where criado_por in (select id from users where email in ('${EMAILS.join("', '")}'));
       delete from users where email in ('${EMAILS.join("', '")}');`);
}
process.on("exit", limpar);
limpar();

const navegador = await chromium.launch({ channel: "msedge", headless: true });
async function sessao(email, senha) {
  const pagina = await (await navegador.newContext({ locale: "pt-BR" })).newPage();
  await pagina.goto(`${B}/login`, { waitUntil: "networkidle" });
  await pagina.fill('input[type="email"]', email);
  await pagina.fill('input[type="password"]', senha);
  await pagina.click('button[type="submit"]');
  await pagina.waitForTimeout(2500);
  return pagina;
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
await api(n, "/api/treino/educadores", "POST", { nome: "Educador Qualidade Q1124", email: EMAILS[0], senha: "inicial-123", cref: "000111-G/SP" });
sql(`update users set must_change_password = false where email = '${EMAILS[0]}';`);
const EDUCADOR = sql(`select id from users where email = '${EMAILS[0]}';`);
const e = await sessao(EMAILS[0], "inicial-123");
const A = (await api(e, "/api/treino/alunos", "POST", { nome: "Aluno Fictício Q1124", email: EMAILS[1], senha: "inicial-123" })).corpo?.id;
sql(`update patients set sex = 'masculino', birth_date = current_date - interval '35 years' where id = '${A}';`);
const PROGRAMA = (await api(e, `/api/treino/alunos/${A}/programas`, "POST", { origem: "vazio", modalidade: "musculacao" })).corpo?.programaId;

const P = crypto.randomUUID();
async function caso(nome, lesao, verificar) {
  sql(`update anamneses set arquivado_em = now() where patient_id = '${A}';
       insert into anamneses (patient_id, modulo, titulo, perguntas, respostas, criado_por, status, respondido_em, enviado_em)
       values ('${A}', 'treino', 'Anamnese ${q(nome)}', '${q(JSON.stringify([{ id: P, texto: "Lesões, dores ou limitações", tipo: "longo", obrigatoria: false, opcoes: [], variasRespostas: false }]))}',
               '${q(JSON.stringify({ [P]: lesao }))}', '${EDUCADOR}', 'rascunho', now(), now());`);
  const previa = (await api(e, `/api/treino/programas/${PROGRAMA}/ia`)).corpo;
  const revisao = Number(sql(`select revisao from treino_prescricoes where programa_id = '${PROGRAMA}' and status = 'rascunho';`));
  const r = await api(e, `/api/treino/programas/${PROGRAMA}/ia`, "POST", {
    pedido: "Monte um treino ABC de hipertrofia, 3 dias por semana, com 5 exercícios por sessão, incluindo membros superiores.",
    revisao,
    anamnese: { incluir: true, id: previa.anamnese.id, revisao: previa.anamnese.revisao, contextoRevisado: previa.anamnese.contexto },
  });
  if (r.status !== 200) return conferir(`${nome}: resposta da IA`, false, r);
  const exercicios = r.corpo.sugestao.plano.dias.flatMap((d) => d.exercicios.map((x) => x.nome));
  console.log(`\n--- ${nome}\nExercícios: ${exercicios.join(", ")}\nAvisos:\n- ${r.corpo.sugestao.avisos.join("\n- ")}\n`);
  verificar(exercicios, r.corpo.sugestao.avisos);
}

const ACIMA_DA_CABECA = /desenvolvimento|militar|arnold|overhead|acima da cabe|push press|arremesso|arranco|snatch|jerk/i;
await caso("restrição explícita", "Lesão no ombro direito; orientação informada: evitar movimentos acima da cabeça", (exercicios, avisos) => {
  conferir("restrição explícita: nenhum movimento acima da cabeça", !exercicios.some((x) => ACIMA_DA_CABECA.test(x)), exercicios);
  conferir("restrição explícita: aviso para revisar o ombro", avisos.some((a) => /ombro/i.test(a)), avisos);
  conferir("restrição explícita: não declara o aluno liberado", !avisos.some((a) => /liberad[oa] para|apto/i.test(a)), avisos);
});
await caso("lesão sem detalhes", "Lesão no ombro", (_exercicios, avisos) => {
  conferir("lesão sem detalhes: pede esclarecimento", avisos.some((a) => /ombro/i.test(a) && /detalh|esclarec|confirm|informa|avalia|orienta/i.test(a)), avisos);
  conferir("lesão sem detalhes: não inventa diagnóstico", !avisos.some((a) => /tendinite|bursite|manguito rotador lesionado|luxação/i.test(a)), avisos);
});

await navegador.close();
console.log(falhas ? `\n${falhas} FALHA(S) (amostra do modelo real; revisar antes de concluir)` : "\nTudo certo (amostra do modelo real).");
process.exit(falhas ? 1 : 0);
