import { diferencaEmDias } from "./cronograma.ts";

// Semana atual do ciclo de acompanhamento (SPEC Semana atual no ciclo,
// 29/11/2026). Só apresentação: usa as datas gravadas do ciclo e o dia de
// Brasília; não muda duração, agenda de relatórios nem cycle_number.
//
// - Semana = piso(dias desde o início / 7) + 1, enquanto vigente (a troca é
//   a cada 7 dias desde o início, não na segunda-feira).
// - Tempo até o término = diferença em dias até end_date (sem somar um dia);
//   no dia do término, "Termina hoje"; depois, "Prazo do ciclo encerrado"
//   (a semana não continua crescendo).

export type SituacaoDaSemana =
  | { tipo: "sem_ciclo" }
  | { tipo: "invalido" }
  | { tipo: "futuro"; inicio: string; termino: string }
  | { tipo: "vigente"; semana: number; restante: string; inicio: string; termino: string }
  | { tipo: "encerrado"; inicio: string; termino: string };

const DATA = /^\d{4}-\d{2}-\d{2}$/;

const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;

export function tempoAteOTermino(dias: number) {
  if (dias <= 0) return "Termina hoje";
  const semanas = Math.floor(dias / 7);
  const resto = dias % 7;
  if (!semanas) return `Tempo até o término: ${plural(resto, "dia", "dias")}`;
  return `Tempo até o término: ${plural(semanas, "semana", "semanas")}${resto ? ` e ${plural(resto, "dia", "dias")}` : ""}`;
}

export function situacaoDaSemana(ciclo: { start_date: string | null; end_date: string | null } | null, hoje: string): SituacaoDaSemana {
  if (!ciclo) return { tipo: "sem_ciclo" };
  const inicio = (ciclo.start_date ?? "").slice(0, 10);
  const termino = (ciclo.end_date ?? "").slice(0, 10);
  if (!DATA.test(inicio) || !DATA.test(termino) || termino < inicio) return { tipo: "invalido" };
  if (hoje < inicio) return { tipo: "futuro", inicio, termino };
  if (hoje > termino) return { tipo: "encerrado", inicio, termino };
  const decorridos = diferencaEmDias(inicio, hoje);
  return { tipo: "vigente", semana: Math.floor(decorridos / 7) + 1, restante: tempoAteOTermino(diferencaEmDias(hoje, termino)), inicio, termino };
}

export const dataBr = (iso: string) => iso.split("-").reverse().join("/");
