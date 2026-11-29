"use client";

import { createContext, useCallback, useContext, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { conteudoDoBalao, TUDO_PRONTO, type AcaoDoBalao } from "@/lib/balaoDoAparelho";
import { abertoComoAplicativo, ehIos, ehSamsungInternet, instalar, linkParaChrome, useSituacaoDaInstalacao } from "@/lib/instalacao";
import { ativarNotificacoes, verificarNotificacoes, type EstadoDasNotificacoes } from "@/lib/notificacoesDoAparelho";

// Balão de instalação e notificações da área do paciente/aluno (SPEC
// 28/11/2026, v1.1). Uma instância só, no layout da área: a cada novo acesso
// (carga/recarga, login ou volta real do app ao primeiro plano) reavalia este
// aparelho e mostra no máximo um balão com o que falta. Navegar entre as
// telas não cria outro. "OK" (ou Escape) só fecha este acesso: não instala,
// não pede permissão e não cadastra nada. Sem adiamento de 7 dias.

const ADIAMENTO_ANTIGO = "aviso-instalacao-adiado";
// Tempo em segundo plano que conta como novo acesso ao voltar.
const NOVO_ACESSO_MS = 60_000;

type Vista = "principal" | "como-instalar" | "como-habilitar" | "ios-notificacoes";

type Contexto = {
  notificacoes: EstadoDasNotificacoes | null;
  // Cartões da área: abre o balão já executando a ativação.
  ativarPeloCartao: () => void;
};

const ContextoDoAparelho = createContext<Contexto>({ notificacoes: null, ativarPeloCartao: () => undefined });

export function useAparelho() {
  return useContext(ContextoDoAparelho);
}

function navegadorInterno(agente: string) {
  return /FBAN|FBAV|Instagram|Line\/|; wv\)/i.test(agente);
}

