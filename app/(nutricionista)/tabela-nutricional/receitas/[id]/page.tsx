"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Dropdown } from "primereact/dropdown";
import { InputNumber } from "primereact/inputnumber";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Skeleton } from "primereact/skeleton";
import { Tag } from "primereact/tag";
import BotaoVoltar from "@/components/BotaoVoltar";
import BuscaAlimento from "@/components/nutricao/BuscaAlimento";
import { PreviaDaTabela, ResultadoDaLupaNaTela } from "@/components/rotulagem/PreviaDaTabela";
import { VersoesDaReceita } from "@/components/rotulagem/VersoesDaReceita";
import { avisar } from "@/lib/avisos";
import { NUTRIENTES_DE_ENTRADA, type NutrienteDeEntrada, type Pendencia, type ResultadoDoCalculo, type ValorDeEntrada } from "@/lib/rotulagem/calculo";
import { ALERGENICOS, CRITERIOS_SEM_ADICAO_DE_ACUCARES, FORA_DO_ESCOPO, LUPA_OPCIONAL, LUPA_VEDADA, type NutrienteDaLupa } from "@/lib/rotulagem/normas/catalogo";
import { GRUPOS_DO_ANEXO_V, PORCOES_DO_ANEXO_V } from "@/lib/rotulagem/normas/porcoes";
import { type Complemento, type DadosDaReceita, type EstadoDoAlergenico, type ItemDaReceita } from "@/lib/rotulagem/receita";

type Receita = { id: string; nome: string; cliente_id: string | null; dados: DadosDaReceita; revisao: number; arquivada_em: string | null };
type Avaliacao = {
  resultado: ResultadoDoCalculo;
  porcaoUsada: { valor: number | null; texto: string };
  lista: { texto: string };
  alergenicos: { texto: string | null };
  gerais: { textos: string[] };
  pendencias: Pendencia[];
  foraDoEscopo: string[];
  situacao: "rascunho" | "com_pendencias" | "pronta";
  versaoDoCatalogo: string;
  composicaoUsada: { itemId: string; nome: string; fonte: string; quantidade: number | null; base: string; conversao: string | null; composicao: Partial<Record<NutrienteDeEntrada, ValorDeEntrada>> }[];
};
type Medida = { id: string; nome_singular: string; quantidade: number };
type InfoDoAlimento = { fonte: string; unidade_base: "g" | "ml"; densidade_g_ml: number | null; medidas: Medida[] };

const ESPERA = 1200;
const novoId = () => globalThis.crypto.randomUUID();

const ESTADO_DO_ALERGENICO: { value: EstadoDoAlergenico; label: string }[] = [
  { value: "nao_contem", label: "Não contém" },
  { value: "contem", label: "Contém" },
  { value: "contem_derivados", label: "Contém derivados" },
  { value: "contem_e_derivados", label: "Contém e derivados" },
  { value: "pode_conter", label: "Pode conter (contaminação cruzada)" },
];

