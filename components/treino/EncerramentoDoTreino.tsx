"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "primereact/button";
import { InputTextarea } from "primereact/inputtextarea";
import EscolhaDeRenovacao from "@/components/EscolhaDeRenovacao";
import { avisar } from "@/lib/avisos";
import { dataBr, LIMITE_DAS_OBSERVACOES, ROTULO_DA_DECISAO, type DecisaoDeRenovacao } from "@/lib/encerramento";

type Pendente = { contrato_id: string; profissional: string; plano_nome: string; vencimento: string; pedido_pendente: boolean };
type Enviado = {
  id: string;
  contrato_id: string;
  profissional: string;
  plano_nome: string;
  vencimento: string;
  decisao: DecisaoDeRenovacao;
  observacoes: string | null;
  condicoes_a_confirmar: boolean;
  enviado_em: string;
};
type Dados = { hoje: string; pendentes: Pendente[]; enviados: Enviado[] };

// Rascunho local, só para não perder o texto ao sair da tela. Não é
// apresentado como salvo: o envio é que grava.
const CHAVE = (contratoId: string) => `encerramento-treino:${contratoId}`;
function lerRascunho(contratoId: string): { observacoes: string; decisao: DecisaoDeRenovacao | null } {
  try {
    const d = JSON.parse(localStorage.getItem(CHAVE(contratoId)) ?? "null");
    if (d && typeof d.observacoes === "string") return { observacoes: d.observacoes, decisao: d.decisao === "renovar" || d.decisao === "nao_renovar" ? d.decisao : null };
  } catch {
    // Armazenamento indisponível: segue sem rascunho.
  }
  return { observacoes: "", decisao: null };
}
function gravarRascunho(contratoId: string, valor: { observacoes: string; decisao: DecisaoDeRenovacao | null }) {
  try {
    localStorage.setItem(CHAVE(contratoId), JSON.stringify(valor));
  } catch {
    // Sem armazenamento: o texto continua na tela.
  }
}
function apagarRascunho(contratoId: string) {
  try {
    localStorage.removeItem(CHAVE(contratoId));
  } catch {
    // Nada a fazer.
  }
}

// Encerramento do plano de treino (SPEC Renovação e encerramento,
// 24/11/2026): observações livres e a decisão de renovar na mesma tela,
// enviadas juntas ao profissional do contrato. Um formulário por contrato.
export default function EncerramentoDoTreino() {
  const [dados, setDados] = useState<Dados | null>(null);

  useEffect(() => {
    fetch("/api/area-paciente/treino/encerramento", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Dados>) : null))
      .then(setDados)
      .catch(() => undefined);
  }, []);

  if (!dados || (!dados.pendentes.length && !dados.enviados.length)) return null;
  const varios = new Set([...dados.pendentes, ...dados.enviados].map((c) => c.profissional)).size > 1;

  return (
    <>
      {dados.pendentes.map((p) => (
        <FormularioDeEncerramento key={p.contrato_id} pendente={p} identificarProfissional={varios} aoEnviar={setDados} />
      ))}
      {dados.enviados.map((e) => (
        <section key={e.id} className="cartao p-4 sm:p-5" aria-label="Encerramento do plano de treino enviado">
          <h2 className="font-bold text-gray-900">Encerramento do plano de treino</h2>
          <p className="mt-1 text-sm text-gray-600">
            {e.plano_nome} · {e.profissional} · vence em {dataBr(e.vencimento)}
          </p>
          <p className="mt-3 flex items-start gap-2 rounded-xl bg-primary-50 p-3 text-sm font-medium text-primary-800">
            <i className="pi pi-check-circle mt-0.5" aria-hidden />
            <span>
              Observações e decisão enviadas ao seu profissional em {new Date(e.enviado_em).toLocaleDateString("pt-BR")}: {ROTULO_DA_DECISAO[e.decisao].toLowerCase()}.
              {e.decisao === "renovar" ? " A renovação segue as condições combinadas com ele." : " Você pode procurá-lo para renovar depois."}
            </span>
          </p>
          <AtualizarTreinoEFotos />
        </section>
      ))}
    </>
  );
}

