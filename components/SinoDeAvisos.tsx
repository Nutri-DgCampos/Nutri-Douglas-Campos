"use client";

import { useRef, useSyncExternalStore } from "react";
import Link from "next/link";
import { OverlayPanel } from "primereact/overlaypanel";
import { avisar } from "@/lib/avisos";

type Aviso = { id: string; tipo: string; titulo: string; corpo: string; quantidade: number; criada_em: string; lido_em: string | null };
type Dados = { avisos: Aviso[]; naoLidos: number };

const ICONE: Record<string, string> = {
  anamnese: "pi-file-edit",
  relatorio: "pi-chart-bar",
  exames: "pi-heart",
  renovacao: "pi-refresh",
  renovacao_treino: "pi-refresh",
  pagamento_treino: "pi-wallet",
  vinculo: "pi-user-plus",
  desconforto: "pi-exclamation-triangle",
  encerramento: "pi-flag",
  encerramento_treino: "pi-flag",
  relatorio_treino: "pi-chart-bar",
  frequencia: "pi-calendar",
};

function quando(iso: string) {
  return new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

// ---------------------------------------------------------------------------
// Estado compartilhado pelas variantes do sino (barra e menu ficam montadas
// juntas): uma consulta só, e o que uma marca a outra mostra na hora. O
// servidor é a fonte da contagem (todos os não lidos da conta, não só os 30
// da lista).

// erro: a última consulta falhou e ainda não há lista para mostrar.
type Estado = { dados: Dados | null; marcando: ReadonlySet<string>; anuncio: string; erro: boolean };
const INICIAL: Estado = { dados: null, marcando: new Set(), anuncio: "", erro: false };
let estado = INICIAL;
const ouvintes = new Set<() => void>();
function definir(parcial: Partial<Estado>) {
  estado = { ...estado, ...parcial };
  ouvintes.forEach((ouvinte) => ouvinte());
}
const comItem = (conjunto: ReadonlySet<string>, id: string, presente: boolean) => {
  const novo = new Set(conjunto);
  if (presente) novo.add(id);
  else novo.delete(id);
  return novo;
};

// Respostas fora de ordem não voltam o estado: vale só a consulta mais nova,
// e uma consulta que saiu antes de uma marcação confirmada é refeita.
let ultimaConsulta = 0;
let consultaAplicada = 0;
let geracao = 0;

function atualizar(): Promise<boolean> {
  const consulta = ++ultimaConsulta;
  const geracaoDaConsulta = geracao;
  return fetch("/api/avisos", { cache: "no-store" })
    .then((r) => (r.ok ? r.json() : Promise.reject()))
    .then((dados: Dados) => {
      if (consulta < consultaAplicada) return true;
      if (geracaoDaConsulta !== geracao) return atualizar();
      consultaAplicada = consulta;
      definir({ dados, erro: false });
      return true;
    })
    .catch(() => {
      if (!estado.dados) definir({ erro: true });
      return false;
    });
}

// Atualização periódica e ao voltar para a janela, uma vez para todas as variantes.
let parar: (() => void) | null = null;
function assinar(ouvinte: () => void) {
  ouvintes.add(ouvinte);
  if (!parar) {
    void atualizar();
    const intervalo = setInterval(atualizar, 60_000);
    const aoFocar = () => void atualizar();
    window.addEventListener("focus", aoFocar);
    parar = () => {
      clearInterval(intervalo);
      window.removeEventListener("focus", aoFocar);
    };
  }
  return () => {
    ouvintes.delete(ouvinte);
    if (!ouvintes.size && parar) {
      parar();
      parar = null;
    }
  };
}

// "Marcar como visto": grava a leitura só deste aviso, sem abrir o destino.
// Recusa do servidor: nada mudou. Resultado incerto (rede ou erro interno):
// confere no servidor antes de mostrar como visto.
async function marcarComoVisto(id: string): Promise<boolean> {
  if (estado.marcando.has(id)) return false;
  definir({ marcando: comItem(estado.marcando, id, true), anuncio: "" });
  let status = 0;
  try {
    const r = await fetch(`/api/avisos/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao: "marcar_como_visto" }),
    });
    status = r.status;
    if (r.ok) {
      const confirmado: { aviso: { id: string; lido_em: string }; naoLidos: number } = await r.json();
      geracao += 1;
      const dados = estado.dados && {
        avisos: estado.dados.avisos.map((a) => (a.id === id ? { ...a, lido_em: confirmado.aviso.lido_em } : a)),
        naoLidos: confirmado.naoLidos,
      };
      definir({ dados, marcando: comItem(estado.marcando, id, false), anuncio: "Aviso marcado como visto." });
      return true;
    }
  } catch {
    // Sem resposta: resultado incerto.
  }

  if (status >= 400 && status < 500) {
    definir({ marcando: comItem(estado.marcando, id, false) });
    if (status === 404) void atualizar();
    avisar(status === 404 ? "Este aviso não está mais disponível." : "Não foi possível marcar como visto. Tente de novo.", "error");
    return false;
  }

  const conferiu = await atualizar();
  definir({ marcando: comItem(estado.marcando, id, false) });
  if (conferiu && estado.dados?.avisos.find((a) => a.id === id)?.lido_em) {
    definir({ anuncio: "Aviso marcado como visto." });
    return true;
  }
  if (conferiu) {
    avisar("Não foi possível marcar como visto. Tente de novo.", "error");
  } else {
    avisar("Não foi possível confirmar a marcação agora. A lista será conferida de novo em instantes.", "warn");
    setTimeout(() => void atualizar(), 5_000);
  }
  return false;
}

// ---------------------------------------------------------------------------

function ItemDoAviso({ aviso, marcando }: { aviso: Aviso; marcando: boolean }) {
  const abrir = useRef<HTMLAnchorElement>(null);
  const lido = Boolean(aviso.lido_em);

  async function marcar(evento: React.MouseEvent) {
    evento.stopPropagation();
    // O botão some ao concluir: o foco fica no "Abrir" do mesmo aviso.
    if (await marcarComoVisto(aviso.id)) abrir.current?.focus();
  }

  return (
    <li className={`rounded-lg px-2 py-2.5 ${lido ? "" : "bg-primary-50/60"}`}>
      {/* O conteúdo continua abrindo o aviso com o mouse; pelo teclado, o "Abrir" abaixo. */}
      <a href={`/avisos/${aviso.id}`} tabIndex={-1} className="flex items-start gap-3 rounded hover:bg-primary-50">
        <i className={`pi ${ICONE[aviso.tipo] ?? "pi-bell"} mt-1 text-primary-700`} aria-hidden />
        <span className="min-w-0 flex-1">
          <span className={`block truncate text-sm ${lido ? "text-gray-700" : "font-bold text-gray-900"}`}>{aviso.titulo}</span>
          <span className="block text-sm text-gray-600">{aviso.corpo}</span>
          <span className="block text-xs text-gray-500">{quando(aviso.criada_em)}</span>
        </span>
        {lido ? null : (
          <span className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full bg-red-600">
            <span className="sr-only">Não lida</span>
          </span>
        )}
      </a>
      <div className="flex flex-wrap items-center gap-x-4 pl-7">
        <a
          ref={abrir}
          href={`/avisos/${aviso.id}`}
          aria-label={`Abrir: ${aviso.titulo}`}
          className="inline-flex min-h-11 items-center gap-1 text-sm font-semibold text-primary-700 hover:underline"
        >
          Abrir <i className="pi pi-arrow-right text-xs" aria-hidden />
        </a>
        {lido ? (
          <span className="inline-flex min-h-11 items-center gap-1 text-sm text-gray-600">
            <i className="pi pi-check text-xs" aria-hidden />
            Visto
          </span>
        ) : (
          <button
            type="button"
            onClick={marcar}
            disabled={marcando}
            aria-busy={marcando}
            aria-label={`Marcar como visto: ${aviso.titulo}`}
            className="inline-flex min-h-11 items-center gap-1 rounded-md px-1 text-sm font-semibold text-gray-700 hover:bg-gray-100 disabled:cursor-wait disabled:opacity-70"
          >
            <i className={`pi ${marcando ? "pi-spin pi-spinner" : "pi-eye"} text-xs`} aria-hidden />
            {marcando ? "Marcando..." : "Marcar como visto"}
          </button>
        )}
      </div>
    </li>
  );
}

// Sino de avisos do profissional: histórico e contador de não lidos. Abrir o
// sino não marca nada. Em cada aviso: "Abrir" (marca só aquele e leva ao
// conteúdo, em /avisos/[id]) ou "Marcar como visto" (marca só aquele e fica
// no painel). O estado vem do servidor e vale em todos os aparelhos; a lista
// é atualizada a cada minuto e ao voltar para a janela.
export default function SinoDeAvisos({
  variante,
  configurar = "/nutricao/configuracoes/notificacoes",
}: {
  variante: "barra" | "menu";
  // Preferências do módulo (Nutrição ou Treino).
  configurar?: string;
}) {
  const painel = useRef<OverlayPanel>(null);
  const { dados, marcando, anuncio, erro } = useSyncExternalStore(assinar, () => estado, () => INICIAL);

  const naoLidos = dados?.naoLidos ?? 0;
  const contador = naoLidos > 99 ? "99+" : String(naoLidos);
  const rotulo = naoLidos ? `Notificações, ${naoLidos} não ${naoLidos === 1 ? "lida" : "lidas"}` : "Notificações";

  function abrir(evento: React.MouseEvent) {
    void atualizar();
    definir({ anuncio: "" });
    painel.current?.toggle(evento);
  }

  return (
    <>
      {variante === "barra" ? (
        <button
          type="button"
          onClick={abrir}
          aria-label={rotulo}
          aria-haspopup="dialog"
          className="relative flex h-11 w-11 items-center justify-center rounded-full text-white/80 hover:bg-white/10"
        >
          <i className="pi pi-bell text-lg" aria-hidden />
          {naoLidos ? (
            <span className="absolute right-1 top-1 min-w-5 rounded-full bg-red-600 px-1 text-center text-[11px] font-bold leading-5 text-white">{contador}</span>
          ) : null}
        </button>
      ) : (
        <button type="button" onClick={abrir} aria-label={rotulo} aria-haspopup="dialog" className="menu-lateral__item">
          <i className="pi pi-bell" aria-hidden />
          Notificações
          {naoLidos ? (
            <span className="ml-auto min-w-6 rounded-full bg-red-600 px-1.5 text-center text-xs font-bold leading-6 text-white">{contador}</span>
          ) : null}
        </button>
      )}

      <OverlayPanel ref={painel} className="w-[24rem] max-w-[calc(100vw-1rem)]" aria-label="Notificações">
        <div className="flex items-center justify-between gap-2 border-b border-gray-200 pb-2">
          <p className="font-bold text-gray-900">Notificações</p>
          <Link
            href={configurar}
            className="text-xs font-semibold text-primary-700 hover:underline"
            onClick={() => painel.current?.hide()}
          >
            Configurar
          </Link>
        </div>
        <p className="sr-only" role="status" aria-live="polite">
          {anuncio}
        </p>
        {!dados && erro ? (
          <div className="py-4 text-sm text-red-800" role="alert">
            Não foi possível carregar as notificações.{" "}
            <button type="button" className="font-semibold underline" onClick={() => void atualizar()}>
              Tentar de novo
            </button>
          </div>
        ) : !dados ? (
          <p className="py-4 text-sm text-gray-500">Carregando...</p>
        ) : dados.avisos.length === 0 ? (
          <p className="py-4 text-sm text-gray-500">Nenhuma notificação ainda.</p>
        ) : (
          <ul className="-mx-2 max-h-[60vh] overflow-y-auto">
            {dados.avisos.map((aviso) => (
              <ItemDoAviso key={aviso.id} aviso={aviso} marcando={marcando.has(aviso.id)} />
            ))}
          </ul>
        )}
      </OverlayPanel>
    </>
  );
}
