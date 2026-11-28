// SPEC WhatsApp nas listas de relatórios não enviados (24/11/2026): telefone,
// link, textos e situação do relatório (regras puras). Rotas, autorização e
// tela: tests/navegacao/whatsapp1124.mjs.
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  linkWhatsApp,
  mensagemDePrazoEncerrado,
  mensagemDeTreinoSemRegistros,
  normalizarTelefoneWhatsApp,
  prepararContato,
  primeiroNome,
} from "../lib/whatsapp.ts";
import { decidirRelatorioNaoEnviado } from "../lib/relatorioNaoEnviado.ts";

test("telefone: brasileiro formatado ganha 55; com 55 e internacional ficam como estão", () => {
  assert.equal(normalizarTelefoneWhatsApp("(11) 98765-4321"), "5511987654321");
  assert.equal(normalizarTelefoneWhatsApp("11 3456-7890"), "551134567890");
  // DDD 55 (RS) sem código do país não perde dígitos.
  assert.equal(normalizarTelefoneWhatsApp("(55) 99123-4567"), "5555991234567");
  assert.equal(normalizarTelefoneWhatsApp("+55 (11) 98765-4321"), "5511987654321");
  assert.equal(normalizarTelefoneWhatsApp("5511987654321"), "5511987654321");
  assert.equal(normalizarTelefoneWhatsApp("+351 912 345 678"), "351912345678");
  assert.equal(normalizarTelefoneWhatsApp("00351912345678"), "351912345678");
  assert.equal(normalizarTelefoneWhatsApp("+1 (415) 555-2671"), "14155552671");
});

test("telefone ausente ou inválido: sem destinatário (não inventa DDD nem corrige)", () => {
  for (const t of [null, undefined, "", "   ", "98765-4321", "987654321", "011987654321", "(00) 98765-4321", "55119876543210", "551198765", "abc", "+12"]) {
    assert.equal(normalizarTelefoneWhatsApp(t), null, String(t));
  }
});

test("link: a mensagem inteira vai codificada, com acentos, espaços e pontuação", () => {
  const texto = "Olá, João! Tudo bem? Ação & reação: 100% #1\nfim";
  const link = linkWhatsApp("5511987654321", texto);
  assert.ok(link.startsWith("https://wa.me/5511987654321?text="));
  assert.equal(decodeURIComponent(link.split("?text=")[1]), texto);
  assert.equal(new URL(link).searchParams.get("text"), texto);
});

test("nome: primeiro nome do cadastro; vazio vira só a saudação", () => {
  assert.equal(primeiroNome("  Maria   da Silva "), "Maria");
  assert.equal(primeiroNome(null), "");
  const m = mensagemDePrazoEncerrado("Maria José", "proximo_previsto", "2026-11-23", "2026-11-23");
  assert.ok(m.startsWith("Olá, Maria! Tudo bem? "));
  assert.ok(mensagemDePrazoEncerrado("  ", "proximo_previsto", "2026-11-23", "2026-11-23").startsWith("Olá! Tudo bem? O prazo"));
  assert.ok(!/aluno|paciente/i.test(m));
});

test("textos da Nutrição: desta semana, semana anterior, próximo aberto e último", () => {
  assert.equal(
    mensagemDePrazoEncerrado("Ana", "proximo_previsto", "2026-11-23", "2026-11-23"),
    "Olá, Ana! Tudo bem? O prazo para responder ao relatório de acompanhamento nutricional desta semana encerrou, e ele não está mais disponível para preenchimento. Agora, você deverá responder apenas ao próximo relatório, quando ele for liberado no aplicativo. Se precisar de ajuda, estou à disposição!"
  );
  const anterior = mensagemDePrazoEncerrado("Ana", "proximo_previsto", "2026-11-16", "2026-11-23");
  assert.ok(anterior.includes("da semana de 16/11 encerrou"));
  assert.ok(!anterior.includes("desta semana"));
  const aberto = mensagemDePrazoEncerrado("Ana", "proximo_aberto", "2026-11-16", "2026-11-23");
  assert.ok(aberto.includes("O próximo relatório já está disponível no aplicativo; responda apenas a ele."));
  assert.ok(!aberto.includes("quando ele for liberado"));
  assert.equal(
    mensagemDePrazoEncerrado("Ana", "ultimo", "2026-11-23", "2026-11-23"),
    "Olá, Ana! Tudo bem? O prazo para responder ao último relatório do seu acompanhamento nutricional encerrou, e ele não está mais disponível para preenchimento. Se precisar de ajuda para os próximos passos do acompanhamento, estou à disposição!"
  );
  // Nenhum texto pede envio atrasado ou resposta pelo WhatsApp.
  for (const s of ["proximo_previsto", "proximo_aberto", "ultimo"]) {
    assert.ok(!/atrasad|retroativ|responda por aqui|me envie/i.test(mensagemDePrazoEncerrado("Ana", s, "2026-11-23", "2026-11-23")));
  }
});

test("texto do Treino: semana da pendência, sem afirmar que não treinou", () => {
  const m = mensagemDeTreinoSemRegistros("Carlos Eduardo", "2026-11-15");
  assert.equal(
    m,
    "Olá, Carlos! Tudo bem? Não encontrei registros dos seus treinos referentes à semana de 15/11 no aplicativo. Esses registros me ajudam a acompanhar sua evolução. Nos próximos treinos, lembre-se de registrar suas atividades por lá. Se precisar de ajuda, estou à disposição!"
  );
  assert.ok(!/não treinou|relatório/i.test(m));
});

