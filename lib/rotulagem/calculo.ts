import { arredondar, percentualVd, porcoesNaEmbalagem } from "./normas/arredondamento.ts";
import {
  CONSTITUINTES,
  CRITERIOS_SEM_ADICAO_DE_ACUCARES,
  FATORES_DE_ENERGIA,
  LIMITES_DA_LUPA,
  NAO_SIGNIFICATIVOS,
  VDR,
  VERSAO_DO_CATALOGO,
  type Constituinte,
  type NutrienteDaLupa,
} from "./normas/catalogo.ts";

// Motor de cálculo da Tabela Nutricional (SPEC 24/11/2026, seção 5). Função
// pura, a mesma para a prévia e para a emissão (o servidor recalcula a partir
// dos dados gravados; nada numérico vem do navegador).
//
// - Composição por 100 g ou 100 ml do ingrediente, com estado: valor
//   conhecido (inclui zero informado), traço (intervalo de 0 até o teto) ou
//   indisponível. Nada é estimado.
// - Os totais são intervalos [mínimo, máximo]: o traço e o que não se sabe ao
//   certo (por exemplo, fibra solúvel dentro da fibra total) abrem o
//   intervalo. Uma célula só é declarada quando os dois extremos dão o mesmo
//   texto arredondado; senão fica pendente. Indisponível deixa pendente.
// - Rendimento: o modelo aprovado (I3) é perda só de água. O rendimento muda
//   a concentração, sem criar nem tirar nutrientes: por 100 = N × 100 / Y;
//   por porção = N × P / Y.
// - Valores com precisão completa até a apresentação; arredondamento só na
//   declaração (Anexo III). Energia e %VD a partir dos valores arredondados
//   (RDC 429, art. 32, § 1º, e art. 12). Lupa com os valores completos por
//   100 g ou ml (RDC 429, art. 19).

export type Base = "g" | "ml";

// Nutrientes de entrada (por 100 da base do ingrediente).
export type NutrienteDeEntrada =
  | "carboidratos"
  | "acucares_totais"
  | "acucares_adicionados"
  | "proteinas"
  | "gorduras_totais"
  | "gorduras_saturadas"
  | "gorduras_trans"
  | "fibras"
  | "fibras_soluveis"
  | "sodio";

export const NUTRIENTES_DE_ENTRADA: { chave: NutrienteDeEntrada; nome: string; unidade: "g" | "mg" }[] = [
  { chave: "carboidratos", nome: "Carboidratos (disponíveis, sem a fibra)", unidade: "g" },
  { chave: "acucares_totais", nome: "Açúcares totais", unidade: "g" },
  { chave: "acucares_adicionados", nome: "Açúcares adicionados", unidade: "g" },
  { chave: "proteinas", nome: "Proteínas", unidade: "g" },
  { chave: "gorduras_totais", nome: "Gorduras totais", unidade: "g" },
  { chave: "gorduras_saturadas", nome: "Gorduras saturadas", unidade: "g" },
  { chave: "gorduras_trans", nome: "Gorduras trans", unidade: "g" },
  { chave: "fibras", nome: "Fibras alimentares", unidade: "g" },
  { chave: "fibras_soluveis", nome: "Fibras solúveis", unidade: "g" },
  { chave: "sodio", nome: "Sódio", unidade: "mg" },
];

export type ValorDeEntrada =
  | { estado: "valor"; valor: number; fonte: string }
  | { estado: "traco"; teto: number; fonte: string }
  // Faixa conhecida (por exemplo, carboidrato da TACO menos fibra em traço).
  | { estado: "intervalo"; min: number; max: number; fonte: string }
  | { estado: "indisponivel"; fonte?: string };

export type IngredienteDoCalculo = {
  id: string;
  nome: string;
  // Quantidade já convertida para a base da composição (g ou ml).
  quantidade: number;
  base: Base;
  // Como a quantidade foi obtida (para a memória): "120 g", "2 colheres de
  // sopa (30 g cada)", "50 ml × 1,03 g/ml"...
  conversao: string;
  composicao: Partial<Record<NutrienteDeEntrada, ValorDeEntrada>>;
};

