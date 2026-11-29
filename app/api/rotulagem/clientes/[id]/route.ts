import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { RotulagemInvalida, alterarCliente } from "@/lib/servidor/rotulagem";

export const runtime = "nodejs";

type Parametros = { params: Promise<{ id: string }> };

// Editar, arquivar ou desarquivar um cliente. Arquivar não apaga receitas nem
// versões.
export async function PUT(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Cliente não encontrado.", 404);
  try {
    const ok = await alterarCliente(id, (await request.json().catch(() => null)) ?? {});
    return ok ? NextResponse.json({ ok: true }) : recusar("Cliente não encontrado.", 404);
  } catch (erro) {
    if (erro instanceof RotulagemInvalida) return recusar(erro.message, 400);
    throw erro;
  }
}
