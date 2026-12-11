"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { avisar } from "@/lib/avisos";
import type { AcessoNaMensagem } from "@/lib/avisoDieta";
import { linkWhatsApp } from "@/lib/whatsapp";

// Dados comuns da conferência devolvidos pelo servidor (Dietas e Treino).
export type ConferenciaBase = {
  id: string;
  pacienteId: string;
  estado: string;
  nome: string;
  telefone: string | null;
  numero: string | null;
  email: string | null;
  acesso: "provisoria" | "propria";
  recuperacaoDisponivel: boolean;
  pendencias: { campo: string; texto: string }[];
};

export type EstadoDoAviso = "pendente" | "aguardando_confirmacao";

// Avisar pelo WhatsApp (SPEC 05/12/2026, Dietas; SPEC 08/12/2026, Treino):
// conferência dos dados, prévia da mensagem, abertura do WhatsApp e
// confirmação manual do envio. Abrir a conversa nunca conclui o aviso; só
// "Confirmar envio e concluir", salvo no servidor, retira a pendência. A
// senha provisória digitada fica só nesta janela (o servidor apenas confere
// se é a atual) e some ao fechar.
export default function AvisoPeloWhatsApp<C extends ConferenciaBase>({
  aviso,
  endpoint,
  pessoa,
  linhas,
  mensagem: montarMensagem,
  corpoDaConfirmacao,
  linkDoCadastro,
  onFechar,
  onEstado,
  onConcluido,
}: {
  aviso: { id: string; estado: EstadoDoAviso };
  // Rota das ações (preparar, conferir_senha, abrir, adiar, confirmar).
  endpoint: string;
  // "paciente" (Nutrição) ou "aluno" (Treino).
  pessoa: "paciente" | "aluno";
  // Linhas próprias da conferência (dieta ou treino).
  linhas: (c: C) => [string, string][];
  mensagem: (c: C, acesso: AcessoNaMensagem) => string;
  corpoDaConfirmacao: (c: C) => Record<string, unknown>;
  linkDoCadastro: (c: C) => string;
  onFechar: () => void;
  onEstado: (estado: EstadoDoAviso) => void;
  onConcluido: () => void;
}) {
  const [dados, setDados] = useState<C | null | "erro">(null);
  const [senha, setSenha] = useState("");
  const [senhaConferida, setSenhaConferida] = useState<string | null>(null);
  const [conferindo, setConferindo] = useState(false);
  const [erroSenha, setErroSenha] = useState<string | null>(null);
  const [estado, setEstado] = useState(aviso.estado);
  const [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [bloqueado, setBloqueado] = useState(false);

  useEffect(() => {
    let ativo = true;
    fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "preparar" }),
    })
      .then((r) => (r.ok ? (r.json() as Promise<C>) : Promise.reject(new Error())))
      .then((d) => ativo && setDados(d))
      .catch(() => ativo && setDados("erro"));
    return () => {
      ativo = false;
    };
  }, [endpoint]);

  const conferencia = dados && dados !== "erro" ? dados : null;

  const mensagem = useMemo(() => {
    if (!conferencia || conferencia.pendencias.length || !conferencia.email) return null;
    // Acesso usado na mensagem, pelo estado real do login.
    const acesso: AcessoNaMensagem | null =
      conferencia.acesso === "propria"
        ? { tipo: "propria" }
        : senhaConferida
          ? { tipo: "provisoria", senha: senhaConferida }
          : conferencia.recuperacaoDisponivel
            ? { tipo: "recuperar" }
            : null;
    if (!acesso) return null;
    try {
      return montarMensagem(conferencia, acesso);
    } catch {
      return null;
    }
  }, [conferencia, senhaConferida, montarMensagem]);
  const link = mensagem && conferencia?.numero ? linkWhatsApp(conferencia.numero, mensagem) : null;

  async function acao(corpo: Record<string, unknown>) {
    const r = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corpo),
    });
    return { ok: r.ok, status: r.status, corpo: await r.json().catch(() => null) };
  }

  async function conferirSenha() {
    if (!senha.trim() || conferindo) return;
    setConferindo(true);
    setErroSenha(null);
    const r = await acao({ acao: "conferir_senha", senha }).catch(() => null);
    setConferindo(false);
    if (r?.ok && r.corpo?.valida) {
      setSenhaConferida(senha);
    } else {
      setSenhaConferida(null);
      setErroSenha(r?.ok ? `Esta não é a senha provisória atual do ${pessoa}.` : "Não foi possível conferir a senha. Tente novamente.");
    }
  }

  async function abrirWhatsApp() {
    if (!link || ocupado) return;
    setOcupado(true);
    setErro(null);
    // A janela é aberta no clique (sem esperar a rede), para o navegador não
    // bloquear; o estado é registrado em seguida.
    const janela = window.open(link, "_blank");
    if (janela) janela.opener = null;
    const r = await acao({ acao: "abrir" }).catch(() => null);
    setOcupado(false);
    if (!r?.ok) {
      setErro(r?.corpo?.erro ?? "Não foi possível registrar a abertura. O aviso continua pendente.");
      return;
    }
    setEstado("aguardando_confirmacao");
    onEstado("aguardando_confirmacao");
    setBloqueado(!janela);
  }

  async function confirmar() {
    if (!conferencia || ocupado) return;
    setOcupado(true);
    setErro(null);
    const r = await acao({ acao: "confirmar", ...corpoDaConfirmacao(conferencia) }).catch(() => null);
    setOcupado(false);
    if (!r?.ok) {
      setErro(r?.corpo?.erro ?? "Não foi possível salvar a confirmação. O aviso continua pendente; tente novamente.");
      return;
    }
    avisar(`Aviso pelo WhatsApp concluído para ${conferencia.nome}.`, "success");
    onConcluido();
  }

  async function aindaNao() {
    if (ocupado) return;
    setOcupado(true);
    const r = await acao({ acao: "adiar" }).catch(() => null);
    setOcupado(false);
    if (r?.ok) onEstado("pendente");
    onFechar();
  }

  const aguardando = estado === "aguardando_confirmacao";

  return (
    <Dialog
      header="Avisar pelo WhatsApp"
      visible
      onHide={onFechar}
      className="w-[min(40rem,calc(100vw-1rem))]"
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {aguardando ? (
            <>
              <Button type="button" label="Ainda não enviei" text onClick={aindaNao} disabled={ocupado} />
              <Button type="button" label="Confirmar envio e concluir" icon="pi pi-check" loading={ocupado} onClick={confirmar} disabled={!conferencia} />
            </>
          ) : (
            <>
              <Button type="button" label="Cancelar" text onClick={onFechar} disabled={ocupado} />
              <Button
                type="button"
                label="Abrir WhatsApp"
                icon="pi pi-whatsapp"
                severity="success"
                loading={ocupado}
                disabled={!link}
                onClick={abrirWhatsApp}
              />
            </>
          )}
        </div>
      }
    >
      {dados === null ? (
        <p className="text-sm text-gray-500">Carregando os dados do paciente…</p>
      ) : dados === "erro" ? (
        <p role="alert" className="text-sm text-red-800">
          Não foi possível carregar os dados do aviso. Feche e tente de novo.
        </p>
      ) : (
        <div className="space-y-4 text-sm">
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1">
            <dt className="text-gray-500">{pessoa === "aluno" ? "Aluno" : "Paciente"}</dt>
            <dd className="font-semibold text-gray-900">{dados.nome}</dd>
            <dt className="text-gray-500">Telefone</dt>
            <dd className="text-gray-900">{dados.telefone?.trim() || "Não informado"}</dd>
            <dt className="text-gray-500">E-mail de acesso</dt>
            <dd className="break-all text-gray-900">{dados.email || "Sem acesso cadastrado"}</dd>
            {linhas(dados).map(([rotulo, valor]) => (
              <Fragment key={rotulo}>
                <dt className="text-gray-500">{rotulo}</dt>
                <dd className="text-gray-900">{valor}</dd>
              </Fragment>
            ))}
          </dl>

          {dados.pendencias.length ? (
            <div role="alert" className="rounded-lg bg-amber-50 p-3 text-amber-900">
              <p className="font-semibold">Antes de avisar, corrija:</p>
              <ul className="ml-4 mt-1 list-disc">
                {dados.pendencias.map((p) => (
                  <li key={p.campo}>{p.texto}</li>
                ))}
              </ul>
              <Link href={linkDoCadastro(dados)} className="mt-2 inline-block font-semibold underline">
                Abrir cadastro do {pessoa}
              </Link>
            </div>
          ) : null}

          {!dados.pendencias.length && dados.acesso === "provisoria" ? (
            <div className="rounded-lg border border-gray-200 p-3">
              <p className="text-gray-700">
                O {pessoa} ainda usa a senha provisória. Se você souber qual é, informe para incluí-la na mensagem (ela não é
                guardada).
              </p>
              <div className="mt-2 flex flex-wrap gap-2">
                <InputText
                  type="password"
                  autoComplete="off"
                  value={senha}
                  onChange={(e) => {
                    setSenha(e.target.value);
                    setSenhaConferida(null);
                    setErroSenha(null);
                  }}
                  aria-label="Senha provisória"
                  placeholder="Senha provisória"
                  className="min-w-0 flex-1"
                />
                <Button type="button" label="Usar na mensagem" outlined size="small" loading={conferindo} disabled={!senha.trim()} onClick={conferirSenha} />
              </div>
              {erroSenha ? <p className="mt-1 text-red-800">{erroSenha}</p> : null}
              {senhaConferida ? <p className="mt-1 text-green-800">Senha conferida: incluída na mensagem.</p> : null}
              {!senhaConferida && !dados.recuperacaoDisponivel ? (
                <p className="mt-2 text-amber-900">
                  Sem a senha, o {pessoa} precisaria do “Esqueci minha senha”, mas o envio de e-mails não está configurado. Informe a
                  senha provisória ou defina uma nova no{" "}
                  <Link href={linkDoCadastro(dados)} className="underline">
                    cadastro do {pessoa}
                  </Link>
                  .
                </p>
              ) : null}
            </div>
          ) : null}

          {mensagem ? (
            <div>
              <p className="mb-1 font-semibold text-gray-900">Mensagem</p>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-gray-50 p-3 font-sans text-gray-800" aria-label="Prévia da mensagem">
                {mensagem}
              </pre>
            </div>
          ) : null}

          {aguardando ? (
            <div className="rounded-lg bg-primary-50 p-3 text-primary-900" role="status">
              <p className="font-semibold">Aguardando confirmação de envio</p>
              <p className="mt-1">Confirme somente se você já enviou a mensagem ao {pessoa} pelo WhatsApp.</p>
              {link ? (
                <a href={link} target="_blank" rel="noopener noreferrer" className="mt-2 inline-block font-semibold underline">
                  {bloqueado ? "O navegador bloqueou a abertura. Abrir WhatsApp novamente" : "Abrir WhatsApp novamente"}
                </a>
              ) : null}
            </div>
          ) : null}

          {erro ? (
            <p role="alert" className="rounded-lg bg-red-50 p-3 text-red-800">
              {erro}
            </p>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
