"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/api";
import { avisar, pedirConfirmacao } from "@/lib/avisos";
import { Message } from "primereact/message";
import CabecalhoPagina from "@/components/CabecalhoPagina";
import CartaoDoInicio from "@/components/inicio/CartaoDoInicio";
import MensagemPersonalizada from "@/components/inicio/MensagemPersonalizada";

const MENSAGEM_PADRAO =
  "Olá! Seu relatório nutricional está disponível para preenchimento. Acesse o Acompanhamento Nutricional e envie suas respostas dentro do prazo.";

export default function Home() {
  async function enviarNotificacaoTeste() {
  const { data: sessao, error: erroSessao } =
    await api.auth.getSession();

  if (erroSessao || !sessao.session) {
    avisar("Você precisa estar conectado como nutricionista.");
    return;
  }

  const patientId = prompt("Cole o ID do paciente de teste:");

if (!patientId?.trim()) {
  avisar("Teste cancelado: nenhum paciente informado.");
  return;
}

try {
  const resposta = await fetch("/api/teste-push", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      patientId: patientId.trim(),
    }),
  });

  const resultado = await resposta.json();

  if (!resposta.ok) {
    avisar(
      "Erro ao enviar notificação: " +
        (resultado.error || "Erro desconhecido.")
    );
    return;
  }

  avisar(
    resultado.message ||
      "Notificação enviada ao serviço de push!"
  );
} catch (erro) {
  console.error("Erro no teste de notificação:", erro);
  avisar("Não foi possível conectar ao serviço de notificações.");
}

}


// Envio da Nutrição (inalterado): todos os pacientes com notificações. O
// texto continua no campo depois do envio (devolve false).
async function enviarNotificacaoPersonalizada(mensagem: string) {
  const confirmar = await pedirConfirmacao(
    "Esta mensagem será enviada para TODOS os pacientes com notificações ativadas.\n\n" +
      mensagem +
      "\n\nDeseja confirmar o envio?"
  );

  if (!confirmar) return false;

  try {
    const {
      data: { session },
      error: erroSessao,
    } = await api.auth.getSession();

    if (erroSessao || !session) {
      avisar("Faça login como nutricionista.");
      return false;
    }

    const resposta = await fetch(
      "/api/enviar-notificacao-personalizada",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ mensagem }),
      }
    );

    const resultado = await resposta.json();

    if (!resposta.ok || !resultado.success) {
      avisar(resultado.error || "Erro ao enviar notificações.");
      return false;
    }

    avisar(resultado.message || "Envio concluído.");
  } catch (erro) {
    console.error("Erro ao enviar notificações:", erro);
    avisar("Não foi possível enviar as notificações.");
  }
  return false;
}


  // Pacientes ativos (SPEC 28/11/2026): contagem agregada no servidor, só
  // payment_status exatamente "Ativo"; a API já restringe aos cadastros da
  // clínica (sem alunos próprios de educadores).
  const [pacientesAtivos, setPacientesAtivos] = useState<number | null>(null);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState("");

  const [relatoriosRecebidos, setRelatoriosRecebidos] = useState(0);
  const [carregandoRelatorios, setCarregandoRelatorios] = useState(true);
  const [erroRelatorios, setErroRelatorios] = useState("");

  useEffect(() => {
    let ativo = true;
    let consultaEmAndamento = false;

    async function carregarRelatoriosRecebidos() {
      if (consultaEmAndamento) return;
      consultaEmAndamento = true;

      try {
        const { count, error } = await api
          .from("patient_reports")
          .select("id", { count: "exact", head: true })
          .eq("status", "pendente");

        if (error) throw error;

        if (ativo) {
          setRelatoriosRecebidos(count ?? 0);
          setErroRelatorios("");
        }
      } catch (error) {
        console.error("Erro ao contar relatórios recebidos:", error);
        if (ativo) {
          setErroRelatorios("Não foi possível atualizar os relatórios recebidos.");
        }
      } finally {
        consultaEmAndamento = false;
        if (ativo) setCarregandoRelatorios(false);
      }
    }

    function atualizarAoVoltar() {
      if (document.visibilityState === "visible") {
        carregarRelatoriosRecebidos();
      }
    }

    carregarRelatoriosRecebidos();
    const intervalo = setInterval(atualizarAoVoltar, 60000);
    document.addEventListener("visibilitychange", atualizarAoVoltar);
    window.addEventListener("focus", atualizarAoVoltar);

    return () => {
      ativo = false;
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", atualizarAoVoltar);
      window.removeEventListener("focus", atualizarAoVoltar);
    };
  }, []);

  const [naoResponderam, setNaoResponderam] = useState(0);
