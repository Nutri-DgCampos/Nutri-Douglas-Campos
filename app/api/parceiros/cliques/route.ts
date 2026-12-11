import { NextResponse } from "next/server";
import { linkDoParceiro, mesValido } from "@/lib/parceiros";
import { obterPool } from "@/lib/servidor/banco";
import { exigirNutricionista, origemPermitida, recusar } from "@/lib/servidor/http";
import { obterContexto } from "@/lib/servidor/sessao";

export const runtime = "nodejs";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Registra um toque no telefone de um parceiro (SPEC 08/12/2026). O id vem
// do aparelho, um por acionamento: o reenvio técnico da mesma requisição não
// duplica; cada novo toque conta. Só paciente, só parceiro com telefone
// válido de WhatsApp. A hora é a do servidor.
export async function POST(request: Request) {
  if (!origemPermitida(request)) return recusar("Origem não permitida.", 403);
  const contexto = await obterContexto();
  if (!contexto) return recusar("Usuário não autenticado.", 401);
  if (!contexto.pacienteId) return recusar("Somente pacientes registram cliques.", 403);

  const dados = await request.json().catch(() => null);
  const id = typeof dados?.id === "string" && UUID.test(dados.id) ? dados.id : null;
  const parceiroId = typeof dados?.parceiroId === "string" && UUID.test(dados.parceiroId) ? dados.parceiroId : null;
  if (!id || !parceiroId) return recusar("Clique inválido.", 400);

  const parceiro = await obterPool().query<{ contato: string | null }>("select contato from public.parceiros where id = $1", [parceiroId]);
  if (!parceiro.rows[0]) return recusar("Parceiro não encontrado.", 404);
  if (!linkDoParceiro(parceiro.rows[0].contato)) return recusar("O parceiro não tem telefone válido.", 400);

  const r = await obterPool().query(
    `insert into public.parceiros_cliques (id, parceiro_id, patient_id) values ($1, $2, $3)
     on conflict (id) do nothing`,
    [id, parceiroId, contexto.pacienteId]
  );
  return NextResponse.json({ registrado: (r.rowCount ?? 0) > 0 }, { status: (r.rowCount ?? 0) > 0 ? 201 : 200 });
}

// Total de cliques do mês (padrão: o mês atual em Brasília), para o bloco
// "Acesso ao aplicativo". Só o nutricionista e só pacientes da clínica;
// valor agregado. ?mes=AAAA-MM consulta meses anteriores (histórico).
export async function GET(request: Request) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;
  const pedido = new URL(request.url).searchParams.get("mes");
  if (pedido !== null && !mesValido(pedido)) return recusar("Mês inválido.", 400);

  const r = await obterPool().query<{ mes: string; total: number }>(
    `with mes as (
       select coalesce(to_date($1, 'YYYY-MM'), date_trunc('month', now() at time zone 'America/Sao_Paulo')::date) as inicio
     )
     select to_char(mes.inicio, 'YYYY-MM') as mes,
            (select count(*)::int from public.parceiros_cliques c
              where (c.clicado_em at time zone 'America/Sao_Paulo') >= mes.inicio
                and (c.clicado_em at time zone 'America/Sao_Paulo') < mes.inicio + interval '1 month'
                and not exists (select 1 from public.patients p where p.id = c.patient_id and p.educador_dono_id is not null)) as total
       from mes`,
    [pedido]
  );
  return NextResponse.json(r.rows[0], { headers: { "Cache-Control": "no-store" } });
}
