import path from "node:path";
import { Circle, Document, Font, G, Line, Page, Svg, Text, View, renderToBuffer } from "@react-pdf/renderer";
import * as fontkit from "fontkit";
import { CONSTITUINTES, FORMATACAO_DA_TABELA, type NutrienteDaLupa } from "@/lib/rotulagem/normas/catalogo";
import { PT_POR_MM, geometriaDaLupa, geometriaDaTabela, type Medidor } from "@/lib/rotulagem/layout";
import type { LinhaDaTabela } from "@/lib/rotulagem/calculo";

// PDF do Módulo Tabela Nutricional (SPEC 24/11/2026, seção 10).
//
// - Etiqueta: tabela no modelo vertical (IN 75, Anexos IX e XII), preta em
//   fundo branco, na largura escolhida (preferência 70 mm). Não reduz fonte
//   nem corta: se não couber, a emissão é recusada com a largura necessária.
// - Lupa (Anexos XVII e XVIII) em vetor, no tamanho que atinge a ocupação
//   mínima do painel principal.
// - A4: várias cópias com margens, espaçamento e marcas de corte fora da
//   arte, em tamanho real (imprimir a 100%).
// - Páginas seguintes: lista de ingredientes e advertências confirmadas, e
//   a memória técnica. Nada de marca-d'água sobre a tabela ou a lupa.
//
// Fontes (decisão do cliente, 29/11/2026):
// - Tabela, lista e textos: Helvetica, fonte padrão do PDF (Base 14, sem
//   arquivo), medida pelas métricas AFM do próprio gerador de PDF.
// - Lupa: Liberation Sans Narrow Bold (lib/rotulagem/fontes), clone métrico
//   livre da Arial Narrow (GPL v2 com exceção de incorporação). A norma pede
//   Arial Narrow: por isso todo PDF leva no rodapé AVISO_DA_FONTE.

export const AVISO_DA_FONTE = "Não pode ser comercializado devido à fonte da lupa (Arial) não estar de acordo com a ANVISA.";
const FONTE_DA_LUPA = path.join(process.cwd(), "lib", "rotulagem", "fontes", "LiberationSansNarrow-Bold.ttf");
const TEXTO = "Helvetica";

type Fontes = { medidorNormal: Medidor; medidorNegrito: Medidor; medidorNarrow: Medidor };

function medidorDe(arquivo: string): Medidor {
  const f = fontkit.openSync(arquivo);
  // Altura da letra "A" medida no contorno do glifo (Anexo XVIII: "Y equivale
  // à altura da letra A"); nem toda fonte informa capHeight no cabeçalho.
  const a = f.glyphForCodePoint(65).bbox;
  const alturaDoA = a.maxY - Math.max(0, a.minY);
  return {
    largura: (texto, tamanho) => (f.layout(texto).advanceWidth / f.unitsPerEm) * tamanho,
    larguraDoGlifo: (caractere, tamanho) => {
      const b = f.glyphForCodePoint(caractere.codePointAt(0)!).bbox;
      return ((b.maxX - b.minX) / f.unitsPerEm) * tamanho;
    },
    alturaDaMaiuscula: (tamanho) => (alturaDoA / f.unitsPerEm) * tamanho,
  };
}

// Helvetica padrão: larguras e CapHeight das métricas AFM (milésimos de em).
type FontePadrao = { layout: (texto: string) => { advanceWidth: number }; src: { capHeight: number } };
async function medidorDaHelvetica(peso: 400 | 700): Promise<Medidor> {
  const fonte = (Font as unknown as { getFont: (d: { fontFamily: string; fontWeight: number }) => { load: () => Promise<void>; data: FontePadrao } }).getFont({ fontFamily: TEXTO, fontWeight: peso });
  await fonte.load();
  const d = fonte.data;
  const largura = (texto: string, tamanho: number) => (d.layout(texto).advanceWidth / 1000) * tamanho;
  return { largura, larguraDoGlifo: largura, alturaDaMaiuscula: (tamanho) => (d.src.capHeight / 1000) * tamanho };
}

let fontesCarregadas: Fontes | null = null;

