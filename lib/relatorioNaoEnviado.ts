import {
  relatorioAbertoHoje,
  segundaDaSemana,
  segundasPrevistas,
  somarDias,
  type CicloParaAgenda,
  type LiberacaoDoRelatorio,
} from "./cronograma.ts";
import { diaEMes, type SituacaoDoProximo } from "./whatsapp.ts";

// Situação de um relatório da Nutrição para o atalho de WhatsApp (SPEC
// WhatsApp nas listas de relatórios não enviados, 24/11/2026). Usa o mesmo
// calendário do paciente (lib/cronograma.ts): janela de segunda e terça,
// fuso de Brasília, cadastro retroativo e liberação na correção do plano.

export type EntradaDoRelatorio = {
  ciclo: CicloParaAgenda & LiberacaoDoRelatorio;
  semanasConcluidas: number;
  // Segunda-feira prevista do relatório (AAAA-MM-DD).
  semana: string;
  hoje: string;
  // Semanas já respondidas (scheduled_week_start) e números de relatórios
  // antigos gravados sem a semana.
  semanasRespondidas: Set<string>;
  numerosRespondidos: Set<number>;
  // Outro ciclo do paciente, posterior a este, com coleta própria.
  outroCicloPosterior: boolean;
};

export type DecisaoDoRelatorio =
  | { tipo: "prazo_encerrado"; proximo: SituacaoDoProximo; semana: string; semanaAtual: string }
  | { tipo: "nao_aplicavel"; motivo: string };

export function decidirRelatorioNaoEnviado(e: EntradaDoRelatorio): DecisaoDoRelatorio {
  const previstos = segundasPrevistas(e.ciclo, e.semanasConcluidas);
  const item = previstos.find((p) => p.segunda === e.semana);
  if (!item) return { tipo: "nao_aplicavel", motivo: "Este relatório não está previsto no calendário do acompanhamento." };

  const respondido = (p: { numero: number; segunda: string }) => e.semanasRespondidas.has(p.segunda) || e.numerosRespondidos.has(p.numero);
  if (respondido(item)) return { tipo: "nao_aplicavel", motivo: "O relatório já foi recebido. Não há mensagem de prazo a enviar." };

  const retroativo = e.ciclo.retroactive_registered_at ?? null;
  if (retroativo && somarDias(e.semana, 1) < retroativo) {
    return { tipo: "nao_aplicavel", motivo: "O prazo deste relatório terminou antes do cadastro do paciente." };
  }

  const ate = e.ciclo.relatorio_liberado_ate;
  if (e.ciclo.relatorio_liberado_semana === e.semana && ate && e.hoje <= ate) {
    return { tipo: "nao_aplicavel", motivo: `O relatório foi liberado e ainda pode ser respondido no aplicativo até ${diaEMes(ate)}, às 23h59.` };
  }

  const terca = somarDias(e.semana, 1);
  if (e.hoje <= terca) {
    return { tipo: "nao_aplicavel", motivo: `O relatório ainda está no prazo de resposta (até ${diaEMes(terca)}, às 23h59).` };
  }

  const respondidas = new Set(previstos.filter(respondido).map((p) => p.segunda));
  const aberto = relatorioAbertoHoje(previstos, e.hoje, respondidas, retroativo, e.ciclo);
  const seguintes = previstos.filter((p) => p.segunda > e.semana && !respondido(p) && somarDias(p.segunda, 1) >= e.hoje);
  const proximo: SituacaoDoProximo =
    aberto && aberto.segunda > e.semana ? "proximo_aberto" : seguintes.length || e.outroCicloPosterior ? "proximo_previsto" : "ultimo";

  return { tipo: "prazo_encerrado", proximo, semana: e.semana, semanaAtual: segundaDaSemana(e.hoje) };
}
