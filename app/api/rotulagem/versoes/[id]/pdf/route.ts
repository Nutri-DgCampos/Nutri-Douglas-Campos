import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { pdfDaVersao } from "@/lib/servidor/rotulagemVersoes";

export const runtime = "nodejs";

type Parametros = { params: Promise<{ id: string }> };

// Reimpressão: o arquivo exato emitido na versão (conferido pelo hash).
export async function GET(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Versão não encontrada.", 404);
  const r = await pdfDaVersao(id);
  if ("erro" in r) return recusar(r.erro, r.status);
  const baixar = new URL(request.url).searchParams.get("baixar") === "1";
  return new NextResponse(new Uint8Array(r.buffer), {
    headers: { "Content-Type": "application/pdf", "Content-Disposition": `${baixar ? "attachment" : "inline"}; filename="${r.nome}"`, "Cache-Control": "private, no-store" },
  });
}