test("contato: com telefone, link pronto; sem telefone, só a mensagem (sem link)", () => {
  const pronto = prepararContato("Ana Lima", "(21) 99999-0000", "Olá", "/pacientes/x/editar");
  assert.equal(pronto.estado, "pronto");
  assert.equal(pronto.link, "https://wa.me/5521999990000?text=Ol%C3%A1");
  const sem = prepararContato("Ana Lima", "123", "Olá", null);
  assert.equal(sem.estado, "sem_telefone");
  assert.equal("link" in sem, false);
});

// Calendário semanal: início 02/11 -> relatórios nas segundas 09/11, 16/11, 23/11 e 30/11.
const ciclo = (extra = {}) => ({ start_date: "2026-11-02", followup_frequency: "semanal", retroactive_registered_at: null, ...extra });
const decidir = (extra) =>
  decidirRelatorioNaoEnviado({
    ciclo: ciclo(),
    semanasConcluidas: 0,
    semana: "2026-11-23",
    hoje: "2026-11-25",
    semanasRespondidas: new Set(),
    numerosRespondidos: new Set(),
    outroCicloPosterior: false,
    ...extra,
  });

test("prazo encerrado desta semana (quarta-feira), com próximo previsto", () => {
  assert.deepEqual(decidir({}), { tipo: "prazo_encerrado", proximo: "proximo_previsto", semana: "2026-11-23", semanaAtual: "2026-11-23" });
  // Terça às 23h59 ainda está no prazo: o dia é o de Brasília.
  assert.equal(decidir({ hoje: "2026-11-24" }).tipo, "nao_aplicavel");
  assert.equal(decidir({ hoje: "2026-11-23" }).tipo, "nao_aplicavel");
});

test("relatório recebido (pela semana ou pelo número antigo) não gera cobrança", () => {
  assert.equal(decidir({ semanasRespondidas: new Set(["2026-11-23"]) }).tipo, "nao_aplicavel");
  assert.equal(decidir({ numerosRespondidos: new Set([3]) }).tipo, "nao_aplicavel");
});

test("liberação válida: não diz que está indisponível; vencida, volta ao prazo encerrado", () => {
  const liberado = decidir({ ciclo: ciclo({ relatorio_liberado_semana: "2026-11-23", relatorio_liberado_ate: "2026-11-25" }) });
  assert.equal(liberado.tipo, "nao_aplicavel");
  assert.match(liberado.motivo, /ainda pode ser respondido/);
  assert.equal(decidir({ hoje: "2026-11-26", ciclo: ciclo({ relatorio_liberado_semana: "2026-11-23", relatorio_liberado_ate: "2026-11-25" }) }).tipo, "prazo_encerrado");
  // Liberação de outra semana não muda este relatório.
  assert.equal(decidir({ ciclo: ciclo({ relatorio_liberado_semana: "2026-11-16", relatorio_liberado_ate: "2026-11-25" }) }).tipo, "prazo_encerrado");
});

test("semana anterior com o próximo já aberto (segunda ou terça)", () => {
  const d = decidir({ semana: "2026-11-16", hoje: "2026-11-24" });
  assert.deepEqual(d, { tipo: "prazo_encerrado", proximo: "proximo_aberto", semana: "2026-11-16", semanaAtual: "2026-11-23" });
  assert.ok(mensagemDePrazoEncerrado("Ana", d.proximo, d.semana, d.semanaAtual).includes("da semana de 16/11"));
  // Próximo já respondido: segue o seguinte, ainda não liberado.
  assert.equal(decidir({ semana: "2026-11-16", hoje: "2026-11-24", semanasRespondidas: new Set(["2026-11-23"]) }).proximo, "proximo_previsto");
});

test("último relatório sem sucessor; com outro ciclo posterior, há próxima coleta", () => {
  assert.equal(decidir({ semana: "2026-11-30", hoje: "2026-12-02" }).proximo, "ultimo");
  // Os seguintes perdidos também não contam como próxima coleta.
  assert.equal(decidir({ semana: "2026-11-16", hoje: "2026-12-02" }).proximo, "ultimo");
  assert.equal(decidir({ semana: "2026-11-30", hoje: "2026-12-02", outroCicloPosterior: true }).proximo, "proximo_previsto");
});

test("fora do calendário, futuro ou anterior ao cadastro retroativo: não se aplica", () => {
  assert.equal(decidir({ semana: "2026-11-24" }).tipo, "nao_aplicavel");
  assert.equal(decidir({ semana: "2026-11-30" }).tipo, "nao_aplicavel");
  assert.equal(decidir({ ciclo: ciclo({ followup_frequency: null }) }).tipo, "nao_aplicavel");
  // Cadastro retroativo na quarta 25/11, "Semana 3" (2 concluídas): o relatório da semana 23/11 venceu antes do cadastro.
  const retro = decidir({ ciclo: ciclo({ retroactive_registered_at: "2026-11-25" }), semanasConcluidas: 2, semana: "2026-11-23", hoje: "2026-11-26" });
  assert.equal(retro.tipo, "nao_aplicavel");
});