const [carregandoAtrasados, setCarregandoAtrasados] = useState(true);

useEffect(() => {
  async function carregarNaoResponderam() {
    setCarregandoAtrasados(true);

    try {
      const partes = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/Sao_Paulo",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).formatToParts(new Date());

      const obterParte = (tipo: string) =>
        partes.find((parte) => parte.type === tipo)?.value ?? "";

      const hojeBrasil = [
        obterParte("year"),
        obterParte("month"),
        obterParte("day"),
      ].join("-");

      const hoje = new Date(`${hojeBrasil}T12:00:00Z`);
      const diasDesdeSegunda = (hoje.getUTCDay() + 6) % 7;

      // Segunda e terça ainda não são consideradas atraso.
      if (diasDesdeSegunda < 2) {
        setNaoResponderam(0);
        return;
      }

      const segunda = new Date(hoje);
      segunda.setUTCDate(segunda.getUTCDate() - diasDesdeSegunda);

      const segundaAtual = segunda.toISOString().slice(0, 10);

      const { data: ciclos, error: erroCiclos } = await api
        .from("diet_cycles")
        .select("id, patient_id, start_date, end_date, followup_frequency")
        .eq("status", "ativo");

      if (erroCiclos) throw erroCiclos;

      const { data: relatorios, error: erroRelatorios } =
        await api
          .from("patient_reports")
          .select("cycle_id, scheduled_week_start")
          .eq("scheduled_week_start", segundaAtual);

      if (erroRelatorios) throw erroRelatorios;

      const ciclosRespondidos = new Set(
        (relatorios ?? []).map((relatorio) => relatorio.cycle_id)
      );

      const pacientesAtrasados = new Set<string>();

      for (const ciclo of ciclos ?? []) {
        if (
          ciclo.start_date > hojeBrasil ||
          (ciclo.end_date && ciclo.end_date < hojeBrasil)
        ) {
          continue;
        }

        const frequencia = String(
          ciclo.followup_frequency ?? ""
        ).trim().toLowerCase();

        const configuracoes: Record<
          string,
          { intervalo: number; quantidade: number }
        > = {
          semanal: { intervalo: 7, quantidade: 4 },
          quinzenal: { intervalo: 15, quantidade: 2 },
          mensal: { intervalo: 30, quantidade: 1 },
        };

        const configuracao = configuracoes[frequencia];

        if (!configuracao) continue;

        for (
          let numero = 1;
          numero <= configuracao.quantidade;
          numero++
        ) {
          const prevista = new Date(`${ciclo.start_date}T12:00:00Z`);

          prevista.setUTCDate(
            prevista.getUTCDate() + configuracao.intervalo * numero
          );

          const diaSemana = prevista.getUTCDay();
          const distanciaSegunda = (diaSemana + 6) % 7;

          const ajuste =
            distanciaSegunda <= 3
              ? -distanciaSegunda
              : 7 - distanciaSegunda;

          prevista.setUTCDate(prevista.getUTCDate() + ajuste);

          if (
            prevista.toISOString().slice(0, 10) === segundaAtual &&
            !ciclosRespondidos.has(ciclo.id)
          ) {
            pacientesAtrasados.add(ciclo.patient_id);
            break;
          }
        }
      }

      setNaoResponderam(pacientesAtrasados.size);
    } catch (error) {
      console.error("Erro ao contar pacientes atrasados:", error);
    } finally {
      setCarregandoAtrasados(false);
    }
  }

    carregarNaoResponderam();

  function atualizarAoVoltar() {
    if (document.visibilityState === "visible") {
      carregarNaoResponderam();
    }
  }

  document.addEventListener(
    "visibilitychange",
    atualizarAoVoltar
  );
  window.addEventListener("focus", atualizarAoVoltar);
  const intervalo = setInterval(atualizarAoVoltar, 60000);

  return () => {
    clearInterval(intervalo);
    window.removeEventListener("focus", atualizarAoVoltar);
    document.removeEventListener(
      "visibilitychange",
      atualizarAoVoltar
    );
  };
}, []);

  useEffect(() => {
    let ativo = true;
    let emAndamento = false;

    async function carregarPacientesAtivos() {
      if (emAndamento) return;
      emAndamento = true;
      try {
        const { count, error } = await api
          .from("patients")
          .select("id", { count: "exact", head: true })
          .eq("payment_status", "Ativo");
        if (error) throw error;
        if (ativo) {
          setPacientesAtivos(count ?? 0);
          setErro("");
        }
      } catch (error) {
        console.error("Erro ao contar pacientes ativos:", error);
        if (ativo) {
          setPacientesAtivos(null);
          setErro("Não foi possível carregar os pacientes ativos.");
        }
      } finally {
        emAndamento = false;
        if (ativo) setCarregando(false);
      }
    }

    function atualizarAoVoltar() {
      if (document.visibilityState === "visible") carregarPacientesAtivos();
    }

    carregarPacientesAtivos();
    const intervalo = setInterval(atualizarAoVoltar, 60000);
    document.addEventListener("visibilitychange", atualizarAoVoltar);
    window.addEventListener("focus", atualizarAoVoltar);
    return () => {
      ativo = false;
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", atualizarAoVoltar);
      window.removeEventListener("focus", atualizarAoVoltar);
    };
  }, []);

  
