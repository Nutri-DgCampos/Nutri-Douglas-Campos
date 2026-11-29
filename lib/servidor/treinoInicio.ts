import { NextResponse } from "next/server";
import webpush from "web-push";
import { obterPool } from "./banco";
import { recusar } from "./http";
import { exigirProfissionalDeTreino, type ProfissionalDeTreino } from "./treinoAcesso";
import { hojeNoBrasil } from "@/lib/cronograma";
import { alunosEmAtencao, fecharSemanas } from "./treinoRelatorios";

// Início do Educador Físico (SPEC Início da Nutrição e do Educador, 28/11/2026).
//
// Tudo calculado no servidor, no escopo do profissional da sessão:
// - Alunos ativos: vínculo vigente (treino_vinculos.fim is null) com ele e
//   cadastro não desativado; cada aluno uma vez. Não usa payment_status.
// - Relatórios aguardando devolutiva: relatórios dele ainda sem devolutiva
//   enviada (o rascunho não resolve), contados por relatório.
// - Lista de atenção: alunos distintos da lista dele (as modalidades ficam
//   no detalhe).
// - Comprovantes a conferir: contratos dele, não cancelados, com comprovante
//   e sem confirmação, contados por contrato.
// Um indicador que falha volta como null, sem apagar os outros.

// Sessão válida, papel de educador e conta profissional ativa (o
// administrador tem o início da Nutrição). O escopo vem sempre da sessão.
export async function exigirEducadorDoTreino(request: Request): Promise<ProfissionalDeTreino | NextResponse> {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  if (profissional.admin) return recusar("Início exclusivo do educador físico.", 403);
  return profissional;
}

export type IndicadoresDoEducador = {
  alunosAtivos: number | null;
  relatoriosPendentes: number | null;
  alunosEmAtencao: number | null;
  comprovantes: number | null;
};

const ALUNOS_ATIVOS = `select distinct v.patient_id
   from public.treino_vinculos v
   join public.patients p on p.id = v.patient_id
  where v.profissional_id = $1 and v.fim is null and p.desativado_em is null`;

async function contar(sql: string, parametros: unknown[]) {
  const r = await obterPool().query<{ n: number }>(sql, parametros);
  return r.rows[0]?.n ?? 0;
}

async function seguro<T>(f: () => Promise<T>, nome: string): Promise<T | null> {
  try {
    return await f();
  } catch (erro) {
    console.error(`Erro no indicador ${nome}:`, erro instanceof Error ? erro.message : erro);
    return null;
  }
}

export async function indicadoresDoEducador(profissional: ProfissionalDeTreino): Promise<IndicadoresDoEducador> {
  const id = profissional.usuarioId;
  // Como no painel: gera os relatórios das semanas já encerradas antes de
  // contar, para o número bater com a lista.
  await fecharSemanas(hojeNoBrasil(), { profissionalId: id }).catch((erro) => console.error("Erro ao fechar semanas:", erro instanceof Error ? erro.message : erro));
  const [alunosAtivos, relatoriosPendentes, atencao, comprovantes] = await Promise.all([
    seguro(() => contar(`select count(*)::int as n from (${ALUNOS_ATIVOS}) a`, [id]), "alunos ativos"),
    seguro(() => contar("select count(*)::int as n from public.treino_relatorios where profissional_id = $1 and devolutiva is null", [id]), "relatórios"),
    seguro(async () => new Set((await alunosEmAtencao(profissional)).map((a) => a.patient_id)).size, "atenção"),
    seguro(
      () =>
        contar(
          `select count(*)::int as n from public.treino_contratos
            where profissional_id = $1 and cancelado_em is null and comprovante_path is not null and confirmado_em is null`,
          [id]
        ),
      "comprovantes"
    ),
  ]);
  return { alunosAtivos, relatoriosPendentes, alunosEmAtencao: atencao, comprovantes };
}

