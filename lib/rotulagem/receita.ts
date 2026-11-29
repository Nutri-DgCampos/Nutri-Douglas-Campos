import type { Base, NutrienteDeEntrada } from "./calculo.ts";
import { ALERGENICOS, CRITERIOS_SEM_ADICAO_DE_ACUCARES, FORA_DO_ESCOPO, LUPA_OPCIONAL, LUPA_VEDADA, type NutrienteDaLupa } from "./normas/catalogo.ts";
import { PORCOES_DO_ANEXO_V } from "./normas/porcoes.ts";

// Formulação de um produto ou receita do Módulo Tabela Nutricional (SPEC
// 24/11/2026, seções 3, 4, 7 e 8). Tipos, valores iniciais e validação. O
// servidor valida tudo de novo (limites, números finitos, consistência).

export const LIMITES_DA_RECEITA = { nome: 200, texto: 5000, curto: 300, ingredientes: 80, fonte: 300 };

export type EstadoDoComplemento = "valor" | "traco" | "indisponivel";
// Complemento de composição só desta formulação (a base TACO não muda).
export type Complemento = { estado: EstadoDoComplemento; valor: number | null; teto: number | null; fonte: string; justificativa: string };

export type ItemDaReceita = {
  id: string;
  tipo: "alimento" | "agua";
  alimentoId: string | null;
  // Nome do alimento na base no momento da escolha (para a tela).
  alimentoNome: string;
  quantidade: number | null;
  unidade: "g" | "ml" | "medida";
  medidaId: string | null;
  // Densidade para converter g ↔ ml, com a fonte (só quando necessária).
  densidade: { gPorMl: number; fonte: string } | null;
  // Água: confirmação de que entra sem nutrientes.
  aguaSemNutrientes: boolean;
  // Água evaporada no preparo: não vai para a lista (RDC 727, art. 11, § 4º).
  evaporada: boolean;
  // Lista de ingredientes (RDC 727, arts. 11 e 12).
  nomeNaLista: string;
  subingredientes: string;
  aditivo: { funcao: string; identificacao: string } | null;
  // Alimento fora da TACO: o carboidrato informado inclui a fibra?
  carboidratoIncluiFibra: boolean | null;
  complementos: Partial<Record<NutrienteDeEntrada, Complemento>>;
};

export type OrigemDaPorcao = "anexo_v" | "anexo_v_unidade" | "embalagem_individual" | "similar";

export type EstadoDoAlergenico = "contem" | "contem_derivados" | "contem_e_derivados" | "pode_conter" | "nao_contem";

export type DadosDaReceita = {
  descricao: string;
  base: Base;
  rendimento: number | null;
  porcao: { origem: OrigemDaPorcao; itemAnexoV: string | null; valor: number | null; medidaCaseira: string; justificativa: string };
  embalagem: { conteudo: number | null; areaPainelPrincipalCm2: number | null };
  enquadramento: {
    categoria: string;
    foraDoEscopo: string[];
    prontoParaConsumo: boolean;
    lupaVedadaItem: number | null;
    lupaSomenteNutrientes: NutrienteDaLupa[] | null;
    lupaOpcional: string | null;
  };
  ingredientes: ItemDaReceita[];
  semAdicaoDeAcucares: Partial<Record<(typeof CRITERIOS_SEM_ADICAO_DE_ACUCARES)[number]["chave"], boolean>>;
  declaracoes: {
    // especies: nomes comuns das espécies de crustáceos (RDC 727, art. 13, parágrafo único).
    alergenicos: Record<string, { estado: EstadoDoAlergenico | null; fonte: string; especies?: string }>;
    programaDeControleDeAlergenicos: boolean;
    gluten: { estado: "contem" | "nao_contem" | null; fonte: string };
    lactose: { estado: "contem" | "nao_contem" | null; fonte: string };
    listaConfirmada: boolean;
    conferidoPeloNutricionista: boolean;
  };
  layout: {
    formato: "etiqueta" | "a4";
    larguraMm: number;
    copias: number;
    margemMm: number;
    espacamentoMm: number;
    marcasDeCorte: boolean;
    incluirLupa: boolean;
  };
};

