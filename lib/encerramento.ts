// Encerramento e renovação (SPEC 24/11/2026): regras puras, usadas na tela e
// no servidor.

import { somarDias } from "./cronograma.ts";

export type DecisaoDeRenovacao = "renovar" | "nao_renovar";

export const DECISOES_DE_RENOVACAO: DecisaoDeRenovacao[] = ["renovar", "nao_renovar"];

export const ROTULO_DA_DECISAO: Record<DecisaoDeRenovacao, string> = {
  renovar: "Desejo renovar o plano",
  nao_renovar: "Não desejo renovar o plano",
};

// Para o profissional (terceira pessoa).
export const DECISAO_PARA_O_PROFISSIONAL: Record<DecisaoDeRenovacao, string> = {
  renovar: "Deseja renovar",
  nao_renovar: "Não deseja renovar",
};

// Treino: o formulário abre nos sete dias corridos finais do contrato,
// incluindo o dia do vencimento (vencimento em 30/11 abre em 24/11).
export const DIAS_DA_JANELA_DO_TREINO = 7;
export const LIMITE_DAS_OBSERVACOES = 5000;

export const aberturaDoEncerramento = (vencimento: string) => somarDias(vencimento, -(DIAS_DA_JANELA_DO_TREINO - 1));

// Texto do aluno: espaços em branco equivalem a não informado; o limite é
// contado em caracteres (o mesmo na tela e no servidor).
export function observacoesDoAluno(valor: unknown): { texto: string | null } | { erro: string } {
  if (valor === null || valor === undefined) return { texto: null };
  if (typeof valor !== "string") return { erro: "Observações inválidas." };
  const texto = valor.replace(/\r\n?/g, "\n").trim();
  if (!texto) return { texto: null };
  if ([...texto].length > LIMITE_DAS_OBSERVACOES) return { erro: `As observações passam de ${LIMITE_DAS_OBSERVACOES.toLocaleString("pt-BR")} caracteres.` };
  return { texto };
}

export const dataBr = (iso: string) => iso.split("-").reverse().join("/");
