import { NextResponse } from "next/server";
import { EncerramentoInvalido, etapaFinalDaNutricao, salvarDecisaoDaNutricao } from "@/lib/servidor/encerramentoNutricao";
import { origemPermitida, recusar } from "@/lib/servidor/http";
import { obterContexto } from "@/lib/servidor/sessao";

export const runtime = "nodejs";

// Etapa final da Nutrição (SPEC Renovação e encerramento, 24/11/2026):
// situação do último relatório e da decisão de renovação do paciente
// conectado. O ciclo é sempre o ativo dele; nada vem da tela.
async function pacienteDaNutricao(request: Request) {
  if (!origemPermitida(request)) return recusar("Origem não permitida.", 403);
  const contexto = await obterContexto();
  if (!contexto) return recusar("Usuário não autenticado.", 401);
  if (!contexto.pacienteId || contexto.somenteTreino) return recusar("Somente pacientes da Nutrição.", 403);
  return contexto.pacienteId;
}

export async function GET(request: Request) {
  const pacienteId = await pacienteDaNutricao(request);
  if (pacienteId instanceof NextResponse) return pacienteId;
  return NextResponse.json(await etapaFinalDaNutricao(pacienteId));
}

// Salva ou troca a intenção ("renovar" ou "nao_renovar") antes do envio.
export async function PUT(request: Request) {
  const pacienteId = await pacienteDaNutricao(request);
  if (pacienteId instanceof NextResponse) return pacienteId;
  const corpo = (await request.json().catch(() => ({}))) as { decisao?: unknown };
  try {
    return NextResponse.json(await salvarDecisaoDaNutricao(pacienteId, corpo?.decisao));
  } catch (erro) {
    if (erro instanceof EncerramentoInvalido) return recusar(erro.message, 409);
    console.error("Erro ao salvar a decisão de renovação:", erro);
    return recusar("Não foi possível salvar sua escolha.", 500);
  }
}
