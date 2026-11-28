import { NextResponse } from "next/server";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { contatoDoRelatorioNutricional } from "@/lib/servidor/whatsappRelatorios";

export const runtime = "nodejs";

// Prepara o atalho de WhatsApp de um relatório não enviado (SPEC 24/11/2026):
// confere de novo a situação no servidor e devolve a mensagem e o link
// prontos. Não envia nada e não altera o relatório.
// ?ciclo=<id do ciclo>&semana=<segunda prevista, AAAA-MM-DD>
export async function GET(request: Request) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const url = new URL(request.url);
  const contato = await contatoDoRelatorioNutricional(url.searchParams.get("ciclo") ?? "", url.searchParams.get("semana") ?? "");
  if (!contato) return recusar("Relatório não encontrado.", 404);
  return NextResponse.json(contato, { headers: { "Cache-Control": "private, no-store" } });
}
