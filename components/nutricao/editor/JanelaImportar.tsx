"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "primereact/button";
import { Dialog } from "primereact/dialog";
import { InputText } from "primereact/inputtext";
import { RadioButton } from "primereact/radiobutton";
import { Tag } from "primereact/tag";
import { SITUACOES_DO_FORMULARIO, type Recordatorio, type SituacaoDoFormulario } from "@/lib/nutricao/anamnese";
import { formatarData } from "@/lib/nutricao/paciente";
import { pendenciasDaProposta, recordatorioServeDeRotina, type AjustesDaRotina, type PropostaDaRotina, type ResumoDaRotina } from "@/lib/nutricao/rotina";
import PreviaDaRotina, { type DestinoDaPrevia } from "./PreviaDaRotina";

type Previa = { proposta: PropostaDaRotina; revisao: number; assinatura: string; destinos: DestinoDaPrevia[] };

// Aplicações da rotina: a principal mantém os alimentos já inseridos.
type AplicacaoDaRotina = "aplicar" | "nova" | "substituir";

export type OrigemDaImportacao = { tipo: "dieta" | "rotina" | "modelo" | "recordatorio"; id: string };

type RecordatorioDeOrigem = {
  id: string;
  consulta_data: string;
  situacao: SituacaoDoFormulario;
  arquivado_em: string | null;
  respondido_em?: string | null;
  atualizado_em?: string | null;
  conteudo: Recordatorio;
};

type DietaDeOrigem = {
  id: string;
  consulta_data: string;
  titulo: string | null;
  objetivo: string | null;
  refeicoes: number;
  versao: number | null;
  arquivada_em: string | null;
};

type Modelo = { id: string; nome: string; resumo: string | null; quantidade: number | null; situacao?: string };

type Aba = "consultas" | "recordatorio" | "outros" | "modelos";

const ABAS: { valor: Aba; rotulo: string }[] = [
  { valor: "consultas", rotulo: "Consultas do paciente" },
  { valor: "recordatorio", rotulo: "Recordatório do paciente" },
  { valor: "outros", rotulo: "Outros pacientes" },
  { valor: "modelos", rotulo: "Modelos salvos" },
];

