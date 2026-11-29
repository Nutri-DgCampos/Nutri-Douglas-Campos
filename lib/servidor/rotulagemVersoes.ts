import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { CONSTITUINTES, LIMITES_DA_LUPA, type NutrienteDaLupa } from "@/lib/rotulagem/normas/catalogo";
import { NUTRIENTES_DE_ENTRADA } from "@/lib/rotulagem/calculo";
import { obterPool } from "./banco";
import { fontesDaRotulagem, gerarPdfDaRotulagem, type ConteudoDaEtiqueta } from "./pdf/rotulagem";
import { avaliarReceita, lerReceita, type AvaliacaoDaReceita, type Receita } from "./rotulagem";

// Versões finalizadas do Módulo Tabela Nutricional (imutáveis; migração 042).
//
// Finalizar: na mesma transação, com a receita travada, confere a revisão,
// recalcula, exige zero pendências e a conferência do nutricionista, gera o
// PDF, grava o arquivo (privado, sem sobrescrever) e só então registra a
// versão com o hash. Falhou o arquivo, não há versão; falhou o registro, o
// arquivo é apagado. Duplo clique: a mesma revisão não vira duas versões.

export class EmissaoRecusada extends Error {}

export type ResumoDaVersao = {
  id: string;
  numero: number;
  situacao: "emitida" | "substituida" | "revogada";
  motivo_da_situacao: string | null;
  finalizada_em: string;
  versao_do_catalogo: string;
  pdf_sha256: string;
  pdf_bytes: number;
};

export async function listarVersoes(receitaId: string): Promise<ResumoDaVersao[]> {
  const r = await obterPool().query<ResumoDaVersao>(
    `select id, numero, situacao, motivo_da_situacao, finalizada_em, versao_do_catalogo, pdf_sha256, pdf_bytes
       from public.rotulagem_versoes where receita_id = $1 order by numero desc`,
    [receitaId]
  );
  return r.rows;
}

const pastaDosArquivos = () => path.join(process.env.ARQUIVOS_DIR ?? "/dados/arquivos", "rotulagem");
const numero = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
const faixa = (i: { min: number; max: number } | null) => (i ? (i.min === i.max ? numero(i.min) : `${numero(i.min)} a ${numero(i.max)}`) : "indisponível");

function memoria(receita: Receita, a: AvaliacaoDaReceita, responsavel: string | null, quando: string): string[] {
  const m = a.resultado.memoria;
  const linhas = [
    `Produto: ${receita.nome}. Catálogo normativo ${a.versaoDoCatalogo} (RDC 429/2020, IN 75/2020, RDC 727/2022, Lei 10.674/2003; ver docs/rotulagem/FONTES.md).`,
    `Responsável: ${responsavel ?? "nutricionista"}. Gerado em ${quando}.`,
    m.modelo,
    `Massa inicial: ${m.massaInicial !== null ? `${numero(m.massaInicial)} ${m.base}` : "bases diferentes"}. Rendimento final medido: ${numero(m.rendimento)} ${m.base}. Porção: ${numero(m.porcao)} ${m.base}.`,
    "Fórmulas: por 100 = total × 100 ÷ rendimento; por porção = total × porção ÷ rendimento. Arredondamento só na declaração (IN 75, Anexo III).",
    "",
    "Composição usada (por 100 g ou ml do ingrediente):",
  ];
  for (const c of a.composicaoUsada) {
    linhas.push(`• ${c.nome} — ${c.conversao ?? "sem conversão"}`);
    for (const n of NUTRIENTES_DE_ENTRADA) {
      const v = c.composicao[n.chave];
      const valor = !v || v.estado === "indisponivel" ? "indisponível" : v.estado === "valor" ? numero(v.valor) : v.estado === "traco" ? `traço (0 a ${numero(v.teto)})` : `${numero(v.min)} a ${numero(v.max)}`;
      linhas.push(`    ${n.nome}: ${valor} ${n.unidade} — ${v?.fonte ?? ""}`);
    }
  }
  linhas.push("", "Totais no lote e valores antes da apresentação:");
  for (const n of NUTRIENTES_DE_ENTRADA) linhas.push(`• ${n.nome}: ${faixa(m.totais[n.chave])} ${n.unidade}`);
  for (const l of a.resultado.tabela) {
    const k = CONSTITUINTES.find((x) => x.chave === l.chave)!;
    const t = (c: typeof l.por100) => (c.estado === "declarado" ? c.texto : "pendente");
    linhas.push(`• ${k.nome}: por 100 ${faixa(l.bruto100)} → ${t(l.por100)}; porção ${faixa(l.brutoPorcao)} → ${t(l.porPorcao)}; %VD ${l.vd.estado === "declarado" ? l.vd.texto : "—"} ${k.unidade}`);
  }
  linhas.push(`Energia: ${m.energia.formula}`);
  linhas.push("", "Rotulagem frontal (IN 75, Anexo XV, por 100 g ou ml, valores completos):");
  for (const l of a.resultado.lupa) linhas.push(`• ${LIMITES_DA_LUPA[l.nutriente].rotulo}: ${faixa(l.valor100)} (limite ${numero(l.limite)}) → ${l.estado}${l.motivo ? ` (${l.motivo})` : ""}`);
  return linhas;
}