export default function BalaoDoAparelho({ children }: { children: React.ReactNode }) {
  const instalacao = useSituacaoDaInstalacao();
  const [notificacoes, setNotificacoes] = useState<EstadoDasNotificacoes | null>(null);
  const [aberto, setAberto] = useState(false);
  const [vista, setVista] = useState<Vista>("principal");
  const [emAndamento, setEmAndamento] = useState<AcaoDoBalao | "verificar" | null>(null);
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [concluiu, setConcluiu] = useState(false);
  const andamento = useRef(false);
  const abertoRef = useRef(false);
  const ocultoDesde = useRef<number | null>(null);

  useEffect(() => {
    abertoRef.current = aberto;
  }, [aberto]);

  // Novo acesso: verifica e, se faltar algo, abre (uma vez por acesso).
  const avaliarAcesso = useCallback(async () => {
    const estado = await verificarNotificacoes();
    setNotificacoes(estado);
    return estado;
  }, []);

  useEffect(() => {
    try {
      localStorage.removeItem(ADIAMENTO_ANTIGO);
    } catch {
      // Sem armazenamento: nada a limpar.
    }
    let ativo = true;
    void verificarNotificacoes().then((estado) => {
      if (!ativo) return;
      setNotificacoes(estado);
      setAberto(true); // só aparece se houver conteúdo (ver abaixo)
    });
    function aoMudarVisibilidade() {
      if (document.visibilityState === "hidden") {
        ocultoDesde.current = Date.now();
        return;
      }
      const desde = ocultoDesde.current;
      ocultoDesde.current = null;
      // Janela de permissão/instalação em andamento: não cria outro aviso.
      if (andamento.current) return;
      if (abertoRef.current) {
        void verificarNotificacoes().then((estado) => ativo && setNotificacoes(estado));
        return;
      }
      if (desde !== null && Date.now() - desde >= NOVO_ACESSO_MS) {
        void verificarNotificacoes().then((estado) => {
          if (!ativo) return;
          setNotificacoes(estado);
          setConcluiu(false);
          setVista("principal");
          setMensagem(null);
          setAberto(true);
        });
      }
    }
    document.addEventListener("visibilitychange", aoMudarVisibilidade);
    return () => {
      ativo = false;
      document.removeEventListener("visibilitychange", aoMudarVisibilidade);
    };
  }, []);

  const conteudo = notificacoes ? conteudoDoBalao(instalacao, notificacoes) : null;
  const tudoPronto = concluiu && !conteudo;
  const visivel = aberto && notificacoes !== null && (conteudo !== null || tudoPronto);

  const fechar = useCallback(() => {
    setAberto(false);
    setVista("principal");
    setMensagem(null);
    setConcluiu(false);
  }, []);

  async function executar(acao: AcaoDoBalao) {
    setMensagem(null);
    if (acao === "como-instalar") return setVista("como-instalar");
    if (acao === "como-habilitar") return setVista("como-habilitar");
    if (acao === "ativar" && notificacoes === "precisa-instalar") return setVista("ios-notificacoes");
    if (andamento.current) return;
    andamento.current = true;
    setEmAndamento(acao);
    try {
      if (acao === "instalar") {
        const resultado = await instalar();
        if (resultado === "indisponivel") setVista("como-instalar");
        else if (resultado === "recusado") setMensagem("A instalação não foi concluída. Você pode tentar de novo depois.");
        else setMensagem("Instalação iniciada. Quando terminar, abra pelo ícone do aplicativo.");
      } else {
        const antes = conteudo;
        const estado = await ativarNotificacoes();
        setNotificacoes(estado);
        if (estado === "configuradas") {
          setConcluiu(true);
          if (antes?.tipo === "ambos") setMensagem("Notificações configuradas neste aparelho.");
        } else if (estado === "bloqueadas") setVista("como-habilitar");
        else if (estado === "pendente") setMensagem("As notificações não foram autorizadas.");
      }
    } finally {
      andamento.current = false;
      setEmAndamento(null);
    }
  }

  async function verificarDeNovo() {
    if (andamento.current) return;
    andamento.current = true;
    setEmAndamento("verificar");
    try {
      const estado = await avaliarAcesso();
      if (estado === "configuradas") setConcluiu(true);
      if (estado !== "bloqueadas") setVista("principal");
      else setMensagem("As notificações continuam bloqueadas nas configurações.");
    } finally {
      andamento.current = false;
      setEmAndamento(null);
    }
  }

  const ativarPeloCartao = useCallback(() => {
    setVista("principal");
    setMensagem(null);
    setAberto(true);
    void (async () => {
      if (notificacoes === "precisa-instalar") return setVista("ios-notificacoes");
      if (notificacoes === "bloqueadas") return setVista("como-habilitar");
      if (andamento.current) return;
      andamento.current = true;
      setEmAndamento("ativar");
      try {
        const estado = await ativarNotificacoes();
        setNotificacoes(estado);
        if (estado === "configuradas") setConcluiu(true);
        else if (estado === "bloqueadas") setVista("como-habilitar");
        else if (estado === "pendente") setMensagem("As notificações não foram autorizadas.");
      } finally {
        andamento.current = false;
        setEmAndamento(null);
      }
    })();
  }, [notificacoes]);

  return (
    <ContextoDoAparelho.Provider value={{ notificacoes, ativarPeloCartao }}>
      {children}
      {visivel ? (
        <Balao
          titulo={tudoPronto ? "Tudo pronto!" : vista === "principal" ? conteudo!.titulo : TITULOS[vista]}
          descricao={tudoPronto ? TUDO_PRONTO.replace("Tudo pronto! ", "") : vista === "principal" ? conteudo!.texto : DESCRICOES[vista]}
          onFechar={fechar}
        >
          {tudoPronto ? null : vista === "principal" ? (
            <>
              {conteudo!.nota ? <p className="mt-3 rounded-xl bg-primary-50 p-3 text-sm text-primary-900">{conteudo!.nota}</p> : null}
              {conteudo!.erro ? (
                <p className="mt-3 rounded-xl bg-red-50 p-3 text-sm font-medium text-red-800" role="alert">
                  {conteudo!.erro}
                </p>
              ) : null}
              <div className="mt-5 flex flex-col gap-2">
                {conteudo!.acoes.map((acao, i) => (
                  <button
                    key={acao}
                    type="button"
                    onClick={() => void executar(acao)}
                    disabled={emAndamento === acao}
                    aria-busy={emAndamento === acao}
                    className={i === 0 ? CLASSE_PRINCIPAL : CLASSE_SECUNDARIA}
                  >
                    {emAndamento === acao ? <i className="pi pi-spin pi-spinner" aria-hidden /> : <i className={`pi ${ICONES[acao]}`} aria-hidden />}
                    {emAndamento === acao ? (acao === "instalar" ? "Abrindo a instalação..." : "Configurando...") : ROTULOS[acao]}
                  </button>
                ))}
              </div>
            </>
          ) : vista === "como-instalar" ? (
            <ComoInstalar />
          ) : vista === "como-habilitar" ? (
            <>
              <ComoHabilitar />
              <button type="button" onClick={() => void verificarDeNovo()} disabled={emAndamento === "verificar"} className={`mt-4 ${CLASSE_PRINCIPAL}`}>
                {emAndamento === "verificar" ? <i className="pi pi-spin pi-spinner" aria-hidden /> : <i className="pi pi-refresh" aria-hidden />}
                Verificar novamente
              </button>
            </>
          ) : (
            <IosNotificacoes />
          )}
          {mensagem ? (
            <p className="mt-3 text-sm font-medium text-gray-700" role="status">
              {mensagem}
            </p>
          ) : null}
          {vista !== "principal" && !tudoPronto ? (
            <button type="button" onClick={() => setVista("principal")} className={`mt-3 ${CLASSE_SECUNDARIA}`}>
              <i className="pi pi-arrow-left" aria-hidden />
              Voltar
            </button>
          ) : null}
        </Balao>
      ) : null}
    </ContextoDoAparelho.Provider>
  );
}

