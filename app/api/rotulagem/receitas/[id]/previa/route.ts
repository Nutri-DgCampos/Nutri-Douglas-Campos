import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { previaEmPdf } from "@/lib/servidor/rotulagemVersoes";

export const runtime = "nodejs";
export const maxDuration = 60;

type Parametros = { params: Promise<{ id: string }> };

// Prévia em PDF do rascunho gravado (mesmo motor e layout da emissão; com
// pendências, marcada como rascunho). Não grava nada.
export async function GET(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Receita não encontrada.", 404);
  const r = await previaEmPdf(id);
  if ("erro" in r) return recusar(r.erro, 409);
  return new NextResponse(new Uint8Array(r.buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": 'inline; filename="previa-rotulagem.pdf"', "Cache-Control": "private, no-store" },
  });
}
