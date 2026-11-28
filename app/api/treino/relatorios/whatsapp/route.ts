import { NextResponse } from "next/server";
import { recusar } from "@/lib/servidor/http";
import { exigirProfissionalDeTreino } from "@/lib/servidor/treinoAcesso";
import { contatoDaAtencaoDoTreino } from "@/lib/servidor/whatsappRelatorios";

export const runtime = "nodejs";

// Prepara o atalho de WhatsApp de um aluno da lista de atenção com a causa
// "sem registros" (SPEC 24/11/2026). Exige o vínculo ativo com o profissional
// (ou o administrador). Não envia nada e não altera a lista.
// ?aluno=<patient_id>&modalidade=<musculacao|corrida|ciclismo>
export async function GET(request: Request) {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const url = new URL(request.url);
  const contato = await contatoDaAtencaoDoTreino(profissional, url.searchParams.get("aluno") ?? "", url.searchParams.get("modalidade") ?? "");
  if (!contato) return recusar("Aluno não encontrado.", 404);
  return NextResponse.json(contato, { headers: { "Cache-Control": "private, no-store" } });
}