export function receitaVazia(): DadosDaReceita {
  return {
    descricao: "",
    base: "g",
    rendimento: null,
    porcao: { origem: "anexo_v", itemAnexoV: null, valor: null, medidaCaseira: "", justificativa: "" },
    embalagem: { conteudo: null, areaPainelPrincipalCm2: null },
    enquadramento: { categoria: "", foraDoEscopo: [], prontoParaConsumo: true, lupaVedadaItem: null, lupaSomenteNutrientes: null, lupaOpcional: null },
    ingredientes: [],
    semAdicaoDeAcucares: {},
    declaracoes: {
      alergenicos: Object.fromEntries(ALERGENICOS.map((a) => [a.chave, { estado: null, fonte: "" }])),
      programaDeControleDeAlergenicos: false,
      gluten: { estado: null, fonte: "" },
      lactose: { estado: null, fonte: "" },
      listaConfirmada: false,
      conferidoPeloNutricionista: false,
    },
    layout: { formato: "etiqueta", larguraMm: 70, copias: 1, margemMm: 10, espacamentoMm: 4, marcasDeCorte: false, incluirLupa: true },
  };
}

// ---------------------------------------------------------------------------
// Validação (servidor)

class Invalido extends Error {}
const falhar = (m: string): never => {
  throw new Invalido(m);
};
const obj = (v: unknown, onde: string) => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : falhar(`${onde}: formato inválido.`));
const txt = (v: unknown, limite: number, onde: string) => {
  if (v === undefined || v === null) return "";
  if (typeof v !== "string") falhar(`${onde}: texto inválido.`);
  const t = (v as string).trim();
  if (t.length > limite) falhar(`${onde}: mais de ${limite} caracteres.`);
  return t;
};
const num = (v: unknown, onde: string, { min = 0, max = 1e7, positivo = false } = {}) => {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "number" || !Number.isFinite(v)) falhar(`${onde}: número inválido.`);
  const n = v as number;
  if (n < min || n > max || (positivo && n <= 0)) falhar(`${onde}: valor fora do intervalo permitido.`);
  return n;
};
const bool = (v: unknown) => v === true;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const umDe = <T extends string>(v: unknown, opcoes: readonly T[], onde: string, nulo = false): T | null =>
  v === null && nulo ? null : opcoes.includes(v as T) ? (v as T) : (falhar(`${onde}: opção inválida.`) as never);

const NUTRIENTES: NutrienteDeEntrada[] = ["carboidratos", "acucares_totais", "acucares_adicionados", "proteinas", "gorduras_totais", "gorduras_saturadas", "gorduras_trans", "fibras", "fibras_soluveis", "sodio"];

