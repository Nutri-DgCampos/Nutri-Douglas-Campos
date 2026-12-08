import { NextResponse } from "next/server";
import { avisosAbertos } from "@/lib/servidor/avisosDieta";
import { exigirNutricionista } from "@/lib/servidor/http";

export const runtime = "nodejs";

// Avisos de dieta disponível ainda não confirmados (SPEC 05/12/2026), para a
// lista de pendências da tela Dietas. Sem dados de acesso aqui.
export async function GET(request: Request) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  return NextResponse.json({ avisos: await avisosAbertos() }, { headers: { "Cache-Control": "no-store" } });
}