// Contratos com comprovante a conferir (destino do quarto cartão).
export async function comprovantesAConferir(profissional: ProfissionalDeTreino) {
  const r = await obterPool().query<{ contrato_id: string; patient_id: string; aluno: string; plano: string; comprovante_em: string | null; vencimento: string }>(
    `select c.id as contrato_id, c.patient_id, p.name as aluno, c.plano_nome as plano, c.comprovante_em, to_char(c.vencimento, 'YYYY-MM-DD') as vencimento
       from public.treino_contratos c
       join public.patients p on p.id = c.patient_id
      where c.profissional_id = $1 and c.cancelado_em is null and c.comprovante_path is not null and c.confirmado_em is null
      order by c.comprovante_em nulls last, c.criado_em`,
    [profissional.usuarioId]
  );
  return r.rows;
}

// ---------------------------------------------------------------------------
// Notificação personalizada aos alunos ativos do educador (só deles; a rota
// da Nutrição continua só do nutricionista).

type Inscricao = { id: string; patient_id: string; endpoint: string; p256dh: string; auth_key: string };

async function inscricoesDosAlunosAtivos(profissional: ProfissionalDeTreino): Promise<Inscricao[]> {
  const r = await obterPool().query<Inscricao>(
    // distinct on endpoint: o mesmo aparelho cadastrado duas vezes recebe uma vez.
    `select distinct on (s.endpoint) s.id, s.patient_id, s.endpoint, s.p256dh, s.auth_key
       from public.push_subscriptions s
      where s.patient_id in (${ALUNOS_ATIVOS})
      order by s.endpoint, s.updated_at desc nulls last`,
    [profissional.usuarioId]
  );
  return r.rows;
}

export async function destinatariosDoEducador(profissional: ProfissionalDeTreino) {
  const inscricoes = await inscricoesDosAlunosAtivos(profissional);
  return { alunos: new Set(inscricoes.map((i) => i.patient_id)).size, dispositivos: inscricoes.length };
}

export class MensagemInvalida extends Error {}
export class EnvioEmAndamento extends Error {}

// Um envio por profissional de cada vez (clique duplo, duas abas).
const enviosEmAndamento = new Set<string>();

export async function enviarMensagemAosAlunos(profissional: ProfissionalDeTreino, texto: unknown) {
  const mensagem = typeof texto === "string" ? texto.trim() : "";
  if (!mensagem || mensagem.length > 300) throw new MensagemInvalida("Informe uma mensagem de até 300 caracteres.");
  if (enviosEmAndamento.has(profissional.usuarioId)) throw new EnvioEmAndamento("Já há um envio em andamento. Aguarde a conclusão.");
  enviosEmAndamento.add(profissional.usuarioId);
  try {
    return await enviar(mensagem, await inscricoesDosAlunosAtivos(profissional));
  } finally {
    enviosEmAndamento.delete(profissional.usuarioId);
  }
}

async function enviar(mensagem: string, inscricoes: Inscricao[]) {
  const alunos = new Set(inscricoes.map((i) => i.patient_id)).size;
  if (!inscricoes.length) return { alunos: 0, dispositivos: 0, aceitos: 0, falhas: 0 };

  const chavePublica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const chavePrivada = process.env.VAPID_PRIVATE_KEY;
  const identificacao = process.env.VAPID_SUBJECT;
  if (!chavePublica || !chavePrivada || !identificacao) throw new Error("Configuração de notificações incompleta.");
  webpush.setVapidDetails(identificacao, chavePublica, chavePrivada);

  const corpo = JSON.stringify({ title: "🏋️ Acompanhamento de Treino", body: mensagem, url: "/area-paciente/treino" });
  let aceitos = 0;
  let falhas = 0;
  for (const i of inscricoes) {
    try {
      await webpush.sendNotification({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth_key } }, corpo);
      aceitos++;
    } catch (erro) {
      falhas++;
      const status = typeof erro === "object" && erro && "statusCode" in erro ? (erro as { statusCode?: number }).statusCode : undefined;
      // Inscrição expirada: remove, como no envio da Nutrição.
      if (status === 404 || status === 410) await obterPool().query("delete from public.push_subscriptions where id = $1", [i.id]).catch(() => undefined);
    }
  }
  return { alunos, dispositivos: inscricoes.length, aceitos, falhas };
}
