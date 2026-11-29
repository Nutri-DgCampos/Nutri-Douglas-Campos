"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { avisar, pedirConfirmacao } from "@/lib/avisos";
import { CATEGORIAS, PERFIS, PERSONALIDADES, ROTULO_DO_MODULO, corpoSemRodape, haAlteracao, type Categoria, type Modulo, type Personalidade } from "@/lib/personalidades";

// Personalidades e aprendizado de escrita nas telas de devolutiva (Nutrição e
// Treino; SPEC 28/11/2026). Gerar usa a personalidade escolhida; só o botão
// "Enviar alterações para a IA aprender" ensina (gravar, restaurar e enviar
// ao paciente nunca ensinam).

type Origem = { id: string; personalidade: Personalidade; podeAprender: boolean; rodape: string; base: string; primeira: boolean } | null;
type Regra = { id: string; categoria: Categoria; texto: string; criada_em: string };
type Resultado = { estado: string; mensagem: string; evento?: string; modulo?: Modulo; personalidade?: Personalidade };

const API = "/api/devolutivas/estilo";
const OPCOES = PERSONALIDADES.map((p) => ({ value: p, label: PERFIS[p].nome, resumo: PERFIS[p].resumo }));

export function useEstiloDaDevolutiva(modulo: Modulo, relatorioId: string) {
  const [padrao, setPadrao] = useState<Personalidade | null>(null);
  const [personalidade, setPersonalidade] = useState<Personalidade>("acolhedora");
  const [origem, setOrigem] = useState<Origem | undefined>(undefined);
  const [analisando, setAnalisando] = useState(false);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [estiloAberto, setEstiloAberto] = useState(false);

  const carregar = useCallback(
    async (inicial = false) => {
      const r = await fetch(`${API}?modulo=${modulo}&relatorio=${relatorioId}`, { cache: "no-store" }).catch(() => null);
      const d = r?.ok ? await r.json() : null;
      if (!d) return;
      setPadrao(d.padrao);
      setOrigem(d.geracao ?? null);
      // Na abertura: a personalidade da geração do rascunho ou o padrão.
      if (inicial) setPersonalidade(d.geracao?.personalidade ?? d.padrao);
    },
    [modulo, relatorioId]
  );

  useEffect(() => {
    // Carga inicial vinda do servidor (efeito de sincronização).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar(true);
  }, [carregar]);

  async function usarComoPadrao() {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "padrao", modulo, personalidade }) }).catch(() => null);
    if (!r?.ok) return avisar("Não foi possível salvar o padrão.", "error");
    setPadrao(personalidade);
    avisar(`${PERFIS[personalidade].nome} é o padrão em ${ROTULO_DO_MODULO[modulo]}.`, "success");
  }

  // gravar: grava o texto da tela e devolve a revisão gravada (ou null).
  async function aprender(gravar: () => Promise<number | null>) {
    if (analisando) return;
    setAnalisando(true);
    setResultado(null);
    try {
      const revisao = await gravar();
      if (revisao === null) {
        setResultado({ estado: "falha", mensagem: "Não foi possível analisar suas alterações. Seu texto foi preservado. Tente novamente" });
        return;
      }
      const r = await fetch(API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao: "aprender", modulo, relatorio: relatorioId, revisao }),
      }).catch(() => null);
      const d = await r?.json().catch(() => null);
      setResultado(d?.mensagem ? d : { estado: "falha", mensagem: "Não foi possível analisar suas alterações. Seu texto foi preservado. Tente novamente" });
      await carregar();
    } finally {
      setAnalisando(false);
    }
  }

  async function desfazer(evento: string) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: "desfazer", modulo, evento }) }).catch(() => null);
    if (!r?.ok) return avisar("Não foi possível desfazer este aprendizado.", "error");
    setResultado(null);
    avisar("Aprendizado desfeito.", "success");
  }

  return { modulo, relatorioId, padrao, personalidade, setPersonalidade, origem, recarregarOrigem: () => carregar(), usarComoPadrao, aprender, analisando, resultado, desfazer, estiloAberto, setEstiloAberto };
}

export type EstiloDaDevolutiva = ReturnType<typeof useEstiloDaDevolutiva>;