export function validarDados(valor: unknown): { dados: DadosDaReceita } | { erro: string } {
  try {
    const d = obj(valor, "Receita");
    const v = receitaVazia();
    v.descricao = txt(d.descricao, LIMITES_DA_RECEITA.texto, "Descrição e preparo");
    v.base = umDe(d.base, ["g", "ml"] as const, "Base")!;
    v.rendimento = num(d.rendimento, "Rendimento final", { positivo: true });

    const p = obj(d.porcao ?? {}, "Porção");
    v.porcao = {
      origem: umDe(p.origem ?? "anexo_v", ["anexo_v", "anexo_v_unidade", "embalagem_individual", "similar"] as const, "Origem da porção")!,
      itemAnexoV: p.itemAnexoV === null || p.itemAnexoV === undefined ? null : PORCOES_DO_ANEXO_V.some((i) => i.id === p.itemAnexoV) ? (p.itemAnexoV as string) : falhar("Porção: item do Anexo V inválido."),
      valor: num(p.valor, "Porção", { positivo: true }),
      medidaCaseira: txt(p.medidaCaseira, 120, "Medida caseira"),
      justificativa: txt(p.justificativa, LIMITES_DA_RECEITA.curto, "Justificativa da porção"),
    };

    const em = obj(d.embalagem ?? {}, "Embalagem");
    v.embalagem = { conteudo: num(em.conteudo, "Conteúdo da embalagem", { positivo: true }), areaPainelPrincipalCm2: num(em.areaPainelPrincipalCm2, "Área do painel principal", { positivo: true, max: 1e5 }) };

    const en = obj(d.enquadramento ?? {}, "Enquadramento");
    const chavesFora = FORA_DO_ESCOPO.map((f) => f.chave) as string[];
    const fora = Array.isArray(en.foraDoEscopo) ? en.foraDoEscopo : [];
    v.enquadramento = {
      categoria: txt(en.categoria, LIMITES_DA_RECEITA.curto, "Categoria"),
      foraDoEscopo: [...new Set(fora.map((f) => (chavesFora.includes(f as string) ? (f as string) : falhar("Enquadramento: opção inválida."))))],
      prontoParaConsumo: en.prontoParaConsumo !== false,
      lupaVedadaItem: en.lupaVedadaItem === null || en.lupaVedadaItem === undefined ? null : LUPA_VEDADA.some((l) => l.item === en.lupaVedadaItem) ? (en.lupaVedadaItem as number) : falhar("Lupa: item inválido."),
      lupaSomenteNutrientes: Array.isArray(en.lupaSomenteNutrientes)
        ? [...new Set(en.lupaSomenteNutrientes.map((n) => umDe(n, ["acucares_adicionados", "gorduras_saturadas", "sodio"] as const, "Lupa")!))]
        : null,
      lupaOpcional: en.lupaOpcional === null || en.lupaOpcional === undefined ? null : umDe(en.lupaOpcional, LUPA_OPCIONAL.map((l) => l.chave), "Lupa opcional"),
    };

    const itens = Array.isArray(d.ingredientes) ? d.ingredientes : [];
    if (itens.length > LIMITES_DA_RECEITA.ingredientes) falhar(`Mais de ${LIMITES_DA_RECEITA.ingredientes} ingredientes.`);
    const ids = new Set<string>();
    v.ingredientes = itens.map((bruto, n) => {
      const onde = `Ingrediente ${n + 1}`;
      const i = obj(bruto, onde);
      const id = typeof i.id === "string" && UUID.test(i.id) ? i.id : falhar(`${onde}: identificador inválido.`);
      if (ids.has(id)) falhar(`${onde}: repetido.`);
      ids.add(id);
      const tipo = umDe(i.tipo ?? "alimento", ["alimento", "agua"] as const, onde)!;
      const complementos: ItemDaReceita["complementos"] = {};
      const c = i.complementos ? obj(i.complementos, `${onde}, complementos`) : {};
      for (const [chave, bruto2] of Object.entries(c)) {
        if (!NUTRIENTES.includes(chave as NutrienteDeEntrada)) falhar(`${onde}: nutriente inválido.`);
        const cc = obj(bruto2, `${onde}, ${chave}`);
        const estado = umDe(cc.estado, ["valor", "traco", "indisponivel"] as const, `${onde}, ${chave}`)!;
        const comp: Complemento = {
          estado,
          valor: estado === "valor" ? num(cc.valor, `${onde}, ${chave}`) : null,
          teto: estado === "traco" ? num(cc.teto, `${onde}, ${chave} (teto do traço)`, { positivo: true }) : null,
          fonte: txt(cc.fonte, LIMITES_DA_RECEITA.fonte, `${onde}, fonte de ${chave}`),
          justificativa: txt(cc.justificativa, LIMITES_DA_RECEITA.curto, `${onde}, justificativa de ${chave}`),
        };
        complementos[chave as NutrienteDeEntrada] = comp;
      }
      const dens = i.densidade ? obj(i.densidade, `${onde}, densidade`) : null;
      const aditivo = i.aditivo ? obj(i.aditivo, `${onde}, aditivo`) : null;
      return {
        id,
        tipo,
        alimentoId: tipo === "agua" ? null : typeof i.alimentoId === "string" && UUID.test(i.alimentoId) ? i.alimentoId : falhar(`${onde}: escolha o alimento na base.`),
        alimentoNome: txt(i.alimentoNome, LIMITES_DA_RECEITA.curto, onde),
        quantidade: num(i.quantidade, `${onde}: quantidade`, { positivo: true }),
        unidade: umDe(i.unidade ?? "g", ["g", "ml", "medida"] as const, `${onde}: unidade`)!,
        medidaId: typeof i.medidaId === "string" && UUID.test(i.medidaId) ? i.medidaId : null,
        densidade: dens ? { gPorMl: num(dens.gPorMl, `${onde}: densidade`, { positivo: true, max: 10 })!, fonte: txt(dens.fonte, LIMITES_DA_RECEITA.fonte, `${onde}: fonte da densidade`) } : null,
        aguaSemNutrientes: bool(i.aguaSemNutrientes),
        evaporada: bool(i.evaporada),
        nomeNaLista: txt(i.nomeNaLista, LIMITES_DA_RECEITA.curto, `${onde}: nome na lista`),
        subingredientes: txt(i.subingredientes, 1000, `${onde}: subingredientes`),
        aditivo: aditivo ? { funcao: txt(aditivo.funcao, 120, `${onde}: função do aditivo`), identificacao: txt(aditivo.identificacao, 200, `${onde}: aditivo`) } : null,
        carboidratoIncluiFibra: i.carboidratoIncluiFibra === true ? true : i.carboidratoIncluiFibra === false ? false : null,
        complementos,
      };
    });

    const s = obj(d.semAdicaoDeAcucares ?? {}, "Sem adição de açúcares");
    v.semAdicaoDeAcucares = Object.fromEntries(CRITERIOS_SEM_ADICAO_DE_ACUCARES.map((c) => [c.chave, bool(s[c.chave])]));

    const dc = obj(d.declaracoes ?? {}, "Declarações");
    const al = obj(dc.alergenicos ?? {}, "Alergênicos");
    v.declaracoes = {
      alergenicos: Object.fromEntries(
        ALERGENICOS.map((a) => {
          const x = al[a.chave] ? obj(al[a.chave], a.nome) : {};
          return [
            a.chave,
            {
              estado: umDe(x.estado ?? null, ["contem", "contem_derivados", "contem_e_derivados", "pode_conter", "nao_contem"] as const, a.nome, true),
              fonte: txt(x.fonte, LIMITES_DA_RECEITA.fonte, a.nome),
              especies: a.chave === "crustaceos" ? txt(x.especies, 200, "Espécies de crustáceos") : "",
            },
          ];
        })
      ),
      programaDeControleDeAlergenicos: bool(dc.programaDeControleDeAlergenicos),
      gluten: (() => {
        const g = obj(dc.gluten ?? {}, "Glúten");
        return { estado: umDe(g.estado ?? null, ["contem", "nao_contem"] as const, "Glúten", true), fonte: txt(g.fonte, LIMITES_DA_RECEITA.fonte, "Glúten") };
      })(),
      lactose: (() => {
        const g = obj(dc.lactose ?? {}, "Lactose");
        return { estado: umDe(g.estado ?? null, ["contem", "nao_contem"] as const, "Lactose", true), fonte: txt(g.fonte, LIMITES_DA_RECEITA.fonte, "Lactose") };
      })(),
      listaConfirmada: bool(dc.listaConfirmada),
      conferidoPeloNutricionista: bool(dc.conferidoPeloNutricionista),
    };

    const l = obj(d.layout ?? {}, "Layout");
    v.layout = {
      formato: umDe(l.formato ?? "etiqueta", ["etiqueta", "a4"] as const, "Formato")!,
      larguraMm: num(l.larguraMm ?? 70, "Largura", { min: 40, max: 190 })!,
      copias: Math.round(num(l.copias ?? 1, "Cópias", { min: 1, max: 200 })!),
      margemMm: num(l.margemMm ?? 10, "Margem", { min: 5, max: 30 })!,
      espacamentoMm: num(l.espacamentoMm ?? 4, "Espaçamento", { min: 0, max: 30 })!,
      marcasDeCorte: bool(l.marcasDeCorte),
      incluirLupa: l.incluirLupa !== false,
    };
    return { dados: v };
  } catch (e) {
    if (e instanceof Invalido) return { erro: e.message };
    throw e;
  }
}

