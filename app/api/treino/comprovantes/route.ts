import { NextResponse } from "next/server";
import { comprovantesAConferir, exigirEducadorDoTreino } from "@/lib/servidor/treinoInicio";

export const runtime = "nodejs";

// Contratos do profissional com comprovante a conferir.
export async function GET(request: Request) {
  const profissional = await exigirEducadorDoTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  return NextResponse.json({ contratos: await comprovantesAConferir(profissional) }, { headers: { "Cache-Control": "private, no-store" } });
}