// Seletor junto ao botão de gerar. Trocar não reescreve o texto nem chama a
// IA: vale para a próxima geração deste rascunho.
export function SeletorDePersonalidade({ estilo, desabilitado = false }: { estilo: EstiloDaDevolutiva; desabilitado?: boolean }) {
  const id = `personalidade-${estilo.relatorioId}`;
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2">
      <div className="min-w-0 flex-1 sm:max-w-xs">
        <label htmlFor={id} className="mb-1 block text-sm font-semibold text-gray-700">
          Personalidade da devolutiva
        </label>
        <Dropdown
          inputId={id}
          value={estilo.personalidade}
          options={OPCOES}
          onChange={(e) => estilo.setPersonalidade(e.value)}
          disabled={desabilitado}
          className="w-full"
          itemTemplate={(o: (typeof OPCOES)[number]) => (
            <div className="max-w-[18rem] whitespace-normal">
              <p className="font-semibold">{o.label}</p>
              <p className="text-xs text-gray-500">{o.resumo}</p>
            </div>
          )}
        />
      </div>
      {estilo.padrao && estilo.personalidade !== estilo.padrao ? (
        <Button type="button" text size="small" icon="pi pi-bookmark" label="Usar como padrão neste módulo" onClick={() => void estilo.usarComoPadrao()} />
      ) : null}
      <Button type="button" text size="small" icon="pi pi-pencil" label="Meu estilo de escrita" onClick={() => estilo.setEstiloAberto(true)} />
      <p className="w-full text-xs text-gray-500">{PERFIS[estilo.personalidade].resumo}</p>
      {estilo.estiloAberto ? <MeuEstiloDeEscrita estilo={estilo} inicial={estilo.resultado?.personalidade ?? estilo.origem?.personalidade ?? estilo.personalidade} /> : null}
    </div>
  );
}

