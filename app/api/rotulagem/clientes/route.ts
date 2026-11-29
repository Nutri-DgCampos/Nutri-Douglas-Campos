import { NextResponse } from "next/server";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { RotulagemInvalida, criarCliente, listarClientes } from "@/lib/servidor/rotulagem";

export const runtime = "nodejs";

// Clientes comerciais do Módulo Tabela Nutricional (só o nutricionista).
export async function GET(request: Request) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const arquivados = new URL(request.url).searchParams.get("arquivados") === "1";
  return NextResponse.json({ clientes: await listarClientes(arquivados) }, { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  try {
    return NextResponse.json({ id: await criarCliente(contexto.usuarioId, (await request.json().catch(() => null)) ?? {}) });
  } catch (erro) {
    if (erro instanceof RotulagemInvalida) return recusar(erro.message, 400);
    throw erro;
  }
}
