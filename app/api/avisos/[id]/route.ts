import { NextResponse } from "next/server";
import { marcarAvisoComoVisto } from "@/lib/servidor/avisos";
import { recusar } from "@/lib/servidor/http";
import { exigirProfissionalDeTreino } from "@/lib/servidor/treinoAcesso";

export const runtime = "nodejs";

type Parametros = { params: Promise<{ id: string }> };

// "Marcar como visto" no sino (SPEC 24/11/2026): { acao: "marcar_como_visto" }.
// O usuário vem da sessão; só a leitura do próprio aviso muda (nada de
// título, destino, destinatário etc.). Aviso inexistente ou de outra conta
// recebem a mesma resposta. Não redireciona nem abre o destino.
export async function PATCH(request: Request, { params }: Parametros) {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const corpo = await request.json().catch(() => null);
  if (!corpo || typeof corpo !== "object" || corpo.acao !== "marcar_como_visto") return recusar("Ação inválida.", 400);
  const resultado = await marcarAvisoComoVisto(profissional.usuarioId, (await params).id);
  if (!resultado) return recusar("Aviso não encontrado.", 404);
  return NextResponse.json(resultado, { headers: { "Cache-Control": "no-store" } });
}