// Origem do texto e o botão de aprendizado (abaixo do editor).
export function AprenderComAlteracoes({ estilo, texto, gravar, ocupado = false }: { estilo: EstiloDaDevolutiva; texto: string; gravar: () => Promise<number | null>; ocupado?: boolean }) {
  const { origem, resultado, analisando } = estilo;
  if (origem === undefined) return null;
  if (origem === null) {
    return texto.trim() ? (
      <p className="mt-2 text-xs text-gray-500">Este texto não tem uma geração da IA de origem conhecida: para ensinar a IA, gere um novo rascunho.</p>
    ) : null;
  }
  const alterado = haAlteracao(origem.base, corpoSemRodape(texto, origem.rodape));
  const disponivel = origem.podeAprender && alterado && !analisando && !ocupado;
  const sucesso = resultado?.estado === "aplicado";
  return (
    <div className="mt-3 rounded-xl border border-gray-200 bg-gray-50 p-3">
      <p className="text-xs font-semibold text-gray-600">Texto gerado no perfil {PERFIS[origem.personalidade].nome}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="small"
          outlined
          icon={analisando ? "pi pi-spin pi-spinner" : "pi pi-lightbulb"}
          label={analisando ? "Analisando suas alterações..." : "Enviar alterações para a IA aprender"}
          disabled={!disponivel}
          aria-busy={analisando}
          onClick={() => void estilo.aprender(gravar)}
        />
        {!origem.podeAprender ? <span className="text-xs text-gray-500">Só quem gerou este rascunho pode ensinar por ele.</span> : null}
      </div>
      <p className="mt-2 text-xs text-gray-600">Somente este botão envia suas alterações para aprendizado. Salvar ou enviar ao paciente não ensina a IA.</p>
      {origem.primeira && alterado ? (
        <p className="mt-1 text-xs text-gray-500">A análise compara o texto gerado pela IA com a sua revisão atual (todas as alterações feitas até agora).</p>
      ) : null}
      {resultado ? (
        <div className={`mt-2 rounded-lg p-2 text-sm ${resultado.estado === "falha" ? "bg-red-50 text-red-800" : sucesso ? "bg-primary-50 text-primary-900" : "bg-white text-gray-700"}`} role="status">
          <p className="font-medium">{resultado.mensagem}</p>
          {sucesso && resultado.modulo && resultado.personalidade ? (
            <>
              <p className="text-xs">
                Aprendizado salvo em {ROTULO_DO_MODULO[resultado.modulo]} · {PERFIS[resultado.personalidade].nome}
              </p>
              <div className="mt-1 flex flex-wrap gap-1">
                <Button type="button" size="small" text label="Ver o que foi aprendido" onClick={() => estilo.setEstiloAberto(true)} />
                <Button type="button" size="small" text severity="secondary" label="Desfazer este aprendizado" onClick={() => resultado.evento && void estilo.desfazer(resultado.evento)} />
              </div>
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

type Evento = {
  id: string;
  tipo: "aprendizado" | "exclusao_regra" | "limpeza" | "desfazer";
  estado: string;
  criado_em: string;
  desfeito_em: string | null;
  regras_aplicadas: Regra[];
  regras_removidas: Regra[];
};
const TIPOS: Record<Evento["tipo"], string> = {
  aprendizado: "Aprendizado",
  exclusao_regra: "Preferência excluída",
  limpeza: "Perfil limpo",
  desfazer: "Aprendizado desfeito",
};

// "Meu estilo de escrita": preferências atuais e histórico, por módulo e
// personalidade (só do profissional; o paciente nunca vê).
function MeuEstiloDeEscrita({ estilo, inicial }: { estilo: EstiloDaDevolutiva; inicial: Personalidade }) {
  const [perfil, setPerfil] = useState<Personalidade>(inicial);
  const [dados, setDados] = useState<{ regras: Regra[]; eventos: Evento[] } | null>(null);
  const titulo = `${ROTULO_DO_MODULO[estilo.modulo]} · ${PERFIS[perfil].nome}`;

  // Só a resposta do pedido mais recente vale (trocar de perfil rápido).
  const ultimo = useRef(0);
  const carregar = useCallback(
    async (p: Personalidade) => {
      const pedido = ++ultimo.current;
      setDados(null);
      const r = await fetch(`${API}?modulo=${estilo.modulo}&personalidade=${p}`, { cache: "no-store" }).catch(() => null);
      const d = r?.ok ? await r.json() : null;
      if (pedido === ultimo.current) setDados(d);
    },
    [estilo.modulo]
  );

  useEffect(() => {
    // Carrega o perfil escolhido (efeito de sincronização com o servidor).
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar(perfil);
  }, [perfil, carregar]);

  async function acao(corpo: Record<string, unknown>, sucesso: string) {
    const r = await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modulo: estilo.modulo, personalidade: perfil, ...corpo }) }).catch(() => null);
    if (!r?.ok) return avisar("Não foi possível concluir.", "error");
    avisar(sucesso, "success");
    await carregar(perfil);
  }

  async function limpar() {
    if (!(await pedirConfirmacao(`Limpar todas as preferências de ${titulo}? As devolutivas já geradas ou enviadas não mudam.`, { aceitar: "Limpar", rejeitar: "Cancelar", titulo: "Limpar preferências" }))) return;
    await acao({ acao: "limpar" }, "Preferências do perfil limpas.");
  }

  return (
    <Dialog header="Meu estilo de escrita" visible onHide={() => estilo.setEstiloAberto(false)} className="w-[min(44rem,calc(100vw-1rem))]">
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-0 flex-1">
          <label htmlFor="perfil-estilo" className="mb-1 block text-sm font-semibold text-gray-700">
            Personalidade ({ROTULO_DO_MODULO[estilo.modulo]})
          </label>
          <Dropdown inputId="perfil-estilo" value={perfil} options={OPCOES} onChange={(e) => setPerfil(e.value)} className="w-full" />
        </div>
      </div>
      <h3 className="mt-4 font-semibold text-gray-900">Preferências atuais · {titulo}</h3>
      {dados === null ? (
        <p className="mt-2 text-sm text-gray-500">Carregando...</p>
      ) : dados.regras.length === 0 ? (
        <p className="mt-2 text-sm text-gray-500">Nenhuma preferência aprendida neste perfil.</p>
      ) : (
        <ul className="mt-2 divide-y divide-gray-100">
          {dados.regras.map((r) => (
            <li key={r.id} className="flex items-center gap-2 py-2 text-sm">
              <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">{CATEGORIAS[r.categoria] ?? r.categoria}</span>
              <span className="min-w-0 flex-1">{r.texto}</span>
              <Button type="button" size="small" text severity="danger" icon="pi pi-trash" aria-label={`Excluir preferência: ${r.texto}`} onClick={() => void acao({ acao: "excluir_regra", regra: r.id }, "Preferência excluída.")} />
            </li>
          ))}
        </ul>
      )}
      {dados && dados.regras.length > 0 ? (
        <Button type="button" size="small" text severity="danger" icon="pi pi-eraser" label="Limpar preferências deste perfil" className="mt-1" onClick={() => void limpar()} />
      ) : null}

      <h3 className="mt-5 font-semibold text-gray-900">Histórico</h3>
      {dados && dados.eventos.length ? (
        <ul className="mt-2 space-y-2">
          {dados.eventos.map((e) => (
            <li key={e.id} className="rounded-lg border border-gray-200 p-2 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-semibold">{TIPOS[e.tipo]}</span>
                <span className="text-xs text-gray-500">{new Date(e.criado_em).toLocaleString("pt-BR")}</span>
                {e.tipo === "aprendizado" ? (
                  <span className="text-xs text-gray-500">
                    {e.estado === "aplicado" ? "revisão autorizada de uma devolutiva" : e.estado === "sem_preferencias" ? "sem preferências novas" : "falhou"}
                    {e.desfeito_em ? " · desfeito" : ""}
                  </span>
                ) : null}
                {e.tipo === "aprendizado" && e.estado === "aplicado" && !e.desfeito_em ? (
                  <Button
                    type="button"
                    size="small"
                    text
                    label="Desfazer"
                    className="ml-auto"
                    onClick={async () => {
                      await estilo.desfazer(e.id);
                      await carregar(perfil);
                    }}
                  />
                ) : null}
              </div>
              {e.regras_aplicadas.length ? <p className="mt-1 text-xs text-primary-800">+ {e.regras_aplicadas.map((r) => r.texto).join(" · ")}</p> : null}
              {e.regras_removidas.length ? <p className="mt-1 text-xs text-gray-500">− {e.regras_removidas.map((r) => r.texto).join(" · ")}</p> : null}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-2 text-sm text-gray-500">Nada registrado ainda.</p>
      )}
    </Dialog>
  );
}
