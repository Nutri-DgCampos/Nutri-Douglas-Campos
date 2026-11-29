import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { EmissaoRecusada, finalizar } from "@/lib/servidor/rotulagemVersoes";

export const runtime = "nodejs";
export const maxDuration = 60;

type Parametros = { params: Promise<{ id: string }> };

// Finalizar: nova versão imutável com o PDF emitido. { revisao } da receita
// gravada que o nutricionista conferiu.
export async function POST(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Receita não encontrada.", 404);
  const dados = (await request.json().catch(() => null)) ?? {};
  try {
    return NextResponse.json(await finalizar(contexto.usuarioId, id, dados.revisao));
  } catch (erro) {
    if (erro instanceof EmissaoRecusada) return recusar(erro.message, 409);
    console.error("Erro ao finalizar a rotulagem:", erro instanceof Error ? erro.message : erro);
    return recusar("Não foi possível emitir a versão. Nada foi registrado; tente de novo.", 500);
  }
}
