import { NextResponse } from "next/server";
import { recusar } from "@/lib/servidor/http";
import { destinatariosDoEducador, enviarMensagemAosAlunos, EnvioEmAndamento, exigirEducadorDoTreino, MensagemInvalida } from "@/lib/servidor/treinoInicio";

export const runtime = "nodejs";
export const maxDuration = 60;

// Mensagem personalizada do profissional do Treino aos SEUS alunos ativos com
// notificações (destinatários calculados no servidor). GET: quantos receberiam.
export async function GET(request: Request) {
  const profissional = await exigirEducadorDoTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  return NextResponse.json(await destinatariosDoEducador(profissional), { headers: { "Cache-Control": "private, no-store" } });
}

export async function POST(request: Request) {
  const profissional = await exigirEducadorDoTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const dados = (await request.json().catch(() => null)) ?? {};
  try {
    return NextResponse.json(await enviarMensagemAosAlunos(profissional, dados.mensagem));
  } catch (erro) {
    if (erro instanceof MensagemInvalida) return recusar(erro.message, 400);
    if (erro instanceof EnvioEmAndamento) return recusar(erro.message, 409);
    console.error("Erro na notificação do Treino:", erro instanceof Error ? erro.message : erro);
    return recusar("Não foi possível enviar as notificações agora.", 500);
  }
}
