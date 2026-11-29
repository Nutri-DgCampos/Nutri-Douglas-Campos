import { FORMATACAO_DA_LUPA, FORMATACAO_DA_TABELA, MM_POR_PONTO } from "./normas/catalogo.ts";

// Geometria da etiqueta (SPEC 24/11/2026, seção 10). Função pura: recebe as
// métricas das fontes (medidas no arquivo real) e devolve as dimensões em
// pontos (1 pt = 0,353 mm; RDC 429, art. 3º, XXVII).
//
// - Tabela no modelo vertical, formatação padrão (IN 75, Anexo XII): título
//   10 pt, demais textos 8 pt, rodapé 6 pt. Todas as linhas com a mesma
//   altura. Se não couber na largura escolhida, não reduz fonte nem corta: o
//   resultado diz quantos milímetros seriam necessários.
// - Lupa (IN 75, Anexos XVII e XVIII), em Arial Narrow negrito: Y = altura
//   da letra "A" de "ALTO EM"; Z = largura da letra "I" de "SÓDIO". O tamanho
//   da fonte é o menor que atinge a ocupação mínima do painel principal,
//   dentro do mínimo e do máximo da faixa (RDC 429, art. 22).

// largura: avanço do texto; larguraDoGlifo: largura visível (contorno) de
// um caractere, que é o que o Anexo XVIII mede em "Z = largura da letra I".
export type Medidor = { largura: (texto: string, tamanho: number) => number; larguraDoGlifo: (caractere: string, tamanho: number) => number; alturaDaMaiuscula: (tamanho: number) => number };

export const PT_POR_MM = 1 / MM_POR_PONTO;

export type LinhaParaMedir = { nome: string; indentacao: number; valores: [string, string, string] };

export type GeometriaDaTabela = {
  cabe: boolean;
  larguraNecessariaPt: number;
  larguraPt: number;
  colunas: { nome: number; cem: number; porcao: number; vd: number };
  alturaDaLinha: number;
  recuo: number; // largura de "n"
  margem: number;
};

const F = FORMATACAO_DA_TABELA.padrao;
const PADDING = 2.5; // folga horizontal em cada célula
const BORDA = 1;

export function geometriaDaTabela(
  medidor: { normal: Medidor; negrito: Medidor },
  linhas: LinhaParaMedir[],
  cabecalho: { cem: string; porcao: string; vd: string },
  subtitulos: string[],
  larguraDisponivelPt: number
): GeometriaDaTabela {
  const recuo = medidor.normal.largura("n", F.constituintes);
  const nome = Math.max(...linhas.map((l) => l.indentacao * recuo + medidor.normal.largura(l.nome, F.constituintes))) + 2 * PADDING;
  const coluna = (i: 0 | 1 | 2, titulo: string) =>
    Math.max(medidor.negrito.largura(titulo, F.titulosDasColunas), ...linhas.map((l) => medidor.normal.largura(l.valores[i], F.valores))) + 2 * PADDING;
  const cem = coluna(0, cabecalho.cem);
  const porcao = coluna(1, cabecalho.porcao);
  const vd = coluna(2, cabecalho.vd);
  const larguraDasColunas = nome + cem + porcao + vd + 2 * BORDA;
  const titulo = medidor.negrito.largura("INFORMAÇÃO NUTRICIONAL", F.titulo) + 2 * PADDING + 2 * BORDA;
  const sub = Math.max(...subtitulos.map((s) => medidor.normal.largura(s, F.subtitulos))) + 2 * PADDING + 2 * BORDA;
  const larguraNecessariaPt = Math.max(larguraDasColunas, titulo, sub);
  const cabe = larguraNecessariaPt <= larguraDisponivelPt + 0.01;
  // Cabendo, a coluna dos nomes ocupa a sobra (a tabela usa a largura da etiqueta).
  const sobra = cabe ? larguraDisponivelPt - larguraNecessariaPt : 0;
  return {
    cabe,
    larguraNecessariaPt,
    larguraPt: cabe ? larguraDisponivelPt : larguraNecessariaPt,
    colunas: { nome: nome + sobra + (larguraNecessariaPt - larguraDasColunas), cem, porcao, vd },
    // Linhas iguais, com espaço para os caracteres não tocarem as linhas
    // (RDC 429, art. 16, III).
    alturaDaLinha: F.constituintes * 1.45,
    recuo,
    margem: PADDING,
  };
}

export type GeometriaDaLupa = {
  fonte: number;
  Y: number;
  Z: number;
  largura: number;
  altura: number;
  modulo: { largura: number; altura: number };
  ocupacaoPct: number;
  limiteAtingido: "minimo" | "maximo" | null;
};

// Lupa vertical: bloco "ALTO EM" e os módulos dos nutrientes empilhados.
export function geometriaDaLupa(medidor: Medidor, nutrientes: number, areaDoPainelCm2: number): GeometriaDaLupa | null {
  if (nutrientes < 1 || nutrientes > 3 || !(areaDoPainelCm2 >= 35)) return null;
  // Anexo XVIII: de 35 até 100 cm² e acima de 100 cm².
  const ate100 = areaDoPainelCm2 <= 100;
  const faixa = ate100 ? FORMATACAO_DA_LUPA.fontePorPainel[0] : FORMATACAO_DA_LUPA.fontePorPainel[1];
  const ocupacao = (ate100 ? FORMATACAO_DA_LUPA.ocupacao[0] : FORMATACAO_DA_LUPA.ocupacao[1]).porBlocos;
  const blocos = (nutrientes + 1) as 2 | 3 | 4;
  const pct = ocupacao[blocos];
  const medir = (f: number) => {
    const Y = medidor.alturaDaMaiuscula(f);
    const Z = medidor.larguraDoGlifo("I", f);
    const modulo = { largura: 8 * Y, altura: 3 * Y };
    const largura = modulo.largura + 2 * (2 * Z) + 2 * Z; // margens 2Z e borda 1Z dos dois lados
    const altura = blocos * modulo.altura + (blocos - 1) * 2 * Z + 2 * (2 * Z) + 2 * Z;
    const areaCm2 = (largura * MM_POR_PONTO * (altura * MM_POR_PONTO)) / 100;
    return { Y, Z, modulo, largura, altura, ocupacaoPct: (areaCm2 / areaDoPainelCm2) * 100 };
  };
  const minimo = faixa.minimo ?? 1;
  const maximo = faixa.maximo;
  let f = minimo;
  while (f < maximo && medir(f).ocupacaoPct < pct) f = Math.round((f + 0.1) * 10) / 10;
  const m = medir(f);
  return { fonte: f, ...m, limiteAtingido: f === maximo && m.ocupacaoPct < pct ? "maximo" : f === minimo && m.ocupacaoPct > pct ? "minimo" : null };
}