const [pagamentosPendentes, setPagamentosPendentes] = useState(0);

useEffect(() => {
  async function carregarPagamentosPendentes() {
    const { count, error } = await api
      .from("payments")
      .select("*", { count: "exact", head: true })
      .eq("status", "comprovante_enviado");

    if (error) {
      console.error("Erro ao contar pagamentos:", error);
      return;
    }

    setPagamentosPendentes(count ?? 0);
  }

  carregarPagamentosPendentes();
}, []);


  return (
    <main className="p-4 lg:p-8">
      <div className="mx-auto max-w-5xl">
        <CabecalhoPagina
          titulo="Olá, Douglas"
          descricao="Aqui está o resumo dos seus pacientes."
          acao={
            <Link
              href="/pacientes/novo"
              className="p-button p-component no-underline"
            >
              <span className="p-button-icon p-button-icon-left pi pi-plus" />
              <span className="p-button-label">Novo paciente</span>
            </Link>
          }
        />

        <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4">
          <CartaoDoInicio
            titulo="Pacientes ativos"
            valor={carregando ? "carregando" : pacientesAtivos === null ? "falha" : pacientesAtivos}
            icone="pi-users"
            destino="/pacientes?status=Ativo"
          />

          <CartaoDoInicio
            titulo="Relatórios recebidos"
            valor={carregandoRelatorios ? "carregando" : erroRelatorios ? "falha" : relatoriosRecebidos}
            icone="pi-chart-bar"
            destino="/relatorios"
          />

          <CartaoDoInicio
            titulo="Não responderam"
            valor={carregandoAtrasados ? "carregando" : naoResponderam}
            icone="pi-clock"
            destino="/alertas"
            atencao={!carregandoAtrasados && naoResponderam > 0}
          />

          <CartaoDoInicio
            titulo="Pagamentos recebidos"
            valor={carregando ? "carregando" : pagamentosPendentes}
            icone="pi-wallet"
            destino="/pagamentos"
          />
        </section>

        {erro && (
          <Message severity="error" text={erro} className="mt-4 w-full justify-start" />
        )}

        {erroRelatorios && (
          <Message
            severity="error"
            text={erroRelatorios}
            className="mt-4 w-full justify-start"
          />
        )}

        <MensagemPersonalizada
          descricao="Escreva uma mensagem para enviar aos pacientes que possuem notificações ativadas."
          rotuloDoBotao="Enviar para todos os pacientes"
          valorInicial={MENSAGEM_PADRAO}
          onEnviar={enviarNotificacaoPersonalizada}
        />
      </div>
    </main>
  );
}
