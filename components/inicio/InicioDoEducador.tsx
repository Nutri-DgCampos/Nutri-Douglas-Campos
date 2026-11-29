"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Message } from "primereact/message";
import CabecalhoPagina from "@/components/CabecalhoPagina";
import CartaoDoInicio from "@/components/inicio/CartaoDoInicio";
import MensagemPersonalizada from "@/components/inicio/MensagemPersonalizada";
import { NovoAluno } from "@/components/treino/CadastroDoAluno";
import { avisar, pedirConfirmacao } from "@/lib/avisos";

type Indicadores = { alunosAtivos: number | null; relatoriosPendentes: number | null; alunosEmAtencao: number | null; comprovantes: number | null };

// Início do Educador Físico (SPEC 28/11/2026): mesma estrutura do início da
// Nutrição, com indicadores do Treino calculados no servidor para o
// profissional da sessão e a mensagem aos seus alunos ativos. primeiroNome
// vem da sessão, resolvido no servidor.
export default function InicioDoEducador({ primeiroNome }: { primeiroNome: string | null }) {
  const router = useRouter();
  const [dados, setDados] = useState<Indicadores | "falha" | null>(null);
  const [novoAluno, setNovoAluno] = useState(false);
  // "Tentar de novo" reinicia o efeito (nova carga imediata).
  const [tentativa, setTentativa] = useState(0);

  useEffect(() => {
    let ativo = true;
    let emAndamento = false;
    async function carregar() {
      if (emAndamento) return;
      emAndamento = true;
      try {
        const r = await fetch("/api/treino/inicio", { cache: "no-store" });
        const corpo = r.ok ? ((await r.json()) as Indicadores) : "falha";
        if (ativo) setDados(corpo);
      } catch {
        if (ativo) setDados("falha");
      } finally {
        emAndamento = false;
      }
    }
    const visivel = () => {
      if (document.visibilityState === "visible") void carregar();
    };
    void carregar();
    const intervalo = setInterval(visivel, 60_000);
    window.addEventListener("focus", visivel);
    document.addEventListener("visibilitychange", visivel);
    return () => {
      ativo = false;
      clearInterval(intervalo);
      window.removeEventListener("focus", visivel);
      document.removeEventListener("visibilitychange", visivel);
    };
  }, [tentativa]);

  const valor = (n: number | null | undefined) => (dados === null ? "carregando" : dados === "falha" || n === null || n === undefined ? "falha" : n);
  const algumaFalha = dados === "falha" || (dados && [dados.alunosAtivos, dados.relatoriosPendentes, dados.alunosEmAtencao, dados.comprovantes].some((n) => n === null));

  async function enviar(mensagem: string) {
    const r = await fetch("/api/treino/notificacao-personalizada", { cache: "no-store" }).catch(() => null);
    const alvo = r?.ok ? ((await r.json()) as { alunos: number; dispositivos: number }) : null;
    if (!alvo) {
      avisar("Não foi possível consultar os destinatários. Tente de novo.", "error");
      return false;
    }
    if (!alvo.alunos) {
      avisar("Nenhum aluno ativo seu tem notificações ativadas: nada foi enviado.", "warn");
      return false;
    }
    const ok = await pedirConfirmacao(
      `Enviar para ${alvo.alunos} ${alvo.alunos === 1 ? "aluno ativo" : "alunos ativos"} (${alvo.dispositivos} ${alvo.dispositivos === 1 ? "aparelho" : "aparelhos"}) com notificações ativadas?\n\n${mensagem}`,
      { aceitar: "Enviar", rejeitar: "Cancelar", titulo: "Enviar notificação" }
    );
    if (!ok) return false;
    const envio = await fetch("/api/treino/notificacao-personalizada", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mensagem }) }).catch(() => null);
    const corpo = await envio?.json().catch(() => null);
    if (!envio?.ok) {
      avisar(corpo?.erro ?? "Não foi possível enviar as notificações.", "error");
      return false;
    }
    avisar(`Envio concluído: ${corpo.aceitos} de ${corpo.dispositivos} aparelho(s) aceitos pelo serviço de notificações${corpo.falhas ? `, ${corpo.falhas} falha(s)` : ""}. Isso não confirma a leitura.`, corpo.falhas ? "warn" : "success");
    return true;
  }

  return (
    <main className="p-4 lg:p-8">
      <div className="mx-auto max-w-5xl">
        <CabecalhoPagina
          titulo={primeiroNome ? `Olá, ${primeiroNome}` : "Olá"}
          descricao="Aqui está o resumo dos seus alunos."
          acao={<Button type="button" icon="pi pi-plus" label="Novo aluno" onClick={() => setNovoAluno(true)} />}
        />
        <NovoAluno aberto={novoAluno} onFechar={() => setNovoAluno(false)} onCriado={(id) => router.push(`/treino/alunos/${id}`)} />

        <section className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" aria-label="Indicadores">
          <CartaoDoInicio titulo="Alunos ativos" valor={valor(dados && dados !== "falha" ? dados.alunosAtivos : null)} icone="pi-users" destino="/treino?filtro=ativos" />
          <CartaoDoInicio titulo="Relatórios aguardando devolutiva" valor={valor(dados && dados !== "falha" ? dados.relatoriosPendentes : null)} icone="pi-chart-bar" destino="/treino#relatorios" />
          <CartaoDoInicio
            titulo="Alunos na lista de atenção"
            valor={valor(dados && dados !== "falha" ? dados.alunosEmAtencao : null)}
            icone="pi-exclamation-circle"
            destino="/treino#atencao"
            atencao={Boolean(dados && dados !== "falha" && dados.alunosEmAtencao)}
          />
          <CartaoDoInicio titulo="Comprovantes a conferir" valor={valor(dados && dados !== "falha" ? dados.comprovantes : null)} icone="pi-wallet" destino="/treino/comprovantes" />
        </section>

        {algumaFalha ? (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Message severity="error" text="Não foi possível atualizar todos os indicadores." className="justify-start" />
            <Button type="button" label="Tentar de novo" icon="pi pi-refresh" size="small" text onClick={() => setTentativa((n) => n + 1)} />
          </div>
        ) : null}

        <MensagemPersonalizada
          descricao="Escreva uma mensagem para enviar aos seus alunos ativos que possuem notificações ativadas."
          rotuloDoBotao="Enviar para meus alunos"
          onEnviar={enviar}
        />
      </div>
    </main>
  );
}
