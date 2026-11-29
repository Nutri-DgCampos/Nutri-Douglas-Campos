import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { RotulagemInvalida, criarReceita, listarReceitas } from "@/lib/servidor/rotulagem";

export const runtime = "nodejs";

// Produtos e receitas do Módulo Tabela Nutricional (só o nutricionista).
// ?busca=&cliente=&arquivadas=1
export async function GET(request: Request) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const p = new URL(request.url).searchParams;
  const cliente = p.get("cliente");
  const receitas = await listarReceitas({
    busca: (p.get("busca") ?? "").slice(0, 100) || undefined,
    clienteId: cliente && UUID.test(cliente) ? cliente : null,
    arquivadas: p.get("arquivadas") === "1",
  });
  return NextResponse.json({ receitas }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  try {
    return NextResponse.json({ id: await criarReceita(contexto.usuarioId, (await request.json().catch(() => null)) ?? {}) });
  } catch (erro) {
    if (erro instanceof RotulagemInvalida) return recusar(erro.message, 400);
    throw erro;
  }
}
