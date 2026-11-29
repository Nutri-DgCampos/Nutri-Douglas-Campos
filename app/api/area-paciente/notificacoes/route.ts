import { NextResponse } from "next/server";
import { obterPool } from "@/lib/servidor/banco";
import { origemPermitida, recusar } from "@/lib/servidor/http";
import { obterContexto } from "@/lib/servidor/sessao";

export const runtime = "nodejs";

// Inscrição push do aparelho atual, sempre para o paciente da SESSÃO (SPEC
// do balão, 28/11/2026, seção 5): nenhum patient_id vem do navegador e nada
// de outras contas é devolvido.
// - verificar {endpoint}: a inscrição deste navegador está cadastrada para
//   esta conta? (de outra conta = não).
// - cadastrar {endpoint, p256dh, auth}: grava ou reassocia (o aparelho passa
//   a ser da conta que ativou), sem duplicar: endpoint é único.
const BASE64URL = /^[A-Za-z0-9_-]+={0,2}$/;

function endpointValido(valor: unknown): valor is string {
  if (typeof valor !== "string" || valor.length > 1000) return false;
  try {
    return new URL(valor).protocol === "https:";
  } catch {
    return false;
  }
}

export async function POST(request: Request) {
  if (!origemPermitida(request)) return recusar("Origem não permitida.", 403);
  const contexto = await obterContexto();
  if (!contexto) return recusar("Usuário não autenticado.", 401);
  if (!contexto.pacienteId) return recusar("Somente para pacientes e alunos.", 403);

  const dados = (await request.json().catch(() => null)) ?? {};
  if (!endpointValido(dados.endpoint)) return recusar("Inscrição inválida.", 400);

  if (dados.acao === "verificar") {
    const r = await obterPool().query("select 1 from public.push_subscriptions where endpoint = $1 and patient_id = $2", [dados.endpoint, contexto.pacienteId]);
    return NextResponse.json({ cadastrada: r.rowCount === 1 }, { headers: { "Cache-Control": "private, no-store" } });
  }

  if (dados.acao === "cadastrar") {
    const chaves = [dados.p256dh, dados.auth];
    if (!chaves.every((c) => typeof c === "string" && c.length <= 200 && BASE64URL.test(c))) return recusar("Inscrição inválida.", 400);
    await obterPool().query(
      `insert into public.push_subscriptions (patient_id, endpoint, p256dh, auth_key)
       values ($1, $2, $3, $4)
       on conflict (endpoint) do update
         set patient_id = excluded.patient_id, p256dh = excluded.p256dh, auth_key = excluded.auth_key, updated_at = now()`,
      [contexto.pacienteId, dados.endpoint, dados.p256dh, dados.auth]
    );
    return NextResponse.json({ cadastrada: true });
  }

  return recusar("Ação inválida.", 400);
}