function conteudo(receita: Receita, a: AvaliacaoDaReceita, rascunho: boolean, rodape: string, memo: string[]): ConteudoDaEtiqueta {
  const d = receita.dados;
  const lupa = d.layout.incluirLupa ? (a.resultado.lupa.filter((l) => l.estado === "alto").map((l) => l.nutriente) as NutrienteDaLupa[]) : [];
  return {
    nome: receita.nome,
    rascunho,
    base: d.base,
    porcaoTexto: a.porcaoUsada.texto,
    medidaCaseira: d.porcao.medidaCaseira,
    porcoesPorEmbalagem: a.resultado.embalagemIndividual ? null : a.resultado.porcoesPorEmbalagem?.texto ?? null,
    tabela: a.resultado.tabela,
    lupa,
    areaDoPainelCm2: d.embalagem.areaPainelPrincipalCm2,
    lista: a.lista.texto,
    advertencias: [...(a.alergenicos.texto ? [a.alergenicos.texto] : []), ...a.gerais.textos],
    layout: d.layout,
    memoria: memo,
    rodape,
  };
}

// Prévia: o mesmo motor e o mesmo layout da emissão, marcada como rascunho
// quando há pendências. Não grava nada.
export async function previaEmPdf(receitaId: string): Promise<{ buffer: Buffer } | { erro: string }> {
  const receita = await lerReceita(receitaId);
  if (!receita) return { erro: "Receita não encontrada." };
  const f = fontesDaRotulagem();
  if ("faltando" in f) return { erro: `Fontes da rotulagem não configuradas no servidor (${f.faltando.join(", ")}).` };
  const a = await avaliarReceita(receita.dados);
  const quando = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
  const pdf = await gerarPdfDaRotulagem(conteudo(receita, a, a.situacao !== "pronta", `Prévia de ${quando} — não é versão emitida.`, memoria(receita, a, null, quando)), f.fontes);
  return { buffer: pdf.buffer };
}

