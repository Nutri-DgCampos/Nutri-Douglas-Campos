import { NextResponse } from "next/server.js";
import webpush from "web-push";
import { janelaAberta, lerChaveDoLembrete, momentoNoBrasil } from "../lembretesRelatorio.ts";
import { banco } from "./banco.ts";

// Relógio e envio injetáveis (testes com relógio controlado e provedor
// simulado; SPEC Quatro lembretes, 24/11/2026). Em produção: agora e web-push.
export type Dispositivo = { id: string; endpoint: string; p256dh: string; auth_key: string };
export type OpcoesDaFila = {
  agora?: () => Date;
  enviar?: (dispositivo: Dispositivo, mensagem: string) => Promise<unknown>;
};

// Fila de notificações (avisos no celular do paciente).
//
// processarUma() reserva e envia UMA notificação (com as regras dos
// lembretes de relatório); processarFila() repete até a fila esvaziar.
// A reserva usa "for update skip locked": várias execuções ao mesmo tempo
// (agendador e envio imediato) não pegam o mesmo aviso.

// Também usada pelo push dos profissionais (pushProfissional.ts).
export function configurarWebPush() {
  const chavePublica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const chavePrivada = process.env.VAPID_PRIVATE_KEY;
  const identificacao = process.env.VAPID_SUBJECT;

  if (!chavePublica || !chavePrivada || !identificacao) {
    throw new Error("Configuração VAPID incompleta.");
  }

  webpush.setVapidDetails(
    identificacao,
    chavePublica,
    chavePrivada
  );
}

async function finalizarNotificacao(
  notificacaoId: string,
  sucesso: boolean,
  mensagemErro?: string
) {
  const { data, error } = await banco.rpc(
    "finalizar_notificacao",
    {
      p_notificacao_id: notificacaoId,
      p_sucesso: sucesso,
      p_erro: mensagemErro ?? null,
    }
  );

  if (error) {
    console.error("Erro ao finalizar notificação:", error);
    throw new Error("Não foi possível finalizar a notificação.");
  }

  if (data !== true) {
    throw new Error(
      "A notificação não estava disponível para finalização."
    );
  }
}

async function consultarNotificacoesInterrompidas(
) {
  const { data, error } = await banco.rpc(
    "consultar_notificacoes_interrompidas"
  );

  if (error) {
    console.error(
      "Erro ao consultar notificações interrompidas:",
      error
    );

    throw new Error(
      "Não foi possível consultar notificações interrompidas."
    );
  }

  return data ?? [];
}

function obterMensagemErro(erro: unknown): string {
  if (erro instanceof Error) {
    return erro.message;
  }

  return "Erro desconhecido durante o envio da notificação.";
}

function montarMensagemPush(notificacao: {
  title: string;
  body: string;
  target_url: string;
}) {
  return JSON.stringify({
    title: notificacao.title,
    body: notificacao.body,
    url: notificacao.target_url,
  });
}

async function enviarPushParaDispositivo(
  dispositivo: {
    endpoint: string;
    p256dh: string;
    auth_key: string;
  },
  mensagem: string
) {
  await webpush.sendNotification(
    {
      endpoint: dispositivo.endpoint,
      keys: {
        p256dh: dispositivo.p256dh,
        auth: dispositivo.auth_key,
      },
    },
    mensagem
  );
}

async function removerDispositivoExpirado(
  dispositivoId: string
) {
  const { error } = await banco
    .from("push_subscriptions")
    .delete()
    .eq("id", dispositivoId);

  if (error) {
    console.error(
      "Erro ao remover inscrição push expirada:",
      error
    );

    throw new Error(
      "Não foi possível remover a inscrição expirada."
    );
  }
}