const TITULOS: Record<Exclude<Vista, "principal">, string> = {
  "como-instalar": "Como instalar",
  "como-habilitar": "Como habilitar notificações",
  "ios-notificacoes": "Notificações no iPhone e iPad",
};
const DESCRICOES: Record<Exclude<Vista, "principal">, string> = {
  "como-instalar": "Siga os passos para instalar neste aparelho.",
  "como-habilitar": "As notificações estão bloqueadas neste aparelho. Só as configurações podem liberá-las:",
  "ios-notificacoes": "No iPhone e no iPad, as notificações funcionam pelo aplicativo da tela inicial (iOS/iPadOS 16.4 ou mais recente).",
};
const ROTULOS: Record<AcaoDoBalao, string> = {
  instalar: "Instalar aplicativo",
  "como-instalar": "Como instalar",
  ativar: "Ativar notificações",
  "como-habilitar": "Como habilitar notificações",
};
const ICONES: Record<AcaoDoBalao, string> = {
  instalar: "pi-download",
  "como-instalar": "pi-mobile",
  ativar: "pi-bell",
  "como-habilitar": "pi-cog",
};
const BASE_BOTAO =
  "inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl px-4 py-3 font-semibold transition focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-400 disabled:cursor-wait disabled:opacity-70";
const CLASSE_PRINCIPAL = `${BASE_BOTAO} bg-primary-800 text-white hover:bg-primary-900`;
const CLASSE_SECUNDARIA = `${BASE_BOTAO} border-2 border-primary-700 bg-white text-primary-800 hover:bg-primary-50`;

function Passos({ itens }: { itens: React.ReactNode[] }) {
  return (
    <ol className="mt-1 list-decimal space-y-2 pl-5 text-gray-700">
      {itens.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ol>
  );
}

function ComoInstalar() {
  const agente = navigator.userAgent;
  if (navegadorInterno(agente))
    return (
      <p className="text-gray-700">
        Este navegador interno não instala aplicativos. Use a opção <strong>Abrir no navegador</strong> do menu deste app (Chrome no Android, Safari no iPhone) e
        instale por lá.
      </p>
    );
  if (ehSamsungInternet(agente))
    return (
      <>
        <p className="text-gray-700">
          Pelo navegador da Samsung, o celular pode bloquear a instalação. Abra no <strong>Google Chrome</strong>, toque nos três pontinhos <strong>⋮</strong> e
          depois em <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>).
        </p>
        <a href={linkParaChrome(window.location.href)} className={`mt-4 no-underline ${CLASSE_PRINCIPAL}`}>
          <i className="pi pi-external-link" aria-hidden />
          Abrir no Chrome
        </a>
      </>
    );
  if (ehIos())
    return (
      <Passos
        itens={[
          <>
            No Safari, toque em <strong>Compartilhar</strong> <i className="pi pi-upload text-xs" aria-hidden />.
          </>,
          <>
            Escolha <strong>Adicionar à Tela de Início</strong> e confirme.
          </>,
          <>Abra o aplicativo pelo ícone criado na tela inicial.</>,
        ]}
      />
    );
  if (/android/i.test(agente))
    return (
      <Passos
        itens={[
          <>
            No Chrome, toque nos três pontinhos <strong>⋮</strong>.
          </>,
          <>
            Escolha <strong>Instalar app</strong> (ou <strong>Adicionar à tela inicial</strong>).
          </>,
          <>Abra o aplicativo pelo ícone criado na tela inicial.</>,
        ]}
      />
    );
  return (
    <Passos
      itens={[
        <>
          Na barra de endereço do navegador, clique no ícone de instalar (ou no menu <strong>⋮</strong> e em <strong>Instalar</strong>).
        </>,
        <>Confirme a instalação e abra o aplicativo pelo atalho criado.</>,
        <>Os nomes dos menus podem variar conforme o navegador.</>,
      ]}
    />
  );
}

