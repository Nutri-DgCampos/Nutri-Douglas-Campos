import { NextResponse } from "next/server";
import {
  AvisoRecusado,
  abrirAviso,
  adiarAviso,
  confirmarAviso,
  conferirSenhaProvisoria,
  prepararAviso,
} from "@/lib/servidor/avisosDieta";
import { UUID } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";

export const runtime = "nodejs";

// Ações do aviso de dieta disponível pelo WhatsApp (SPEC 05/12/2026):
// - preparar: dados da conferência (nome, telefone, e-mail do login,
//   dieta, estado do acesso e pendências do cadastro);
// - conferir_senha: confere a senha provisória digitada (nada é gravado);
// - abrir: registra a abertura do WhatsApp (aguardando confirmação);
// - adiar: "Ainda não enviei";
// - confirmar: envio informado pelo nutricionista (idempotente).
// A senha e o texto da mensagem nunca são gravados nem vão para os logs.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Aviso inválido.", 400);

  const dados = await request.json().catch(() => null);
  const acao = dados?.acao;

  try {
    if (acao === "preparar") {
      const conferencia = await prepararAviso(id);
      return conferencia
        ? NextResponse.json(conferencia, { headers: { "Cache-Control": "no-store" } })
        : recusar("Aviso não encontrado.", 404);
    }
    if (acao === "conferir_senha") {
      const senha = typeof dados?.senha === "string" ? dados.senha : "";
      return NextResponse.json({ valida: await conferirSenhaProvisoria(id, senha) }, { headers: { "Cache-Control": "no-store" } });
    }
    if (acao === "abrir") return NextResponse.json(await abrirAviso(id, contexto.usuarioId));
    if (acao === "adiar") {
      return (await adiarAviso(id)) ? NextResponse.json({ estado: "pendente" }) : recusar("Aviso não encontrado ou já concluído.", 409);
    }
    if (acao === "confirmar") {
      const entregaId = typeof dados?.entregaId === "string" && UUID.test(dados.entregaId) ? dados.entregaId : "";
      if (!entregaId) return recusar("Informe a dieta apresentada.", 400);
      return NextResponse.json(await confirmarAviso(id, entregaId, contexto.usuarioId));
    }
    return recusar("Ação inválida.", 400);
  } catch (erro) {
    if (erro instanceof AvisoRecusado) {
      return NextResponse.json({ erro: erro.message, motivo: erro.motivo }, { status: erro.status });
    }
    // Só o identificador: nada da mensagem nem de credenciais.
    console.error("Erro no aviso de dieta pelo WhatsApp:", id, acao, erro instanceof Error ? erro.message : String(erro));
    return recusar("Não foi possível concluir. Tente novamente.", 500);
  }
}
