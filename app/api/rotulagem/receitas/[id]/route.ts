import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { RevisaoDesatualizada, RotulagemInvalida, alterarReceita, avaliarReceita, lerReceita, salvarReceita } from "@/lib/servidor/rotulagem";
import { listarVersoes } from "@/lib/servidor/rotulagemVersoes";

export const runtime = "nodejs";

type Parametros = { params: Promise<{ id: string }> };

// GET: a receita gravada, a avaliação calculada aqui (tabela, lupa,
// declarações e pendências) e as versões finalizadas.
export async function GET(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  const receita = UUID.test(id) ? await lerReceita(id) : null;
  if (!receita) return recusar("Receita não encontrada.", 404);
  const [avaliacao, versoes] = await Promise.all([avaliarReceita(receita.dados), listarVersoes(id)]);
  return NextResponse.json({ receita, avaliacao, versoes }, { headers: { "Cache-Control": "private, no-store" } });
}

// PUT: salvar o rascunho (controle de revisão). Devolve a avaliação nova.
export async function PUT(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Receita não encontrada.", 404);
  try {
    const gravado = await salvarReceita(id, (await request.json().catch(() => null)) ?? {});
    if (!gravado) return recusar("Receita não encontrada.", 404);
    const receita = await lerReceita(id);
    return NextResponse.json({ ...gravado, avaliacao: await avaliarReceita(receita!.dados) });
  } catch (erro) {
    if (erro instanceof RotulagemInvalida) return recusar(erro.message, 400);
    if (erro instanceof RevisaoDesatualizada) return recusar(erro.message, 409);
    throw erro;
  }
}

// PATCH { acao: arquivar | desarquivar | duplicar }.
export async function PATCH(request: Request, { params }: Parametros) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Receita não encontrada.", 404);
  try {
    const r = await alterarReceita(contexto.usuarioId, id, ((await request.json().catch(() => null)) ?? {}).acao);
    return r ? NextResponse.json(r) : recusar("Receita não encontrada.", 404);
  } catch (erro) {
    if (erro instanceof RotulagemInvalida) return recusar(erro.message, 400);
    throw erro;
  }
}
