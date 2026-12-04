"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Button } from "primereact/button";
import { Dropdown } from "primereact/dropdown";
import { Skeleton } from "primereact/skeleton";
import BotaoVoltar from "@/components/BotaoVoltar";
import ComparativoFotos from "@/components/ComparativoFotos";
import PainelTreino from "@/components/PainelTreino";
import RegistrosDoTreino from "@/components/RegistrosDoTreino";
import AcompanhamentoSemanal from "@/components/treino/AcompanhamentoSemanal";
import AnamnesesDoAluno from "@/components/treino/AnamnesesDoAluno";
import AvaliacoesDoTreino from "@/components/treino/AvaliacoesDoTreino";
import { CartaoDoAluno, type DadosDoAluno } from "@/components/treino/CadastroDoAluno";
import DadosFisicosDoAluno from "@/components/treino/DadosFisicosDoAluno";
import ListaDeDesconfortos, { type DesconfortoNaTela } from "@/components/treino/ListaDeDesconfortos";
import PlanoEPagamento from "@/components/treino/PlanoEPagamento";
import AnaliseDoTreinoEnviado, { dataHora, lendoEnvio, nomeDoEnvio, situacaoDoEnvio, type EnvioDeTreino } from "@/components/treino/AnaliseDoTreinoEnviado";
import { avisar, pedirConfirmacao } from "@/lib/avisos";
import type { PlanoDeTreino } from "@/lib/treino";

type Treino = EnvioDeTreino & { atualizado_em: string | null };

type Vinculo = { profissional_id: string; nome: string; ativo: boolean; inicio: string };

type Painel = {
  admin: boolean;
  aluno: { id: string; nome: string };
  treino: Treino | null;
  // Treinos enviados pelo aluno, do mais recente (SPEC 04/12/2026).
  envios: Treino[];
  vinculos: Vinculo[];
  desconfortos: DesconfortoNaTela[];
  educadores: { usuario_id: string; nome: string }[] | null;
  // Aluno próprio do educador conectado (T7b).
  cadastro: DadosDoAluno | null;
  // Treino que vale hoje (qualquer origem) e academia (T4a).
  vigente: { id: string; origem: "externa" | "profissional"; titulo: string | null; versao: number; publicada_em: string; plano: PlanoDeTreino; autor: string | null; meu: boolean } | null;
  academia: { id: string; nome: string; domestica: boolean; equipamentos: string[] } | null;
  academias: { id: string; nome: string; domestica: boolean }[];
};