export async function finalizar(usuarioId: string, receitaId: string, revisao: unknown): Promise<{ id: string; numero: number; repetida: boolean }> {
  const f = fontesDaRotulagem();
  if ("faltando" in f) throw new EmissaoRecusada(`Fontes da rotulagem não configuradas no servidor (${f.faltando.join(", ")}): a norma exige Arial/Helvetica e Arial Narrow.`);
  const cliente = await obterPool().connect();
  let arquivo: string | null = null;
  try {
    await cliente.query("begin");
    const trava = await cliente.query<{ revisao: number; arquivada_em: string | null }>("select revisao, arquivada_em from public.rotulagem_receitas where id = $1 for update", [receitaId]);
    if (!trava.rows[0]) throw new EmissaoRecusada("Receita não encontrada.");
    // Mesma revisão já finalizada (duplo clique): devolve a versão existente.
    const existente = await cliente.query<{ id: string; numero: number }>("select id, numero from public.rotulagem_versoes where receita_id = $1 and revisao_da_receita = $2", [receitaId, revisao]);
    if (existente.rows[0]) {
      await cliente.query("rollback");
      return { ...existente.rows[0], repetida: true };
    }
    if (trava.rows[0].arquivada_em) throw new EmissaoRecusada("Receita arquivada: desarquive para finalizar.");
    if (trava.rows[0].revisao !== revisao) throw new EmissaoRecusada("A receita mudou desde a última gravação. Recarregue e confira antes de finalizar.");

    const receita = (await lerReceita(receitaId))!;
    const a = await avaliarReceita(receita.dados);
    if (a.situacao !== "pronta") throw new EmissaoRecusada(`Há ${a.pendencias.length} pendência(s): resolva antes de finalizar.`);
    if (!receita.dados.declaracoes.conferidoPeloNutricionista) throw new EmissaoRecusada("Marque a conferência do cálculo, do enquadramento e das declarações.");

    const numeroDaVersao = ((await cliente.query<{ n: number }>("select coalesce(max(numero), 0)::int + 1 as n from public.rotulagem_versoes where receita_id = $1", [receitaId])).rows[0].n);
    const responsavel = (await cliente.query<{ email: string }>("select email from public.users where id = $1", [usuarioId])).rows[0]?.email ?? null;
    const quando = new Date().toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo" });
    const rodape = `${receita.nome} · versão ${numeroDaVersao} · emitida em ${quando} por ${responsavel ?? "nutricionista"} · catálogo ${a.versaoDoCatalogo}`;
    const memo = memoria(receita, a, responsavel, quando);
    const c = conteudo(receita, a, false, rodape, memo);
    const pdf = await gerarPdfDaRotulagem(c, f.fontes);
    if (!pdf.dimensoes.tabela.cabe) {
      throw new EmissaoRecusada(
        `A tabela no modelo vertical precisa de ${Math.ceil(pdf.dimensoes.tabela.larguraNecessariaPt / (72 / 25.4))} mm de largura; a etiqueta tem ${receita.dados.layout.larguraMm} mm. Aumente a largura no layout (a fonte não é reduzida).`
      );
    }
    if (c.lupa.length && !pdf.dimensoes.lupa) throw new EmissaoRecusada("Não foi possível dimensionar a lupa: confira a área do painel principal.");

    const sha256 = crypto.createHash("sha256").update(pdf.buffer).digest("hex");
    arquivo = path.join(pastaDosArquivos(), receitaId, `v${numeroDaVersao}-${sha256.slice(0, 12)}.pdf`);
    await fs.mkdir(path.dirname(arquivo), { recursive: true });
    await fs.writeFile(arquivo, pdf.buffer, { flag: "wx" });

    const snapshot = {
      receita: { id: receita.id, nome: receita.nome, cliente_id: receita.cliente_id, revisao: receita.revisao, dados: receita.dados },
      avaliacao: a,
      etiqueta: { ...c, memoria: undefined },
      dimensoes: { tabelaLarguraPt: pdf.dimensoes.tabela.larguraPt, tabelaAlturaPt: pdf.dimensoes.alturaDaTabela, lupa: pdf.dimensoes.lupa },
      responsavel: { usuarioId, email: responsavel },
      emitidaEm: quando,
    };
    const inserida = await cliente.query<{ id: string }>(
      `insert into public.rotulagem_versoes (receita_id, numero, revisao_da_receita, snapshot, versao_do_catalogo, pdf_caminho, pdf_sha256, pdf_bytes, finalizada_por)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9) returning id`,
      [receitaId, numeroDaVersao, receita.revisao, JSON.stringify(snapshot), a.versaoDoCatalogo, path.relative(pastaDosArquivos(), arquivo), sha256, pdf.buffer.length, usuarioId]
    );
    // A versão anterior emitida passa a "substituída" (o registro fica).
    await cliente.query(
      `update public.rotulagem_versoes set situacao = 'substituida', motivo_da_situacao = $3, situacao_alterada_em = now(), situacao_alterada_por = $4
        where receita_id = $1 and numero < $2 and situacao = 'emitida'`,
      [receitaId, numeroDaVersao, `Substituída pela versão ${numeroDaVersao}.`, usuarioId]
    );
    await cliente.query("commit");
    return { id: inserida.rows[0].id, numero: numeroDaVersao, repetida: false };
  } catch (erro) {
    await cliente.query("rollback").catch(() => undefined);
    if (arquivo) await fs.rm(arquivo, { force: true }).catch(() => undefined);
    throw erro;
  } finally {
    cliente.release();
  }
}

export async function revogar(usuarioId: string, versaoId: string, motivo: unknown) {
  const texto = typeof motivo === "string" ? motivo.trim().slice(0, 1000) : "";
  if (!texto) throw new EmissaoRecusada("Informe o motivo da revogação.");
  const r = await obterPool().query(
    `update public.rotulagem_versoes set situacao = 'revogada', motivo_da_situacao = $2, situacao_alterada_em = now(), situacao_alterada_por = $3
      where id = $1 and situacao <> 'revogada'`,
    [versaoId, texto, usuarioId]
  );
  return (r.rowCount ?? 0) > 0;
}

// Reimpressão: o arquivo exato da emissão, conferido pelo hash.
export async function pdfDaVersao(versaoId: string): Promise<{ buffer: Buffer; nome: string } | { erro: string; status: number }> {
  const r = await obterPool().query<{ pdf_caminho: string; pdf_sha256: string; numero: number; nome: string }>(
    `select v.pdf_caminho, v.pdf_sha256, v.numero, r.nome from public.rotulagem_versoes v join public.rotulagem_receitas r on r.id = v.receita_id where v.id = $1`,
    [versaoId]
  );
  const v = r.rows[0];
  if (!v) return { erro: "Versão não encontrada.", status: 404 };
  const destino = path.join(pastaDosArquivos(), v.pdf_caminho);
  if (!destino.startsWith(pastaDosArquivos())) return { erro: "Caminho inválido.", status: 500 };
  const buffer = await fs.readFile(destino).catch(() => null);
  if (!buffer) return { erro: "O arquivo desta versão não foi encontrado no servidor.", status: 500 };
  if (crypto.createHash("sha256").update(buffer).digest("hex") !== v.pdf_sha256) return { erro: "O arquivo desta versão não confere com o registro (integridade).", status: 500 };
  const nome = `${v.nome.normalize("NFD").replace(/[^\w\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 60) || "rotulo"}-v${v.numero}.pdf`;
  return { buffer, nome };
}