function Secao({ titulo, children, id }: { titulo: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="cartao mt-4 p-4 lg:p-5" aria-label={titulo}>
      <h2 className="text-lg font-bold text-gray-900">{titulo}</h2>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Rotulo({ texto, children, dica }: { texto: string; children: React.ReactNode; dica?: string }) {
  return (
    <label className="block text-sm font-semibold text-gray-900">
      {texto}
      <div className="mt-1 font-normal">{children}</div>
      {dica ? <span className="mt-0.5 block text-xs font-normal text-gray-500">{dica}</span> : null}
    </label>
  );
}

function Estado({ v }: { v: ValorDeEntrada | undefined }) {
  if (!v || v.estado === "indisponivel") return <span className="rounded bg-red-50 px-1 text-xs font-semibold text-red-800" title={v?.fonte}>falta</span>;
  if (v.estado === "traco") return <span className="rounded bg-amber-50 px-1 text-xs text-amber-900" title={v.fonte}>Tr</span>;
  const n = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return (
    <span className="text-xs text-gray-700" title={v.fonte}>
      {v.estado === "valor" ? n(v.valor) : `${n(v.min)}–${n(v.max)}`}
    </span>
  );
}

// Editor de um produto ou receita do Módulo Tabela Nutricional.
export default function ReceitaDeRotulagemPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [receita, setReceita] = useState<Receita | null | "falha" | undefined>(undefined);
  const [avaliacao, setAvaliacao] = useState<Avaliacao | null>(null);
  const [versoes, setVersoes] = useState<unknown[]>([]);
  const [clientes, setClientes] = useState<{ label: string; value: string }[]>([]);
  const [estado, setEstado] = useState<"salvo" | "pendente" | "salvando" | "erro" | "conflito">("salvo");
  const [infos, setInfos] = useState<Record<string, InfoDoAlimento>>({});
  const [complementoAberto, setComplementoAberto] = useState<string | null>(null);

  const atual = useRef<Receita | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const gravando = useRef<Promise<boolean> | null>(null);
  const pendente = useRef(false);
  // Referência estável para reagendar a gravação (o salvamento chama a si mesmo).
  const gravarRef = useRef<() => Promise<boolean>>(async () => true);

  const carregarInfo = useCallback(async (alimentoId: string) => {
    const r = await fetch(`/api/nutricao/alimentos/${alimentoId}`, { cache: "no-store" }).catch(() => null);
    if (!r?.ok) return;
    const d = await r.json();
    setInfos((x) => ({ ...x, [alimentoId]: { fonte: d.alimento?.fonte ?? d.fonte, unidade_base: d.alimento?.unidade_base ?? d.unidade_base, densidade_g_ml: d.alimento?.densidade_g_ml ?? null, medidas: d.medidas ?? [] } }));
  }, []);

  const carregar = useCallback(async () => {
    const [r, c] = await Promise.all([fetch(`/api/rotulagem/receitas/${id}`, { cache: "no-store" }).catch(() => null), fetch("/api/rotulagem/clientes", { cache: "no-store" }).catch(() => null)]);
    if (!r?.ok) {
      setReceita(r?.status === 404 ? null : "falha");
      return;
    }
    const d = await r.json();
    atual.current = d.receita;
    setReceita(d.receita);
    setAvaliacao(d.avaliacao);
    setVersoes(d.versoes);
    setEstado("salvo");
    pendente.current = false;
    if (c?.ok) setClientes(((await c.json()).clientes as { id: string; nome: string }[]).map((x) => ({ label: x.nome, value: x.id })));
    for (const item of (d.receita as Receita).dados.ingredientes) if (item.alimentoId) void carregarInfo(item.alimentoId);
  }, [id, carregarInfo]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar();
  }, [carregar]);

  const gravar = useCallback(async (): Promise<boolean> => {
    if (timer.current) clearTimeout(timer.current);
    while (gravando.current) await gravando.current;
    const r = atual.current;
    if (!r || !pendente.current) return true;
    pendente.current = false;
    setEstado("salvando");
    const promessa = (async () => {
      const resposta = await fetch(`/api/rotulagem/receitas/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ nome: r.nome, clienteId: r.cliente_id, dados: r.dados, revisao: r.revisao }),
      }).catch(() => null);
      const corpo = await resposta?.json().catch(() => null);
      if (resposta?.status === 409) {
        setEstado("conflito");
        avisar(corpo?.erro ?? "A receita foi alterada em outra janela.", "error");
        return false;
      }
      if (!resposta?.ok) {
        pendente.current = true;
        setEstado("erro");
        if (resposta?.status === 400) avisar(corpo?.erro ?? "Dados inválidos.", "error");
        return false;
      }
      atual.current = { ...atual.current!, revisao: corpo.revisao };
      setReceita(atual.current);
      setAvaliacao(corpo.avaliacao);
      setEstado(pendente.current ? "pendente" : "salvo");
      return true;
    })();
    gravando.current = promessa;
    const ok = await promessa;
    gravando.current = null;
    if (ok && pendente.current) timer.current = setTimeout(() => void gravarRef.current(), ESPERA);
    return ok;
  }, [id]);

  useEffect(() => {
    gravarRef.current = gravar;
  }, [gravar]);

  useEffect(() => {
    const aoSair = (e: BeforeUnloadEvent) => {
      if (pendente.current) e.preventDefault();
    };
    window.addEventListener("beforeunload", aoSair);
    return () => window.removeEventListener("beforeunload", aoSair);
  }, []);

  function alterar(mudanca: (r: Receita) => void) {
    if (!atual.current || estado === "conflito" || atual.current.arquivada_em) return;
    const copia = structuredClone(atual.current);
    mudanca(copia);
    atual.current = copia;
    setReceita(copia);
    pendente.current = true;
    setEstado("pendente");
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void gravarRef.current(), ESPERA);
  }
  const dados = (m: (d: DadosDaReceita) => void) => alterar((r) => m(r.dados));
  const item = (itemId: string, m: (i: ItemDaReceita) => void) => dados((d) => m(d.ingredientes.find((i) => i.id === itemId)!));

  if (receita === undefined) {
    return (
      <main className="min-w-0 flex-1 p-4 lg:p-8">
        <Skeleton height="24rem" borderRadius="16px" />
      </main>
    );
  }
  if (receita === null || receita === "falha") {
    return (
      <main className="min-w-0 flex-1 p-4 lg:p-8">
        <div className="cartao mx-auto max-w-xl p-6 text-center">
          <p className="font-semibold text-gray-900">{receita === null ? "Receita não encontrada." : "Não foi possível carregar a receita."}</p>
          <Button type="button" className="mt-3" label={receita === null ? "Voltar ao módulo" : "Tentar de novo"} onClick={() => (receita === null ? router.push("/tabela-nutricional") : void carregar())} />
        </div>
      </main>
    );
  }

  const d = receita.dados;
  const somenteLeitura = Boolean(receita.arquivada_em) || estado === "conflito";
  const itemAnexoV = PORCOES_DO_ANEXO_V.find((p) => p.id === d.porcao.itemAnexoV) ?? null;
  const vedada = LUPA_VEDADA.find((l) => l.item === d.enquadramento.lupaVedadaItem) ?? null;
  const rotuloDoEstado = { salvo: "Salvo", pendente: "Alterações não salvas", salvando: "Salvando...", erro: "Erro ao salvar: tentando de novo", conflito: "Alterada em outra janela: recarregue" }[estado];

  return (
    <main className="min-w-0 flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-6xl">
        <BotaoVoltar rotulo="Voltar ao Módulo Tabela Nutricional" onClick={() => router.push("/tabela-nutricional")} />
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="min-w-0 flex-1 truncate text-3xl font-bold text-gray-900">{receita.nome}</h1>
          <span className={`text-sm ${estado === "erro" || estado === "conflito" ? "font-semibold text-red-700" : "text-gray-500"}`} role="status">
            {rotuloDoEstado}
          </span>
          {estado === "conflito" ? <Button type="button" label="Recarregar" icon="pi pi-refresh" size="small" onClick={() => void carregar()} /> : null}
        </div>
        {receita.arquivada_em ? <p className="mt-2 rounded-lg bg-gray-100 p-2 text-sm text-gray-700">Receita arquivada: somente leitura. Reative na lista para editar.</p> : null}

        <div className="mt-2 grid gap-6 xl:grid-cols-[minmax(0,1fr)_26rem]">
          <div className="min-w-0">
            <Secao titulo="Identificação">
              <div className="grid gap-3 md:grid-cols-2">
                <Rotulo texto="Nome do produto ou receita">
                  <InputText value={receita.nome} maxLength={200} disabled={somenteLeitura} onChange={(e) => alterar((r) => (r.nome = e.target.value))} className="w-full" />
                </Rotulo>
                <Rotulo texto="Cliente (opcional)">
                  <Dropdown value={receita.cliente_id} options={clientes} disabled={somenteLeitura} onChange={(e) => alterar((r) => (r.cliente_id = e.value ?? null))} placeholder="Sem cliente" showClear filter className="w-full" />
                </Rotulo>
              </div>
              <div className="mt-3">
                <Rotulo texto="Descrição e modo de preparo">
                  <InputTextarea value={d.descricao} maxLength={5000} rows={3} autoResize disabled={somenteLeitura} onChange={(e) => dados((x) => (x.descricao = e.target.value))} className="w-full" />
                </Rotulo>
              </div>
            </Secao>

            <Secao titulo="Enquadramento">
              <div className="grid gap-3 md:grid-cols-2">
                <Rotulo texto="Categoria do alimento" dica="Ex.: bolo sem recheio, molho de tomate, pão de queijo congelado.">
                  <InputText value={d.enquadramento.categoria} maxLength={300} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.enquadramento.categoria = e.target.value))} className="w-full" />
                </Rotulo>
                <Rotulo texto="Apresentação">
                  <Dropdown
                    value={d.base}
                    options={[{ label: "Sólido ou semissólido (g)", value: "g" }, { label: "Líquido (ml)", value: "ml" }]}
                    disabled={somenteLeitura}
                    onChange={(e) => dados((x) => (x.base = e.value))}
                    className="w-full"
                  />
                </Rotulo>
              </div>
              <label className="mt-3 flex items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" checked={d.enquadramento.prontoParaConsumo} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.enquadramento.prontoParaConsumo = e.target.checked))} />
                Pronto para o consumo tal como exposto à venda (não requer preparo com adição de outros ingredientes)
              </label>
              <details className="mt-3 rounded-lg border border-gray-200 p-3">
                <summary className="cursor-pointer text-sm font-semibold text-gray-900">Produtos com regras especiais (fora do escopo validado)</summary>
                <p className="mt-1 text-xs text-gray-500">Marcados, o rótulo final não é emitido: estas regras não foram implementadas nesta versão.</p>
                <div className="mt-2 grid gap-1 md:grid-cols-2">
                  {FORA_DO_ESCOPO.map((f) => (
                    <label key={f.chave} className="flex items-start gap-2 text-sm text-gray-800">
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={d.enquadramento.foraDoEscopo.includes(f.chave)}
                        disabled={somenteLeitura}
                        onChange={(e) => dados((x) => (x.enquadramento.foraDoEscopo = e.target.checked ? [...x.enquadramento.foraDoEscopo, f.chave] : x.enquadramento.foraDoEscopo.filter((c) => c !== f.chave)))}
                      />
                      {f.texto}
                    </label>
                  ))}
                </div>
              </details>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <Rotulo texto="Lupa vedada (IN 75, Anexo XVI)" dica="Só se o alimento estiver na lista do Anexo XVI.">
                  <Dropdown
                    value={d.enquadramento.lupaVedadaItem}
                    options={LUPA_VEDADA.map((l) => ({ label: `${l.item}. ${l.texto}`, value: l.item }))}
                    disabled={somenteLeitura}
                    onChange={(e) => dados((x) => {
                      x.enquadramento.lupaVedadaItem = e.value ?? null;
                      x.enquadramento.lupaSomenteNutrientes = null;
                    })}
                    placeholder="Não está na lista"
                    showClear
                    className="w-full"
                  />
                </Rotulo>
                <Rotulo texto="Lupa opcional (RDC 429, art. 18, § 3º)">
                  <Dropdown value={d.enquadramento.lupaOpcional} options={LUPA_OPCIONAL.map((l) => ({ label: l.texto, value: l.chave }))} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.enquadramento.lupaOpcional = e.value ?? null))} placeholder="Não se aplica" showClear className="w-full" />
                </Rotulo>
              </div>
              {vedada?.condicional ? (
                <fieldset className="mt-3 text-sm text-gray-800">
                  <legend className="font-semibold">Nutrientes alterados por ingredientes adicionados (art. 18, § 2º)</legend>
                  <div className="mt-1 flex flex-wrap gap-4">
                    {(["acucares_adicionados", "gorduras_saturadas", "sodio"] as NutrienteDaLupa[]).map((n) => (
                      <label key={n} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={d.enquadramento.lupaSomenteNutrientes?.includes(n) ?? false}
                          disabled={somenteLeitura}
                          onChange={(e) =>
                            dados((x) => {
                              const atuais = x.enquadramento.lupaSomenteNutrientes ?? [];
                              const novos = e.target.checked ? [...atuais, n] : atuais.filter((y) => y !== n);
                              x.enquadramento.lupaSomenteNutrientes = novos.length ? novos : null;
                            })
                          }
                        />
                        {{ acucares_adicionados: "Açúcares adicionados", gorduras_saturadas: "Gorduras saturadas", sodio: "Sódio" }[n]}
                      </label>
                    ))}
                  </div>
                </fieldset>
              ) : null}
            </Secao>

            <Secao titulo="Ingredientes" id="ingredientes">
              {d.ingredientes.length === 0 ? <p className="text-sm text-gray-500">Nenhum ingrediente. Busque na base (TACO e alimentos próprios) ou inclua água.</p> : null}
              <ul className="space-y-3">
                {d.ingredientes.map((i) => {
                  const info = i.alimentoId ? infos[i.alimentoId] : null;
                  const usado = avaliacao?.composicaoUsada.find((c) => c.itemId === i.id);
                  const baseDoIngrediente = i.tipo === "agua" ? "ml" : info?.unidade_base ?? "g";
                  const precisaDensidade = i.unidade !== "medida" && i.unidade !== baseDoIngrediente;
                  return (
                    <li key={i.id} className="rounded-xl border border-gray-200 p-3">
                      <div className="flex flex-wrap items-start gap-2">
                        <p className="min-w-0 flex-1 font-semibold text-gray-900">
                          {i.tipo === "agua" ? "Água" : i.alimentoNome}
                          {info ? <span className="ml-2 text-xs font-normal text-gray-500">{info.fonte === "taco" ? "TACO" : "Alimento próprio"} · por 100 {info.unidade_base}</span> : null}
                        </p>
                        <Button type="button" icon="pi pi-trash" text rounded severity="danger" aria-label={`Remover ${i.alimentoNome || "água"}`} disabled={somenteLeitura} onClick={() => dados((x) => (x.ingredientes = x.ingredientes.filter((y) => y.id !== i.id)))} />
                      </div>
                      <div className="mt-2 grid gap-2 md:grid-cols-[8rem_10rem_minmax(0,1fr)]">
                        <InputNumber value={i.quantidade} onValueChange={(e) => item(i.id, (y) => (y.quantidade = e.value ?? null))} min={0} maxFractionDigits={3} locale="pt-BR" disabled={somenteLeitura} inputClassName="w-full" aria-label="Quantidade" placeholder="Quantidade" />
                        <Dropdown
                          value={i.unidade}
                          options={[{ label: "gramas (g)", value: "g" }, { label: "mililitros (ml)", value: "ml" }, ...(i.tipo === "alimento" ? [{ label: "medida caseira", value: "medida" }] : [])]}
                          onChange={(e) => item(i.id, (y) => (y.unidade = e.value))}
                          disabled={somenteLeitura}
                          aria-label="Unidade"
                        />
                        {i.unidade === "medida" ? (
                          <Dropdown
                            value={i.medidaId}
                            options={(info?.medidas ?? []).map((m) => ({ label: `${m.nome_singular} (${m.quantidade.toLocaleString("pt-BR")} ${baseDoIngrediente})`, value: m.id }))}
                            onChange={(e) => item(i.id, (y) => (y.medidaId = e.value))}
                            placeholder={info?.medidas.length ? "Escolha a medida" : "Alimento sem medidas cadastradas"}
                            disabled={somenteLeitura}
                            aria-label="Medida caseira"
                          />
                        ) : (
                          <span className="self-center text-xs text-gray-500">{usado?.conversao ?? ""}</span>
                        )}
                      </div>
                      {precisaDensidade ? (
                        <div className="mt-2 grid gap-2 md:grid-cols-[10rem_minmax(0,1fr)]">
                          <InputNumber
                            value={i.densidade?.gPorMl ?? null}
                            onValueChange={(e) => item(i.id, (y) => (y.densidade = e.value ? { gPorMl: e.value, fonte: y.densidade?.fonte ?? "" } : null))}
                            min={0}
                            maxFractionDigits={4}
                            locale="pt-BR"
                            suffix=" g/ml"
                            disabled={somenteLeitura}
                            aria-label="Densidade"
                            placeholder="Densidade"
                          />
                          <InputText value={i.densidade?.fonte ?? ""} maxLength={300} disabled={somenteLeitura || !i.densidade} onChange={(e) => item(i.id, (y) => (y.densidade = y.densidade ? { ...y.densidade, fonte: e.target.value } : null))} placeholder="Fonte da densidade (obrigatória)" aria-label="Fonte da densidade" />
                          <span className="text-xs text-atencao-700 md:col-span-2">A base deste ingrediente é {baseDoIngrediente}: a conversão de {i.unidade} precisa da densidade. 1 g não é tratado como 1 ml.</span>
                        </div>
                      ) : null}
                      {i.tipo === "agua" ? (
                        <div className="mt-2 flex flex-wrap gap-4 text-sm text-gray-800">
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={i.aguaSemNutrientes} disabled={somenteLeitura} onChange={(e) => item(i.id, (y) => (y.aguaSemNutrientes = e.target.checked))} />
                            Água potável sem nutrientes (confirmo)
                          </label>
                          <label className="flex items-center gap-2">
                            <input type="checkbox" checked={i.evaporada} disabled={somenteLeitura} onChange={(e) => item(i.id, (y) => (y.evaporada = e.target.checked))} />
                            Evapora no preparo (fica fora da lista de ingredientes)
                          </label>
                        </div>
                      ) : null}
                      {info && info.fonte !== "taco" ? (
                        <label className="mt-2 flex items-center gap-2 text-sm text-gray-800">
                          O carboidrato deste alimento inclui a fibra?
                          <Dropdown
                            value={i.carboidratoIncluiFibra}
                            options={[{ label: "Sim (descontar a fibra)", value: true }, { label: "Não (já é sem fibra)", value: false }]}
                            onChange={(e) => item(i.id, (y) => (y.carboidratoIncluiFibra = e.value ?? null))}
                            placeholder="Confirme"
                            showClear
                            disabled={somenteLeitura}
                          />
                        </label>
                      ) : null}
                      <div className="mt-2 grid gap-2 md:grid-cols-2">
                        <InputText value={i.nomeNaLista} maxLength={300} disabled={somenteLeitura} onChange={(e) => item(i.id, (y) => (y.nomeNaLista = e.target.value))} placeholder="Nome na lista de ingredientes" aria-label="Nome na lista de ingredientes" />
                        <InputText value={i.subingredientes} maxLength={1000} disabled={somenteLeitura || Boolean(i.aditivo)} onChange={(e) => item(i.id, (y) => (y.subingredientes = e.target.value))} placeholder="Subingredientes (ingrediente composto)" aria-label="Subingredientes" />
                      </div>
                      <label className="mt-2 flex flex-wrap items-center gap-2 text-sm text-gray-800">
                        <input type="checkbox" checked={Boolean(i.aditivo)} disabled={somenteLeitura} onChange={(e) => item(i.id, (y) => (y.aditivo = e.target.checked ? { funcao: "", identificacao: "" } : null))} />
                        Aditivo alimentar (vai ao fim da lista: função + nome ou INS)
                        {i.aditivo ? (
                          <>
                            <InputText value={i.aditivo.funcao} maxLength={120} disabled={somenteLeitura} onChange={(e) => item(i.id, (y) => (y.aditivo = { ...y.aditivo!, funcao: e.target.value }))} placeholder="Função (ex.: fermento químico)" aria-label="Função do aditivo" />
                            <InputText value={i.aditivo.identificacao} maxLength={200} disabled={somenteLeitura} onChange={(e) => item(i.id, (y) => (y.aditivo = { ...y.aditivo!, identificacao: e.target.value }))} placeholder="Nome ou INS" aria-label="Nome ou INS do aditivo" />
                          </>
                        ) : null}
                      </label>
                      {usado ? (
                        <div className="mt-2 overflow-x-auto">
                          <table className="text-left">
                            <thead>
                              <tr className="text-[11px] text-gray-500">
                                {NUTRIENTES_DE_ENTRADA.map((n) => (
                                  <th key={n.chave} className="px-1 font-normal">
                                    {n.nome.split(" (")[0]}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              <tr>
                                {NUTRIENTES_DE_ENTRADA.map((n) => (
                                  <td key={n.chave} className="px-1">
                                    <Estado v={usado.composicao[n.chave]} />
                                  </td>
                                ))}
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      ) : null}
                      <Button type="button" text size="small" icon={complementoAberto === i.id ? "pi pi-chevron-up" : "pi pi-chevron-down"} label="Completar dados desta formulação" className="mt-1 !px-0" onClick={() => setComplementoAberto(complementoAberto === i.id ? null : i.id)} />
                      {complementoAberto === i.id ? (
                        <Complementos item={i} somenteLeitura={somenteLeitura} onAlterar={(chave, c) => item(i.id, (y) => (c ? (y.complementos[chave] = c) : delete y.complementos[chave]))} />
                      ) : null}
                    </li>
                  );
                })}
              </ul>
              {!somenteLeitura ? (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <div className="min-w-[16rem] flex-1">
                    <BuscaAlimento
                      placeholder="Adicionar ingrediente da base"
                      onSelecionar={(a) => {
                        dados((x) =>
                          x.ingredientes.push({
                            id: novoId(),
                            tipo: "alimento",
                            alimentoId: a.id,
                            alimentoNome: a.nome,
                            quantidade: null,
                            unidade: a.unidade_base,
                            medidaId: null,
                            densidade: null,
                            aguaSemNutrientes: false,
                            evaporada: false,
                            nomeNaLista: "",
                            subingredientes: "",
                            aditivo: null,
                            carboidratoIncluiFibra: null,
                            complementos: {},
                          })
                        );
                        void carregarInfo(a.id);
                      }}
                    />
                  </div>
                  <Button
                    type="button"
                    icon="pi pi-plus"
                    label="Água"
                    outlined
                    onClick={() =>
                      dados((x) =>
                        x.ingredientes.push({
                          id: novoId(),
                          tipo: "agua",
                          alimentoId: null,
                          alimentoNome: "Água",
                          quantidade: null,
                          unidade: "ml",
                          medidaId: null,
                          densidade: null,
                          aguaSemNutrientes: false,
                          evaporada: false,
                          nomeNaLista: "água",
                          subingredientes: "",
                          aditivo: null,
                          carboidratoIncluiFibra: null,
                          complementos: {},
                        })
                      )
                    }
                  />
                </div>
              ) : null}
            </Secao>

            <Secao titulo="Rendimento, porção e embalagem">
              <div className="grid gap-3 md:grid-cols-3">
                <Rotulo texto={`Rendimento final medido (${d.base})`} dica="Peso ou volume real ao fim do preparo. A diferença conta como perda de água.">
                  <InputNumber value={d.rendimento} onValueChange={(e) => dados((x) => (x.rendimento = e.value ?? null))} min={0} maxFractionDigits={2} locale="pt-BR" disabled={somenteLeitura} inputClassName="w-full" className="w-full" />
                </Rotulo>
                <Rotulo texto={`Conteúdo líquido da embalagem (${d.base})`}>
                  <InputNumber value={d.embalagem.conteudo} onValueChange={(e) => dados((x) => (x.embalagem.conteudo = e.value ?? null))} min={0} maxFractionDigits={2} locale="pt-BR" disabled={somenteLeitura} inputClassName="w-full" className="w-full" />
                </Rotulo>
                <Rotulo texto="Área do painel principal (cm²)" dica="Define o tamanho da lupa (Anexo XVIII).">
                  <InputNumber value={d.embalagem.areaPainelPrincipalCm2} onValueChange={(e) => dados((x) => (x.embalagem.areaPainelPrincipalCm2 = e.value ?? null))} min={0} maxFractionDigits={1} locale="pt-BR" disabled={somenteLeitura} inputClassName="w-full" className="w-full" />
                </Rotulo>
              </div>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <Rotulo texto="Produto no Anexo V da IN 75" dica={itemAnexoV ? `Grupo ${itemAnexoV.grupo} · porção ${itemAnexoV.porcao.tipo === "fixa" ? itemAnexoV.porcao.valores.map((v) => `${v.valor} ${v.unidade}`).join(" ou ") : itemAnexoV.porcao.texto} · ${itemAnexoV.medidas}` : undefined}>
                  <Dropdown
                    value={d.porcao.itemAnexoV}
                    options={GRUPOS_DO_ANEXO_V.map((g) => ({ label: `Grupo ${g.grupo}: ${g.nome}`, itens: PORCOES_DO_ANEXO_V.filter((p) => p.grupo === g.grupo).map((p) => ({ label: p.produto, value: p.id })) }))}
                    optionGroupLabel="label"
                    optionGroupChildren="itens"
                    onChange={(e) => dados((x) => (x.porcao.itemAnexoV = e.value ?? null))}
                    filter
                    showClear
                    placeholder="Escolha o produto"
                    disabled={somenteLeitura}
                    className="w-full"
                  />
                </Rotulo>
                <Rotulo texto="Como a porção é definida">
                  <Dropdown
                    value={d.porcao.origem}
                    options={[
                      { label: "Porção do Anexo V", value: "anexo_v" },
                      { label: "Alimento comparável do Anexo V (art. 9º, VIII)", value: "similar" },
                      { label: "Embalagem individual: conteúdo total (art. 9º, I)", value: "embalagem_individual" },
                      { label: "Porção por unidade do Anexo V (1 ovo, 1 colher...)", value: "anexo_v_unidade" },
                    ]}
                    onChange={(e) => dados((x) => (x.porcao.origem = e.value))}
                    disabled={somenteLeitura}
                    className="w-full"
                  />
                </Rotulo>
                {d.porcao.origem === "anexo_v_unidade" ? (
                  <Rotulo texto={`Valor da unidade (${d.base})`}>
                    <InputNumber value={d.porcao.valor} onValueChange={(e) => dados((x) => (x.porcao.valor = e.value ?? null))} min={0} maxFractionDigits={2} locale="pt-BR" disabled={somenteLeitura} inputClassName="w-full" className="w-full" />
                  </Rotulo>
                ) : null}
                <Rotulo texto="Medida caseira" dica="Ex.: 1 fatia, 2 colheres de sopa, 1/2 xícara (fração irredutível).">
                  <InputText value={d.porcao.medidaCaseira} maxLength={120} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.porcao.medidaCaseira = e.target.value))} className="w-full" />
                </Rotulo>
                {d.porcao.origem !== "anexo_v" ? (
                  <Rotulo texto="Justificativa da porção">
                    <InputText value={d.porcao.justificativa} maxLength={300} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.porcao.justificativa = e.target.value))} className="w-full" />
                  </Rotulo>
                ) : null}
              </div>
            </Secao>

            <Secao titulo="Açúcares adicionados: critérios de “sem adição” (IN 75, Anexo XX)">
              <p className="text-sm text-gray-600">Só com os quatro critérios confirmados os açúcares adicionados são declarados como 0. Sem eles, vale a quantidade informada nos ingredientes (açúcar total não é açúcar adicionado).</p>
              <div className="mt-2 space-y-1">
                {CRITERIOS_SEM_ADICAO_DE_ACUCARES.map((c) => (
                  <label key={c.chave} className="flex items-start gap-2 text-sm text-gray-800">
                    <input type="checkbox" className="mt-1" checked={d.semAdicaoDeAcucares[c.chave] === true} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.semAdicaoDeAcucares[c.chave] = e.target.checked))} />
                    {c.texto}
                  </label>
                ))}
              </div>
            </Secao>

            <Secao titulo="Lista de ingredientes e advertências (RDC 727 e Lei 10.674)">
              <p className="rounded-lg bg-gray-50 p-2 text-sm text-gray-900">{avaliacao?.lista.texto || "A lista aparece quando houver ingredientes com nome na lista."}</p>
              <label className="mt-2 flex items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" checked={d.declaracoes.listaConfirmada} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.declaracoes.listaConfirmada = e.target.checked))} />
                Conferi a lista de ingredientes (ordem, nomes, compostos e aditivos)
              </label>

              <h3 className="mt-4 font-semibold text-gray-900">Alergênicos (RDC 727, Anexo III)</h3>
              <p className="text-xs text-gray-500">Confirme cada item com a origem da informação (ingrediente, ficha do fabricante, processo). A ausência na base de alimentos não comprova ausência de contaminação cruzada.</p>
              <div className="mt-2 space-y-2">
                {ALERGENICOS.map((a) => {
                  const x = d.declaracoes.alergenicos[a.chave] ?? { estado: null, fonte: "" };
                  return (
                    <div key={a.chave} className="grid gap-2 md:grid-cols-[12rem_14rem_minmax(0,1fr)]">
                      <span className="self-center text-sm text-gray-800">{a.nome}</span>
                      <Dropdown value={x.estado} options={ESTADO_DO_ALERGENICO} onChange={(e) => dados((y) => (y.declaracoes.alergenicos[a.chave] = { ...x, estado: e.value ?? null }))} placeholder="Pendente" showClear disabled={somenteLeitura} aria-label={`${a.nome}: situação`} />
                      <div className="flex gap-2">
                        <InputText value={x.fonte} maxLength={300} disabled={somenteLeitura} onChange={(e) => dados((y) => (y.declaracoes.alergenicos[a.chave] = { ...x, fonte: e.target.value }))} placeholder="Origem da informação" aria-label={`${a.nome}: origem`} className="min-w-0 flex-1" />
                        {a.chave === "crustaceos" && x.estado && x.estado !== "nao_contem" ? (
                          <InputText value={x.especies ?? ""} maxLength={200} disabled={somenteLeitura} onChange={(e) => dados((y) => (y.declaracoes.alergenicos[a.chave] = { ...x, especies: e.target.value }))} placeholder="Espécies (nomes comuns)" aria-label="Espécies de crustáceos" />
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
              <label className="mt-2 flex items-center gap-2 text-sm text-gray-800">
                <input type="checkbox" checked={d.declaracoes.programaDeControleDeAlergenicos} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.declaracoes.programaDeControleDeAlergenicos = e.target.checked))} />
                Há Programa de Controle de Alergênicos (exigido para “pode conter”; RDC 727, art. 14, § 1º)
              </label>
              <div className="mt-4 grid gap-3 md:grid-cols-2">
                <Rotulo texto="Glúten (Lei 10.674/2003)">
                  <div className="flex flex-wrap gap-2">
                    <Dropdown className="max-w-full" value={d.declaracoes.gluten.estado} options={[{ label: "CONTÉM GLÚTEN", value: "contem" }, { label: "NÃO CONTÉM GLÚTEN", value: "nao_contem" }]} onChange={(e) => dados((x) => (x.declaracoes.gluten.estado = e.value ?? null))} placeholder="Pendente" showClear disabled={somenteLeitura} />
                    <InputText value={d.declaracoes.gluten.fonte} maxLength={300} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.declaracoes.gluten.fonte = e.target.value))} placeholder="Origem" aria-label="Glúten: origem" className="min-w-[10rem] flex-1" />
                  </div>
                </Rotulo>
                <Rotulo texto="Lactose (RDC 727, art. 18)">
                  <div className="flex flex-wrap gap-2">
                    <Dropdown className="max-w-full" value={d.declaracoes.lactose.estado} options={[{ label: "Mais de 100 mg/100 (CONTÉM LACTOSE)", value: "contem" }, { label: "Até 100 mg/100 (sem advertência)", value: "nao_contem" }]} onChange={(e) => dados((x) => (x.declaracoes.lactose.estado = e.value ?? null))} placeholder="Pendente" showClear disabled={somenteLeitura} />
                    <InputText value={d.declaracoes.lactose.fonte} maxLength={300} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.declaracoes.lactose.fonte = e.target.value))} placeholder="Origem" aria-label="Lactose: origem" className="min-w-[10rem] flex-1" />
                  </div>
                </Rotulo>
              </div>
              {avaliacao ? (
                <div className="mt-3 space-y-1 rounded-lg bg-gray-50 p-2 text-sm font-bold uppercase text-gray-900">
                  {avaliacao.alergenicos.texto ? <p>{avaliacao.alergenicos.texto}</p> : null}
                  {avaliacao.gerais.textos.map((t) => (
                    <p key={t}>{t}</p>
                  ))}
                </div>
              ) : null}
            </Secao>
          </div>

          <aside className="min-w-0 xl:sticky xl:top-4 xl:self-start">
            <Secao titulo="Resultado">
              {!avaliacao ? (
                <p className="text-sm text-gray-500">Calculando...</p>
              ) : (
                <>
                  <div className="flex flex-wrap items-center gap-2">
                    <Tag
                      value={avaliacao.situacao === "pronta" ? "Pronta para revisão" : avaliacao.situacao === "rascunho" ? "Rascunho" : "Rascunho — dados pendentes"}
                      severity={avaliacao.situacao === "pronta" ? "success" : avaliacao.situacao === "rascunho" ? "secondary" : "warning"}
                      className="selo-status"
                    />
                    <span className="text-xs text-gray-500">Catálogo {avaliacao.versaoDoCatalogo}</span>
                  </div>
                  <div className="mt-3 overflow-x-auto">
                    <PreviaDaTabela
                      tabela={avaliacao.resultado.tabela}
                      porcao={avaliacao.porcaoUsada.texto}
                      medidaCaseira={d.porcao.medidaCaseira}
                      porcoesPorEmbalagem={avaliacao.resultado.embalagemIndividual ? null : avaliacao.resultado.porcoesPorEmbalagem?.texto ?? null}
                      base={d.base}
                    />
                  </div>
                  <h3 className="mt-4 font-semibold text-gray-900">Rotulagem frontal (lupa)</h3>
                  <ResultadoDaLupaNaTela lupa={avaliacao.resultado.lupa} base={d.base} />
                  {avaliacao.pendencias.length ? (
                    <details className="mt-4" open>
                      <summary className="cursor-pointer font-semibold text-atencao-700">Pendências ({avaliacao.pendencias.length})</summary>
                      <ul className="mt-1 max-h-80 list-disc space-y-1 overflow-y-auto pl-5 text-sm text-gray-800">
                        {avaliacao.pendencias.map((p, n) => (
                          <li key={n}>
                            <strong>{p.onde}:</strong> {p.motivo}
                          </li>
                        ))}
                      </ul>
                    </details>
                  ) : null}
                  <details className="mt-4">
                    <summary className="cursor-pointer font-semibold text-gray-900">Memória de cálculo</summary>
                    <Memoria avaliacao={avaliacao} />
                  </details>
                  <label className="mt-4 flex items-start gap-2 text-sm text-gray-800">
                    <input type="checkbox" className="mt-1" checked={d.declaracoes.conferidoPeloNutricionista} disabled={somenteLeitura} onChange={(e) => dados((x) => (x.declaracoes.conferidoPeloNutricionista = e.target.checked))} />
                    Conferi o cálculo, o enquadramento e as declarações desta receita.
                  </label>
                </>
              )}
            </Secao>
            <VersoesDaReceita receitaId={receita.id} versoes={versoes} avaliacao={avaliacao} conferido={d.declaracoes.conferidoPeloNutricionista} antesDeFinalizar={gravar} revisao={receita.revisao} onFinalizada={() => void carregar()} />
          </aside>
        </div>
      </div>
    </main>
  );
}

function Complementos({ item, somenteLeitura, onAlterar }: { item: ItemDaReceita; somenteLeitura: boolean; onAlterar: (chave: NutrienteDeEntrada, c: Complemento | null) => void }) {
  return (
    <div className="mt-2 rounded-lg bg-gray-50 p-2">
      <p className="text-xs text-gray-600">Vale só nesta formulação; a base de alimentos não muda. Informe a fonte (rótulo do fornecedor, laudo, tabela) e a justificativa. “Zero” só com evidência.</p>
      <div className="mt-2 space-y-2">
        {NUTRIENTES_DE_ENTRADA.map((n) => {
          const c = item.complementos[n.chave];
          return (
            <div key={n.chave} className="grid gap-2 md:grid-cols-[11rem_9rem_7rem_minmax(0,1fr)_minmax(0,1fr)]">
              <span className="self-center text-sm text-gray-800">
                {n.nome} ({n.unidade}/100)
              </span>
              <Dropdown
                value={c?.estado ?? null}
                options={[{ label: "Valor", value: "valor" }, { label: "Traço (até)", value: "traco" }, { label: "Indisponível", value: "indisponivel" }]}
                onChange={(e) => onAlterar(n.chave, e.value ? { estado: e.value, valor: null, teto: null, fonte: c?.fonte ?? "", justificativa: c?.justificativa ?? "" } : null)}
                placeholder="Da base"
                showClear
                disabled={somenteLeitura}
                aria-label={`${n.nome}: complemento`}
              />
              <InputNumber
                value={c?.estado === "valor" ? c.valor : c?.estado === "traco" ? c.teto : null}
                onValueChange={(e) => c && onAlterar(n.chave, c.estado === "valor" ? { ...c, valor: e.value ?? null } : { ...c, teto: e.value ?? null })}
                min={0}
                maxFractionDigits={3}
                locale="pt-BR"
                disabled={somenteLeitura || !c || c.estado === "indisponivel"}
                inputClassName="w-full"
                aria-label={`${n.nome}: valor`}
              />
              <InputText value={c?.fonte ?? ""} maxLength={300} disabled={somenteLeitura || !c} onChange={(e) => c && onAlterar(n.chave, { ...c, fonte: e.target.value })} placeholder="Fonte" aria-label={`${n.nome}: fonte`} />
              <InputText value={c?.justificativa ?? ""} maxLength={300} disabled={somenteLeitura || !c} onChange={(e) => c && onAlterar(n.chave, { ...c, justificativa: e.target.value })} placeholder="Justificativa" aria-label={`${n.nome}: justificativa`} />
            </div>
          );
        })}
      </div>
    </div>
  );
}

function Memoria({ avaliacao }: { avaliacao: Avaliacao }) {
  const m = avaliacao.resultado.memoria;
  const n = (x: number) => x.toLocaleString("pt-BR", { maximumFractionDigits: 4 });
  const faixa = (i: { min: number; max: number } | null) => (i ? (i.min === i.max ? n(i.min) : `${n(i.min)} a ${n(i.max)}`) : "indisponível");
  return (
    <div className="mt-2 space-y-2 text-xs text-gray-700">
      <p>{m.modelo}</p>
      <p>
        Massa inicial: {m.massaInicial !== null ? `${n(m.massaInicial)} ${m.base}` : "bases diferentes (ver conversões)"} · Rendimento: {n(m.rendimento)} {m.base} · Porção: {n(m.porcao)} {m.base}
      </p>
      {NUTRIENTES_DE_ENTRADA.map((nutriente) => (
        <div key={nutriente.chave}>
          <p className="font-semibold">
            {nutriente.nome}: total {faixa(m.totais[nutriente.chave])} {nutriente.unidade}
          </p>
          <ul className="pl-3">
            {m.contribuicoes[nutriente.chave].map((c, i) => (
              <li key={i}>
                {c.ingrediente} ({c.conversao}): {faixa(c.valor)}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <p>
        Energia por 100: {faixa(m.energia.por100)} kcal · por porção: {faixa(m.energia.porPorcao)} kcal. {m.energia.formula}
      </p>
    </div>
  );
}
