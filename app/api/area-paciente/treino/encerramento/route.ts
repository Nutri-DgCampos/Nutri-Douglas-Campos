import { NextResponse } from "next/server";
import { alunoConectado } from "@/lib/servidor/alunoConectado";
import { recusar } from "@/lib/servidor/http";
import { EncerramentoDoTreinoInvalido, encerramentosDoAluno, enviarEncerramento } from "@/lib/servidor/treinoEncerramentos";

export const runtime = "nodejs";

// Encerramento do plano de treino (SPEC Renovação e encerramento,
// 24/11/2026): formulários pendentes e enviados do aluno conectado.
export async function GET(request: Request) {
  const pacienteId = await alunoConectado(request);
  if (pacienteId instanceof NextResponse) return pacienteId;
  return NextResponse.json(await encerramentosDoAluno(pacienteId));
}

// Observações e decisão, enviadas juntas. Uma resposta por contrato.
export async function POST(request: Request) {
  const pacienteId = await alunoConectado(request);
  if (pacienteId instanceof NextResponse) return pacienteId;
  try {
    await enviarEncerramento(pacienteId, (await request.json().catch(() => ({}))) ?? {});
    return NextResponse.json(await encerramentosDoAluno(pacienteId));
  } catch (erro) {
    if (erro instanceof EncerramentoDoTreinoInvalido) return recusar(erro.message, 409);
    console.error("Erro ao enviar o encerramento do Treino:", erro);
    return recusar("Não foi possível enviar. Suas observações continuam aqui; tente de novo.", 500);
  }
}
