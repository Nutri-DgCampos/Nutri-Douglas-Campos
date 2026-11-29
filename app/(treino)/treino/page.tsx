"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Button } from "primereact/button";
import { IconField } from "primereact/iconfield";
import { InputIcon } from "primereact/inputicon";
import { InputText } from "primereact/inputtext";
import { Skeleton } from "primereact/skeleton";
import CabecalhoPagina from "@/components/CabecalhoPagina";
import AtivarAlertas from "@/components/treino/AtivarAlertas";
import { NovoAluno } from "@/components/treino/CadastroDoAluno";
import ListaDeDesconfortos, { type DesconfortoNaTela } from "@/components/treino/ListaDeDesconfortos";
import PainelDeRelatorios from "@/components/treino/PainelDeRelatorios";
import PedidosDeVinculo from "@/components/treino/PedidosDeVinculo";

type Aluno = {
  id: string;
  nome: string;
  situacao: string;
  tem_treino: boolean;
  desconfortos_novos: number;
  educadores: string[];
  proprio: boolean;
  desativado: boolean;
  pagamento: { bloqueado: boolean; comprovante: boolean; renovacao: boolean } | null;
};

function Etiqueta({ cor, children }: { cor: "vermelho" | "ambar" | "cinza"; children: React.ReactNode }) {
  const classes = { vermelho: "bg-red-100 text-red-800", ambar: "bg-amber-100 text-amber-900", cinza: "bg-gray-200 text-gray-700" }[cor];
  return <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${classes}`}>{children}</span>;
}

function semAcento(texto: string) {
  return texto.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
}

// Início do Módulo de Treino: relatos de desconforto ainda não vistos e os
// alunos do profissional (o administrador vê todos os da clínica). O educador
// cadastra os próprios alunos aqui (T7b).
export default function TreinoPage() {
  return (
    <Suspense>
      <ListaDoTreino />
    </Suspense>
  );
}

function ListaDoTreino() {
  const router = useRouter();
  // ?filtro=ativos (cartão "Alunos ativos" do início): só alunos com cadastro
  // não desativado, o mesmo critério do indicador.
  const soAtivos = useSearchParams().get("filtro") === "ativos";
  const [novoAluno, setNovoAluno] = useState(false);
  const [dados, setDados] = useState<{ admin: boolean; alunos: Aluno[]; desconfortos: DesconfortoNaTela[] } | null>(null);
  const [busca, setBusca] = useState("");

  useEffect(() => {
    fetch("/api/treino/alunos", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setDados(d ?? { admin: false, alunos: [], desconfortos: [] }))
      .catch(() => setDados({ admin: false, alunos: [], desconfortos: [] }));
  }, []);

  const alunos = useMemo(() => {
    const termo = semAcento(busca.trim());
    return (dados?.alunos ?? []).filter((a) => (!soAtivos || !a.desativado) && (!termo || semAcento(a.nome).includes(termo)));
  }, [dados, busca, soAtivos]);

  // Âncoras vindas do início (#relatorios, #atencao): o painel carrega depois
  // da navegação, então rola quando a seção aparecer.
  useEffect(() => {
    const alvo = window.location.hash.slice(1);
    if (!alvo) return;
    let tentativas = 0;
    const t = setInterval(() => {
      const el = document.getElementById(alvo);
      if (el || ++tentativas > 40) {
        clearInterval(t);
        el?.scrollIntoView({ block: "start" });
      }
    }, 100);
    return () => clearInterval(t);
  }, []);

  function visto(id: string) {
    setDados((atual) =>
      atual
        ? {
            ...atual,
            desconfortos: atual.desconfortos.filter((d) => d.id !== id),
            alunos: atual.alunos.map((a) =>
              atual.desconfortos.some((d) => d.id === id && d.patient_id === a.id)
                ? { ...a, desconfortos_novos: Math.max(0, a.desconfortos_novos - 1) }
                : a
            ),
          }
        : atual
    );
  }

  return (
    <main className="min-w-0 flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-5xl space-y-6">
        <CabecalhoPagina
          titulo="Módulo de Treino"
          descricao={dados?.admin ? "Alunos, relatos de desconforto e educadores físicos." : "Seus alunos e os relatos de desconforto."}
          acao={
            dados ? (
              <span className="flex flex-wrap gap-2">
                <Link href="/treino/biblioteca" className="p-button p-button-outlined flex gap-2 font-semibold">
                  <i className="pi pi-book" aria-hidden />
                  Biblioteca
                </Link>
                <Link href="/treino/planos" className="p-button p-button-outlined flex gap-2 font-semibold">
                  <i className="pi pi-wallet" aria-hidden />
                  Planos
                </Link>
                {dados.admin ? (
                  <Link href="/treino/educadores" className="p-button p-button-outlined flex gap-2 font-semibold">
                    <i className="pi pi-id-card" aria-hidden />
                    Educadores físicos
                  </Link>
                ) : (
                  <Button type="button" icon="pi pi-user-plus" label="Cadastrar aluno" onClick={() => setNovoAluno(true)} />
                )}
              </span>
            ) : undefined
          }
        />

        <NovoAluno aberto={novoAluno} onFechar={() => setNovoAluno(false)} onCriado={(id) => router.push(`/treino/alunos/${id}`)} />

        <AtivarAlertas />

        <PedidosDeVinculo onAprovado={() => router.refresh()} />

        <PainelDeRelatorios />

        {dados === null ? (
          <Skeleton height="16rem" borderRadius="16px" />
        ) : (
          <>
            <section className="cartao p-5" aria-label="Relatos de desconforto">
              <h2 className="font-bold text-gray-900">Relatos de desconforto</h2>
              {dados.desconfortos.length === 0 ? (
                <p className="mt-2 text-sm text-gray-500">Nenhum relato novo.</p>
              ) : (
                <div className="mt-2">
                  <ListaDeDesconfortos desconfortos={dados.desconfortos} mostrarAluno onVisto={visto} />
                </div>
              )}
            </section>

            <section className="cartao p-5" aria-label="Alunos">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-bold text-gray-900">
                  Alunos <span className="font-normal text-gray-500">({soAtivos ? alunos.length : dados.alunos.length})</span>
                </h2>
                {soAtivos ? (
                  <button
                    type="button"
                    onClick={() => router.replace("/treino")}
                    className="flex items-center gap-1 rounded-full bg-primary-50 px-3 py-1 text-sm font-semibold text-primary-800 hover:bg-primary-100"
                    aria-label="Remover filtro: só alunos ativos"
                  >
                    Só ativos
                    <i className="pi pi-times text-xs" aria-hidden />
                  </button>
                ) : null}
                <IconField iconPosition="left" className="w-full sm:w-72">
                  <InputIcon className="pi pi-search" />
                  <InputText value={busca} onChange={(e) => setBusca(e.target.value)} placeholder="Buscar aluno" className="w-full" aria-label="Buscar aluno" />
                </IconField>
              </div>

              {dados.alunos.length === 0 ? (
                <p className="mt-3 text-sm text-gray-500">
                  {dados.admin
                    ? "Nenhum aluno cadastrado."
                    : "Nenhum aluno ainda. Cadastre seus alunos em “Cadastrar aluno” ou peça ao administrador o vínculo com alunos da clínica."}
                </p>
              ) : (
                <ul className="mt-3 divide-y divide-gray-100">
                  {alunos.map((a) => (
                    <li key={a.id}>
                      <Link href={`/treino/alunos/${a.id}`} className="flex items-center gap-3 py-3 hover:bg-primary-50">
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold text-gray-900">{a.nome}</span>
                          <span className="block text-xs text-gray-500">
                            {a.tem_treino ? "Com treino" : "Sem treino"}
                            {a.proprio ? " · aluno próprio" : ""}
                            {dados.admin && a.educadores.length ? ` · ${a.educadores.join(", ")}` : ""}
                          </span>
                        </span>
                        <span className="flex flex-wrap justify-end gap-1">
                          {a.desativado ? <Etiqueta cor="cinza">Desativado</Etiqueta> : null}
                          {a.pagamento?.bloqueado ? <Etiqueta cor="vermelho">Plano vencido</Etiqueta> : null}
                          {a.pagamento?.comprovante ? <Etiqueta cor="ambar">Comprovante a conferir</Etiqueta> : null}
                          {a.pagamento?.renovacao ? <Etiqueta cor="ambar">Renovação pedida</Etiqueta> : null}
                        </span>
                        {a.desconfortos_novos ? (
                          <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-bold text-red-800">
                            {a.desconfortos_novos} {a.desconfortos_novos === 1 ? "relato novo" : "relatos novos"}
                          </span>
                        ) : null}
                        <i className="pi pi-chevron-right text-gray-400" aria-hidden />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </>
        )}
      </div>
    </main>
  );
}
