// Personalidades e preferências de escrita das devolutivas (SPEC 28/11/2026).
// Módulo puro: usado pelo servidor, pelas telas e pelos testes.
//
// As personalidades mudam só a comunicação: nunca cálculos, resultados,
// limites clínicos ou prescrição. As preferências aprendidas são regras
// curtas de ESTILO, em categorias fixas, validadas antes de entrar na
// memória (nada de dados individuais, comandos ou omissão de conteúdo
// obrigatório).

export const MODULOS = ["nutricao", "treino"] as const;
export type Modulo = (typeof MODULOS)[number];
export const ROTULO_DO_MODULO: Record<Modulo, string> = { nutricao: "Nutrição", treino: "Treino" };

export const PERSONALIDADES = ["acolhedora", "motivadora", "direta_objetiva", "educativa", "firme_desafiadora", "intima"] as const;
export type Personalidade = (typeof PERSONALIDADES)[number];
export const PERSONALIDADE_INICIAL: Personalidade = "acolhedora";

export const PERFIS: Record<Personalidade, { nome: string; resumo: string; instrucao: string }> = {
  acolhedora: {
    nome: "Acolhedora",
    resumo: "Reconhece dificuldades e pequenos avanços, com apoio e cuidado.",
    instrucao:
      "Acolhedora: abra reconhecendo o contexto ou a dificuldade relatada pelo paciente (quando houver) e algum avanço real dos dados; demonstre apoio com calor humano; apresente cada ponto de atenção com cuidado, sem escondê-lo; encerre com uma frase de apoio.",
  },
  motivadora: {
    nome: "Motivadora",
    resumo: "Valoriza conquistas concretas e incentiva a continuidade.",
    instrucao:
      "Motivadora: abra destacando com entusiasmo uma conquista concreta presente nos dados; trate os pontos de atenção como desafio possível; use energia positiva e verbos de ação; encerre com um incentivo claro para a próxima semana. Não prometa resultados.",
  },
  direta_objetiva: {
    nome: "Direta e objetiva",
    resumo: "Frases curtas, resultados e próximos passos sem rodeios.",
    instrucao:
      "Direta e objetiva: vá direto ao resultado, sem introdução nem frases de transição; frases curtas, uma informação por frase; nada de repetições; termine com o próximo passo prático em uma frase. É a personalidade mais curta.",
  },
  educativa: {
    nome: "Educativa",
    resumo: "Explica de forma acessível o motivo das orientações.",
    instrucao:
      "Educativa: para cada ponto relevante, explique em linguagem simples o porquê (a relação possível entre o hábito e o resultado), como quem ensina; use exemplos do dia a dia quando ajudarem; respeite apenas os dados disponíveis e use linguagem prudente.",
  },
  firme_desafiadora: {
    nome: "Firme e desafiadora",
    resumo: "Cobra compromisso e prioridades, sem humilhar ou culpar.",
    instrucao:
      "Firme e desafiadora: seja franco sobre o que não foi cumprido, explicite a prioridade principal e cobre compromisso; termine com uma ou duas metas de ação concretas para a próxima semana, no imperativo. Sem humilhar, culpabilizar ou desconsiderar limitações relatadas.",
  },
  intima: {
    nome: "Íntima",
    resumo: "Proximidade e informalidade de um acompanhamento entre amigos.",
    instrucao:
      "Íntima: escreva como numa conversa entre amigos: informal, caloroso e próximo, com linguagem coloquial do português do Brasil (por exemplo \"pra\", \"tá\", \"bora\") e frases de conversa. Pode usar expressões do profissional listadas nas preferências deste perfil, mas não invente apelidos, histórias compartilhadas ou intimidade que não esteja nos dados.",
  },
};

export function ehPersonalidade(valor: unknown): valor is Personalidade {
  return typeof valor === "string" && (PERSONALIDADES as readonly string[]).includes(valor);
}
export function ehModulo(valor: unknown): valor is Modulo {
  return typeof valor === "string" && (MODULOS as readonly string[]).includes(valor);
}

// ---------------------------------------------------------------------------
// Preferências de estilo

export const CATEGORIAS = {
  concisao: "Concisão",
  paragrafos: "Parágrafos",
  organizacao: "Organização",
  saudacao: "Saudação",
  introducao: "Introdução",
  encerramento: "Encerramento",
  formalidade: "Formalidade",
  vocabulario: "Vocabulário",
  explicacao: "Explicações",
  emojis: "Emojis",
  elogios: "Elogios",
} as const;
export type Categoria = keyof typeof CATEGORIAS;

export type Regra = { id: string; categoria: Categoria; texto: string; evento_id: string | null; criada_em: string };
export type RegraProposta = { categoria: string; texto: string; substitui?: string | null };

export const MAX_REGRAS_POR_EVENTO = 5;
export const MAX_REGRAS_POR_PERFIL = 20;
export const MAX_TEXTO_DA_REGRA = 160;

// Termos que não podem virar preferência: comandos ao sistema, dados
// individuais/clínicos e conteúdo obrigatório dos módulos (um alerta removido
// não ensina a omiti-lo).
const PROIBIDOS = [
  /ignor|desconsider|prompt|sistema|instru[cç]|regra do m[oó]dulo/i,
  /\bpeso\b|kg\b|[aá]lcool|bebida|score|pontua|classifica|varia[cç][aã]o|alerta|desconforto|ades[aã]o|meta\b|metas\b|carga/i,
  /rodap|whats|contato|assinatura|link|telefone|e-?mail/i,
  /\bles[aã]o|\bdiagn[oó]st|\bdoen[cç]a|\bmedica|\brem[eé]dio|\bdor\b|\bjoelho|\bombro|\bcoluna|\blombar|\btornozelo|\bquadril|\bgr[aá]vid|\bgesta|\bdiabet|\bpress[aã]o|\bexame/i,
];

