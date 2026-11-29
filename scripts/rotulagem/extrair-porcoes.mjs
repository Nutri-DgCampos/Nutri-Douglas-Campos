// Gera lib/rotulagem/normas/porcoes.ts a partir do texto materializado do
// Anexo V da IN 75/2020 (docs/rotulagem/fontes/in75-2020.txt). Nada é
// digitado à mão: a tabela de porções sai do texto oficial guardado.
//
// node scripts/rotulagem/extrair-porcoes.mjs
import fs from "node:fs";
import path from "node:path";

const raiz = path.resolve(import.meta.dirname, "..", "..");
const texto = fs.readFileSync(path.join(raiz, "docs/rotulagem/fontes/in75-2020.txt"), "utf8").split("\n");
const inicio = texto.findIndex((l) => l.trim() === "ANEXO V");
const fim = texto.findIndex((l, i) => i > inicio && l.trim() === "ANEXO VI");
if (inicio < 0 || fim < 0) throw new Error("Anexo V não encontrado no texto.");

const grupos = [];
let atual = null;
for (const linha of texto.slice(inicio + 1, fim)) {
  const l = linha.trim();
  if (!l.startsWith("|")) continue;
  const celulas = l.slice(1).split("|").map((c) => c.trim());
  const g = /^Grupo ([IVX]+): (.+?)(?: \(Valor energético médio da porção é (\d+) kcal\))?\.?$/.exec(celulas[0]);
  if (g && celulas.length === 1) {
    atual = { grupo: g[1], nome: g[2].replace(/\.$/, ""), energiaMedia: g[3] ? Number(g[3]) : null, itens: [] };
    grupos.push(atual);
    continue;
  }
  if (!atual || celulas.length !== 3 || celulas[0] === "Produtos") continue;
  const [produto, tamanho, medidas] = celulas;
  const simples = /^(\d+(?:,\d+)?) (g|ml)$/.exec(tamanho);
  const alternativa = /^(\d+(?:,\d+)?) (g|ml) ou (\d+(?:,\d+)?) (g|ml)$/.exec(tamanho);
  const porcao = simples
    ? { tipo: "fixa", valores: [{ valor: Number(simples[1].replace(",", ".")), unidade: simples[2] }] }
    : alternativa
      ? {
          tipo: "fixa",
          valores: [
            { valor: Number(alternativa[1].replace(",", ".")), unidade: alternativa[2] },
            { valor: Number(alternativa[3].replace(",", ".")), unidade: alternativa[4] },
          ],
        }
      : { tipo: "especial", texto: tamanho };
  atual.itens.push({ produto, porcao, medidas });
}

let id = 0;
const itens = grupos.flatMap((g) => g.itens.map((i) => ({ id: `V-${g.grupo}-${++id}`, grupo: g.grupo, ...i })));
const saida = `// GERADO por scripts/rotulagem/extrair-porcoes.mjs a partir de
// docs/rotulagem/fontes/in75-2020.txt (IN 75/2020, Anexo V, com a retificação
// de 13/10/2022). Não editar à mão.

export type PorcaoDoAnexoV =
  | { tipo: "fixa"; valores: { valor: number; unidade: "g" | "ml" }[] }
  | { tipo: "especial"; texto: string };

export type GrupoDoAnexoV = { grupo: string; nome: string; energiaMedia: number | null };
export type ItemDoAnexoV = { id: string; grupo: string; produto: string; porcao: PorcaoDoAnexoV; medidas: string };

export const GRUPOS_DO_ANEXO_V: GrupoDoAnexoV[] = ${JSON.stringify(grupos.map((g) => ({ grupo: g.grupo, nome: g.nome, energiaMedia: g.energiaMedia })), null, 2)};

export const PORCOES_DO_ANEXO_V: ItemDoAnexoV[] = ${JSON.stringify(itens, null, 2)};
`;
fs.writeFileSync(path.join(raiz, "lib/rotulagem/normas/porcoes.ts"), saida, "utf8");
console.log(`${grupos.length} grupos, ${itens.length} itens (${itens.filter((i) => i.porcao.tipo === "fixa").length} com porção fixa).`);
