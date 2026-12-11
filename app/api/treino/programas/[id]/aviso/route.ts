import { NextResponse } from "next/server";
import { avisoDoPrograma } from "@/lib/servidor/avisosTreino";
import { UUID } from "@/lib/servidor/dietas";
import { recusar } from "@/lib/servidor/http";
import { exigirProfissionalDeTreino } from "@/lib/servidor/treinoAcesso";

export const runtime = "nodejs";

// Aviso pelo WhatsApp da última versão publicada do programa (SPEC
// 08/12/2026): o editor mostra o estado ao abrir ou recarregar. Sem versão
// publicada (só rascunho): aviso null.
export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Treino inválido.", 400);
  return NextResponse.json({ aviso: await avisoDoPrograma(profissional, id) }, { headers: { "Cache-Control": "no-store" } });
}