function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Valida e limpa as regras propostas pela análise. proibidas: palavras do
// atendimento de origem (ex.: nome do paciente) que não podem aparecer.
export function validarRegras(propostas: unknown, proibidas: string[] = []): { categoria: Categoria; texto: string; substitui: string | null }[] {
  if (!Array.isArray(propostas)) return [];
  const nomes = proibidas.map(semAcento).filter((p) => p.length >= 3);
  const vistas = new Set<string>();
  const saida: { categoria: Categoria; texto: string; substitui: string | null }[] = [];
  for (const p of propostas) {
    if (!p || typeof p !== "object") continue;
    const { categoria, texto, substitui } = p as RegraProposta;
    if (typeof categoria !== "string" || !(categoria in CATEGORIAS)) continue;
    if (typeof texto !== "string") continue;
    const limpo = texto.replace(/\s+/g, " ").trim();
    if (limpo.length < 8 || limpo.length > MAX_TEXTO_DA_REGRA) continue;
    if (/\d|@|https?:|www\.|wa\.me|[<>{}\[\]`]/i.test(limpo)) continue;
    if (PROIBIDOS.some((r) => r.test(limpo))) continue;
    const normal = semAcento(limpo);
    if (nomes.some((n) => new RegExp(`\\b${n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`).test(normal))) continue;
    if (vistas.has(normal)) continue;
    vistas.add(normal);
    saida.push({ categoria: categoria as Categoria, texto: limpo, substitui: typeof substitui === "string" && substitui ? substitui : null });
    if (saida.length >= MAX_REGRAS_POR_EVENTO) break;
  }
  return saida;
}

export function mesmaRegra(a: string, b: string) {
  return semAcento(a).replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim() === semAcento(b).replace(/[^a-z ]/g, "").replace(/\s+/g, " ").trim();
}

// ---------------------------------------------------------------------------
// Comparação

// Ignora diferenças só de espaços e quebras de linha equivalentes.
export function normalizarTexto(texto: string) {
  return texto
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.replace(/[ \t ]+/g, " ").trim())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function haAlteracao(base: string, revisado: string) {
  return normalizarTexto(revisado) !== "" && normalizarTexto(base) !== normalizarTexto(revisado);
}

// Separa o corpo do rodapé fixo do sistema (contato, links), que não entra
// na análise de estilo.
// Compara normalizado (espaços a mais não impedem reconhecer o rodapé).
export function corpoSemRodape(texto: string, rodape: string) {
  const fixo = normalizarTexto(rodape);
  if (!fixo) return texto;
  const normal = normalizarTexto(texto);
  const i = normal.lastIndexOf(fixo);
  return i >= 0 ? normalizarTexto(normal.slice(0, i) + normal.slice(i + fixo.length)) : texto;
}

// ---------------------------------------------------------------------------
// Análise simulada (IA_SIMULADA=1, testes): regras previsíveis a partir de
// sinais simples do texto. Uma linha "ESTILO: <texto>" na revisão vira uma
// proposta crua (para testar a validação contra comandos e dados).

const EMOJI = /\p{Extended_Pictographic}/u;
const SUPERLATIVOS = /\b(excelente|incr[ií]vel|maravilhos|fant[aá]stic|perfeit|sensacional|espetacular)/i;

function primeiroParagrafo(texto: string) {
  return normalizarTexto(texto).split(/\n\s*\n|\n/)[0] ?? "";
}

export function analiseSimulada(base: string, revisado: string): RegraProposta[] {
  const propostas: RegraProposta[] = [];
  for (const linha of revisado.split("\n")) {
    const m = /^ESTILO:\s*(.+)$/i.exec(linha.trim());
    if (m) propostas.push({ categoria: "vocabulario", texto: m[1] });
  }
  const limpaBase = base.replace(/^ESTILO:.*$/gim, "");
  const limpaRevisado = revisado.replace(/^ESTILO:.*$/gim, "");
  if (EMOJI.test(limpaBase) && !EMOJI.test(limpaRevisado)) propostas.push({ categoria: "emojis", texto: "Evitar emojis no corpo da mensagem." });
  if (SUPERLATIVOS.test(limpaBase) && !SUPERLATIVOS.test(limpaRevisado)) propostas.push({ categoria: "elogios", texto: "Evitar superlativos e elogios excessivos; preferir reconhecimento moderado." });
  const introBase = primeiroParagrafo(limpaBase);
  const introRevisada = primeiroParagrafo(limpaRevisado);
  if (introBase.length >= 40 && introRevisada.length > 0 && introRevisada.length <= introBase.length * 0.6)
    propostas.push({ categoria: "introducao", texto: "Preferir introdução breve, indo direto ao ponto." });
  const explicacoes = (t: string) => (t.match(/\b(porque|pois|isso ajuda|o motivo)\b/gi) ?? []).length;
  if (explicacoes(limpaRevisado) > explicacoes(limpaBase))
    propostas.push({ categoria: "explicacao", texto: "Explicar de forma simples o motivo de cada orientação." });
  return propostas;
}
