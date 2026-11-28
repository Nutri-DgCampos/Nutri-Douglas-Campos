import { NextResponse } from "next/server";
import { obterPool } from "@/lib/servidor/banco";
import { UUID } from "@/lib/servidor/dietas";
import { recusar } from "@/lib/servidor/http";
import { exigirProfissionalDeTreino, podeAcompanharAluno } from "@/lib/servidor/treinoAcesso";

export const runtime = "nodejs";

type Parametros = { params: Promise<{ id: string }> };

// Estrela do editor de treinos (SPEC 24/11/2026, seção 12): o lembrete
// importante da anamnese do Treino, só do próprio profissional (nota
// privada: ficha compartilhada não mostra o lembrete de outro autor). O
// mais recente não vazio, de ficha não arquivada; nunca da Nutrição nem do
// cadastro. Somente leitura; não vai para a IA, o aluno ou o PDF.
export async function GET(request: Request, { params }: Parametros) {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const { id } = await params;
  if (!UUID.test(id) || !(await podeAcompanharAluno(profissional, id))) return recusar("Aluno não encontrado.", 404);
  const r = await obterPool().query<{ anamnese_id: string; titulo: string | null; texto: string; atualizado_em: string }>(
    `select id as anamnese_id, titulo, btrim(lembrete) as texto, coalesce(lembrete_em, atualizado_em) as atualizado_em
       from public.anamneses
      where patient_id = $1 and modulo = 'treino' and criado_por = $2 and arquivado_em is null and btrim(coalesce(lembrete, '')) <> ''
      order by lembrete_em desc nulls last, atualizado_em desc, id desc
      limit 1`,
    [id, profissional.usuarioId]
  );
  const l = r.rows[0];
  return NextResponse.json(
    { lembrete: l ? { texto: l.texto, anamneseId: l.anamnese_id, titulo: l.titulo || "Anamnese do treino", atualizadoEm: l.atualizado_em } : null },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}