// ---------------------------------------------------------------------------
// Declarações (RDC 727 e Lei 10.674)

export type ItemDaLista = { texto: string; quantidade: number | null; aditivo: boolean };

// Lista em ordem decrescente de proporção na formulação, aditivos depois dos
// demais (arts. 11 e 12). Água evaporada fica de fora (art. 11, § 4º).
export function listaDeIngredientes(d: DadosDaReceita, quantidadeEmMassa: (item: ItemDaReceita) => number | null): { texto: string; itens: ItemDaLista[]; pendencias: string[] } {
  const pendencias: string[] = [];
  const itens = d.ingredientes
    .filter((i) => !(i.tipo === "agua" && i.evaporada))
    .map((i) => {
      const nome = i.nomeNaLista || "";
      if (!nome) pendencias.push(`Informe o nome de "${i.alimentoNome || "Água"}" na lista de ingredientes.`);
      if (i.aditivo && (!i.aditivo.funcao || !i.aditivo.identificacao)) pendencias.push(`Aditivo "${nome}": informe a função e o nome ou INS (RDC 727, art. 12).`);
      const texto = i.aditivo ? `${i.aditivo.funcao} ${i.aditivo.identificacao}`.trim() : i.subingredientes ? `${nome} (${i.subingredientes})` : nome;
      const q = quantidadeEmMassa(i);
      if (q === null) pendencias.push(`"${nome || i.alimentoNome}": quantidade sem conversão para ordenar a lista.`);
      return { texto, quantidade: q, aditivo: Boolean(i.aditivo) };
    });
  const ordenados = [...itens.filter((i) => !i.aditivo).sort((a, b) => (b.quantidade ?? -1) - (a.quantidade ?? -1)), ...itens.filter((i) => i.aditivo)];
  return { texto: ordenados.length ? `INGREDIENTES: ${ordenados.map((i) => i.texto).join(", ")}.` : "", itens: ordenados, pendencias };
}

