// Frequência dos relatórios (SPEC 09/12/2026): Semanal, Quinzenal e Mensal
// são a frequência dos relatórios de acompanhamento, não a forma de
// pagamento. Textos para o paciente e para o aviso ao nutricionista.

export const FREQUENCIAS = ["Semanal", "Quinzenal", "Mensal"] as const;
export type FrequenciaDoPlano = (typeof FREQUENCIAS)[number];

export const EXPLICACAO_DA_FREQUENCIA =
  "Semanal, quinzenal e mensal indicam a frequência dos seus relatórios de acompanhamento. As condições de pagamento são informadas separadamente.";

export const DESCRICAO_DA_FREQUENCIA: Record<FrequenciaDoPlano, string> = {
  Semanal: "Você preenche um relatório a cada semana.",
  Quinzenal: "Você preenche um relatório a cada 15 dias.",
  Mensal: "Você preenche um relatório uma vez por mês.",
};

const NO_PLURAL: Record<FrequenciaDoPlano, string> = { Semanal: "semanais", Quinzenal: "quinzenais", Mensal: "mensais" };

// "Semanal", "semanal", "SEMANAL" -> "Semanal"; outro valor -> null.
export function frequenciaValida(valor: unknown): FrequenciaDoPlano | null {
  if (typeof valor !== "string") return null;
  const v = valor.trim().toLowerCase();
  return FREQUENCIAS.find((f) => f.toLowerCase() === v) ?? null;
}

// Texto da confirmação antes de salvar, adaptado às opções escolhidas.
export function textoDaMudanca(atual: FrequenciaDoPlano | null, escolhida: FrequenciaDoPlano) {
  const lembrete = `“${escolhida}” se refere aos relatórios. Confira as condições de pagamento do seu plano separadamente.`;
  if (!atual) return `Você está escolhendo relatórios ${NO_PLURAL[escolhida]}. ${lembrete}`;
  if (atual === escolhida) return `Você vai manter os relatórios ${NO_PLURAL[escolhida]}. ${lembrete}`;
  return `Você está mudando de relatórios ${NO_PLURAL[atual]} para relatórios ${NO_PLURAL[escolhida]}. ${lembrete}`;
}

// Aviso ao nutricionista: "Mariana alterou a frequência dos relatórios de
// Semanal para Mensal."
export function avisoDeFrequencia(nome: string, anterior: FrequenciaDoPlano, nova: FrequenciaDoPlano) {
  const primeiro = nome.trim().split(/\s+/)[0] || "O paciente";
  return `${primeiro} alterou a frequência dos relatórios de ${anterior} para ${nova}.`;
}
