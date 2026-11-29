"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { Dropdown } from "primereact/dropdown";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { InputTextarea } from "primereact/inputtextarea";
import { Skeleton } from "primereact/skeleton";
import { Tag } from "primereact/tag";
import CabecalhoPagina from "@/components/CabecalhoPagina";
import { avisar, pedirConfirmacao } from "@/lib/avisos";

type Receita = {
  id: string;
  nome: string;
  cliente_id: string | null;
  cliente: string | null;
  arquivada_em: string | null;
  atualizado_em: string;
  ultima_versao: number | null;
  ultima_versao_em: string | null;
  situacao: "rascunho" | "finalizada" | "alterada";
};
type Cliente = { id: string; nome: string; documento: string | null; contato: string | null; email: string | null; telefone: string | null; observacoes: string | null; arquivado_em: string | null; receitas: number };

const SITUACAO: Record<Receita["situacao"], { rotulo: string; cor: "secondary" | "success" | "warning" }> = {
  rascunho: { rotulo: "Rascunho", cor: "secondary" },
  finalizada: { rotulo: "Finalizada", cor: "success" },
  alterada: { rotulo: "Alterada após a última versão", cor: "warning" },
};

const data = (iso: string) => new Date(iso).toLocaleDateString("pt-BR");

const CLIENTE_VAZIO = { nome: "", documento: "", contato: "", email: "", telefone: "", observacoes: "" };