// Fontes da rotulagem (ou o que falta, se o arquivo da lupa não estiver no
// servidor).
export async function fontesDaRotulagem(): Promise<{ fontes: Fontes } | { faltando: string[] }> {
  if (fontesCarregadas) return { fontes: fontesCarregadas };
  let narrow: Medidor;
  try {
    narrow = medidorDe(FONTE_DA_LUPA);
  } catch {
    return { faltando: [path.basename(FONTE_DA_LUPA)] };
  }
  Font.register({ family: "RotuloNarrow", fonts: [{ src: FONTE_DA_LUPA, fontWeight: "bold" }] });
  fontesCarregadas = { medidorNormal: await medidorDaHelvetica(400), medidorNegrito: await medidorDaHelvetica(700), medidorNarrow: narrow };
  return { fontes: fontesCarregadas };
}

// ---------------------------------------------------------------------------
// Conteúdo (vem da versão congelada ou do rascunho)

export type ConteudoDaEtiqueta = {
  nome: string;
  rascunho: boolean;
  base: "g" | "ml";
  porcaoTexto: string; // "80 g"
  medidaCaseira: string;
  porcoesPorEmbalagem: string | null;
  tabela: LinhaDaTabela[];
  lupa: NutrienteDaLupa[]; // nutrientes "alto" (vazio: sem lupa)
  areaDoPainelCm2: number | null;
  lista: string;
  advertencias: string[];
  layout: { formato: "etiqueta" | "a4"; larguraMm: number; copias: number; margemMm: number; espacamentoMm: number; marcasDeCorte: boolean };
  memoria: string[];
  rodape: string; // identificação da versão (fora da arte)
};

const celula = (c: LinhaDaTabela["por100"]) => (c.estado === "declarado" ? c.texto : "—");

export type DimensoesDaEtiqueta = {
  tabela: ReturnType<typeof geometriaDaTabela>;
  alturaDaTabela: number;
  lupa: ReturnType<typeof geometriaDaLupa>;
};

const F = FORMATACAO_DA_TABELA.padrao;
export const MARGEM_DA_ETIQUETA_MM = 2;
const ALTURA = { titulo: F.titulo * 1.45, subtitulo: F.subtitulos * 1.45, barra: 3, linha: 0.5, rodape: F.rodape * 1.7, borda: 1 };

export function dimensoes(c: ConteudoDaEtiqueta, fontes: Fontes): DimensoesDaEtiqueta {
  const linhas = c.tabela.map((l) => {
    const k = CONSTITUINTES.find((x) => x.chave === l.chave)!;
    return { nome: `${k.nome} (${k.unidade})`, indentacao: k.indentacao, valores: [celula(l.por100), celula(l.porPorcao), l.vd.estado === "declarado" ? l.vd.texto : ""] as [string, string, string] };
  });
  const subtitulos = [...(c.porcoesPorEmbalagem ? [`Porções por embalagem: ${c.porcoesPorEmbalagem}`] : []), `Porção: ${c.porcaoTexto}${c.medidaCaseira ? ` (${c.medidaCaseira})` : ""}`];
  // Etiqueta: a página tem a largura escolhida e a tabela ocupa a largura
  // útil dentro da margem. A4: a peça tem a largura escolhida.
  const larguraUtil = (c.layout.formato === "etiqueta" ? c.layout.larguraMm - 2 * MARGEM_DA_ETIQUETA_MM : c.layout.larguraMm) * PT_POR_MM;
  const tabela = geometriaDaTabela({ normal: fontes.medidorNormal, negrito: fontes.medidorNegrito }, linhas, { cem: `100 ${c.base}`, porcao: c.porcaoTexto, vd: "%VD*" }, subtitulos, larguraUtil);
  const alturaDaTabela =
    2 * ALTURA.borda + ALTURA.titulo + ALTURA.linha + subtitulos.length * ALTURA.subtitulo + ALTURA.barra + (linhas.length + 1) * (tabela.alturaDaLinha + ALTURA.linha) + ALTURA.rodape;
  const lupa = c.lupa.length && c.areaDoPainelCm2 ? geometriaDaLupa(fontes.medidorNarrow, c.lupa.length, c.areaDoPainelCm2) : null;
  return { tabela, alturaDaTabela, lupa };
}

// ---------------------------------------------------------------------------
// Peças

