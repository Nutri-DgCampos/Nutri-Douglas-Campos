import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { EmissaoRecusada, revogar } from "@/lib/servidor/rotulagemVersoes";

export const runtime = "nodejs";

type Parametros = { params: Promise<{ id: string }> };

// Revogar uma versão: o registro e o PDF ficam, com a situação e o motivo.
export async function PATCH(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Versão não encontrada.", 404);
  const dados = (await request.json().catch(() => null)) ?? {};
  if (dados.acao !== "revogar") return recusar("Ação inválida.", 400);
  try {
    return (await revogar(contexto.usuarioId, id, dados.motivo)) ? NextResponse.json({ ok: true }) : recusar("Versão não encontrada ou já revogada.", 404);
  } catch (erro) {
    if (erro instanceof EmissaoRecusada) return recusar(erro.message, 400);
    throw erro;
  }
}
