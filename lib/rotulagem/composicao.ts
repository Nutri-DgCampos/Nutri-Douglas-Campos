import type { NutrienteDeEntrada, ValorDeEntrada } from "./calculo.ts";
import { TETO_DO_TRACO_DA_TACO } from "./normas/catalogo.ts";
import type { ItemDaReceita } from "./receita.ts";

// Composição de um ingrediente para o motor (SPEC 24/11/2026, seção 4).
//
// - Base de alimentos: valor (inclui zero informado), "traco" ou linha
//   ausente (indisponível). Da TACO, o traço vira intervalo até o teto da
//   legenda; de outra fonte, sem teto conhecido, fica indisponível.
// - Carboidratos da TACO incluem a fibra (TACO, p. 13): rótulo = carboidrato
//   − fibra. Em alimento manual, o profissional confirma se inclui.
// - Gorduras trans: soma de 18:1 trans e 18:2 trans da base; faltando
//   qualquer um, indisponível (sem soma parcial).
// - A base nunca muda: complemento é desta formulação, com fonte e
//   justificativa, e prevalece sobre o valor da base.

// fonte: a do valor (um alimento da TACO pode ter valor manual).
export type ValorDaBase = { valor: number | null; traco: boolean; fonte?: string | null };
export type ComposicaoDaBase = Record<string, ValorDaBase | undefined>;

const CODIGO: Partial<Record<NutrienteDeEntrada, string>> = {
  proteinas: "proteinas",
  gorduras_totais: "lipidios",
  gorduras_saturadas: "ag_saturados",
  fibras: "fibras",
  fibras_soluveis: "fibras_soluveis",
  sodio: "sodio",
};

function daBase(codigo: string, base: ComposicaoDaBase, alimentoTaco: boolean, fonteDoAlimento: string): ValorDeEntrada {
  const v = base[codigo];
  if (!v) return { estado: "indisponivel", fonte: `${fonteDoAlimento}: sem dado` };
  // Valor manual num alimento da TACO não segue a legenda da TACO.
  const taco = alimentoTaco && (!v.fonte || v.fonte === "taco");
  const fonte = alimentoTaco && !taco ? "Base (valor manual)" : fonteDoAlimento;
  if (v.traco) {
    const teto = taco ? TETO_DO_TRACO_DA_TACO[codigo] : undefined;
    return teto !== undefined ? { estado: "traco", teto, fonte: `${fonte} (Tr: entre 0 e ${String(teto).replace(".", ",")})` } : { estado: "indisponivel", fonte: `${fonte}: traço sem limite conhecido` };
  }
  if (v.valor === null) return { estado: "indisponivel", fonte: `${fonte}: sem dado` };
  return { estado: "valor", valor: v.valor, fonte };
}

const faixa = (v: ValorDeEntrada): [number, number] | null =>
  v.estado === "valor" ? [v.valor, v.valor] : v.estado === "traco" ? [0, v.teto] : v.estado === "intervalo" ? [v.min, v.max] : null;

export function composicaoDoIngrediente(
  item: Pick<ItemDaReceita, "tipo" | "aguaSemNutrientes" | "carboidratoIncluiFibra" | "complementos">,
  base: ComposicaoDaBase,
  fonteDoAlimento: string
): Record<NutrienteDeEntrada, ValorDeEntrada> {
  const r = {} as Record<NutrienteDeEntrada, ValorDeEntrada>;
  const todos: NutrienteDeEntrada[] = ["carboidratos", "acucares_totais", "acucares_adicionados", "proteinas", "gorduras_totais", "gorduras_saturadas", "gorduras_trans", "fibras", "fibras_soluveis", "sodio"];

  if (item.tipo === "agua") {
    for (const n of todos) {
      r[n] = item.aguaSemNutrientes
        ? { estado: "valor", valor: 0, fonte: "Água: zero informado pelo nutricionista" }
        : { estado: "indisponivel", fonte: "Água: confirme que entra sem nutrientes" };
    }
  } else {
    const taco = fonteDoAlimento === "taco";
    const nomeDaFonte = taco ? "TACO 4ª ed." : `Base (${fonteDoAlimento})`;
    for (const [n, codigo] of Object.entries(CODIGO) as [NutrienteDeEntrada, string][]) r[n] = daBase(codigo, base, taco, nomeDaFonte);

    // Trans = 18:1t + 18:2t.
    const t1 = daBase("ag_18_1_trans", base, taco, nomeDaFonte);
    const t2 = daBase("ag_18_2_trans", base, taco, nomeDaFonte);
    const f1 = faixa(t1);
    const f2 = faixa(t2);
    r.gorduras_trans = f1 && f2 ? { estado: "intervalo", min: f1[0] + f2[0], max: f1[1] + f2[1], fonte: `${nomeDaFonte} (trans 18:1 + 18:2)` } : { estado: "indisponivel", fonte: `${nomeDaFonte}: trans incompleto` };

    // Carboidratos disponíveis.
    const carb = daBase("carboidratos", base, taco, nomeDaFonte);
    const incluiFibra = taco ? true : item.carboidratoIncluiFibra;
    const fc = faixa(carb);
    if (!fc) r.carboidratos = carb;
    else if (incluiFibra === null) r.carboidratos = { estado: "indisponivel", fonte: `${nomeDaFonte}: confirme se o carboidrato inclui a fibra` };
    else if (incluiFibra === false) r.carboidratos = carb;
    else {
      const ff = faixa(r.fibras);
      r.carboidratos = ff
        ? { estado: "intervalo", min: Math.max(0, fc[0] - ff[1]), max: Math.max(0, fc[1] - ff[0]), fonte: `${nomeDaFonte}: carboidrato menos fibra${taco ? " (TACO, p. 13)" : ""}` }
        : { estado: "indisponivel", fonte: `${nomeDaFonte}: sem a fibra para descontar do carboidrato` };
    }

    // Açúcares não existem na base: só por complemento.
    r.acucares_totais = { estado: "indisponivel", fonte: `${nomeDaFonte}: sem açúcares totais` };
    r.acucares_adicionados = { estado: "indisponivel", fonte: `${nomeDaFonte}: sem açúcares adicionados` };
  }

  for (const [n, c] of Object.entries(item.complementos ?? {}) as [NutrienteDeEntrada, NonNullable<ItemDaReceita["complementos"][NutrienteDeEntrada]>][]) {
    const fonte = `Complemento: ${c.fonte || "sem fonte"}${c.justificativa ? ` (${c.justificativa})` : ""}`;
    if (!c.fonte) r[n] = { estado: "indisponivel", fonte: "Complemento sem fonte" };
    else if (c.estado === "valor" && c.valor !== null) r[n] = { estado: "valor", valor: c.valor, fonte };
    else if (c.estado === "traco" && c.teto !== null) r[n] = { estado: "traco", teto: c.teto, fonte };
    else r[n] = { estado: "indisponivel", fonte };
  }
  return r;
}