async function enviarPushParaDispositivos(
  dispositivos: Dispositivo[],
  mensagem: string,
  enviar: (dispositivo: Dispositivo, mensagem: string) => Promise<unknown>,
  // Lembrete do relatório: antes de cada aparelho seguinte, confere se o
  // relatório continua sem resposta (com a resposta gravada, não inicia
  // novos envios; o que já saiu não volta).
  aindaValido: () => Promise<boolean> = async () => true
) {
  let enviados = 0;
  const erros: string[] = [];

  for (const [indice, dispositivo] of dispositivos.entries()) {
    if (indice > 0 && !(await aindaValido().catch(() => false))) break;
    try {
      await enviar(dispositivo, mensagem);
      enviados++;
    } catch (erro) {
      const statusCode =
        typeof erro === "object" &&
        erro !== null &&
        "statusCode" in erro
          ? erro.statusCode
          : undefined;

      if (statusCode === 404 || statusCode === 410) {
        console.warn(
          "Inscrição push expirada ou inexistente:",
          dispositivo.id
        );

        try {
          await removerDispositivoExpirado(
            dispositivo.id
          );
        } catch (erroRemocao) {
          console.error(
            "Falha ao remover dispositivo expirado:",
            erroRemocao
          );
        }
      } else {
        console.error(
          "Falha ao enviar push para dispositivo:",
          dispositivo.id,
          erro
        );
      }

      erros.push(obterMensagemErro(erro));
    }
  }

  return {
    enviados,
    erros,
  };
}

