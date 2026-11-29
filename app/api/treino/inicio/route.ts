import { NextResponse } from "next/server";
import { exigirEducadorDoTreino, indicadoresDoEducador } from "@/lib/servidor/treinoInicio";

export const runtime = "nodejs";

// Indicadores do início do profissional do Treino (escopo da sessão).
export async function GET(request: Request) {
  const profissional = await exigirEducadorDoTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  return NextResponse.json(await indicadoresDoEducador(profissional), { headers: { "Cache-Control": "private, no-store" } });
}