function ComoHabilitar() {
  const agente = navigator.userAgent;
  const instalado = abertoComoAplicativo();
  const passos = ehIos()
    ? [
        <>
          Abra os <strong>Ajustes</strong> do iPhone/iPad e toque em <strong>Notificações</strong>.
        </>,
        <>Escolha este aplicativo na lista.</>,
        <>
          Ative <strong>Permitir Notificações</strong> e volte aqui.
        </>,
      ]
    : /android/i.test(agente)
      ? instalado
        ? [
            <>
              Abra as <strong>Configurações</strong> do Android e toque em <strong>Apps</strong>.
            </>,
            <>Escolha este aplicativo (ou o Chrome) e toque em Notificações.</>,
            <>
              Ative <strong>Permitir notificações</strong> e volte aqui.
            </>,
          ]
        : [
            <>Toque no ícone ao lado do endereço do site (cadeado ou ajustes).</>,
            <>
              Abra <strong>Permissões</strong> e depois <strong>Notificações</strong>.
            </>,
            <>
              Escolha <strong>Permitir</strong> e volte aqui.
            </>,
          ]
      : [
          <>Clique no ícone ao lado do endereço do site (cadeado ou ajustes).</>,
          <>
            Em <strong>Notificações</strong>, escolha <strong>Permitir</strong>.
          </>,
          <>Volte aqui e verifique novamente.</>,
        ];
  return (
    <>
      <Passos itens={passos} />
      <p className="mt-2 text-xs text-gray-500">Os nomes dos menus podem variar conforme o aparelho e a versão do sistema.</p>
    </>
  );
}

function IosNotificacoes() {
  return (
    <>
      <Passos
        itens={[
          <>
            No Safari, toque em <strong>Compartilhar</strong> e em <strong>Adicionar à Tela de Início</strong>.
          </>,
          <>Abra o aplicativo pelo ícone criado.</>,
          <>
            Lá, toque em <strong>Ativar notificações</strong>.
          </>,
        ]}
      />
    </>
  );
}

// Modal central: fundo escurecido (sem fechar no toque), sem "X", foco
// contido e devolvido ao fechar; Escape = OK. Rola por dentro em telas baixas.
function Balao({ titulo, descricao, onFechar, children }: { titulo: string; descricao: string; onFechar: () => void; children: React.ReactNode }) {
  const idTitulo = useId();
  const idTexto = useId();
  const painel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const anterior = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const corpo = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = corpo;
      anterior?.focus?.();
    };
  }, []);

  // Foco inicial previsível: o primeiro controle (também ao trocar de vista).
  useEffect(() => {
    painel.current?.querySelector<HTMLElement>("button:not([disabled]), a[href]")?.focus();
  }, [titulo]);

  function teclado(e: React.KeyboardEvent) {
    if (e.key === "Escape") {
      e.preventDefault();
      onFechar();
      return;
    }
    if (e.key !== "Tab" || !painel.current) return;
    const focaveis = Array.from(painel.current.querySelectorAll<HTMLElement>("button:not([disabled]), a[href]"));
    if (!focaveis.length) return;
    const primeiro = focaveis[0];
    const ultimo = focaveis[focaveis.length - 1];
    if (e.shiftKey && document.activeElement === primeiro) {
      e.preventDefault();
      ultimo.focus();
    } else if (!e.shiftKey && document.activeElement === ultimo) {
      e.preventDefault();
      primeiro.focus();
    }
  }

  return createPortal(
    <div className="fixed inset-0 z-[1100] flex items-center justify-center bg-black/55 p-4" onKeyDown={teclado}>
      <div
        ref={painel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={idTitulo}
        aria-describedby={idTexto}
        className="max-h-[calc(100dvh-2rem)] w-full max-w-sm overflow-y-auto rounded-3xl bg-white p-6 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.45)]"
      >
        <span className="relative mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-primary-50 text-primary-700" aria-hidden>
          <i className="pi pi-mobile text-3xl" />
          <span className="absolute -right-1 -top-1 flex h-7 w-7 items-center justify-center rounded-full bg-primary-700 text-white">
            <i className="pi pi-bell text-xs" />
          </span>
        </span>
        <h2 id={idTitulo} className="mt-4 text-center text-xl font-bold text-gray-900">
          {titulo}
        </h2>
        <p id={idTexto} className="mt-2 text-gray-700">
          {descricao}
        </p>
        <div className="mt-2">{children}</div>
        <button
          type="button"
          onClick={onFechar}
          className="mt-4 inline-flex min-h-12 w-full items-center justify-center rounded-xl bg-[#c6f1dc] px-4 py-3 font-bold text-primary-900 transition hover:bg-[#ade9cc] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-400"
        >
          OK
        </button>
      </div>
    </div>,
    document.body
  );
}