function FormularioDeEncerramento({
  pendente,
  identificarProfissional,
  aoEnviar,
}: {
  pendente: Pendente;
  identificarProfissional: boolean;
  aoEnviar: (dados: Dados) => void;
}) {
  // O rascunho só existe no aparelho; este formulário só monta no navegador
  // (depois da consulta), então pode ler o armazenamento local de início.
  const [rascunho] = useState(() => lerRascunho(pendente.contrato_id));
  const [observacoes, setObservacoes] = useState(rascunho.observacoes);
  const [decisao, setDecisao] = useState<DecisaoDeRenovacao | null>(rascunho.decisao);
  const [faltaDecisao, setFaltaDecisao] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  const caracteres = [...observacoes].length;

  function alterar(valor: { observacoes?: string; decisao?: DecisaoDeRenovacao }) {
    const proximo = { observacoes: valor.observacoes ?? observacoes, decisao: valor.decisao ?? decisao };
    if (valor.observacoes !== undefined) setObservacoes(valor.observacoes);
    if (valor.decisao !== undefined) {
      setDecisao(valor.decisao);
      setFaltaDecisao(false);
    }
    gravarRascunho(pendente.contrato_id, proximo);
  }

  async function enviar() {
    if (!decisao) {
      setFaltaDecisao(true);
      return;
    }
    setEnviando(true);
    setErro(null);
    const r = await fetch("/api/area-paciente/treino/encerramento", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contratoId: pendente.contrato_id, decisao, observacoes }),
    }).catch(() => null);
    setEnviando(false);
    const d = await r?.json().catch(() => null);
    if (!r?.ok) {
      // O texto e a escolha continuam na tela e no rascunho.
      setErro(d?.erro ?? "Sem conexão. Suas observações continuam aqui; tente de novo quando a internet voltar.");
      return;
    }
    apagarRascunho(pendente.contrato_id);
    avisar("Observações e decisão enviadas ao seu profissional.", "success");
    aoEnviar(d);
  }

  return (
    <section className="cartao border-2 border-primary-200 p-4 sm:p-5" aria-label="Encerramento do plano de treino">
      <h2 className="font-bold text-gray-900">Encerramento do plano de treino</h2>
      <p className="mt-1 text-sm text-gray-600">
        {pendente.plano_nome} · {identificarProfissional ? <strong>{pendente.profissional}</strong> : pendente.profissional} · vence em {dataBr(pendente.vencimento)}
      </p>
      <p className="mt-3 text-sm text-gray-800">
        Seu plano de treino termina em {dataBr(pendente.vencimento)}. Deixe suas observações e confirme se deseja renovar.
      </p>

      <label className="mt-4 block">
        <span className="mb-1 block text-sm font-semibold text-gray-700">Observações e apontamentos sobre o treino (opcional)</span>
        <InputTextarea
          autoResize
          rows={4}
          value={observacoes}
          maxLength={LIMITE_DAS_OBSERVACOES}
          onChange={(e) => alterar({ observacoes: e.target.value })}
          placeholder="Conte como foi sua experiência, suas dificuldades e o que gostaria de ajustar no próximo plano."
          className="w-full"
          aria-label="Observações e apontamentos sobre o treino"
        />
        <span className={`mt-1 block text-right text-xs ${caracteres > LIMITE_DAS_OBSERVACOES ? "text-red-700" : "text-gray-500"}`}>
          {caracteres.toLocaleString("pt-BR")} / {LIMITE_DAS_OBSERVACOES.toLocaleString("pt-BR")}
        </span>
      </label>

      <div className="mt-3">
        <EscolhaDeRenovacao valor={decisao} onEscolher={(d) => alterar({ decisao: d })} desabilitado={enviando} rotulo="Deseja renovar o plano de treino?" />
        {faltaDecisao ? (
          <p role="alert" className="mt-2 text-sm font-semibold text-red-700">
            Informe se deseja renovar o plano para enviar.
          </p>
        ) : null}
        {pendente.pedido_pendente ? (
          <p className="mt-2 text-xs text-gray-500">Você já pediu a renovação a este profissional; o pedido continua valendo.</p>
        ) : null}
      </div>

      {erro ? (
        <p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm font-semibold text-red-800">
          {erro}
        </p>
      ) : null}

      <Button type="button" className="mt-4 w-full" icon="pi pi-send" label="Enviar observações e decisão" loading={enviando} onClick={enviar} />
      <p className="mt-2 text-xs text-gray-500">
        Desejar renovar não renova nem cobra nada sozinho: o profissional confirma as condições. Não desejar renovar não encerra o plano antes do vencimento.
      </p>
      <AtualizarTreinoEFotos />
    </section>
  );
}

// Atalho discreto (SPEC 04/12/2026): enviar um treino novo ou fotos de
// evolução é opcional e não condiciona a renovação.
function AtualizarTreinoEFotos() {
  return (
    <p className="mt-3 text-center text-sm">
      <Link href="/area-paciente/treinos-enviados" className="text-primary-700 underline">
        Atualizar treino e fotos
      </Link>
      <span className="block text-xs text-gray-500">Opcional: não é preciso para renovar.</span>
    </p>
  );
}