function TabelaVertical({ c, d }: { c: ConteudoDaEtiqueta; d: DimensoesDaEtiqueta }) {
  const g = d.tabela;
  const fonte = { fontFamily: TEXTO, color: "#000000" } as const;
  const negrito = { ...fonte, fontWeight: "bold" } as const;
  const subtitulos = [...(c.porcoesPorEmbalagem ? [`Porções por embalagem: ${c.porcoesPorEmbalagem}`] : []), `Porção: ${c.porcaoTexto}${c.medidaCaseira ? ` (${c.medidaCaseira})` : ""}`];
  const linhaDeGrade = { height: g.alturaDaLinha, flexDirection: "row", alignItems: "center", borderBottomWidth: ALTURA.linha, borderColor: "#000000" } as const;
  const valor = (largura: number, borda = true) => ({ width: largura, height: "100%", justifyContent: "center", alignItems: "center", borderLeftWidth: borda ? ALTURA.linha : 0, borderColor: "#000000" }) as const;
  return (
    <View style={{ width: g.larguraPt, height: d.alturaDaTabela, borderWidth: ALTURA.borda, borderColor: "#000000", backgroundColor: "#ffffff" }}>
      <View style={{ height: ALTURA.titulo, justifyContent: "center", borderBottomWidth: ALTURA.linha, borderColor: "#000000" }}>
        <Text style={{ ...negrito, fontSize: F.titulo, textAlign: "center" }}>INFORMAÇÃO NUTRICIONAL</Text>
      </View>
      {subtitulos.map((s) => (
        <View key={s} style={{ height: ALTURA.subtitulo, justifyContent: "center", paddingHorizontal: g.margem }}>
          <Text style={{ ...fonte, fontSize: F.subtitulos }}>{s}</Text>
        </View>
      ))}
      <View style={{ height: ALTURA.barra, backgroundColor: "#000000" }} />
      <View style={linhaDeGrade}>
        <View style={{ width: g.colunas.nome }} />
        {[`100 ${c.base}`, c.porcaoTexto, "%VD*"].map((t, i) => (
          <View key={t + i} style={valor([g.colunas.cem, g.colunas.porcao, g.colunas.vd][i])}>
            <Text style={{ ...negrito, fontSize: F.titulosDasColunas }}>{t}</Text>
          </View>
        ))}
      </View>
      {c.tabela.map((l) => {
        const k = CONSTITUINTES.find((x) => x.chave === l.chave)!;
        return (
          <View key={l.chave} style={linhaDeGrade}>
            <View style={{ width: g.colunas.nome, paddingLeft: g.margem + k.indentacao * g.recuo }}>
              <Text style={{ ...fonte, fontSize: F.constituintes }}>
                {k.nome} ({k.unidade})
              </Text>
            </View>
            <View style={valor(g.colunas.cem)}>
              <Text style={{ ...fonte, fontSize: F.valores }}>{celula(l.por100)}</Text>
            </View>
            <View style={valor(g.colunas.porcao)}>
              <Text style={{ ...fonte, fontSize: F.valores }}>{celula(l.porPorcao)}</Text>
            </View>
            <View style={valor(g.colunas.vd)}>
              <Text style={{ ...fonte, fontSize: F.valores }}>{l.vd.estado === "declarado" ? l.vd.texto : ""}</Text>
            </View>
          </View>
        );
      })}
      <View style={{ height: ALTURA.rodape, justifyContent: "center", paddingHorizontal: g.margem }}>
        <Text style={{ ...fonte, fontSize: F.rodape }}>{FORMATACAO_DA_TABELA.rodapeVd}</Text>
      </View>
    </View>
  );
}

