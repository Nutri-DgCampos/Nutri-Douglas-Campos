import type { Unidade } from "./catalogo.ts";

// Arredondamento e expressão das quantidades (IN 75, Anexo III), do valor
// energético e do %VD (RDC 429, art. 7º, § 1º) e do número de porções (IN 75,
// Anexo VI). Aritmética decimal exata: o valor é levado a inteiros de 1e-9
// antes de olhar a casa decimal que decide, para que 1,15 não vire 1,1 por
// erro de ponto flutuante.

export type Declarado = { numero: number; texto: string };

// Sem literais BigInt (o alvo do TypeScript do projeto é anterior ao ES2020).
const B = (n: number) => BigInt(n);
const ZERO = B(0);
const UM = B(1);
const DOIS = B(2);
const CINCO = B(5);
const DEZ = B(10);
const ESCALA = B(1_000_000_000); // 9 casas decimais

function potenciaDeDez(casas: number) {
  let r = UM;
  for (let i = 0; i < casas; i++) r *= DEZ;
  return r;
}

function emUnidades(valor: number) {
  if (!Number.isFinite(valor) || valor < 0) throw new Error("Valor inválido para arredondamento.");
  return BigInt(Math.round(valor * 1e9));
}

// Mantém `casas` casas decimais olhando só a casa seguinte (>= 5 sobe 1).
function arredondarCasas(unidades: bigint, casas: number) {
  const passo = ESCALA / potenciaDeDez(casas);
  const base = unidades / passo;
  const seguinte = (unidades % passo) / (passo / DEZ);
  return base + (seguinte >= CINCO ? UM : ZERO); // em unidades de 10^-casas
}

function texto(inteiro: bigint, casas: number, casasNoTexto: number) {
  const s = inteiro.toString().padStart(casas + 1, "0");
  const parteInteira = casas ? s.slice(0, -casas) : s;
  const decimais = casas ? s.slice(-casas).slice(0, casasNoTexto) : "";
  // Sem separador de milhar (o Anexo III não prevê) e com vírgula decimal.
  return casasNoTexto ? `${parteInteira},${decimais}` : parteInteira;
}

const numero = (inteiro: bigint, casas: number) => Number(inteiro) / 10 ** casas;

// Anexo III. A faixa é escolhida pelo valor original.
export function arredondar(valor: number, unidade: Unidade): Declarado {
  const u = emUnidades(valor);
  // Valor energético: sempre inteiro (RDC 429, art. 7º, § 1º).
  if (unidade === "kcal" || valor >= 10) {
    const r = arredondarCasas(u, 0);
    return { numero: numero(r, 0), texto: texto(r, 0, 0) };
  }
  if (valor >= 1) {
    const r = arredondarCasas(u, 1);
    // Primeira casa decimal 0: número inteiro.
    return r % DEZ === ZERO ? { numero: numero(r, 1), texto: texto(r / DEZ, 0, 0) } : { numero: numero(r, 1), texto: texto(r, 1, 1) };
  }
  if (unidade === "g") {
    const r = arredondarCasas(u, 1);
    return { numero: numero(r, 1), texto: texto(r, 1, 1) };
  }
  // mg ou µg abaixo de 1: duas casas; segunda casa 0 declara uma casa.
  const r = arredondarCasas(u, 2);
  return r % DEZ === ZERO ? { numero: numero(r, 2), texto: texto(r / DEZ, 1, 1) } : { numero: numero(r, 2), texto: texto(r, 2, 2) };
}

// %VD inteiro, a partir do valor arredondado declarado na porção (RDC 429,
// art. 12 e art. 7º, § 1º).
export function percentualVd(valorDeclarado: number, vdr: number): Declarado {
  const pct = (valorDeclarado / vdr) * 100;
  const r = arredondarCasas(emUnidades(pct), 0);
  return { numero: numero(r, 0), texto: texto(r, 0, 0) };
}

// Número de porções na embalagem (IN 75, Anexo VI; RDC 429, art. 10).
// null: embalagem individual (até 2 porções), sem a declaração.
export function porcoesNaEmbalagem(conteudo: number, porcao: number): { texto: string; numero: number } | null {
  if (!(conteudo > 0) || !(porcao > 0)) throw new Error("Conteúdo e porção precisam ser positivos.");
  const unidades = (emUnidades(conteudo) * ESCALA) / emUnidades(porcao); // quociente em 1e-9
  if (unidades <= DOIS * ESCALA) return null;
  if (unidades % ESCALA === ZERO) {
    const n = Number(unidades / ESCALA);
    return { texto: String(n), numero: n };
  }
  const r = arredondarCasas(unidades, 0);
  return { texto: `Cerca de ${r}`, numero: Number(r) };
}