export type Intervalo = { min: number; max: number };

export type Pendencia = { onde: string; motivo: string };

export type CelulaDeclarada =
  | { estado: "declarado"; numero: number; texto: string; naoSignificativo: boolean }
  | { estado: "pendente"; motivo: string };

export type LinhaDaTabela = {
  chave: Constituinte;
  por100: CelulaDeclarada;
  porPorcao: CelulaDeclarada;
  vd: { estado: "vazio" } | { estado: "declarado"; texto: string; numero: number } | { estado: "pendente" };
  // Precisão completa, antes da apresentação.
  bruto100: Intervalo | null;
  brutoPorcao: Intervalo | null;
};

export type ResultadoDaLupa = { nutriente: NutrienteDaLupa; estado: "alto" | "abaixo" | "pendente" | "nao_se_aplica"; valor100: Intervalo | null; limite: number; motivo?: string };

export type EntradaDoCalculo = {
  base: Base;
  rendimento: number; // peso (g) ou volume (ml) final medido
  porcao: number; // na mesma base
  conteudoDaEmbalagem: number | null; // para o número de porções
  ingredientes: IngredienteDoCalculo[];
  // Critérios de "sem adição de açúcares" confirmados (IN 75, Anexo XX).
  semAdicaoDeAcucares: Partial<Record<(typeof CRITERIOS_SEM_ADICAO_DE_ACUCARES)[number]["chave"], boolean>>;
  // Lupa: vedada, opcional ou nutrientes com vedação condicional.
  lupa: { vedada: boolean; opcional: boolean; somenteNutrientes?: NutrienteDaLupa[] | null };
};

export type Contribuicao = { ingrediente: string; quantidade: number; base: Base; conversao: string; valor: Intervalo | null };

export type ResultadoDoCalculo = {
  versaoDoCatalogo: string;
  tabela: LinhaDaTabela[];
  porcoesPorEmbalagem: { texto: string; numero: number } | null;
  embalagemIndividual: boolean;
  lupa: ResultadoDaLupa[];
  pendencias: Pendencia[];
  memoria: {
    modelo: string;
    rendimento: number;
    massaInicial: number | null;
    porcao: number;
    base: Base;
    totais: Record<NutrienteDeEntrada, Intervalo | null>;
    contribuicoes: Record<NutrienteDeEntrada, Contribuicao[]>;
    energia: { por100: Intervalo | null; porPorcao: Intervalo | null; formula: string };
  };
};

const soma = (a: Intervalo, b: Intervalo): Intervalo => ({ min: a.min + b.min, max: a.max + b.max });
const escala = (a: Intervalo, k: number): Intervalo => ({ min: a.min * k, max: a.max * k });

function contribuicao(i: IngredienteDoCalculo, n: NutrienteDeEntrada): Intervalo | null {
  const v = i.composicao[n];
  if (!v || v.estado === "indisponivel") return null;
  const k = i.quantidade / 100;
  if (v.estado === "valor") return { min: v.valor * k, max: v.valor * k };
  if (v.estado === "intervalo") return { min: v.min * k, max: v.max * k };
  return { min: 0, max: v.teto * k };
}

// Fibra solúvel desconhecida: está entre 0 e a fibra total do ingrediente
// (a energia não pode ignorar a fibra; IN 75, Anexo XXII).
function contribuicaoDaFibraSoluvel(i: IngredienteDoCalculo): Intervalo | null {
  const direta = contribuicao(i, "fibras_soluveis");
  if (direta) return direta;
  const total = contribuicao(i, "fibras");
  return total ? { min: 0, max: total.max } : null;
}

function celula(bruto: Intervalo | null, unidade: "kcal" | "g" | "mg", motivoSemDado: string): CelulaDeclarada {
  if (!bruto) return { estado: "pendente", motivo: motivoSemDado };
  const a = arredondar(bruto.min, unidade);
  const b = arredondar(bruto.max, unidade);
  if (a.texto !== b.texto) return { estado: "pendente", motivo: `Traço ou dado parcial: o valor fica entre ${a.texto} e ${b.texto} ${unidade}.` };
  return { estado: "declarado", numero: a.numero, texto: a.texto, naoSignificativo: false };
}

