// "Importar rotina" aplicada à dieta aberta (SPEC 02/12/2026): horários da
// dieta anterior do mesmo paciente e alimentos em cinza só onde a dieta
// aberta ainda não tem conteúdo.
//
// Regras aprovadas:
// - Refeição com conteúdo: só o horário válido da origem é aplicado; itens,
//   opções, substituições, nome, observação e identificadores ficam.
// - Refeição vazia: horário e alimentos anteriores como referência (cinza).
// - Refeição ausente: criada no período e na sequência da origem.
// - Almoço e jantar delimitam os períodos; uma refeição extra não desloca o
//   almoço nem o jantar. Dentro do período, primeiro pelo nome, depois pela
//   ordem relativa.
// - Associação incerta (nomes livres com quantidades diferentes, período não
//   identificável, principal duplicada) não é aplicada em silêncio: fica
//   "ambígua" até o profissional escolher o destino na prévia.
//
// Função pura e determinística: a prévia e a gravação no servidor usam a
// mesma. Nada aqui chama IA.

import { copiarOpcao, documentoVazio, novoItem, type DocumentoDieta, type ItemDaDieta, type Refeicao } from "./dieta.ts";
import type { Recordatorio } from "./anamnese.ts";

const HORARIO = /^([01]\d|2[0-3]):[0-5]\d$/;

// ---------------------------------------------------------------------------
// Recordatório como fonte da rotina (SPEC 05/12/2026, v1.1, seção 11)
//
// Diferente de documentoDoRecordatorio (Importar geral), esta conversão:
// - mantém a refeição com horário válido mesmo sem alimento (só a estrutura
//   e o horário);
// - descarta só os placeholders (sem alimento e sem horário válido);
// - usa os identificadores persistidos do recordatório, então converter de
//   novo o mesmo conteúdo dá o mesmo documento (e a mesma assinatura): a
//   prévia e a aplicação não entram em conflito artificial.
// Os itens chegam como referência (cinza), com o texto do paciente em
// "informado"; nada é convertido em gramas nem associado a um alimento da
// base. Observações do recordatório não entram.
export function rotinaDoRecordatorio(r: Recordatorio): DocumentoDieta {
  const documento = documentoVazio("Nova dieta (recordatório)");
  for (const ref of r.refeicoes) {
    const itens = ref.itens.filter((i) => i.alimento.trim());
    const horario = ref.horario && HORARIO.test(ref.horario) ? ref.horario : null;
    if (!itens.length && !horario) continue;
    documento.refeicoes.push({
      id: ref.id,
      nome: ref.nome.trim(),
      horario,
      observacao: null,
      // A opção só existe na conversão: o id da refeição serve (as cópias
      // para a dieta ganham identificadores novos).
      opcaoReferencia: ref.id,
      opcoes: [
        {
          id: ref.id,
          itens: itens.map((i) => ({
            ...novoItem(),
            id: i.id,
            referencia: true,
            informado: [i.alimento.trim(), i.quantidade.trim()].filter(Boolean).join(" — ").slice(0, 700),
          })),
        },
      ],
    });
  }
  return documento;
}

// Recordatório que serve de rotina: algum alimento ou algum horário válido.
export function recordatorioServeDeRotina(r: Recordatorio) {
  return r.refeicoes.some((ref) => ref.itens.some((i) => i.alimento.trim()) || (ref.horario !== null && HORARIO.test(ref.horario)));
}

// ---------------------------------------------------------------------------
// Nomes e períodos