function ListaDeDietas({
  dietas,
  escolhida,
  onEscolher,
  vazio,
}: {
  dietas: DietaDeOrigem[] | null;
  escolhida: string | null;
  onEscolher: (id: string) => void;
  vazio: string;
}) {
  if (dietas === null) return <p className="text-sm text-gray-500">Carregando…</p>;
  if (dietas.length === 0) return <p className="text-sm text-gray-500">{vazio}</p>;
  return (
    <ul className="max-h-72 space-y-1 overflow-y-auto">
      {dietas.map((d) => (
        <li key={d.id}>
          <label className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 ${escolhida === d.id ? "border-primary-400 bg-primary-50" : "border-gray-200"}`}>
            <RadioButton checked={escolhida === d.id} onChange={() => onEscolher(d.id)} />
            <span className="min-w-0 text-sm">
              <span className="block font-semibold text-gray-900">{d.titulo?.trim() || "Sem título"}</span>
              <span className="block text-gray-600">
                Consulta de {formatarData(d.consulta_data)}
                {d.objetivo ? ` · ${d.objetivo}` : ""} · {d.refeicoes} refeição(ões) ·{" "}
                {d.versao ? `enviada (v${d.versao})` : "não enviada"}
                {d.arquivada_em ? " · arquivada" : ""}
              </span>
            </span>
          </label>
        </li>
      ))}
    </ul>
  );
}

// "Importar" (4 origens) e "Importar rotina" (dieta anterior do paciente,
// com os alimentos em cinza). Na importação, se a dieta aberta já tem
// conteúdo, pergunta se cria uma nova dieta ou substitui — nada é
// sobrescrito sem escolha. Na rotina, a aplicação principal atualiza os
// horários e completa só as refeições vazias ou ausentes, com prévia
// (SPEC 02/12/2026); criar outra dieta e substituir tudo continuam como
// alternativas explícitas.
export default function JanelaImportar({
  modo,
  dietaId,
  pacienteId,
  temConteudo,
  onFechar,
  onImportar,
  onPreparar,
  onRotinaAplicada,
}: {
  modo: "importar" | "rotina";
  dietaId: string;
  pacienteId: string;
  temConteudo: boolean;
  onFechar: () => void;
  onImportar: (origem: OrigemDaImportacao, aplicacao: "substituir" | "nova", extras?: { rotina: true; chave: string }) => Promise<boolean>;
  // Grava o que estiver pendente no editor (false se não conseguiu).
  onPreparar: () => Promise<boolean>;
  onRotinaAplicada: (resumo: ResumoDaRotina) => Promise<void>;
}) {
  const [aba, setAba] = useState<Aba>("consultas");
  const [doPaciente, setDoPaciente] = useState<DietaDeOrigem[] | null>(null);
  const [buscaPaciente, setBuscaPaciente] = useState("");
  const [pacientes, setPacientes] = useState<{ id: string; name: string }[]>([]);
  const [outroPaciente, setOutroPaciente] = useState<{ id: string; name: string } | null>(null);
  const [doOutro, setDoOutro] = useState<DietaDeOrigem[] | null>(null);
  const [buscaModelo, setBuscaModelo] = useState("");
  const [modelos, setModelos] = useState<Modelo[] | null>(null);
  const [recordatorios, setRecordatorios] = useState<RecordatorioDeOrigem[] | null>(null);
  const [escolhida, setEscolhida] = useState<OrigemDaImportacao | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [aplicacao, setAplicacao] = useState<"substituir" | "nova">("nova");
  const [importando, setImportando] = useState(false);
  // Rotina
  const [aplicacaoRotina, setAplicacaoRotina] = useState<AplicacaoDaRotina>("aplicar");
  const [previa, setPrevia] = useState<Previa | null>(null);
  const [ajustes, setAjustes] = useState<AjustesDaRotina>({});
  const [carregandoPrevia, setCarregandoPrevia] = useState(false);
  const [erroPrevia, setErroPrevia] = useState<string | null>(null);
  const chaveRef = useRef<string>("");
  const pedidoRef = useRef(0);
  // Fonte da rotina (v1.1): dieta anterior ou recordatório do paciente.
  const [fonteRotina, setFonteRotina] = useState<"dieta" | "recordatorio">("dieta");
  const [recordatoriosRotina, setRecordatoriosRotina] = useState<RecordatorioDeOrigem[] | "carregando" | "erro" | null>(null);
  // Uma chave por aplicação e origem enquanto a janela está aberta.
  const chavesDoPedido = useRef<Record<string, string>>({});

  function carregarRecordatoriosDaRotina() {
    setRecordatoriosRotina("carregando");
    fetch(`/api/nutricao/pacientes/${pacienteId}/formularios`, { cache: "no-store" })
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then((dados) => {
        // Só os que servem de rotina: algum alimento ou horário válido
        // (placeholders não geram importação vazia).
        const lista = ((dados.recordatorios ?? []) as RecordatorioDeOrigem[]).filter((r) => r.conteudo && recordatorioServeDeRotina(r.conteudo));
        setRecordatoriosRotina(lista);
      })
      // Falha na consulta não é "sem recordatório".
      .catch(() => setRecordatoriosRotina("erro"));
  }

  // Trocar a fonte limpa a escolha, os ajustes e a prévia; a resposta
  // atrasada da fonte anterior é descartada (pedidoRef).
  function mudarFonteRotina(fonte: "dieta" | "recordatorio") {
    if (fonte === fonteRotina) return;
    pedidoRef.current += 1;
    setFonteRotina(fonte);
    setEscolhida(null);
    setAjustes({});
    setPrevia(null);
    setErroPrevia(null);
    setCarregandoPrevia(false);
    setConfirmando(false);
    if (fonte === "recordatorio" && (recordatoriosRotina === null || recordatoriosRotina === "erro")) carregarRecordatoriosDaRotina();
  }

  // Prévia calculada no servidor sobre o rascunho gravado (grava antes o que
  // estiver pendente). Cada prévia nova ganha outra chave de aplicação.
  async function carregarPrevia(origemDaRotina: OrigemDaImportacao, comAjustes: AjustesDaRotina, gravarAntes: boolean) {
    const pedido = ++pedidoRef.current;
    setCarregandoPrevia(true);
    setErroPrevia(null);
    try {
      if (gravarAntes && !(await onPreparar())) {
        if (pedido === pedidoRef.current) setErroPrevia("Não foi possível gravar as últimas alterações da dieta. Tente de novo.");
        return;
      }
      const resposta = await fetch(`/api/nutricao/dietas/${dietaId}/importar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ origem: origemDaRotina, modo: "previa_rotina", ajustes: comAjustes }),
      });
      const dados = await resposta.json().catch(() => null);
      if (pedido !== pedidoRef.current) return;
      if (!resposta.ok) {
        setPrevia(null);
        setErroPrevia(dados?.erro ?? "Não foi possível montar a prévia.");
        return;
      }
      chaveRef.current = crypto.randomUUID();
      setPrevia(dados as Previa);
    } catch {
      if (pedido === pedidoRef.current) setErroPrevia("Não foi possível montar a prévia. Verifique a conexão.");
    } finally {
      if (pedido === pedidoRef.current) setCarregandoPrevia(false);
    }
  }

  function escolherRotina(origemDaRotina: OrigemDaImportacao) {
    setEscolhida(origemDaRotina);
    setAjustes({});
    setPrevia(null);
    setErroPrevia(null);
    if (aplicacaoRotina === "aplicar") void carregarPrevia(origemDaRotina, {}, true);
  }

  function mudarAplicacaoRotina(valor: AplicacaoDaRotina) {
    setAplicacaoRotina(valor);
    setConfirmando(false);
    if (valor === "aplicar" && escolhida && !previa) void carregarPrevia(escolhida, ajustes, true);
  }

  function ajustar(origemId: string, destino: string) {
    if (!escolhida) return;
    // Cada refeição de destino corresponde a no máximo uma de origem.
    const novos: AjustesDaRotina = Object.fromEntries(
      Object.entries(ajustes).filter(([chave, valor]) => chave !== origemId && (destino === "nova" || valor !== destino))
    );
    novos[origemId] = destino;
    setAjustes(novos);
    void carregarPrevia(escolhida, novos, false);
  }

  async function aplicarRotina() {
    if (!escolhida || !previa || importando) return;
    setImportando(true);
    try {
      const resposta = await fetch(`/api/nutricao/dietas/${dietaId}/importar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          origem: escolhida,
          modo: "aplicar_rotina",
          revisao: previa.revisao,
          assinatura: previa.assinatura,
          ajustes,
          chave: chaveRef.current,
        }),
      });
      const dados = await resposta.json().catch(() => null);
      if (!resposta.ok) {
        // Conflito: a prévia é descartada; nada foi gravado.
        if (resposta.status === 409) setPrevia(null);
        setErroPrevia(dados?.erro ?? "Não foi possível aplicar a rotina.");
        return;
      }
      await onRotinaAplicada(dados.resumo as ResumoDaRotina);
      onFechar();
    } catch {
      setErroPrevia("Não foi possível aplicar a rotina. Verifique a conexão e tente de novo.");
    } finally {
      setImportando(false);
    }
  }

  const pendencias = previa ? pendenciasDaProposta(previa.proposta).length : 0;

  useEffect(() => {
    fetch(`/api/nutricao/importacao/dietas?paciente=${pacienteId}&exceto=${dietaId}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { dietas: [] }))
      .then((dados) => setDoPaciente(dados.dietas ?? []))
      .catch(() => setDoPaciente([]));
  }, [pacienteId, dietaId]);

  useEffect(() => {
    if (modo !== "importar" || aba !== "recordatorio") return;
    fetch(`/api/nutricao/pacientes/${pacienteId}/formularios`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { recordatorios: [] }))
      .then((dados) =>
        setRecordatorios(
          ((dados.recordatorios ?? []) as RecordatorioDeOrigem[]).filter((r) =>
            r.conteudo?.refeicoes?.some((ref) => ref.itens.some((i) => i.alimento.trim()))
          )
        )
      )
      .catch(() => setRecordatorios([]));
  }, [modo, aba, pacienteId]);

  useEffect(() => {
    if (modo !== "importar" || aba !== "modelos") return;
    const temporizador = setTimeout(() => {
      fetch(`/api/nutricao/modelos?tipo=dieta&q=${encodeURIComponent(buscaModelo)}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { modelos: [] }))
        .then((dados) => setModelos(dados.modelos ?? []))
        .catch(() => setModelos([]));
    }, 250);
    return () => clearTimeout(temporizador);
  }, [modo, aba, buscaModelo]);

  useEffect(() => {
    if (buscaPaciente.trim().length < 2) return;
    const temporizador = setTimeout(() => {
      fetch(`/api/nutricao/importacao/pacientes?q=${encodeURIComponent(buscaPaciente)}&exceto=${pacienteId}`, { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : { pacientes: [] }))
        .then((dados) => setPacientes(dados.pacientes ?? []))
        .catch(() => setPacientes([]));
    }, 300);
    return () => clearTimeout(temporizador);
  }, [buscaPaciente, pacienteId]);

  function escolherOutroPaciente(paciente: { id: string; name: string }) {
    setOutroPaciente(paciente);
    setDoOutro(null);
    setEscolhida(null);
    fetch(`/api/nutricao/importacao/dietas?paciente=${paciente.id}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { dietas: [] }))
      .then((dados) => setDoOutro(dados.dietas ?? []))
      .catch(() => setDoOutro([]));
  }

  async function concluir(escolhaDeAplicacao: "substituir" | "nova") {
    if (!escolhida || importando) return;
    setImportando(true);
    // Na janela da rotina: o recordatório vem como rotina (com as refeições
    // só com horário) e o pedido leva uma chave, para o clique repetido não
    // criar outra aba nem substituir duas vezes.
    const marca = `${escolhaDeAplicacao}:${escolhida.tipo}:${escolhida.id}`;
    chavesDoPedido.current[marca] ??= crypto.randomUUID();
    const ok = await onImportar(
      escolhida,
      escolhaDeAplicacao,
      modo === "rotina" ? { rotina: true, chave: chavesDoPedido.current[marca] } : undefined
    );
    setImportando(false);
    if (ok) onFechar();
  }

  const titulo = modo === "rotina" ? "Importar rotina do paciente" : "Importar dieta";
  const tipoDieta = modo === "rotina" ? "rotina" : "dieta";
  // Textos neutros: o recordatório não é chamado de "dieta anterior".
  const nomeDaFonte = fonteRotina === "recordatorio" ? "rotina do recordatório" : "rotina anterior";
  const descricaoDaEscolhida = (() => {
    if (!escolhida) return "";
    if (escolhida.tipo === "recordatorio") {
      const r = Array.isArray(recordatoriosRotina) ? recordatoriosRotina.find((x) => x.id === escolhida.id) : undefined;
      return `Recordatório do paciente${r ? ` · consulta de ${formatarData(r.consulta_data)}` : ""}`;
    }
    const d = doPaciente?.find((x) => x.id === escolhida.id);
    return `Dieta anterior do paciente${d ? ` · ${d.titulo?.trim() || "sem título"}, consulta de ${formatarData(d.consulta_data)}` : ""}`;
  })();

  return (
    <Dialog
      header={titulo}
      visible
      onHide={onFechar}
      className="w-[min(42rem,calc(100vw-1rem))]"
      footer={
        modo === "rotina" ? (
          <div className="flex flex-wrap justify-end gap-2">
            <Button type="button" label="Cancelar" text onClick={onFechar} disabled={importando} />
            {aplicacaoRotina === "aplicar" ? (
              <>
                {escolhida && !previa && !carregandoPrevia ? (
                  <Button type="button" label="Atualizar prévia" icon="pi pi-refresh" outlined onClick={() => void carregarPrevia(escolhida, ajustes, true)} />
                ) : null}
                <Button
                  type="button"
                  label="Aplicar rotina"
                  icon="pi pi-check"
                  disabled={!previa || carregandoPrevia || pendencias > 0 || previa.proposta.linhas.length === 0}
                  loading={importando}
                  onClick={aplicarRotina}
                />
              </>
            ) : aplicacaoRotina === "nova" ? (
              <Button type="button" label="Criar outra dieta" icon="pi pi-plus" disabled={!escolhida} loading={importando} onClick={() => concluir("nova")} />
            ) : confirmando ? (
              <Button type="button" label="Substituir todo o conteúdo" icon="pi pi-exclamation-triangle" severity="danger" loading={importando} onClick={() => concluir("substituir")} />
            ) : (
              <Button type="button" label="Substituir…" severity="danger" outlined disabled={!escolhida} onClick={() => setConfirmando(true)} />
            )}
          </div>
        ) : confirmando ? (
          <div className="flex justify-end gap-2">
            <Button type="button" label="Cancelar" text onClick={() => setConfirmando(false)} disabled={importando} />
            <Button type="button" label="Importar" icon="pi pi-check" loading={importando} onClick={() => concluir(aplicacao)} />
          </div>
        ) : (
          <div className="flex justify-end gap-2">
            <Button type="button" label="Cancelar" text onClick={onFechar} />
            <Button
              type="button"
              label="Importar"
              icon="pi pi-download"
              disabled={!escolhida}
              loading={importando}
              onClick={() => (temConteudo ? setConfirmando(true) : concluir("substituir"))}
            />
          </div>
        )
      }
    >
      {modo === "rotina" ? (
        <div>
          <p className="mb-3 text-sm text-gray-600">
            Escolha uma dieta anterior ou um recordatório do paciente para usar como rotina. Os alimentos já inseridos serão preservados
            na aplicação principal. Os alimentos trazidos chegam em cinza e precisam ser revisados antes de entrar nos cálculos, no PDF e
            na área do paciente.
          </p>

          <div role="radiogroup" aria-label="Fonte da rotina" className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {(
              [
                ["dieta", "Dieta anterior do paciente", "pi-book"],
                ["recordatorio", "Recordatório do paciente", "pi-list"],
              ] as const
            ).map(([valor, rotulo, icone]) => (
              <button
                key={valor}
                type="button"
                role="radio"
                aria-checked={fonteRotina === valor}
                onClick={() => mudarFonteRotina(valor)}
                className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-sm ${fonteRotina === valor ? "border-primary-400 bg-primary-50 font-semibold text-primary-900" : "border-gray-200 text-gray-700"}`}
              >
                <i className={`pi ${icone}`} aria-hidden />
                {rotulo}
              </button>
            ))}
          </div>

          {fonteRotina === "dieta" ? (
            <ListaDeDietas
              dietas={doPaciente}
              escolhida={escolhida?.id ?? null}
              onEscolher={(id) => escolherRotina({ tipo: "rotina", id })}
              vazio="Este paciente não tem outra dieta para usar como rotina. Você pode usar o recordatório do paciente."
            />
          ) : recordatoriosRotina === null || recordatoriosRotina === "carregando" ? (
            <p className="text-sm text-gray-500">Carregando…</p>
          ) : recordatoriosRotina === "erro" ? (
            <p role="alert" className="text-sm text-red-800">
              Não foi possível carregar os recordatórios.{" "}
              <button type="button" className="underline" onClick={carregarRecordatoriosDaRotina}>
                Tentar de novo
              </button>
            </p>
          ) : recordatoriosRotina.length === 0 ? (
            <p className="text-sm text-gray-500">Este paciente não tem recordatório com alimentos ou horários informados.</p>
          ) : (
            <ul className="max-h-72 space-y-1 overflow-y-auto" aria-label="Recordatórios do paciente">
              {recordatoriosRotina.map((r, n) => {
                const alimentos = r.conteudo.refeicoes.reduce((t, ref) => t + ref.itens.filter((i) => i.alimento.trim()).length, 0);
                const quando = r.respondido_em ?? r.atualizado_em;
                return (
                  <li key={r.id}>
                    <label className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 ${escolhida?.id === r.id ? "border-primary-400 bg-primary-50" : "border-gray-200"}`}>
                      <RadioButton checked={escolhida?.id === r.id} onChange={() => escolherRotina({ tipo: "recordatorio", id: r.id })} />
                      <span className="min-w-0 text-sm">
                        <span className="block font-semibold text-gray-900">
                          Recordatório da consulta de {formatarData(r.consulta_data)}
                          {n === 0 ? <Tag value="Mais recente" severity="info" className="selo-status ml-2" /> : null}
                        </span>
                        <span className="block text-gray-600">
                          {SITUACOES_DO_FORMULARIO[r.situacao].rotulo}
                          {quando ? ` · ${r.respondido_em ? "respondido" : "atualizado"} em ${formatarData(quando.slice(0, 10))}` : ""} ·{" "}
                          {r.conteudo.refeicoes.length} refeição(ões) · {alimentos} alimento(s){r.arquivado_em ? " · arquivado" : ""}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}

          <fieldset className="mt-4 space-y-2">
            <legend className="sr-only">Como aplicar a rotina</legend>
            <label className="flex items-start gap-2">
              <RadioButton inputId="rotina-aplicar" checked={aplicacaoRotina === "aplicar"} onChange={() => mudarAplicacaoRotina("aplicar")} />
              <span>
                <span className="font-semibold text-gray-900">Aplicar horários e completar refeições vazias</span>
                <span className="block text-xs text-gray-600">
                  Os alimentos já inseridos serão mantidos. Refeições vazias ou ausentes receberão os alimentos anteriores em cinza, para
                  sua revisão.
                </span>
              </span>
            </label>
            <label className="flex items-start gap-2">
              <RadioButton inputId="rotina-nova" checked={aplicacaoRotina === "nova"} onChange={() => mudarAplicacaoRotina("nova")} />
              <span>
                Criar outra dieta com a {nomeDaFonte}
                <span className="block text-xs text-gray-600">Abre em outra aba; a dieta aberta fica como está.</span>
              </span>
            </label>
            {temConteudo ? (
              <label className="flex items-start gap-2">
                <RadioButton inputId="rotina-substituir" checked={aplicacaoRotina === "substituir"} onChange={() => mudarAplicacaoRotina("substituir")} />
                <span>
                  Substituir todo o conteúdo pela {nomeDaFonte}
                  <span className="block text-xs text-gray-600">Refeições e alimentos atuais são trocados.</span>
                </span>
              </label>
            ) : null}
          </fieldset>

          {aplicacaoRotina === "aplicar" && escolhida ? (
            <section className="mt-4" aria-label="Prévia">
              <h3 className="mb-2 text-sm font-semibold text-gray-900">Prévia</h3>
              <p className="mb-2 text-xs text-gray-600" data-fonte={escolhida.tipo}>
                Fonte: {descricaoDaEscolhida}
              </p>
              {erroPrevia ? (
                <p role="alert" className="mb-2 rounded-md bg-red-50 p-2 text-sm text-red-800">
                  {erroPrevia}
                </p>
              ) : null}
              {previa ? (
                <>
                  <PreviaDaRotina proposta={previa.proposta} destinos={previa.destinos} carregando={carregandoPrevia} onAjustar={ajustar} />
                  {pendencias > 0 ? (
                    <p className="mt-2 text-sm text-amber-800">
                      {pendencias === 1 ? "Escolha o destino da refeição marcada" : `Escolha o destino das ${pendencias} refeições marcadas`} para
                      aplicar.
                    </p>
                  ) : null}
                </>
              ) : carregandoPrevia ? (
                <p className="text-sm text-gray-500">Montando a prévia…</p>
              ) : null}
            </section>
          ) : null}

          {aplicacaoRotina === "substituir" && confirmando ? (
            <p role="alert" className="mt-4 rounded-md bg-red-50 p-2 text-sm text-red-800">
              Todas as refeições e alimentos da dieta aberta serão trocados pela {nomeDaFonte}. Pode voltar à última versão salva, se
              houver. Confirme em “Substituir todo o conteúdo”.
            </p>
          ) : null}
        </div>
      ) : confirmando ? (
        <div>
          <p className="text-gray-800">A dieta aberta já tem conteúdo. O que fazer?</p>
          <label className="mt-3 flex items-start gap-2">
            <RadioButton checked={aplicacao === "nova"} onChange={() => setAplicacao("nova")} />
            <span>
              Criar uma nova dieta com o conteúdo importado
              <span className="block text-xs text-gray-500">Abre em outra aba; a dieta atual fica como está.</span>
            </span>
          </label>
          <label className="mt-2 flex items-start gap-2">
            <RadioButton checked={aplicacao === "substituir"} onChange={() => setAplicacao("substituir")} />
            <span>
              Substituir o conteúdo da dieta aberta
              <span className="block text-xs text-gray-500">
                Refeições, alimentos{modo === "importar" ? ", observações e hidratação" : ""} atuais são trocados. Pode voltar à
                última versão salva, se houver.
              </span>
            </span>
          </label>
        </div>
      ) : (
        <div>
          <div role="tablist" className="mb-3 flex flex-wrap gap-1 border-b border-gray-200">
            {ABAS.map((item) => (
              <button
                key={item.valor}
                type="button"
                role="tab"
                aria-selected={aba === item.valor}
                onClick={() => {
                  setAba(item.valor);
                  setEscolhida(null);
                }}
                className={`rounded-t-md px-3 py-2 text-sm ${aba === item.valor ? "border-b-2 border-primary-700 font-semibold text-primary-800" : "text-gray-600"}`}
              >
                {item.rotulo}
              </button>
            ))}
          </div>

          {aba === "consultas" ? (
            <ListaDeDietas
              dietas={doPaciente}
              escolhida={escolhida?.id ?? null}
              onEscolher={(id) => setEscolhida({ tipo: tipoDieta, id })}
              vazio="Este paciente não tem outras dietas."
            />
          ) : null}

          {aba === "recordatorio" ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">
                Refeições, horários e alimentos informados pelo paciente chegam em cinza, com o texto dele: ficam fora dos totais, do
                PDF e da área do paciente até você escolher cada alimento na base. O recordatório não muda.
              </p>
              {recordatorios === null ? (
                <p className="text-sm text-gray-500">Carregando…</p>
              ) : recordatorios.length === 0 ? (
                <p className="text-sm text-gray-500">Este paciente não tem recordatório com alimentos informados.</p>
              ) : (
                <ul className="max-h-72 space-y-1 overflow-y-auto">
                  {recordatorios.map((r) => {
                    const alimentos = r.conteudo.refeicoes.reduce((n, ref) => n + ref.itens.filter((i) => i.alimento.trim()).length, 0);
                    return (
                      <li key={r.id}>
                        <label className={`flex cursor-pointer items-start gap-2 rounded-lg border p-2 ${escolhida?.id === r.id ? "border-primary-400 bg-primary-50" : "border-gray-200"}`}>
                          <RadioButton checked={escolhida?.id === r.id} onChange={() => setEscolhida({ tipo: "recordatorio", id: r.id })} />
                          <span className="min-w-0 text-sm">
                            <span className="block font-semibold text-gray-900">Recordatório da consulta de {formatarData(r.consulta_data)}</span>
                            <span className="block text-gray-600">
                              {SITUACOES_DO_FORMULARIO[r.situacao].rotulo} · {r.conteudo.refeicoes.filter((ref) => ref.itens.some((i) => i.alimento.trim())).length} refeição(ões) ·{" "}
                              {alimentos} alimento(s){r.arquivado_em ? " · arquivado" : ""}
                            </span>
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}

          {aba === "outros" ? (
            <div className="space-y-3">
              <p className="text-sm text-gray-600">
                Só a estrutura alimentar é copiada. O peso e os dados do paciente de origem não vêm; revise os textos das observações.
              </p>
              <InputText
                aria-label="Buscar paciente"
                placeholder="Nome do paciente"
                value={buscaPaciente}
                onChange={(e) => setBuscaPaciente(e.target.value)}
                className="w-full"
              />
              {!outroPaciente ? (
                <ul className="max-h-40 overflow-y-auto">
                  {buscaPaciente.trim().length >= 2 && pacientes.length === 0 ? (
                    <li className="text-sm text-gray-500">Nenhum paciente com dietas encontrado.</li>
                  ) : null}
                  {pacientes.map((p) => (
                    <li key={p.id}>
                      <button type="button" className="w-full rounded px-2 py-1.5 text-left text-sm hover:bg-gray-100" onClick={() => escolherOutroPaciente(p)}>
                        {p.name}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <div>
                  <div className="mb-2 flex items-center justify-between gap-2 text-sm">
                    <span className="font-semibold text-gray-900">{outroPaciente.name}</span>
                    <Button type="button" label="Trocar paciente" text size="small" onClick={() => setOutroPaciente(null)} />
                  </div>
                  <ListaDeDietas
                    dietas={doOutro}
                    escolhida={escolhida?.id ?? null}
                    onEscolher={(id) => setEscolhida({ tipo: "dieta", id })}
                    vazio="Este paciente não tem dietas."
                  />
                </div>
              )}
            </div>
          ) : null}

          {aba === "modelos" ? (
            <div className="space-y-3">
              <InputText
                aria-label="Buscar modelo de dieta"
                placeholder="Buscar modelo de dieta"
                value={buscaModelo}
                onChange={(e) => setBuscaModelo(e.target.value)}
                className="w-full"
              />
              {modelos === null ? (
                <p className="text-sm text-gray-500">Carregando…</p>
              ) : modelos.length === 0 ? (
                <p className="text-sm text-gray-500">Nenhum modelo de dieta encontrado.</p>
              ) : (
                <ul className="max-h-64 space-y-1 overflow-y-auto">
                  {modelos.map((m) => {
                    const bloqueado = m.situacao === "bloqueado";
                    return (
                      <li key={m.id}>
                        <label
                          className={`flex items-start gap-2 rounded-lg border p-2 ${bloqueado ? "cursor-not-allowed border-gray-200 bg-gray-50 opacity-70" : `cursor-pointer ${escolhida?.id === m.id ? "border-primary-400 bg-primary-50" : "border-gray-200"}`}`}
                        >
                          <RadioButton
                            checked={escolhida?.id === m.id}
                            disabled={bloqueado}
                            onChange={() => setEscolhida({ tipo: "modelo", id: m.id })}
                          />
                          <span className="min-w-0 text-sm">
                            <span className="block font-semibold text-gray-900">{m.nome}</span>
                            <span className="block text-gray-600">
                              {m.resumo ? `${m.resumo} · ` : ""}
                              {m.quantidade ?? 0} refeição(ões)
                            </span>
                            {bloqueado ? <Tag value="Bloqueado até revisão" severity="warning" className="selo-status mt-1" /> : null}
                          </span>
                        </label>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          ) : null}
        </div>
      )}
    </Dialog>
  );
}
