// Atalho de WhatsApp para o profissional (SPEC WhatsApp nas listas de
// relatórios não enviados, 24/11/2026): normalização do telefone, link
// wa.me e textos padrão. Só monta o link; o envio é sempre feito pelo
// profissional, no próprio WhatsApp.

// Número para o wa.me (só dígitos, com código do país) ou null quando o
// cadastro não permite saber o destinatário. Não inventa DDD nem corrige o
// número em silêncio.
// - Brasileiro com DDD e sem código do país (10 ou 11 dígitos): acrescenta 55.
// - Já com 55 (12 ou 13 dígitos): mantém, sem duplicar.
// - Internacional ("+" ou "00" na frente, ou 12 a 15 dígitos): mantém.
export function normalizarTelefoneWhatsApp(telefone: string | null | undefined): string | null {
  const bruto = (telefone ?? "").trim();
  if (!bruto) return null;
  const internacional = bruto.startsWith("+") || bruto.startsWith("00");
  let digitos = bruto.replace(/\D/g, "");
  if (bruto.startsWith("00")) digitos = digitos.slice(2);
  if (!digitos || digitos.startsWith("0")) return null;

  if (!internacional && (digitos.length === 10 || digitos.length === 11)) return `55${digitos}`;
  if (digitos.startsWith("55")) return digitos.length === 12 || digitos.length === 13 ? digitos : null;
  if (internacional) return digitos.length >= 8 && digitos.length <= 15 ? digitos : null;
  return digitos.length >= 12 && digitos.length <= 15 ? digitos : null;
}

export function linkWhatsApp(numero: string, texto: string) {
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export function primeiroNome(nome: string | null | undefined) {
  return (nome ?? "").trim().split(/\s+/)[0] ?? "";
}

const saudacao = (nome: string | null | undefined) => {
  const primeiro = primeiroNome(nome);
  return primeiro ? `Olá, ${primeiro}! Tudo bem?` : "Olá! Tudo bem?";
};

// "2026-11-23" -> "23/11"
export const diaEMes = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}`;

// Relatório da Nutrição cujo prazo terminou.
// - "proximo_previsto": há outra coleta prevista, ainda não liberada.
// - "proximo_aberto": a próxima coleta já está disponível hoje.
// - "ultimo": não há outra coleta prevista no acompanhamento.
export type SituacaoDoProximo = "proximo_previsto" | "proximo_aberto" | "ultimo";

export function mensagemDePrazoEncerrado(nome: string | null | undefined, situacao: SituacaoDoProximo, semana: string, semanaAtual: string) {
  if (situacao === "ultimo") {
    return (
      `${saudacao(nome)} O prazo para responder ao último relatório do seu acompanhamento nutricional encerrou, ` +
      "e ele não está mais disponível para preenchimento. Se precisar de ajuda para os próximos passos do acompanhamento, estou à disposição!"
    );
  }
  const periodo = semana === semanaAtual ? "desta semana" : `da semana de ${diaEMes(semana)}`;
  const orientacao =
    situacao === "proximo_aberto"
      ? "O próximo relatório já está disponível no aplicativo; responda apenas a ele."
      : "Agora, você deverá responder apenas ao próximo relatório, quando ele for liberado no aplicativo.";
  return (
    `${saudacao(nome)} O prazo para responder ao relatório de acompanhamento nutricional ${periodo} encerrou, ` +
    `e ele não está mais disponível para preenchimento. ${orientacao} Se precisar de ajuda, estou à disposição!`
  );
}

// Treino: semana sem registros na lista de atenção (semana de domingo).
export function mensagemDeTreinoSemRegistros(nome: string | null | undefined, semana: string) {
  return (
    `${saudacao(nome)} Não encontrei registros dos seus treinos referentes à semana de ${diaEMes(semana)} no aplicativo. ` +
    "Esses registros me ajudam a acompanhar sua evolução. Nos próximos treinos, lembre-se de registrar suas atividades por lá. " +
    "Se precisar de ajuda, estou à disposição!"
  );
}

// Resposta das rotas que preparam o contato.
// - pronto: link montado (abre só com o clique do profissional);
// - sem_telefone: telefone ausente ou inválido; só cópia da mensagem;
// - nao_aplicavel: a situação mudou (relatório recebido, ainda aberto...).
export type ContatoPreparado =
  | { estado: "pronto"; nome: string; mensagem: string; link: string; fichaUrl: string | null }
  | { estado: "sem_telefone"; nome: string; mensagem: string; fichaUrl: string | null }
  | { estado: "nao_aplicavel"; nome: string; motivo: string };

export function prepararContato(nome: string, telefone: string | null, mensagem: string, fichaUrl: string | null): ContatoPreparado {
  const numero = normalizarTelefoneWhatsApp(telefone);
  return numero
    ? { estado: "pronto", nome, mensagem, link: linkWhatsApp(numero, mensagem), fichaUrl }
    : { estado: "sem_telefone", nome, mensagem, fichaUrl };
}
