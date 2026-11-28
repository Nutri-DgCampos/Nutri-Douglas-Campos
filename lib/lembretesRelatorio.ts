// Lembretes push do relatório nutricional (SPEC Quatro lembretes, 24/11/2026).
//
// Configuração única usada pelo agendador (app/api/agendar-relatorios) e pelo
// processador da fila (lib/servidor/filaDeNotificacoes.ts): dia, horário,
// janela, chave e textos de cada oportunidade. Sempre no fuso de Brasília
// (America/Sao_Paulo, UTC−3 sem horário de verão), qualquer que seja o fuso
// do servidor ou do aparelho.
//
// Cada horário é uma oportunidade, não um aviso obrigatório: só sai enquanto o
// relatório daquela semana não foi enviado, e só dentro da própria janela
// (do horário, inclusive, até uma hora depois, exclusive).

export type OportunidadeDoLembrete = "segunda" | "segunda_18" | "terca_09" | "terca";

type Configuracao = {
  // Dias depois da segunda prevista (0 = segunda, 1 = terça).
  dia: 0 | 1;
  hora: number;
  titulo: string;
  corpo: string;
};

const TEXTO_SEGUNDA = {
  titulo: "Seu relatório está disponível!",
  corpo: "Está na hora de preencher seu relatório de acompanhamento nutricional.",
};
const TEXTO_TERCA = {
  titulo: "Lembrete do seu relatório",
  corpo: "Você ainda não preencheu seu relatório desta semana. Acesse seu acompanhamento para responder.",
};

// As chaves "segunda" e "terca" são as de antes (09h de segunda e 18h de
// terça): registros antigos continuam reconhecidos e não se repetem.
export const LEMBRETES_DO_RELATORIO: Record<OportunidadeDoLembrete, Configuracao> = {
  segunda: { dia: 0, hora: 9, ...TEXTO_SEGUNDA },
  segunda_18: { dia: 0, hora: 18, ...TEXTO_SEGUNDA },
  terca_09: { dia: 1, hora: 9, ...TEXTO_TERCA },
  terca: { dia: 1, hora: 18, ...TEXTO_TERCA },
};

export const OPORTUNIDADES = Object.keys(LEMBRETES_DO_RELATORIO) as OportunidadeDoLembrete[];

export const TIPO_DO_LEMBRETE = "lembrete_relatorio";
export const DESTINO_DO_LEMBRETE = "/area-paciente/acompanhamento";

// Brasília não tem horário de verão desde 2019: deslocamento fixo de 3 horas.
const DESLOCAMENTO_HORAS = 3;

function somarDias(dataISO: string, dias: number) {
  const data = new Date(`${dataISO}T12:00:00Z`);
  data.setUTCDate(data.getUTCDate() + dias);
  return data.toISOString().slice(0, 10);
}

// Data, segunda da semana e minutos do dia em Brasília.
export function momentoNoBrasil(agora: Date = new Date()) {
  const partes = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(agora);
  const parte = (tipo: string) => partes.find((p) => p.type === tipo)?.value ?? "";
  const hoje = `${parte("year")}-${parte("month")}-${parte("day")}`;
  const diaDaSemana = new Date(`${hoje}T12:00:00Z`).getUTCDay(); // 0 = domingo
  const segunda = somarDias(hoje, -((diaDaSemana + 6) % 7));
  return { hoje, segunda, diaDaSemana, minutos: Number(parte("hour")) * 60 + Number(parte("minute")) };
}

// Instante (UTC) do horário da oportunidade na semana da segunda prevista.
export function horarioDoLembrete(segundaPrevista: string, oportunidade: OportunidadeDoLembrete) {
  const c = LEMBRETES_DO_RELATORIO[oportunidade];
  return `${somarDias(segundaPrevista, c.dia)}T${String(c.hora + DESLOCAMENTO_HORAS).padStart(2, "0")}:00:00Z`;
}

// A janela da oportunidade está aberta agora (na semana corrente)?
export function janelaAberta(oportunidade: OportunidadeDoLembrete, agora: Date = new Date()) {
  const c = LEMBRETES_DO_RELATORIO[oportunidade];
  const m = momentoNoBrasil(agora);
  return m.diaDaSemana === 1 + c.dia && m.minutos >= c.hora * 60 && m.minutos < (c.hora + 1) * 60;
}

// Oportunidade cuja janela está aberta agora, ou null.
export function oportunidadeAberta(agora: Date = new Date()): OportunidadeDoLembrete | null {
  return OPORTUNIDADES.find((o) => janelaAberta(o, agora)) ?? null;
}

export function chaveDoLembrete(cicloId: string, segundaPrevista: string, oportunidade: OportunidadeDoLembrete) {
  return `relatorio:${cicloId}:${segundaPrevista}:${oportunidade}`;
}

const FORMATO_DA_CHAVE = /^relatorio:([0-9a-f-]{36}):(\d{4}-\d{2}-\d{2}):(segunda|segunda_18|terca_09|terca)$/i;

export function lerChaveDoLembrete(chave: string): { cicloId: string; segunda: string; oportunidade: OportunidadeDoLembrete } | null {
  const m = FORMATO_DA_CHAVE.exec(chave);
  if (!m) return null;
  return { cicloId: m[1].toLowerCase(), segunda: m[2], oportunidade: m[3].toLowerCase() as OportunidadeDoLembrete };
}

// Correção do plano (SPEC Plano Ativo, S12): o aviso enviado na correção
// substitui só a oportunidade de segunda às 09h.
export const SUBSTITUIDA_PELA_LIBERACAO: OportunidadeDoLembrete = "segunda";
export const chaveDaLiberacao = (cicloId: string, segundaPrevista: string) => `relatorio_liberado:${cicloId}:${segundaPrevista}`;