// Ícone da lupa (Anexo XVIII): círculo de 1,7Y com espessura 1,4Z, cabo de
// 1,3Y com espessura 2,6Z, elemento de conexão 1,2Z × 1,5Z, inclinação de
// 30 graus e altura total 3Y.
function IconeDaLupa({ Y, Z }: { Y: number; Z: number }) {
  const r = (1.7 * Y) / 2;
  const altura = 3 * Y;
  const largura = 2.4 * Y;
  const angulo = (30 * Math.PI) / 180;
  const dx = -Math.sin(angulo);
  const dy = Math.cos(angulo);
  const cx = largura - r - 0.2 * Y;
  const cy = r + 0.05 * Y;
  // Do círculo sai o conector e depois o cabo, para baixo e para a esquerda.
  const p0 = { x: cx + dx * r, y: cy + dy * r };
  const p1 = { x: p0.x + dx * 1.2 * Z, y: p0.y + dy * 1.2 * Z };
  const p2 = { x: p1.x + dx * 1.3 * Y, y: p1.y + dy * 1.3 * Y };
  return (
    <Svg width={largura} height={altura} viewBox={`0 0 ${largura} ${altura}`}>
      <G>
        <Circle cx={cx} cy={cy} r={r - (1.4 * Z) / 2} stroke="#000000" strokeWidth={1.4 * Z} fill="#ffffff" />
        <Line x1={p0.x} y1={p0.y} x2={p1.x} y2={p1.y} stroke="#000000" strokeWidth={1.5 * Z} />
        <Line x1={p1.x} y1={p1.y} x2={p2.x} y2={p2.y} stroke="#000000" strokeWidth={2.6 * Z} strokeLinecap="round" />
      </G>
    </Svg>
  );
}

const NOMES_DA_LUPA: Record<NutrienteDaLupa, string> = { acucares_adicionados: "AÇÚCAR\nADICIONADO", gorduras_saturadas: "GORDURA\nSATURADA", sodio: "SÓDIO" };
const ORDEM_DA_LUPA: NutrienteDaLupa[] = ["acucares_adicionados", "gorduras_saturadas", "sodio"];

function Lupa({ nutrientes, g }: { nutrientes: NutrienteDaLupa[]; g: NonNullable<DimensoesDaEtiqueta["lupa"]> }) {
  const { Y, Z, modulo, fonte } = g;
  const texto = { fontFamily: "RotuloNarrow", fontWeight: "bold", fontSize: fonte, lineHeight: 1 } as const;
  const raio = 0.5 * Y;
  return (
    <View style={{ width: g.largura, height: g.altura, borderWidth: Z, borderColor: "#000000", borderRadius: Y, padding: 2 * Z, backgroundColor: "#ffffff" }}>
      <View style={{ width: modulo.largura, height: modulo.altura, borderWidth: Z * 0.75, borderColor: "#000000", borderRadius: raio, flexDirection: "row", alignItems: "center", justifyContent: "flex-end", paddingRight: 2 * Z }}>
        <View style={{ position: "absolute", left: Z, top: 0 }}>
          <IconeDaLupa Y={Y} Z={Z} />
        </View>
        <Text style={{ ...texto, color: "#000000" }}>ALTO EM</Text>
      </View>
      {ORDEM_DA_LUPA.filter((n) => nutrientes.includes(n)).map((n) => (
        <View key={n} style={{ marginTop: 2 * Z, width: modulo.largura, height: modulo.altura, backgroundColor: "#000000", borderRadius: raio, justifyContent: "center", alignItems: "center" }}>
          <Text style={{ ...texto, color: "#ffffff", textAlign: "center" }}>{NOMES_DA_LUPA[n]}</Text>
        </View>
      ))}
    </View>
  );
}