export function normalizarNome(nome: string) {
  return nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

type Principal = "almoco" | "jantar";

// Nomes reconhecidos como refeição principal (limite de período).
const ALIASES_PRINCIPAIS: Record<Principal, string[]> = {
  almoco: ["almoco"],
  jantar: ["jantar", "janta"],
};

export function principalDoNome(nome: string): Principal | null {
  const n = normalizarNome(nome);
  for (const tipo of Object.keys(ALIASES_PRINCIPAIS) as Principal[]) {
    if (ALIASES_PRINCIPAIS[tipo].includes(n)) return tipo;
  }
  return null;
}

// Período sugerido pelo nome de uma refeição que não é principal:
// 0 = antes do almoço, 1 = entre almoço e jantar, 2 = depois do jantar.
export function periodoDoNome(nome: string): 0 | 1 | 2 | null {
  const n = ` ${normalizarNome(nome)} `;
  if (/ (cafe|desjejum|colacao|manha) /.test(n)) return 0;
  if (/ tarde /.test(n)) return 1;
  if (/ (ceia|noite) /.test(n)) return 2;
  return null;
}

type Periodo = { min: number; max: number };

type Analise = {
  // Posição de cada refeição principal única (ou null se ausente/duplicada).
  almoco: number | null;
  jantar: number | null;
  duplicadas: Principal[];
  // Período de cada refeição (faixa; principais ficam com o próprio limite).
  periodos: Periodo[];
  principais: (Principal | null)[];
};

function analisar(refeicoes: Refeicao[]): Analise {
  const principais = refeicoes.map((r) => principalDoNome(r.nome));
  const posicoes = (tipo: Principal) => principais.flatMap((p, i) => (p === tipo ? [i] : []));
  const duplicadas: Principal[] = [];
  const unica = (tipo: Principal) => {
    const lista = posicoes(tipo);
    if (lista.length > 1) duplicadas.push(tipo);
    return lista.length === 1 ? lista[0] : null;
  };
  let almoco = unica("almoco");
  let jantar = unica("jantar");
  // Ordem incompatível (jantar antes do almoço): nenhum limite é confiável.
  if (almoco !== null && jantar !== null && jantar < almoco) {
    almoco = null;
    jantar = null;
  }

  // Faixa inicial: pelos limites confiáveis e pelo nome.
  const periodos: Periodo[] = refeicoes.map((r, i) => {
    let min = 0;
    let max = 2;
    if (almoco !== null) {
      if (i < almoco) max = 0;
      else if (i > almoco) min = 1;
    }
    if (jantar !== null) {
      if (i < jantar) max = Math.min(max, 1);
      else if (i > jantar) min = Math.max(min, 2);
    }
    if (principais[i] === "almoco") return { min: 0.5, max: 0.5 };
    if (principais[i] === "jantar") return { min: 1.5, max: 1.5 };
    const peloNome = periodoDoNome(r.nome);
    if (peloNome !== null && peloNome >= min && peloNome <= max) return { min: peloNome, max: peloNome };
    return { min, max };
  });

  // A ordem da prescrição limita os períodos: nada volta no dia.
  let piso = 0;
  for (const p of periodos) {
    p.min = Math.max(p.min, piso);
    if (p.max < p.min) p.max = p.min;
    piso = p.min;
  }
  let teto = 2;
  for (let i = periodos.length - 1; i >= 0; i--) {
    const p = periodos[i];
    p.max = Math.min(p.max, teto);
    if (p.min > p.max) p.min = p.max;
    teto = p.max;
  }

  return { almoco, jantar, duplicadas, periodos, principais };
}

// ---------------------------------------------------------------------------
// Conteúdo

// Linha sem nada do profissional: estrutura/placeholder.
export function itemVazio(item: ItemDaDieta) {
  return (
    !item.referencia &&
    !item.alimentoId &&
    !item.nomeExibido?.trim() &&
    !item.nomeOriginal?.trim() &&
    !item.sugeridoIa?.trim() &&
    !item.informado?.trim() &&
    !item.medida &&
    item.numeroMedidas === null &&
    item.quantidadeAjustada === null &&
    item.substituicoes.length === 0
  );
}

// A unidade de proteção é a refeição inteira: basta uma linha com conteúdo em
// qualquer opção. Nome, horário e observação sozinhos não são alimentos.
export function refeicaoSemAlimentos(refeicao: Refeicao) {
  return refeicao.opcoes.every((o) => o.itens.every(itemVazio));
}

function horarioValido(horario: string | null | undefined) {
  return typeof horario === "string" && HORARIO.test(horario) ? horario : null;
}

// ---------------------------------------------------------------------------
// Correspondência

export type AcaoDaRotina = "manter" | "referencias" | "criar" | "horario";

export type LinhaDaRotina = {
  origemId: string;
  origemNome: string;
  origemHorario: string | null;
  // Refeição da dieta aberta (null = criar uma nova).
  destinoId: string | null;
  destinoNome: string | null;
  horarioAtual: string | null;
  horarioNovo: string | null;
  acao: AcaoDaRotina;
  // A associação depende de escolha do profissional.
  ambigua: boolean;
  motivo: string | null;
  // O profissional escolheu esta associação na prévia.
  escolhida: boolean;
};

export type PropostaDaRotina = {
  linhas: LinhaDaRotina[];
  // Refeições que só existem na dieta aberta: ficam como estão.
  mantidas: { id: string; nome: string }[];
  // Horários da origem ignorados por formato inválido.
  avisos: string[];
};

// Escolhas da prévia: refeição de origem -> refeição de destino ou "nova".
export type AjustesDaRotina = Record<string, string | "nova">;

type Par = { origem: number; destino: number | null; ambigua: boolean; motivo: string | null; escolhida: boolean };

function chaveDoPeriodo(p: Periodo) {
  return p.min === p.max ? p.min : null;
}

export function proporRotina(origem: DocumentoDieta, destino: DocumentoDieta, ajustes: AjustesDaRotina = {}): PropostaDaRotina {
  const O = origem.refeicoes;
  const D = destino.refeicoes;
  const ao = analisar(O);
  const ad = analisar(D);
  const pares = new Map<number, Par>();
  const destinoUsado = new Set<number>();

  // 1. Escolhas do profissional.
  O.forEach((r, i) => {
    const escolha = ajustes[r.id];
    if (escolha === undefined) return;
    if (escolha === "nova") {
      pares.set(i, { origem: i, destino: null, ambigua: false, motivo: null, escolhida: true });
      return;
    }
    const j = D.findIndex((d) => d.id === escolha);
    if (j < 0 || destinoUsado.has(j)) return;
    destinoUsado.add(j);
    pares.set(i, { origem: i, destino: j, ambigua: false, motivo: null, escolhida: true });
  });

  const livreO = (i: number) => !pares.has(i);
  const livreD = (j: number) => !destinoUsado.has(j);
  const parear = (i: number, j: number | null, ambigua: boolean, motivo: string | null) => {
    pares.set(i, { origem: i, destino: j, ambigua, motivo, escolhida: false });
    if (j !== null) destinoUsado.add(j);
  };

  // 2. Principais: almoço com almoço, jantar com jantar.
  for (const tipo of ["almoco", "jantar"] as Principal[]) {
    const io = O.map((_, i) => i).filter((i) => ao.principais[i] === tipo && livreO(i));
    const jd = D.map((_, j) => j).filter((j) => ad.principais[j] === tipo && livreD(j));
    if (io.length === 0) continue;
    const duplicada = io.length > 1 || jd.length > 1;
    io.forEach((i, n) => {
      const j = jd[n] ?? null;
      parear(i, j, duplicada, duplicada ? "Refeição principal repetida." : null);
    });
  }

  // 3. Demais refeições, por período: nome igual primeiro, depois a ordem.
  const periodosOrigem = O.map((_, i) => chaveDoPeriodo(ao.periodos[i]));
  const periodosDestino = D.map((_, j) => chaveDoPeriodo(ad.periodos[j]));

  for (const periodo of [0, 1, 2]) {
    const lo = O.map((_, i) => i).filter((i) => livreO(i) && periodosOrigem[i] === periodo);
    const ld = D.map((_, j) => j).filter((j) => livreD(j) && periodosDestino[j] === periodo && ad.principais[j] === null);
    parearPeriodo(lo, ld);
  }

  // 4. Sobras da origem. Sem candidata possível, a refeição é criada. Se há
  //    refeição do destino de período incerto (sem limites reconhecíveis)
  //    que poderia corresponder, a associação proposta fica para o
  //    profissional confirmar: nunca pela posição global em silêncio.
  const sobreposto = (a: Periodo, b: Periodo) => a.min <= b.max && b.min <= a.max;
  O.forEach((r, i) => {
    if (!livreO(i)) return;
    const anteriores = [...pares.values()].filter((p) => p.origem < i && p.destino !== null).map((p) => p.destino!);
    const depoisDe = anteriores.length ? Math.max(...anteriores) : -1;
    const candidatas = D.map((_, j) => j).filter(
      (j) =>
        j > depoisDe &&
        livreD(j) &&
        ad.principais[j] === null &&
        sobreposto(ad.periodos[j], ao.periodos[i]) &&
        (periodosDestino[j] === null || periodosOrigem[i] === null)
    );
    if (candidatas.length === 0) {
      parear(i, null, false, null);
      return;
    }
    const n = normalizarNome(r.nome);
    const j = candidatas.find((k) => n && normalizarNome(D[k].nome) === n) ?? candidatas[0];
    parear(i, j, true, "Período da refeição não identificado; confira o destino.");
  });

  function parearPeriodo(lo: number[], ld: number[], forcarAmbigua = false) {
    // Nome igual (único dos dois lados), sem cruzar a ordem.
    const nomes = (lista: number[], refs: Refeicao[]) => {
      const contagem = new Map<string, number>();
      for (const k of lista) {
        const n = normalizarNome(refs[k].nome);
        if (n) contagem.set(n, (contagem.get(n) ?? 0) + 1);
      }
      return contagem;
    };
    const no = nomes(lo, O);
    const nd = nomes(ld, D);
    const ancoras: [number, number][] = [];
    let ultimoDestino = -1;
    for (const i of lo) {
      const n = normalizarNome(O[i].nome);
      if (!n || no.get(n) !== 1 || nd.get(n) !== 1) continue;
      const j = ld.find((k) => normalizarNome(D[k].nome) === n)!;
      if (j <= ultimoDestino) continue;
      ancoras.push([i, j]);
      ultimoDestino = j;
    }
    for (const [i, j] of ancoras) parear(i, j, forcarAmbigua, forcarAmbigua ? "Período da refeição não identificado." : null);

    // Entre âncoras: ordem relativa.
    const limites: [number, number][] = [[-1, -1], ...ancoras, [Infinity, Infinity]];
    for (let s = 0; s < limites.length - 1; s++) {
      const [oi, di] = limites[s];
      const [of, df] = limites[s + 1];
      const so = lo.filter((i) => i > oi && i < of && livreO(i));
      const sd = ld.filter((j) => j > di && j < df && livreD(j));
      const mesmasQuantidades = so.length === sd.length;
      so.forEach((i, n) => {
        const j = sd[n] ?? null;
        // Sem par no mesmo período: decidido no passo 4 (criar ou confirmar).
        if (j === null) return;
        // Nomes diferentes: a ordem só basta com as mesmas quantidades e
        // nomes reconhecidos dos dois lados (ex.: "Lanche da manhã" e
        // "Colação"). Com nome livre ("Pré-treino"), o profissional confirma.
        const nomesDiferentes = normalizarNome(O[i].nome) !== normalizarNome(D[j].nome);
        const reconhecidos = periodoDoNome(O[i].nome) !== null && periodoDoNome(D[j].nome) !== null;
        const ambigua = forcarAmbigua || (nomesDiferentes && !(mesmasQuantidades && reconhecidos));
        parear(
          i,
          j,
          ambigua,
          forcarAmbigua ? "Período da refeição não identificado." : ambigua ? "Nomes diferentes; confira a refeição de destino." : null
        );
      });
    }
  }

  // Linhas na ordem da origem.
  const avisos: string[] = [];
  const linhas: LinhaDaRotina[] = O.map((r, i) => {
    const par = pares.get(i) ?? { origem: i, destino: null, ambigua: true, motivo: "Sem correspondência.", escolhida: false };
    const alvo = par.destino === null ? null : D[par.destino];
    const horario = horarioValido(r.horario);
    if (r.horario && !horario) avisos.push(`Horário inválido em “${r.nome || "refeição sem nome"}”: não aplicado.`);
    const acao: AcaoDaRotina =
      alvo === null
        ? "criar"
        : !refeicaoSemAlimentos(alvo)
          ? "manter"
          : refeicaoSemAlimentos(r)
            ? "horario"
            : "referencias";
    return {
      origemId: r.id,
      origemNome: r.nome,
      origemHorario: r.horario,
      destinoId: alvo?.id ?? null,
      destinoNome: alvo?.nome ?? null,
      horarioAtual: alvo?.horario ?? null,
      // Sem horário válido na origem, o do destino fica.
      horarioNovo: horario ?? alvo?.horario ?? null,
      acao,
      ambigua: par.ambigua,
      motivo: par.motivo,
      escolhida: par.escolhida,
    };
  });

  const associados = new Set(linhas.map((l) => l.destinoId).filter(Boolean));
  const mantidas = D.filter((d) => !associados.has(d.id)).map((d) => ({ id: d.id, nome: d.nome }));

  return { linhas, mantidas, avisos };
}

// ---------------------------------------------------------------------------
// Aplicação

export type ResumoDaRotina = {
  horariosAtualizados: number;
  refeicoesPreenchidas: number;
  refeicoesCriadas: number;
};

export function pendenciasDaProposta(proposta: PropostaDaRotina) {
  return proposta.linhas.filter((l) => l.ambigua && !l.escolhida);
}

// Monta o documento resultante. Só refeições mudam: título, objetivo,
// observações gerais, hidratação, peso, gasto e nutrientes ficam os da dieta
// aberta. A origem não é alterada (as cópias ganham identificadores novos).
export function aplicarRotina(
  origem: DocumentoDieta,
  destino: DocumentoDieta,
  proposta: PropostaDaRotina,
  // Fonte recordatório: o texto informado pelo paciente vai com a referência.
  { manterInformado = false }: { manterInformado?: boolean } = {}
): { documento: DocumentoDieta; resumo: ResumoDaRotina; criadas: Record<string, string> } {
  const resultado = structuredClone(destino);
  const resumo: ResumoDaRotina = { horariosAtualizados: 0, refeicoesPreenchidas: 0, refeicoesCriadas: 0 };
  // Refeição de origem -> refeição criada (rastreabilidade).
  const criadas: Record<string, string> = {};
  const origemPorId = new Map(origem.refeicoes.map((r) => [r.id, r]));
  const lista = resultado.refeicoes;
  const posicao = (id: string) => lista.findIndex((r) => r.id === id);

  let ultima = -1;
  proposta.linhas.forEach((linha, n) => {
    const fonte = origemPorId.get(linha.origemId);
    if (!fonte) return;
    const horario = horarioValido(fonte.horario);

    if (linha.destinoId) {
      const k = posicao(linha.destinoId);
      if (k < 0) return;
      const alvo = lista[k];
      if (horario && alvo.horario !== horario) {
        alvo.horario = horario;
        resumo.horariosAtualizados++;
      }
      if (refeicaoSemAlimentos(alvo) && !refeicaoSemAlimentos(fonte)) {
        // Mantém id, nome e observação; troca só as opções vazias.
        const opcoes = fonte.opcoes.map((o) => copiarOpcao(o, true, manterInformado));
        const indice = Math.max(0, fonte.opcoes.findIndex((o) => o.id === fonte.opcaoReferencia));
        alvo.opcoes = opcoes;
        alvo.opcaoReferencia = opcoes[indice].id;
        resumo.refeicoesPreenchidas++;
      }
      ultima = k;
      return;
    }

    // Criar: antes da próxima refeição de origem que já tem destino, sem
    // voltar para antes da anterior (fica no período e na sequência).
    const proxima = proposta.linhas.slice(n + 1).find((l) => l.destinoId && posicao(l.destinoId) >= 0);
    let k = proxima ? posicao(proxima.destinoId!) : lista.length;
    if (k <= ultima) k = ultima + 1;
    const opcoes = fonte.opcoes.map((o) => copiarOpcao(o, true, manterInformado));
    const indice = Math.max(0, fonte.opcoes.findIndex((o) => o.id === fonte.opcaoReferencia));
    const nova: Refeicao = {
      id: globalThis.crypto.randomUUID(),
      nome: fonte.nome,
      horario,
      observacao: null,
      opcaoReferencia: opcoes[indice].id,
      opcoes,
    };
    lista.splice(k, 0, nova);
    criadas[fonte.id] = nova.id;
    resumo.refeicoesCriadas++;
    ultima = k;
  });

  return { documento: resultado, resumo, criadas };
}

export function textoDoResumo(resumo: ResumoDaRotina) {
  const partes: string[] = [];
  const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
  if (resumo.horariosAtualizados) partes.push(plural(resumo.horariosAtualizados, "horário atualizado", "horários atualizados"));
  if (resumo.refeicoesPreenchidas)
    partes.push(plural(resumo.refeicoesPreenchidas, "refeição preenchida com referências", "refeições preenchidas com referências"));
  if (resumo.refeicoesCriadas) partes.push(plural(resumo.refeicoesCriadas, "refeição criada", "refeições criadas"));
  if (partes.length === 0) return "Rotina aplicada: nada a alterar. Os alimentos existentes foram mantidos.";
  const lista = partes.length === 1 ? partes[0] : `${partes.slice(0, -1).join(", ")} e ${partes[partes.length - 1]}`;
  return `Rotina aplicada: ${lista}. Os alimentos existentes foram mantidos.`;
}
