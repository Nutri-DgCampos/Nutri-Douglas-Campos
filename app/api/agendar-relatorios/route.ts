import { NextResponse } from "next/server";
import { autorizadoPorCron } from "@/lib/servidor/http";
import { agendarLembretesPendentes } from "@/lib/servidor/lembretesRelatorio";

export const runtime = "nodejs";

// Agendamento dos quatro lembretes do relatório nutricional (segunda 09h e
// 18h, terça 09h e 18h, Brasília). Chamado pelo cron (cron/agendador.sh) a
// cada 5 minutos; regras em lib/servidor/lembretesRelatorio.ts e
// lib/lembretesRelatorio.ts.
export async function GET(request: Request) {
  if (!autorizadoPorCron(request)) {
    return NextResponse.json({ error: "Não autorizado." }, { status: 401 });
  }

  try {
    return NextResponse.json({ sucesso: true, ...(await agendarLembretesPendentes()) });
  } catch (error) {
    console.error("Erro no agendamento de relatórios:", error);
    return NextResponse.json({ error: "Erro ao agendar relatórios." }, { status: 500 });
  }
}
