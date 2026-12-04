import { after, NextResponse } from "next/server";
import { obterPool } from "@/lib/servidor/banco";
import { origemPermitida, recusar } from "@/lib/servidor/http";
import { obterContexto } from "@/lib/servidor/sessao";
import { profissionalDeTreino, podeAcompanharAluno } from "@/lib/servidor/treinoAcesso";
import { LEITURA_INTERROMPIDA_MINUTOS, analisarTreino } from "@/lib/servidor/treinos";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Refaz a leitura de um treino (por exemplo, depois de uma falha), sem novo
// upload. Vale para o próprio paciente e para os profissionais do Treino que
// o acompanham. Leitura em andamento não é disparada de novo (a não ser que
// tenha sido interrompida há mais de 10 minutos).
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  if (!origemPermitida(request)) {
    return recusar("Origem não permitida.", 403);
  }

  const contexto = await obterContexto();

  if (!contexto) {
    return recusar("Usuário não autenticado.", 401);
  }

  const { id } = await params;

  if (!UUID.test(id)) {
    return recusar("Treino inválido.", 400);
  }

  const resultado = await obterPool().query<{ patient_id: string; status: string; em_andamento: boolean }>(
    `select patient_id, status,
            (status = 'processando' and processando_desde is not null
              and processando_desde >= now() - make_interval(mins => $2)) as em_andamento
       from public.treinos where id = $1`,
    [id, LEITURA_INTERROMPIDA_MINUTOS]
  );

  const treino = resultado.rows[0];

  const profissional = await profissionalDeTreino(contexto);
  const autorizado =
    treino &&
    (treino.patient_id === contexto.pacienteId ||
      (profissional !== null && (await podeAcompanharAluno(profissional, treino.patient_id))));

  if (!autorizado) {
    return recusar("Treino não encontrado.", 404);
  }

  if (treino.em_andamento) {
    return recusar("O treino já está sendo lido.", 409);
  }

  after(() => analisarTreino(id));

  return NextResponse.json({ sucesso: true }, { status: 202 });
}
