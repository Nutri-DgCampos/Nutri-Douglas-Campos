import { NextResponse } from "next/server";
import {
  AvisoRecusado,
  abrirAvisoDeTreino,
  adiarAvisoDeTreino,
  confirmarAvisoDeTreino,
  conferirSenhaDoAluno,
  prepararAvisoDeTreino,
} from "@/lib/servidor/avisosTreino";
import { UUID } from "@/lib/servidor/dietas";
import { recusar } from "@/lib/servidor/http";
import { exigirProfissionalDeTreino } from "@/lib/servidor/treinoAcesso";

export const runtime = "nodejs";

// Ações do aviso de treino disponível pelo WhatsApp (SPEC 08/12/2026), no
// padrão de Dietas: preparar, conferir_senha, abrir, adiar e confirmar.
// Autorização do Treino (profissional que acompanha o aluno). Senha e texto
// da mensagem nunca são gravados nem vão para os logs.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Aviso inválido.", 400);
  const dados = await request.json().catch(() => null);
  const acao = dados?.acao;

  try {
    if (acao === "preparar") {
      const c = await prepararAvisoDeTreino(profissional, id);
      return c ? NextResponse.json(c, { headers: { "Cache-Control": "no-store" } }) : recusar("Aviso não encontrado.", 404);
    }
    if (acao === "conferir_senha") {
      const senha = typeof dados?.senha === "string" ? dados.senha : "";
      return NextResponse.json({ valida: await conferirSenhaDoAluno(profissional, id, senha) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (acao === "abrir") return NextResponse.json(await abrirAvisoDeTreino(profissional, id));
    if (acao === "adiar") {
      return (await adiarAvisoDeTreino(profissional, id)) ? NextResponse.json({ estado: "pendente" }) : recusar("Aviso não encontrado ou já concluído.", 409);
    }
    if (acao === "confirmar") {
      const prescricaoId = typeof dados?.prescricaoId === "string" && UUID.test(dados.prescricaoId) ? dados.prescricaoId : "";
      if (!prescricaoId) return recusar("Informe a versão apresentada.", 400);
      return NextResponse.json(await confirmarAvisoDeTreino(profissional, id, prescricaoId));
    }
    return recusar("Ação inválida.", 400);
  } catch (erro) {
    if (erro instanceof AvisoRecusado) return NextResponse.json({ erro: erro.message, motivo: erro.motivo }, { status: erro.status });
    console.error("Erro no aviso de treino pelo WhatsApp:", id, acao, erro instanceof Error ? erro.message : String(erro));
    return recusar("Não foi possível concluir. Tente novamente.", 500);
  }
}
