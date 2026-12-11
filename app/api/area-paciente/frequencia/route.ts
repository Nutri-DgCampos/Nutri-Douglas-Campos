import { NextResponse } from "next/server";
import { avisoDeFrequencia, frequenciaValida } from "@/lib/frequenciaRelatorios";
import { obterPool } from "@/lib/servidor/banco";
import { recusarAlunoDoTreino } from "@/lib/servidor/clinica";
import { origemPermitida, recusar } from "@/lib/servidor/http";
import { dispararFilaProfissional } from "@/lib/servidor/pushProfissional";
import { obterContexto } from "@/lib/servidor/sessao";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Frequência dos relatórios no pedido de renovação (SPEC 09/12/2026).
//
// O paciente escolhe Semanal, Quinzenal ou Mensal ao pedir a renovação e
// pode trocar enquanto o pedido está pendente. As regras de antes não mudam:
// a frequência pedida passa a valer no próximo ciclo, quando o nutricionista
// publica a nova dieta; pagamento e condições comerciais seguem à parte.
//
// Cada troca efetiva (valor salvo diferente do anterior persistido) gera um
// aviso aos nutricionistas, na mesma transação. Escolher a mesma frequência
// não avisa. A "chave" identifica o pedido: repetir a requisição não duplica.

async function pacienteConectado(request: Request) {
  if (!origemPermitida(request)) return recusar("Origem não permitida.", 403);
  const contexto = await obterContexto();
  if (!contexto) return recusar("Usuário não autenticado.", 401);
  if (!contexto.pacienteId) return recusar("Somente pacientes alteram a frequência dos relatórios.", 403);
  return recusarAlunoDoTreino(contexto) ?? contexto.pacienteId;
}

async function estado(pacienteId: string) {
  const r = await obterPool().query<{ atual: string | null; pedido_id: string | null; pedida: string | null }>(
    `select p.plan as atual, r.id as pedido_id, r.requested_plan as pedida
       from public.patients p
       left join lateral (select id, requested_plan from public.renewal_requests
                           where patient_id = p.id and status = 'pendente' order by created_at desc limit 1) r on true
      where p.id = $1 and p.educador_dono_id is null`,
    [pacienteId]
  );
  const l = r.rows[0];
  if (!l) return null;
  return {
    atual: frequenciaValida(l.atual),
    pedido: l.pedido_id ? { id: l.pedido_id, frequencia: frequenciaValida(l.pedida) } : null,
  };
}

export async function GET(request: Request) {
  const pacienteId = await pacienteConectado(request);
  if (pacienteId instanceof NextResponse) return pacienteId;
  const e = await estado(pacienteId);
  return e ? NextResponse.json(e, { headers: { "Cache-Control": "no-store" } }) : recusar("Paciente não encontrado.", 404);
}

export async function POST(request: Request) {
  const pacienteId = await pacienteConectado(request);
  if (pacienteId instanceof NextResponse) return pacienteId;

  const dados = await request.json().catch(() => null);
  const nova = frequenciaValida(dados?.frequencia);
  const chave = typeof dados?.chave === "string" && UUID.test(dados.chave) ? dados.chave : null;
  if (!nova) return recusar("Escolha Semanal, Quinzenal ou Mensal.", 400);
  if (!chave) return recusar("Pedido sem identificação.", 400);

  const cliente = await obterPool().connect();
  let avisou = false;
  try {
    await cliente.query("begin");
    // Um pedido por vez por paciente (cliques repetidos e duas abas).
    const paciente = await cliente.query<{ name: string; plan: string | null; initial_weight: string | null }>(
      "select name, plan, initial_weight from public.patients where id = $1 and educador_dono_id is null for update",
      [pacienteId]
    );
    if (!paciente.rows[0]) {
      await cliente.query("rollback");
      return recusar("Paciente não encontrado.", 404);
    }
    const pedido = await cliente.query<{ id: string; requested_plan: string | null }>(
      "select id, requested_plan from public.renewal_requests where patient_id = $1 and status = 'pendente' order by created_at desc limit 1 for update",
      [pacienteId]
    );

    // Valor anterior persistido: o do pedido pendente ou o do cadastro.
    const anterior = frequenciaValida(pedido.rows[0]?.requested_plan) ?? frequenciaValida(paciente.rows[0].plan);
    let pedidoId = pedido.rows[0]?.id ?? null;

    if (!pedidoId) {
      // Pedido de renovação, como o cartão já fazia (último peso informado).
      const criado = await cliente.query<{ id: string }>(
        `insert into public.renewal_requests (patient_id, cycle_id, last_weight, requested_plan, status)
         values ($1,
                 (select id from public.diet_cycles where patient_id = $1 and status = 'ativo' limit 1),
                 coalesce((select weight from public.patient_reports where patient_id = $1 and weight is not null order by created_at desc limit 1), $2::numeric),
                 $3, 'pendente')
         returning id`,
        [pacienteId, paciente.rows[0].initial_weight, nova]
      );
      pedidoId = criado.rows[0].id;
    } else if (anterior !== nova) {
      await cliente.query("update public.renewal_requests set requested_plan = $2 where id = $1", [pedidoId, nova]);
    }

    if (anterior && anterior !== nova) {
      const r = await cliente.query(
        `insert into public.notificacoes_profissionais
           (usuario_id, patient_id, tipo, titulo, corpo, destino, referencia_id, dedup_key)
         select pr.id, $1, 'frequencia', $2, $3, $4, $5, 'frequencia:' || $6 || ':' || pr.id
           from public.profiles pr where pr.role = 'nutricionista'
         on conflict (dedup_key) do nothing`,
        [pacienteId, paciente.rows[0].name, avisoDeFrequencia(paciente.rows[0].name, anterior, nova), `/pacientes/${pacienteId}`, pedidoId, chave]
      );
      avisou = (r.rowCount ?? 0) > 0;
    }

    await cliente.query("commit");
  } catch (erro) {
    await cliente.query("rollback").catch(() => undefined);
    console.error("Erro ao salvar a frequência dos relatórios:", erro instanceof Error ? erro.message : erro);
    return recusar("Não foi possível salvar a frequência dos relatórios. Tente novamente.", 500);
  } finally {
    cliente.release();
  }

  if (avisou) dispararFilaProfissional();
  return NextResponse.json(await estado(pacienteId));
}