// Advertências de alergênicos (RDC 727, arts. 13 a 15), agrupadas numa frase
// que começa com "ALÉRGICOS:". Nada é deduzido: cada um dos 18 itens precisa
// de estado e fonte; "pode conter" exige o Programa de Controle de
// Alergênicos (art. 14, § 1º).
export function advertenciaDeAlergenicos(d: DadosDaReceita): { texto: string | null; pendencias: string[] } {
  const pendencias: string[] = [];
  const grupos: Record<EstadoDoAlergenico, string[]> = { contem: [], contem_derivados: [], contem_e_derivados: [], pode_conter: [], nao_contem: [] };
  for (const a of ALERGENICOS) {
    const x = d.declaracoes.alergenicos[a.chave];
    if (!x?.estado) pendencias.push(`Alergênico "${a.nome}": confirme se contém, deriva, pode conter ou não contém.`);
    else {
      if (!x.fonte) pendencias.push(`Alergênico "${a.nome}": informe a origem da informação (ingrediente, fabricante, processo).`);
      if (a.chave === "crustaceos" && x.estado !== "nao_contem" && !x.especies) {
        pendencias.push("Crustáceos: informe os nomes comuns das espécies (RDC 727, art. 13, parágrafo único).");
      }
      grupos[x.estado].push(a.chave === "crustaceos" && x.estado !== "nao_contem" && x.especies ? `CRUSTÁCEOS (${x.especies.toUpperCase()})` : a.nomeComum);
    }
  }
  if (grupos.pode_conter.length && !d.declaracoes.programaDeControleDeAlergenicos) {
    pendencias.push('"Pode conter" exige um Programa de Controle de Alergênicos (RDC 727, art. 14, § 1º).');
  }
  const juntar = (l: string[]) => (l.length > 1 ? `${l.slice(0, -1).join(", ")} E ${l.at(-1)}` : l[0]);
  const partes: string[] = [];
  if (grupos.contem.length) partes.push(`CONTÉM ${juntar(grupos.contem)}`);
  if (grupos.contem_e_derivados.length) partes.push(`CONTÉM ${juntar(grupos.contem_e_derivados)} E DERIVADOS`);
  if (grupos.contem_derivados.length) partes.push(`CONTÉM DERIVADOS DE ${juntar(grupos.contem_derivados)}`);
  if (grupos.pode_conter.length) partes.push(`PODE CONTER ${juntar(grupos.pode_conter)}`);
  return { texto: partes.length ? `ALÉRGICOS: ${partes.join(". ")}.` : null, pendencias };
}

export function advertenciasGerais(d: DadosDaReceita): { textos: string[]; pendencias: string[] } {
  const textos: string[] = [];
  const pendencias: string[] = [];
  const g = d.declaracoes.gluten;
  if (!g.estado) pendencias.push('Glúten: confirme "contém" ou "não contém" (Lei 10.674/2003). A falta de glúten na base de alimentos não comprova ausência.');
  else {
    if (!g.fonte) pendencias.push("Glúten: informe a origem da informação.");
    textos.push(g.estado === "contem" ? "CONTÉM GLÚTEN" : "NÃO CONTÉM GLÚTEN");
  }
  const l = d.declaracoes.lactose;
  if (!l.estado) pendencias.push("Lactose: confirme se o produto tem mais de 100 mg de lactose por 100 g ou ml (RDC 727, art. 18).");
  else {
    if (!l.fonte) pendencias.push("Lactose: informe a origem da informação.");
    if (l.estado === "contem") textos.push("CONTÉM LACTOSE");
  }
  return { textos, pendencias };
}