const zero = (): CelulaDeclarada => ({ estado: "declarado", numero: 0, texto: "0", naoSignificativo: true });

// Não significativo (IN 75, Anexo IV): limite por 100 E por porção. Com
// intervalo: certo quando o máximo cabe; numérico quando o mínimo passa;
// no meio, pendente (a menos que a célula arredondada já seja igual).
function aplicarNaoSignificativo(
  c100: CelulaDeclarada,
  cPorcao: CelulaDeclarada,
  b100: Intervalo | null,
  bPorcao: Intervalo | null,
  limite: number | undefined,
  condicoesExtras: boolean
): [CelulaDeclarada, CelulaDeclarada] {
  if (limite === undefined || !b100 || !bPorcao) return [c100, cPorcao];
  const cabeCerto = b100.max <= limite && bPorcao.max <= limite;
  const passaCerto = b100.min > limite || bPorcao.min > limite;
  if (cabeCerto && condicoesExtras) return [zero(), zero()];
  if (passaCerto || !condicoesExtras) return [c100, cPorcao];
  return [
    { estado: "pendente", motivo: "Não dá para saber se a quantidade é não significativa (traço ou dado parcial)." },
    { estado: "pendente", motivo: "Não dá para saber se a quantidade é não significativa (traço ou dado parcial)." },
  ];
}

const numeroOuNulo = (c: CelulaDeclarada) => (c.estado === "declarado" ? c.numero : null);

