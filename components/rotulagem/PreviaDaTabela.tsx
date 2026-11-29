"use client";

import { CONSTITUINTES, LIMITES_DA_LUPA, type NutrienteDaLupa } from "@/lib/rotulagem/normas/catalogo";
import type { LinhaDaTabela, ResultadoDaLupa } from "@/lib/rotulagem/calculo";

const INDENTACAO = ["", "pl-3", "pl-6"];

// Prévia na tela do modelo vertical (IN 75, Anexo IX, item 1). O PDF usa as
// mesmas linhas, vindas do mesmo cálculo do servidor; esta prévia é só para
// conferir (não está em escala real).
export function PreviaDaTabela({
  tabela,
  porcao,
  medidaCaseira,
  porcoesPorEmbalagem,
  base,
}: {
  tabela: LinhaDaTabela[];
  porcao: string;
  medidaCaseira: string;
  porcoesPorEmbalagem: string | null;
  base: "g" | "ml";
}) {
  const texto = (c: LinhaDaTabela["por100"]) => (c.estado === "declarado" ? c.texto : "pendente");
  return (
    <div className="max-w-md border-2 border-black bg-white p-1 font-[Arial,Helvetica,sans-serif] text-[13px] text-black">
      <p className="border-b border-black pb-0.5 text-center text-[15px] font-bold">INFORMAÇÃO NUTRICIONAL</p>
      {porcoesPorEmbalagem ? <p>Porções por embalagem: {porcoesPorEmbalagem}</p> : null}
      <p className="border-b-4 border-black pb-0.5">
        Porção: {porcao}
        {medidaCaseira ? ` (${medidaCaseira})` : ""}
      </p>
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-black">
            <th />
            <th className="border-l border-black px-1 text-center">100 {base}</th>
            <th className="border-l border-black px-1 text-center">{porcao}</th>
            <th className="border-l border-black px-1 text-center">%VD*</th>
          </tr>
        </thead>
        <tbody>
          {tabela.map((l) => {
            const c = CONSTITUINTES.find((x) => x.chave === l.chave)!;
            const pendente = l.por100.estado === "pendente" || l.porPorcao.estado === "pendente";
            return (
              <tr key={l.chave} className={`border-b border-black ${pendente ? "bg-amber-50" : ""}`}>
                <td className={`${INDENTACAO[c.indentacao]} pr-1`}>
                  {c.nome} ({c.unidade})
                </td>
                <td className="border-l border-black px-1 text-center">{texto(l.por100)}</td>
                <td className="border-l border-black px-1 text-center">{texto(l.porPorcao)}</td>
                <td className="border-l border-black px-1 text-center">{l.vd.estado === "declarado" ? l.vd.texto : l.vd.estado === "pendente" ? "pendente" : ""}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="pt-0.5 text-[10px]">*Percentual de valores diários fornecidos pela porção.</p>
    </div>
  );
}

const ROTULO_DA_LUPA: Record<ResultadoDaLupa["estado"], string> = {
  alto: "Alto (lupa obrigatória)",
  abaixo: "Abaixo do limite",
  pendente: "Verificação pendente",
  nao_se_aplica: "Não se aplica",
};

const numero = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

export function ResultadoDaLupaNaTela({ lupa, base }: { lupa: ResultadoDaLupa[]; base: "g" | "ml" }) {
  return (
    <ul className="space-y-1 text-sm">
      {lupa.map((l) => (
        <li key={l.nutriente} className="flex flex-wrap items-baseline gap-x-2">
          <span className="font-semibold text-gray-900">{LIMITES_DA_LUPA[l.nutriente as NutrienteDaLupa].rotulo}:</span>
          <span className={l.estado === "alto" ? "font-bold text-red-800" : l.estado === "pendente" ? "text-atencao-700" : "text-gray-700"}>{ROTULO_DA_LUPA[l.estado]}</span>
          <span className="text-xs text-gray-500">
            {l.valor100 ? `${l.valor100.min === l.valor100.max ? numero(l.valor100.min) : `${numero(l.valor100.min)} a ${numero(l.valor100.max)}`} ${LIMITES_DA_LUPA[l.nutriente as NutrienteDaLupa].unidade}/100 ${base}` : "sem dado"} · limite {numero(l.limite)}
          </span>
          {l.motivo ? <span className="w-full text-xs text-gray-500">{l.motivo}</span> : null}
        </li>
      ))}
    </ul>
  );
}