// Módulo Tabela Nutricional (SPEC 24/11/2026): produtos e receitas para
// rotulagem, com clientes comerciais opcionais. Nada aqui é clínico.
export default function TabelaNutricionalPage() {
  const router = useRouter();
  const [aba, setAba] = useState<"receitas" | "clientes">("receitas");
  const [receitas, setReceitas] = useState<Receita[] | null | "falha">(null);
  const [clientes, setClientes] = useState<Cliente[]>([]);
  const [busca, setBusca] = useState("");
  const [cliente, setCliente] = useState<string | null>(null);
  const [situacao, setSituacao] = useState<Receita["situacao"] | null>(null);
  const [arquivadas, setArquivadas] = useState(false);
  const [nova, setNova] = useState<{ nome: string; clienteId: string | null } | null>(null);
  const [criando, setCriando] = useState(false);
  const [editandoCliente, setEditandoCliente] = useState<(typeof CLIENTE_VAZIO & { id?: string }) | null>(null);

  const carregar = useCallback(async () => {
    const [r, c] = await Promise.all([
      fetch(`/api/rotulagem/receitas?arquivadas=${arquivadas ? 1 : 0}`, { cache: "no-store" }).catch(() => null),
      fetch("/api/rotulagem/clientes?arquivados=1", { cache: "no-store" }).catch(() => null),
    ]);
    if (!r?.ok) {
      setReceitas("falha");
      return;
    }
    setReceitas((await r.json()).receitas);
    if (c?.ok) setClientes((await c.json()).clientes);
  }, [arquivadas]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void carregar();
  }, [carregar]);

  const filtradas = useMemo(() => {
    if (!Array.isArray(receitas)) return [];
    const termo = busca.trim().normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
    return receitas.filter(
      (r) =>
        (!termo || r.nome.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().includes(termo)) &&
        (!cliente || r.cliente_id === cliente) &&
        (!situacao || r.situacao === situacao)
    );
  }, [receitas, busca, cliente, situacao]);

  async function criar() {
    if (!nova?.nome.trim()) return;
    setCriando(true);
    const r = await fetch("/api/rotulagem/receitas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(nova) }).catch(() => null);
    const corpo = await r?.json().catch(() => null);
    setCriando(false);
    if (!r?.ok) return avisar(corpo?.erro ?? "Não foi possível criar a receita.", "error");
    router.push(`/tabela-nutricional/receitas/${corpo.id}`);
  }

  async function acao(receita: Receita, nome: "duplicar" | "arquivar" | "desarquivar") {
    if (nome === "arquivar" && !(await pedirConfirmacao(`Arquivar "${receita.nome}"? As versões e PDFs continuam guardados.`, { aceitar: "Arquivar", rejeitar: "Cancelar" }))) return;
    const r = await fetch(`/api/rotulagem/receitas/${receita.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: nome }) }).catch(() => null);
    const corpo = await r?.json().catch(() => null);
    if (!r?.ok) return avisar(corpo?.erro ?? "Não foi possível concluir.", "error");
    if (nome === "duplicar") return router.push(`/tabela-nutricional/receitas/${corpo.id}`);
    avisar(nome === "arquivar" ? "Receita arquivada." : "Receita reativada.", "success");
    void carregar();
  }

  async function salvarCliente() {
    if (!editandoCliente?.nome.trim()) return avisar("Informe o nome ou a razão social.", "warn");
    const { id, ...dados } = editandoCliente;
    const r = await fetch(id ? `/api/rotulagem/clientes/${id}` : "/api/rotulagem/clientes", {
      method: id ? "PUT" : "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(dados),
    }).catch(() => null);
    const corpo = await r?.json().catch(() => null);
    if (!r?.ok) return avisar(corpo?.erro ?? "Não foi possível salvar o cliente.", "error");
    setEditandoCliente(null);
    avisar("Cliente salvo.", "success");
    void carregar();
  }

  async function arquivarCliente(c: Cliente) {
    const r = await fetch(`/api/rotulagem/clientes/${c.id}`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ acao: c.arquivado_em ? "desarquivar" : "arquivar" }) }).catch(() => null);
    if (!r?.ok) return avisar("Não foi possível concluir.", "error");
    void carregar();
  }

  const opcoesDeCliente = clientes.filter((c) => !c.arquivado_em).map((c) => ({ label: c.nome, value: c.id }));

  return (
    <main className="min-w-0 flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-5xl">
        <CabecalhoPagina
          titulo="Módulo Tabela Nutricional"
          descricao="Tabela de informação nutricional e rotulagem frontal de produtos e receitas, com versões e PDF para impressão."
          acao={<Button type="button" icon="pi pi-plus" label="Nova receita" onClick={() => setNova({ nome: "", clienteId: null })} />}
        />

        <div className="mt-6 flex gap-1 border-b border-gray-200" role="tablist" aria-label="Seções do módulo">
          {(["receitas", "clientes"] as const).map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={aba === a}
              onClick={() => setAba(a)}
              className={`-mb-px rounded-t-xl border px-4 py-2 text-sm font-semibold ${aba === a ? "border-gray-200 border-b-white bg-white text-primary-800" : "border-transparent text-gray-600 hover:bg-gray-50"}`}
            >
              {a === "receitas" ? "Produtos e receitas" : "Clientes"}
            </button>
          ))}
        </div>

        {aba === "receitas" ? (
          <>
            <div className="mt-4 grid gap-2 md:grid-cols-[1fr_14rem_14rem]">
              <IconField iconPosition="left">
                <InputIcon className="pi pi-search" />
                <InputText value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar pelo nome" className="w-full" aria-label="Buscar pelo nome" />
              </IconField>
              <Dropdown value={cliente} options={opcoesDeCliente} onChange={(e) => setCliente(e.value)} placeholder="Todos os clientes" showClear filter className="w-full" aria-label="Filtrar por cliente" />
              <Dropdown
                value={situacao}
                options={Object.entries(SITUACAO).map(([value, s]) => ({ label: s.rotulo, value }))}
                onChange={(e) => setSituacao(e.value)}
                placeholder="Todas as situações"
                showClear
                className="w-full"
                aria-label="Filtrar por situação"
              />
            </div>
            <label className="mt-2 flex items-center gap-2 text-sm text-gray-600">
              <input type="checkbox" checked={arquivadas} onChange={(e) => setArquivadas(e.target.checked)} /> Mostrar arquivadas
            </label>

            <section className="cartao mt-3 overflow-hidden" aria-label="Produtos e receitas">
              {receitas === null ? (
                <div className="space-y-2 p-4">
                  <Skeleton height="2.5rem" />
                  <Skeleton height="2.5rem" />
                </div>
              ) : receitas === "falha" ? (
                <div className="p-6 text-center">
                  <p className="font-semibold text-gray-900">Não foi possível carregar as receitas.</p>
                  <Button type="button" className="mt-3" icon="pi pi-refresh" label="Tentar de novo" onClick={() => { setReceitas(null); void carregar(); }} />
                </div>
              ) : filtradas.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-500">
                  {receitas.length ? "Nenhuma receita com esses filtros." : "Nenhuma receita ainda. Comece em “Nova receita”."}
                </p>
              ) : (
                <ul className="divide-y divide-gray-200">
                  {filtradas.map((r) => (
                    <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <Link href={`/tabela-nutricional/receitas/${r.id}`} className="min-w-0 flex-1 hover:underline">
                        <span className="block truncate font-semibold text-gray-900">{r.nome}</span>
                        <span className="block truncate text-sm text-gray-500">
                          {[r.cliente ?? "Sem cliente", r.ultima_versao ? `Última versão: v${r.ultima_versao} (${data(r.ultima_versao_em!)})` : null, `Alterada em ${data(r.atualizado_em)}`]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </Link>
                      {r.arquivada_em ? <Tag value="Arquivada" severity="secondary" className="selo-status" /> : <Tag value={SITUACAO[r.situacao].rotulo} severity={SITUACAO[r.situacao].cor} className="selo-status" />}
                      <div className="flex gap-1">
                        <Button type="button" icon="pi pi-pencil" text rounded aria-label={`Abrir ${r.nome}`} tooltip="Abrir" onClick={() => router.push(`/tabela-nutricional/receitas/${r.id}`)} />
                        <Button type="button" icon="pi pi-copy" text rounded aria-label={`Duplicar ${r.nome}`} tooltip="Duplicar" onClick={() => acao(r, "duplicar")} />
                        <Button
                          type="button"
                          icon={r.arquivada_em ? "pi pi-replay" : "pi pi-inbox"}
                          text
                          rounded
                          aria-label={`${r.arquivada_em ? "Reativar" : "Arquivar"} ${r.nome}`}
                          tooltip={r.arquivada_em ? "Reativar" : "Arquivar"}
                          onClick={() => acao(r, r.arquivada_em ? "desarquivar" : "arquivar")}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        ) : (
          <section className="mt-4" aria-label="Clientes">
            <div className="flex justify-end">
              <Button type="button" icon="pi pi-plus" label="Novo cliente" outlined onClick={() => setEditandoCliente({ ...CLIENTE_VAZIO })} />
            </div>
            <div className="cartao mt-3 overflow-hidden">
              {clientes.length === 0 ? (
                <p className="p-6 text-center text-sm text-gray-500">Nenhum cliente. O cliente é opcional: uma receita pode existir sem ele.</p>
              ) : (
                <ul className="divide-y divide-gray-200">
                  {clientes.map((c) => (
                    <li key={c.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                      <span className="min-w-0 flex-1">
                        <span className="block truncate font-semibold text-gray-900">{c.nome}</span>
                        <span className="block truncate text-sm text-gray-500">{[c.documento, c.contato, c.telefone, c.email, `${c.receitas} receita(s)`].filter(Boolean).join(" · ")}</span>
                      </span>
                      {c.arquivado_em ? <Tag value="Arquivado" severity="secondary" className="selo-status" /> : null}
                      <Button
                        type="button"
                        icon="pi pi-pencil"
                        text
                        rounded
                        aria-label={`Editar ${c.nome}`}
                        onClick={() =>
                          setEditandoCliente({ id: c.id, nome: c.nome, documento: c.documento ?? "", contato: c.contato ?? "", email: c.email ?? "", telefone: c.telefone ?? "", observacoes: c.observacoes ?? "" })
                        }
                      />
                      <Button type="button" icon={c.arquivado_em ? "pi pi-replay" : "pi pi-inbox"} text rounded aria-label={`${c.arquivado_em ? "Reativar" : "Arquivar"} ${c.nome}`} onClick={() => arquivarCliente(c)} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        )}
      </div>

      <Dialog header="Nova receita" visible={Boolean(nova)} onHide={() => setNova(null)} className="w-full max-w-md" modal>
        {nova ? (
          <div className="space-y-3">
            <label className="block text-sm font-semibold text-gray-900">
              Nome do produto ou receita
              <InputText value={nova.nome} maxLength={200} onChange={(e) => setNova({ ...nova, nome: e.target.value })} className="mt-1 w-full" autoFocus />
            </label>
            <label className="block text-sm font-semibold text-gray-900">
              Cliente (opcional)
              <Dropdown value={nova.clienteId} options={opcoesDeCliente} onChange={(e) => setNova({ ...nova, clienteId: e.value })} placeholder="Sem cliente" showClear filter className="mt-1 w-full" />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" label="Cancelar" text onClick={() => setNova(null)} />
              <Button type="button" label="Criar" icon="pi pi-check" loading={criando} disabled={!nova.nome.trim()} onClick={criar} />
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog header={editandoCliente?.id ? "Editar cliente" : "Novo cliente"} visible={Boolean(editandoCliente)} onHide={() => setEditandoCliente(null)} className="w-full max-w-lg" modal>
        {editandoCliente ? (
          <div className="space-y-3">
            {(
              [
                ["nome", "Nome ou razão social", 200],
                ["documento", "CPF ou CNPJ (opcional)", 30],
                ["contato", "Pessoa de contato (opcional)", 200],
                ["telefone", "Telefone (opcional)", 40],
                ["email", "E-mail (opcional)", 200],
              ] as const
            ).map(([campo, rotulo, limite]) => (
              <label key={campo} className="block text-sm font-semibold text-gray-900">
                {rotulo}
                <InputText value={editandoCliente[campo]} maxLength={limite} onChange={(e) => setEditandoCliente({ ...editandoCliente, [campo]: e.target.value })} className="mt-1 w-full" />
              </label>
            ))}
            <label className="block text-sm font-semibold text-gray-900">
              Observações (opcional)
              <InputTextarea value={editandoCliente.observacoes} maxLength={2000} rows={3} onChange={(e) => setEditandoCliente({ ...editandoCliente, observacoes: e.target.value })} className="mt-1 w-full" />
            </label>
            <p className="text-xs text-gray-500">Cadastro comercial: não cria paciente, plano nem histórico clínico.</p>
            <div className="flex justify-end gap-2">
              <Button type="button" label="Cancelar" text onClick={() => setEditandoCliente(null)} />
              <Button type="button" label="Salvar" icon="pi pi-check" onClick={salvarCliente} />
            </div>
          </div>
        ) : null}
      </Dialog>
    </main>
  );
}