export async function processarUma(opcoes: OpcoesDaFila = {}): Promise<NextResponse> {
  const agora = opcoes.agora ?? (() => new Date());
  const enviar = opcoes.enviar ?? enviarPushParaDispositivo;
  let aindaValido: (() => Promise<boolean>) | undefined;

  const notificacoesInterrompidas =
    await consultarNotificacoesInterrompidas();

  if (notificacoesInterrompidas.length > 0) {
    console.warn(
      "Notificações com processamento possivelmente interrompido:",
      notificacoesInterrompidas.length
    );
  }

      const { data: notificacoes, error: erroFila } =
    await banco.rpc("reservar_proxima_notificacao");

  if (erroFila) {
    console.error("Erro ao consultar fila:", erroFila);

    return NextResponse.json(
      { error: "Não foi possível consultar as notificações." },
      { status: 500 }
    );
  }

  const notificacao = notificacoes?.[0];

  if (!notificacao) {
    return NextResponse.json({
      success: true,
      message: "Nenhuma notificação pendente.",
    });
  }

  if (notificacao.notification_type === "lembrete_relatorio") {
    const identificador = String(notificacao.dedup_key ?? "");

    // Quatro oportunidades (lib/lembretesRelatorio.ts); "segunda" e "terca"
    // são as chaves de antes, ainda reconhecidas.
    const correspondencia = lerChaveDoLembrete(identificador);

    if (
    !correspondencia ||
    !notificacao.reference_id ||
    correspondencia.cicloId !==
      String(notificacao.reference_id).toLowerCase()
  ) {
    console.error(
      "Lembrete de relatório com identificação inválida:",
      notificacao.id
    );

    const { data: cancelada, error: erroCancelamento } =
      await banco
        .from("notification_queue")
        .update({
          status: "cancelada",
          last_error: "Identificação inválida do lembrete.",
          processing_started_at: null,
        })
        .eq("id", notificacao.id)
        .eq("status", "processando")
        .select("id")
        .maybeSingle();

    if (erroCancelamento || !cancelada) {
      console.error(
        "Não foi possível cancelar o lembrete inválido:",
        erroCancelamento
      );

      return NextResponse.json(
        { error: "Falha ao cancelar lembrete inválido." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      message: "Lembrete inválido cancelado.",
    });
  }

    const { cicloId, segunda: segundaPrevista, oportunidade } = correspondencia;

    // Só dentro da janela da própria oportunidade (do horário, inclusive, até
    // uma hora depois, exclusive): expirou, cancela, sem recuperar depois.
    const horarioValido = janelaAberta(oportunidade, agora());

    if (!horarioValido) {
      const { data: cancelada, error: erroCancelamento } =
        await banco
          .from("notification_queue")
          .update({
            status: "cancelada",
            last_error: "Horário permitido para o lembrete encerrado.",
            processing_started_at: null,
          })
          .eq("id", notificacao.id)
          .eq("status", "processando")
          .select("id")
          .maybeSingle();

      if (erroCancelamento || !cancelada) {
        console.error(
          "Erro ao cancelar lembrete fora do horário:",
          erroCancelamento
        );

        return NextResponse.json(
          { error: "Não foi possível cancelar o lembrete atrasado." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Lembrete cancelado: fora do horário permitido.",
      });
    }

    const segundaAtual = momentoNoBrasil(agora()).segunda;

    if (segundaPrevista !== segundaAtual) {
      const { data: cancelada, error: erroCancelamento } =
        await banco
          .from("notification_queue")
          .update({
            status: "cancelada",
            last_error: "Semana do relatório já encerrada.",
            processing_started_at: null,
          })
          .eq("id", notificacao.id)
          .eq("status", "processando")
          .select("id")
          .maybeSingle();

      if (erroCancelamento || !cancelada) {
        console.error(
          "Erro ao cancelar lembrete fora da semana:",
          erroCancelamento
        );

        return NextResponse.json(
          { error: "Não foi possível cancelar o lembrete antigo." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Lembrete cancelado: semana não corresponde à atual.",
      });
    }

      async function devolverLembreteParaFila() {
      const { error } = await banco
        .from("notification_queue")
        .update({
          status: "pendente",
          processing_started_at: null,
          last_error: "Falha temporária na verificação do relatório.",
        })
        .eq("id", notificacao.id)
        .eq("status", "processando");

      if (error) {
        console.error(
          "Erro ao devolver lembrete para a fila:",
          error
        );
      }
    }

      const { data: ciclo, error: erroCiclo } =
      await banco
        .from("diet_cycles")
        .select("id, patient_id, status, start_date, end_date")
        .eq("id", cicloId)
        .maybeSingle();

    if (erroCiclo) {
    console.error(
      "Erro ao verificar ciclo do lembrete:",
      erroCiclo
    );

    await devolverLembreteParaFila();

    return NextResponse.json(
      { error: "Não foi possível verificar o ciclo." },
      { status: 500 }
    );
  }

  const dataAtualBrasil = momentoNoBrasil(agora()).hoje;

    const cicloInvalido =
      !ciclo ||
      ciclo.status !== "ativo" ||
      ciclo.patient_id !== notificacao.patient_id ||
      ciclo.start_date > dataAtualBrasil ||
      (ciclo.end_date && ciclo.end_date < dataAtualBrasil);

    if (cicloInvalido) {
      const { data: cancelada, error: erroCancelamento } =
        await banco
          .from("notification_queue")
          .update({
            status: "cancelada",
            last_error: null,
          })
          .eq("id", notificacao.id)
          .eq("status", "processando")
          .select("id")
          .maybeSingle();

      if (erroCancelamento || !cancelada) {
        console.error(
          "Erro ao cancelar lembrete de ciclo inativo:",
          erroCancelamento
        );

        return NextResponse.json(
          { error: "Não foi possível cancelar o lembrete." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Lembrete cancelado: ciclo inativo ou encerrado.",
      });
    }

    const { data: relatorios, error: erroRelatorios } =
      await banco
        .from("patient_reports")
        .select("id")
        .eq("cycle_id", cicloId)
        .eq("scheduled_week_start", segundaPrevista)
        .limit(1);

    if (erroRelatorios) {
    console.error(
      "Erro ao verificar relatório respondido:",
      erroRelatorios
    );

    await devolverLembreteParaFila();

    return NextResponse.json(
      { error: "Não foi possível verificar o relatório." },
      { status: 500 }
    );
  }

    aindaValido = async () => {
      const { data, error } = await banco
        .from("patient_reports")
        .select("id")
        .eq("cycle_id", cicloId)
        .eq("scheduled_week_start", segundaPrevista)
        .limit(1);
      return !error && (data?.length ?? 0) === 0;
    };

    if ((relatorios?.length ?? 0) > 0) {
      const { error: erroCancelamento } = await banco
        .from("notification_queue")
        .update({
          status: "cancelada",
          last_error: null,
        })
        .eq("id", notificacao.id)
        .eq("status", "processando");

      if (erroCancelamento) {
        console.error(
          "Erro ao cancelar lembrete:",
          erroCancelamento
        );

        return NextResponse.json(
          { error: "Não foi possível cancelar o lembrete." },
          { status: 500 }
        );
      }

      return NextResponse.json({
        success: true,
        message: "Lembrete cancelado: relatório já respondido.",
      });
    }
  }

  const { data: dispositivos, error: erroDispositivos } =
    await banco
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth_key")
      .eq("patient_id", notificacao.patient_id);

  if (erroDispositivos) {
    console.error(
      "Erro ao consultar dispositivos:",
      erroDispositivos
    );

    try {
      await finalizarNotificacao(
        notificacao.id,
        false,
        "Erro ao consultar os dispositivos do paciente."
      );
    } catch (erroFinalizacao) {
      console.error(
        "Não foi possível registrar a falha:",
        erroFinalizacao
      );
    }

    return NextResponse.json(
      { error: "Não foi possível consultar os dispositivos." },
      { status: 500 }
    );
  }

  try {
    if (!dispositivos || dispositivos.length === 0) {
      await finalizarNotificacao(
        notificacao.id,
        false,
        "O paciente não possui dispositivos cadastrados."
      );

      return NextResponse.json({
        success: false,
        message: "Paciente sem dispositivos cadastrados.",
      });
    }

    if (!opcoes.enviar) configurarWebPush();

    const mensagem = montarMensagemPush(notificacao);

  

    const resultado = await enviarPushParaDispositivos(
    dispositivos,
    mensagem,
    enviar,
    aindaValido
  );

    const sucesso = resultado.enviados > 0;

  if (resultado.erros.length > 0) {
    console.warn(
      "Falhas em dispositivos durante o envio:",
      {
        notificacaoId: notificacao.id,
        enviados: resultado.enviados,
        falhas: resultado.erros.length,
      }
    );
  }

  await finalizarNotificacao(
    notificacao.id,
    sucesso,
    sucesso
      ? undefined
      : resultado.erros.join(" | ") ||
          "Nenhum dispositivo aceitou o envio."
  );

    return NextResponse.json({
      success: sucesso,
      message: sucesso
        ? "Notificação enviada ao serviço de push."
        : "Não foi possível enviar a notificação.",
      enviados: resultado.enviados,
      falhas: resultado.erros.length,
    });
  } catch (erroEnvio) {
    console.error("Erro no processamento da notificação:", erroEnvio);

    try {
      await finalizarNotificacao(
        notificacao.id,
        false,
        obterMensagemErro(erroEnvio)
      );
    } catch (erroFinalizacao) {
      console.error(
        "Não foi possível registrar a falha:",
        erroFinalizacao
      );
    }

    return NextResponse.json(
      { error: "Falha ao processar a notificação." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    success: true,
    message: "Consulta da fila realizada com sucesso.",
    quantidadePendente: notificacoes?.length ?? 0,
  });
}

// Processa até "limite" notificações seguidas, parando quando a fila esvazia
// ou quando um envio falha no servidor (o agendador tenta de novo depois).
export async function processarFila(limite = 50, opcoes: OpcoesDaFila = {}) {
  let processadas = 0;
  let enviadas = 0;

  for (let i = 0; i < limite; i++) {
    const resposta = await processarUma(opcoes);
    const corpo = await resposta.json().catch(() => ({}));

    if (corpo?.message === "Nenhuma notificação pendente.") break;
    processadas++;
    if (corpo?.success === true && typeof corpo?.enviados === "number") enviadas++;
    if (resposta.status >= 500) break;
  }

  return { processadas, enviadas };
}