// Marcas de corte fora da arte (A4).
function MarcasDeCorte({ x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  const t = 3 * PT_POR_MM;
  const afastamento = 1 * PT_POR_MM;
  const linhas = [
    [x - afastamento - t, y, x - afastamento, y], [x, y - afastamento - t, x, y - afastamento],
    [x + w + afastamento, y, x + w + afastamento + t, y], [x + w, y - afastamento - t, x + w, y - afastamento],
    [x - afastamento - t, y + h, x - afastamento, y + h], [x, y + h + afastamento, x, y + h + afastamento + t],
    [x + w + afastamento, y + h, x + w + afastamento + t, y + h], [x + w, y + h + afastamento, x + w, y + h + afastamento + t],
  ];
  return (
    <Svg style={{ position: "absolute", left: 0, top: 0 }} width={595.28} height={841.89}>
      {linhas.map(([x1, y1, x2, y2], i) => (
        <Line key={i} x1={x1} y1={y1} x2={x2} y2={y2} stroke="#000000" strokeWidth={0.3} />
      ))}
    </Svg>
  );
}

// ---------------------------------------------------------------------------
// Documento

const A4 = { largura: 595.28, altura: 841.89 };

export type PdfDaRotulagem = { buffer: Buffer; paginasDeEtiqueta: number; dimensoes: DimensoesDaEtiqueta };

export async function gerarPdfDaRotulagem(c: ConteudoDaEtiqueta, fontes: Fontes): Promise<PdfDaRotulagem> {
  Font.registerHyphenationCallback((palavra) => [palavra]);
  const d = dimensoes(c, fontes);
  const pecas = [
    ...Array.from({ length: c.layout.copias }, (_, i) => ({ tipo: "tabela" as const, i, w: d.tabela.larguraPt, h: d.alturaDaTabela })),
    ...(d.lupa ? Array.from({ length: c.layout.copias }, (_, i) => ({ tipo: "lupa" as const, i, w: d.lupa!.largura, h: d.lupa!.altura })) : []),
  ];
  const margem = MARGEM_DA_ETIQUETA_MM * PT_POR_MM;
  const aviso = c.rascunho ? "RASCUNHO — DADOS PENDENTES. Não usar como rótulo final." : null;
  const avisoTexto = (texto: string) => <Text style={{ fontFamily: TEXTO, fontSize: 7, color: "#b91c1c", marginBottom: 4 }}>{texto}</Text>;
  const RODAPE_DA_FONTE = 10;
  const CORPO_DO_AVISO = 5.5;
  const avisoDaFonte = (largura?: number) => (
    <Text style={{ fontFamily: TEXTO, fontSize: CORPO_DO_AVISO, lineHeight: 1.2, color: "#000000", marginTop: 3, ...(largura ? { width: largura } : {}) }}>{AVISO_DA_FONTE}</Text>
  );
  // Altura que um texto ocupa na largura da peça (com uma linha de folga
  // para a quebra por palavras), para a página nunca transbordar.
  const alturaDoTexto = (texto: string, tamanho: number, largura: number) =>
    (Math.ceil(fontes.medidorNormal.largura(texto, tamanho) / (largura * 0.9)) + 1) * tamanho * 1.2;

  let paginas: React.ReactNode[];
  if (c.layout.formato === "etiqueta") {
    // Uma página por peça, do tamanho da peça (impressão em etiqueta).
    paginas = pecas.map((p, n) => (
      <Page key={n} size={[p.tipo === "tabela" ? Math.max(c.layout.larguraMm * PT_POR_MM, p.w + 2 * margem) : p.w + 2 * margem, p.h + 2 * margem + (aviso ? 4 + alturaDoTexto(aviso, 7, p.w) : 0) + 3 + alturaDoTexto(AVISO_DA_FONTE, CORPO_DO_AVISO, p.w)]} style={{ padding: margem, backgroundColor: "#ffffff" }}>
        {aviso ? avisoTexto(aviso) : null}
        {p.tipo === "tabela" ? <TabelaVertical c={c} d={d} /> : <Lupa nutrientes={c.lupa} g={d.lupa!} />}
        {avisoDaFonte(p.w)}
      </Page>
    ));
  } else {
    // A4: as peças em linhas, quebrando de página pela altura real.
    const m = c.layout.margemMm * PT_POR_MM;
    const esp = c.layout.espacamentoMm * PT_POR_MM + (c.layout.marcasDeCorte ? 8 * PT_POR_MM : 0);
    const topo = m + (aviso ? 12 : 0);
    // A última faixa da página fica para o rodapé do aviso da fonte.
    const fundo = m + RODAPE_DA_FONTE;
    const porPagina: { tipo: "tabela" | "lupa"; x: number; y: number; w: number; h: number }[][] = [[]];
    let x = m;
    let y = topo;
    let alturaDaLinha = 0;
    for (const p of pecas) {
      if (x + p.w > A4.largura - m + 0.01) {
        x = m;
        y += alturaDaLinha + esp;
        alturaDaLinha = 0;
      }
      if (y + p.h > A4.altura - fundo + 0.01) {
        porPagina.push([]);
        x = m;
        y = topo;
        alturaDaLinha = 0;
      }
      porPagina.at(-1)!.push({ tipo: p.tipo, x, y, w: p.w, h: p.h });
      x += p.w + esp;
      alturaDaLinha = Math.max(alturaDaLinha, p.h);
    }
    paginas = porPagina.map((lista, n) => (
      <Page key={n} size="A4" style={{ backgroundColor: "#ffffff" }}>
        {aviso ? <View style={{ position: "absolute", left: m, top: m - 2 }}>{avisoTexto(aviso)}</View> : null}
        {lista.map((p, i) => (
          <View key={i} style={{ position: "absolute", left: p.x, top: p.y }}>
            {p.tipo === "tabela" ? <TabelaVertical c={c} d={d} /> : <Lupa nutrientes={c.lupa} g={d.lupa!} />}
          </View>
        ))}
        {c.layout.marcasDeCorte ? lista.map((p, i) => <MarcasDeCorte key={`m${i}`} x={p.x} y={p.y} w={p.w} h={p.h} />) : null}
        <View style={{ position: "absolute", left: m, bottom: Math.max(6, m / 2 - 4) }}>{avisoDaFonte(A4.largura - 2 * m)}</View>
      </Page>
    ));
  }

  // Lista de ingredientes e advertências: caixa alta, negrito, altura mínima
  // de 2 mm (1 mm com painel até 100 cm²) e nunca menor que a da lista (RDC
  // 727, arts. 15 e 19).
  const alturaMinimaMm = c.areaDoPainelCm2 !== null && c.areaDoPainelCm2 <= 100 ? 1 : 2;
  const proporcao = fontes.medidorNegrito.alturaDaMaiuscula(1);
  const corpo = Math.max(8, Math.ceil(((alturaMinimaMm * PT_POR_MM) / proporcao) * 10) / 10);
  const texto = { fontFamily: TEXTO, color: "#000000" } as const;

  const documento = (
    <Document title={`Rotulagem: ${c.nome}`} author="Módulo Tabela Nutricional" producer="Acompanhamento Nutricional">
      {paginas}
      <Page size="A4" style={{ padding: 40, backgroundColor: "#ffffff" }}>
        {aviso ? avisoTexto(aviso) : null}
        <Text style={{ ...texto, fontWeight: "bold", fontSize: 12 }}>{c.nome}: lista de ingredientes e advertências</Text>
        <Text style={{ ...texto, fontSize: 8, color: "#374151", marginTop: 4 }}>
          Para o painel da lista de ingredientes. As advertências ficam agrupadas logo após ou abaixo da lista (RDC 727, arts. 15 e 19). A tabela
          fica no mesmo painel da lista (RDC 429, art. 14). A lupa vai na metade superior do painel principal (RDC 429, art. 21).
        </Text>
        <Text style={{ ...texto, fontSize: corpo, marginTop: 12, lineHeight: 1.3 }}>{c.lista || "—"}</Text>
        {c.advertencias.map((a) => (
          <Text key={a} style={{ ...texto, fontWeight: "bold", fontSize: corpo, marginTop: 4 }}>
            {a.toUpperCase()}
          </Text>
        ))}
        <Text style={{ ...texto, fontSize: 8, color: "#374151", marginTop: 16, lineHeight: 1.35 }}>
          Esta etiqueta nutricional não é o rótulo completo do produto: denominação de venda, conteúdo líquido, origem, lote, prazo de validade,
          conservação e demais informações obrigatórias (RDC 727, art. 7º) não são geradas aqui. O sistema não certifica o produto perante a ANVISA.
          Imprima a 100%, sem “ajustar à página”.
        </Text>
        <Text style={{ ...texto, fontSize: 7, color: "#6b7280", marginTop: 16 }}>{c.rodape}</Text>
        {avisoDaFonte()}
      </Page>
      <Page size="A4" style={{ padding: 40, backgroundColor: "#ffffff" }}>
        <Text style={{ ...texto, fontWeight: "bold", fontSize: 12 }}>Memória técnica de cálculo</Text>
        <Text style={{ ...texto, fontSize: 7, color: "#6b7280", marginBottom: 8 }}>Documento técnico, distinto da etiqueta destinada ao consumidor.</Text>
        {c.memoria.map((linha, i) => (
          <Text key={i} style={{ ...texto, fontSize: 7.5, lineHeight: 1.3 }}>
            {linha}
          </Text>
        ))}
        <Text style={{ ...texto, fontSize: 7, color: "#6b7280", marginTop: 12 }}>{c.rodape}</Text>
        {avisoDaFonte()}
      </Page>
    </Document>
  );
  const buffer = await renderToBuffer(documento);
  return { buffer: Buffer.from(buffer), paginasDeEtiqueta: paginas.length, dimensoes: d };
}