export function calcular(e: EntradaDoCalculo): ResultadoDoCalculo {
  const pendencias: Pendencia[] = [];
  if (!(e.rendimento > 0)) pendencias.push({ onde: "Rendimento", motivo: "Informe o rendimento final medido (maior que zero)." });
  if (!(e.porcao > 0)) pendencias.push({ onde: "Porção", motivo: "Informe a porção (maior que zero)." });
  if (!e.ingredientes.length) pendencias.push({ onde: "Ingredientes", motivo: "Inclua os ingredientes." });

  const totais = {} as Record<NutrienteDeEntrada, Intervalo | null>;
  const contribuicoes = {} as Record<NutrienteDeEntrada, Contribuicao[]>;
  for (const { chave } of NUTRIENTES_DE_ENTRADA) {
    let total: Intervalo | null = { min: 0, max: 0 };
    contribuicoes[chave] = [];
    for (const i of e.ingredientes) {
      const c = chave === "fibras_soluveis" ? contribuicaoDaFibraSoluvel(i) : contribuicao(i, chave);
      contribuicoes[chave].push({ ingrediente: i.nome, quantidade: i.quantidade, base: i.base, conversao: i.conversao, valor: c });
      if (!c) {
        // Sem soma parcial disfarçada de total.
        if (chave !== "fibras_soluveis") pendencias.push({ onde: `${i.nome} · ${NUTRIENTES_DE_ENTRADA.find((n) => n.chave === chave)!.nome}`, motivo: "Dado indisponível na composição." });
        total = null;
      } else if (total) total = soma(total, c);
    }
    totais[chave] = e.ingredientes.length ? total : null;
  }

  const ok = e.rendimento > 0 && e.porcao > 0;
  const por100 = (n: NutrienteDeEntrada) => (ok && totais[n] ? escala(totais[n]!, 100 / e.rendimento) : null);
  const porPorcao = (n: NutrienteDeEntrada) => (ok && totais[n] ? escala(totais[n]!, e.porcao / e.rendimento) : null);

  // Açúcares adicionados: zero só com os quatro critérios do Anexo XX.
  const semAdicao = CRITERIOS_SEM_ADICAO_DE_ACUCARES.every((c) => e.semAdicaoDeAcucares[c.chave] === true);
  if (semAdicao && totais.acucares_adicionados && totais.acucares_adicionados.min > 0) {
    pendencias.push({ onde: "Açúcares adicionados", motivo: "Os critérios de sem adição foram confirmados, mas há ingrediente com açúcar adicionado." });
  }

  const linhas: Partial<Record<Constituinte, LinhaDaTabela>> = {};
  const montar = (chave: Exclude<Constituinte, "energia">, entrada: NutrienteDeEntrada, condicoes: () => boolean) => {
    const unidade = CONSTITUINTES.find((c) => c.chave === chave)!.unidade as "g" | "mg";
    const b100 = por100(entrada);
    const bPorcao = porPorcao(entrada);
    const semDado = "Faltam dados de composição (ver pendências).";
    let c100 = celula(b100, unidade, semDado);
    let cPorcao = celula(bPorcao, unidade, semDado);
    if (chave === "acucares_adicionados") {
      if (semAdicao) [c100, cPorcao] = [zero(), zero()];
    } else {
      [c100, cPorcao] = aplicarNaoSignificativo(c100, cPorcao, b100, bPorcao, NAO_SIGNIFICATIVOS[chave], condicoes());
    }
    linhas[chave] = { chave, por100: c100, porPorcao: cPorcao, vd: { estado: "vazio" }, bruto100: b100, brutoPorcao: bPorcao };
  };

  // Ordem importa: as condições de "zero" dependem das linhas de baixo.
  montar("acucares_adicionados", "acucares_adicionados", () => true);
  const adicionadosZero = () => linhas.acucares_adicionados?.por100.estado === "declarado" && linhas.acucares_adicionados.por100.numero === 0 && semAdicao;
  montar("acucares_totais", "acucares_totais", adicionadosZero);
  const totaisZero = () => linhas.acucares_totais?.por100.estado === "declarado" && linhas.acucares_totais.por100.naoSignificativo;
  montar("carboidratos", "carboidratos", totaisZero);
  montar("proteinas", "proteinas", () => true);
  montar("gorduras_saturadas", "gorduras_saturadas", () => true);
  montar("gorduras_trans", "gorduras_trans", () => true);
  const gordurasZero = () =>
    linhas.gorduras_saturadas?.por100.estado === "declarado" &&
    linhas.gorduras_saturadas.por100.naoSignificativo &&
    linhas.gorduras_trans?.por100.estado === "declarado" &&
    linhas.gorduras_trans.por100.naoSignificativo;
  montar("gorduras_totais", "gorduras_totais", gordurasZero);
  montar("fibras", "fibras", () => true);
  montar("sodio", "sodio", () => true);

  // Energia (Anexo XXII) com os valores arredondados declarados (art. 32, §
  // 1º). Fibra solúvel não é declarada: entra pelo seu intervalo arredondado.
  const energia = (qual: "por100" | "porPorcao"): Intervalo | null => {
    const decl = (c: Constituinte) => numeroOuNulo(linhas[c]![qual]);
    const carb = decl("carboidratos");
    const prot = decl("proteinas");
    const gord = decl("gorduras_totais");
    const sol = qual === "por100" ? por100("fibras_soluveis") : porPorcao("fibras_soluveis");
    if (carb === null || prot === null || gord === null || !sol) return null;
    const base = FATORES_DE_ENERGIA.carboidratos_exceto_poliois * carb + FATORES_DE_ENERGIA.proteinas * prot + FATORES_DE_ENERGIA.gorduras * gord;
    const f = FATORES_DE_ENERGIA.fibras_soluveis_exceto_polidextrose;
    return { min: base + f * arredondar(sol.min, "g").numero, max: base + f * arredondar(sol.max, "g").numero };
  };
  const e100 = energia("por100");
  const ePorcao = energia("porPorcao");
  const semEnergia = "Depende de carboidratos, proteínas, gorduras e fibras solúveis declaráveis.";
  let [en100, enPorcao] = [celula(e100, "kcal", semEnergia), celula(ePorcao, "kcal", semEnergia)];
  [en100, enPorcao] = aplicarNaoSignificativo(en100, enPorcao, e100, ePorcao, NAO_SIGNIFICATIVOS.energia, true);
  linhas.energia = { chave: "energia", por100: en100, porPorcao: enPorcao, vd: { estado: "vazio" }, bruto100: e100, brutoPorcao: ePorcao };

  // %VD sobre o valor arredondado da porção (art. 12).
  for (const linha of Object.values(linhas)) {
    const vdr = VDR[linha!.chave];
    if (vdr === undefined) continue;
    const p = linha!.porPorcao;
    linha!.vd = p.estado === "declarado" ? (p.naoSignificativo ? { estado: "declarado", texto: "0", numero: 0 } : { estado: "declarado", ...percentualVd(p.numero, vdr) }) : { estado: "pendente" };
  }

  const tabela = CONSTITUINTES.map((c) => linhas[c.chave]!);
  for (const l of tabela) {
    for (const [onde, c] of [["por 100", l.por100], ["por porção", l.porPorcao]] as const) {
      if (c.estado === "pendente") pendencias.push({ onde: `${CONSTITUINTES.find((x) => x.chave === l.chave)!.nome} (${onde})`, motivo: c.motivo });
    }
  }

  // Lupa (Anexo XV), por 100 g ou ml, valores completos.
  const lupa: ResultadoDaLupa[] = (Object.keys(LIMITES_DA_LUPA) as NutrienteDaLupa[]).map((nutriente) => {
    const limite = e.base === "ml" ? LIMITES_DA_LUPA[nutriente].liquido : LIMITES_DA_LUPA[nutriente].solido;
    const v = por100(nutriente);
    if (e.lupa.vedada) return { nutriente, estado: "nao_se_aplica", valor100: v, limite, motivo: "Declaração vedada para este alimento (IN 75, Anexo XVI)." };
    if (e.lupa.somenteNutrientes && !e.lupa.somenteNutrientes.includes(nutriente)) {
      return { nutriente, estado: "nao_se_aplica", valor100: v, limite, motivo: "Só se aplica aos nutrientes alterados pelos ingredientes adicionados (RDC 429, art. 18, § 2º)." };
    }
    if (nutriente === "acucares_adicionados" && semAdicao && (!v || v.max === 0)) return { nutriente, estado: "abaixo", valor100: { min: 0, max: 0 }, limite };
    if (!v) return { nutriente, estado: "pendente", valor100: null, limite, motivo: "Faltam dados para avaliar." };
    if (v.min >= limite) return { nutriente, estado: "alto", valor100: v, limite };
    if (v.max < limite) return { nutriente, estado: "abaixo", valor100: v, limite };
    return { nutriente, estado: "pendente", valor100: v, limite, motivo: "Traço ou dado parcial deixa o valor dos dois lados do limite." };
  });
  for (const l of lupa) if (l.estado === "pendente") pendencias.push({ onde: `Lupa · ${LIMITES_DA_LUPA[l.nutriente].rotulo}`, motivo: l.motivo ?? "Verificação pendente." });

  const individual = e.conteudoDaEmbalagem !== null && e.porcao > 0 && e.conteudoDaEmbalagem <= 2 * e.porcao;
  const porcoesPorEmbalagem = e.conteudoDaEmbalagem && e.porcao > 0 ? porcoesNaEmbalagem(e.conteudoDaEmbalagem, e.porcao) : null;
  const massaInicial = e.ingredientes.every((i) => i.base === e.base) ? e.ingredientes.reduce((s, i) => s + i.quantidade, 0) : null;

  return {
    versaoDoCatalogo: VERSAO_DO_CATALOGO,
    tabela,
    porcoesPorEmbalagem,
    embalagemIndividual: individual,
    lupa,
    pendencias,
    memoria: {
      modelo: "Rendimento por perda só de água: o rendimento muda a concentração, sem criar nem retirar nutrientes. Sem fatores de retenção.",
      rendimento: e.rendimento,
      massaInicial,
      porcao: e.porcao,
      base: e.base,
      totais,
      contribuicoes,
      energia: {
        por100: e100,
        porPorcao: ePorcao,
        formula: "4 × carboidratos + 4 × proteínas + 9 × gorduras totais + 2 × fibras solúveis, com os valores arredondados declarados (IN 75, Anexo XXII; RDC 429, art. 32, § 1º).",
      },
    },
  };
}