// Painel geral do aluno no Módulo de Treino: treino vigente, registros,
// relatos de desconforto e (administrador) educadores vinculados.
export default function AlunoNoTreinoPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const daFicha = useSearchParams().get("de") === "ficha";

  const [painel, setPainel] = useState<Painel | null | undefined>(undefined);
  const [envioEscolhido, setEnvioEscolhido] = useState<string | null>(null);
  const [educadorEscolhido, setEducadorEscolhido] = useState<string | null>(null);
  const [salvandoVinculo, setSalvandoVinculo] = useState(false);
  const [salvandoAcademia, setSalvandoAcademia] = useState(false);

  const buscar = useCallback(
    () => fetch(`/api/treino/alunos/${params.id}`, { cache: "no-store" }).then((r) => (r.ok ? (r.json() as Promise<Painel>) : null)),
    [params.id]
  );
  const carregar = useCallback(async () => setPainel(await buscar()), [buscar]);

  useEffect(() => {
    buscar()
      .then(setPainel)
      .catch(() => setPainel(null));
  }, [buscar]);

  const envios = painel?.envios ?? [];
  const treino = envios.find((e) => e.id === envioEscolhido) ?? envios[0] ?? null;
  const lendo = envios.some(lendoEnvio);

  useEffect(() => {
    if (!lendo) return;
    const intervalo = setInterval(carregar, 4000);
    return () => clearInterval(intervalo);
  }, [lendo, carregar]);

  async function lerDeNovo(id: string) {
    const resposta = await fetch(`/api/treinos/${id}/analisar`, { method: "POST" });
    if (!resposta.ok && resposta.status !== 409) {
      avisar("Não foi possível ler o treino novamente.", "error");
      return;
    }
    await carregar();
  }

  async function alterarVinculo(acao: "vincular" | "desvincular", educadorId: string, nome?: string) {
    if (acao === "desvincular" && !(await pedirConfirmacao(`Encerrar o vínculo com ${nome}? O educador deixa de ver este aluno. O histórico fica guardado.`)))
      return;
    setSalvandoVinculo(true);
    const r = await fetch(`/api/treino/alunos/${params.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ acao, educadorId }),
    });
    setSalvandoVinculo(false);
    if (!r.ok) {
      avisar((await r.json().catch(() => null))?.erro ?? "Não foi possível salvar o vínculo.", "error");
      return;
    }
    const { vinculos } = await r.json();
    setPainel((atual) => (atual ? { ...atual, vinculos } : atual));
    setEducadorEscolhido(null);
  }

  async function definirAcademia(academiaId: string | null) {
    setSalvandoAcademia(true);
    const r = await fetch(`/api/treino/alunos/${params.id}/academia`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ academiaId }),
    }).catch(() => null);
    setSalvandoAcademia(false);
    if (!r?.ok) {
      avisar((await r?.json().catch(() => null))?.erro ?? "Não foi possível salvar a academia.", "error");
      return;
    }
    const { academia } = await r.json();
    setPainel((atual) => (atual ? { ...atual, academia } : atual));
  }

  function visto(id: string) {
    setPainel((atual) =>
      atual
        ? { ...atual, desconfortos: atual.desconfortos.map((d) => (d.id === id ? { ...d, visto_em: new Date().toISOString(), visto_por_nome: null } : d)) }
        : atual
    );
  }

  const disponiveis = (painel?.educadores ?? []).filter((e) => !painel?.vinculos.some((v) => v.profissional_id === e.usuario_id));

  return (
    <main className="min-w-0 flex-1 p-4 lg:p-8">
      <div className="mx-auto max-w-5xl">
        <BotaoVoltar
          rotulo={daFicha ? "Voltar para o paciente" : "Voltar para o Módulo de Treino"}
          onClick={() => router.push(daFicha ? `/pacientes/${params.id}` : "/treino")}
        />

        {painel === undefined ? (
          <Skeleton height="24rem" borderRadius="16px" />
        ) : painel === null ? (
          <div className="cartao p-6 text-center">
            <p className="font-semibold text-gray-900">Aluno não encontrado.</p>
          </div>
        ) : (
          <>
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="text-3xl font-bold text-gray-900">Treino</h1>
                <p className="mt-2 text-gray-600">{painel.aluno.nome}</p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Button type="button" icon="pi pi-pencil" label="Elaborar Musculação" onClick={() => router.push(`/treino/alunos/${params.id}/musculacao`)} />
                <Button type="button" outlined icon="pi pi-directions-alt" label="Elaborar Corrida" onClick={() => router.push(`/treino/alunos/${params.id}/corrida`)} />
                <Button type="button" outlined icon="pi pi-sync" label="Elaborar Ciclismo" onClick={() => router.push(`/treino/alunos/${params.id}/ciclismo`)} />
              </div>

            </div>

            <div className="space-y-4">
              {painel.desconfortos.length ? (
                <section className="cartao p-5" aria-label="Relatos de desconforto do aluno">
                  <h2 className="font-bold text-gray-900">Relatos de desconforto</h2>
                  <ListaDeDesconfortos desconfortos={painel.desconfortos} onVisto={visto} />
                </section>
              ) : null}

              {painel.cadastro ? (
                <CartaoDoAluno alunoId={painel.aluno.id} dados={painel.cadastro} onAlterado={carregar} onExcluido={() => router.push("/treino")} />
              ) : (
                <DadosFisicosDoAluno alunoId={painel.aluno.id} />
              )}

              <div id="contratos" className="scroll-mt-20">
                <PlanoEPagamento alunoId={painel.aluno.id} />
              </div>

              <AcompanhamentoSemanal alunoId={painel.aluno.id} admin={painel.admin} />

              <AnamnesesDoAluno alunoId={painel.aluno.id} />

              <AvaliacoesDoTreino alunoId={painel.aluno.id} />

              {/* Fotos do cadastro do aluno (SPEC 06/11, fotos): as mesmas da Nutrição. */}
              <ComparativoFotos pacienteId={painel.aluno.id} treino />

              <section className="cartao flex flex-wrap items-center gap-3 p-5" aria-label="Academia do aluno">
                <div className="min-w-0 flex-1">
                  <h2 className="font-bold text-gray-900">Academia</h2>
                  <p className="text-sm text-gray-500">
                    {painel.academia
                      ? `${painel.academia.equipamentos.length} equipamentos cadastrados. O editor avisa quando um exercício usa algo que falta.`
                      : "Informe a academia para o editor conferir os equipamentos."}
                  </p>
                </div>
                <Dropdown
                  value={painel.academia?.id ?? null}
                  options={painel.academias.map((a) => ({ label: `${a.nome}${a.domestica ? " (em casa)" : ""}`, value: a.id }))}
                  onChange={(e) => definirAcademia(e.value ?? null)}
                  placeholder={painel.academias.length ? "Escolha a academia" : "Nenhuma academia cadastrada"}
                  showClear
                  disabled={salvandoAcademia || !painel.academias.length}
                  aria-label="Academia do aluno"
                  className="w-full sm:w-72"
                />
                <Button type="button" text size="small" icon="pi pi-cog" label="Academias e exercícios" onClick={() => router.push("/treino/biblioteca")} />
              </section>

              {painel.admin ? (
                <section className="cartao p-5" aria-label="Educadores físicos do aluno">
                  <h2 className="font-bold text-gray-900">Educadores físicos</h2>
                  {painel.vinculos.length === 0 ? (
                    <p className="mt-1 text-sm text-gray-500">
                      Nenhum educador vinculado. Os alertas deste aluno vão para o administrador.
                    </p>
                  ) : (
                    <ul className="mt-2 divide-y divide-gray-100">
                      {painel.vinculos.map((v) => (
                        <li key={v.profissional_id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                          <span>
                            <span className="font-semibold text-gray-900">{v.nome}</span>
                            <span className="text-gray-500">
                              {" "}
                              · desde {new Date(v.inicio).toLocaleDateString("pt-BR")}
                              {v.ativo ? "" : " · conta desativada"}
                            </span>
                          </span>
                          <Button
                            type="button"
                            size="small"
                            text
                            severity="danger"
                            label="Encerrar vínculo"
                            disabled={salvandoVinculo}
                            onClick={() => alterarVinculo("desvincular", v.profissional_id, v.nome)}
                          />
                        </li>
                      ))}
                    </ul>
                  )}
                  {disponiveis.length ? (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <Dropdown
                        value={educadorEscolhido}
                        options={disponiveis.map((e) => ({ label: e.nome, value: e.usuario_id }))}
                        onChange={(e) => setEducadorEscolhido(e.value)}
                        placeholder="Escolha o educador físico"
                        aria-label="Educador físico"
                        className="w-full sm:w-72"
                      />
                      <Button
                        type="button"
                        icon="pi pi-link"
                        label="Vincular"
                        disabled={!educadorEscolhido}
                        loading={salvandoVinculo}
                        onClick={() => educadorEscolhido && alterarVinculo("vincular", educadorEscolhido)}
                      />
                    </div>
                  ) : painel.educadores?.length === 0 ? (
                    <p className="mt-2 text-sm text-gray-500">Cadastre educadores físicos em Módulo de Treino › Educadores físicos.</p>
                  ) : null}
                </section>
              ) : null}

              {painel.vigente?.origem === "profissional" ? (
                <section className="space-y-3" aria-label="Treino vigente">
                  <p className="text-sm text-gray-500">
                    Treino vigente: <strong className="text-gray-900">{painel.vigente.titulo ?? "sem título"}</strong> · versão {painel.vigente.versao} · enviado
                    {painel.vigente.meu ? " por você" : painel.vigente.autor ? ` por ${painel.vigente.autor}` : ""} em{" "}
                    {new Date(painel.vigente.publicada_em).toLocaleDateString("pt-BR")}
                  </p>
                  <PainelTreino plano={painel.vigente.plano} />
                </section>
              ) : null}

              {treino === null ? (
                painel.vigente ? null : (
                  <div className="cartao p-6 text-center">
                    <i className="pi pi-bolt text-3xl text-gray-400" aria-hidden />
                    <p className="mt-3 font-semibold text-gray-900">Sem treino ainda.</p>
                    <p className="mt-1 text-sm text-gray-500">O aluno não enviou o treino dele e nenhum foi prescrito no sistema.</p>
                  </div>
                )
              ) : (
                // Treinos enviados pelo aluno (SPEC 04/12/2026): cada envio com o
                // original e a análise dele. Envio externo: a leitura da IA não
                // é a aprovação de uma prescrição; com prescrição do
                // profissional, o anexo não a substitui.
                <section className="cartao space-y-4 p-5" aria-label="Treinos enviados pelo aluno">
                  <div>
                    <h2 className="font-bold text-gray-900">Treinos enviados pelo aluno</h2>
                    <p className="text-sm text-gray-500">
                      Envio externo, lido pela IA.
                      {painel.vigente?.origem === "profissional"
                        ? " Não substitui o treino vigente prescrito no sistema."
                        : " Sem prescrição do profissional, o último treino lido vale como treino externo do aluno."}
                    </p>
                  </div>
                  {envios.length > 1 ? (
                    <label className="flex flex-col gap-1 text-sm text-gray-700 sm:flex-row sm:items-center">
                      <span className="shrink-0">Envio:</span>
                      <select
                        className="min-w-0 flex-1 rounded-md border border-gray-300 bg-white px-2 py-1.5"
                        aria-label="Envio do aluno"
                        value={treino.id}
                        onChange={(e) => setEnvioEscolhido(e.target.value)}
                      >
                        {envios.map((e) => (
                          <option key={e.id} value={e.id}>
                            {dataHora(e.created_at)} · {nomeDoEnvio(e)} · {situacaoDoEnvio(e).rotulo}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : null}
                  <AnaliseDoTreinoEnviado key={treino.id} envio={treino} onTentarDeNovo={() => lerDeNovo(treino.id)} permitirReler />
                </section>
              )}

              <RegistrosDoTreino pacienteId={params.id} />
            </div>
          </>
        )}
      </div>
    </main>
  );
}
