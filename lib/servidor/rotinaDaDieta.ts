// "Aplicar horários e completar refeições vazias" (SPEC 02/12/2026): prévia e
// gravação da rotina de uma dieta anterior do mesmo paciente sobre a dieta
// aberta. A regra é a de lib/nutricao/rotina.ts; aqui ficam a revisão, a
// assinatura da origem, a idempotência, a transação e a auditoria.
//
// - A prévia é calculada sobre o rascunho gravado (o editor grava o que está
//   pendente antes) e devolve a revisão e a assinatura da origem usadas.
// - A aplicação só grava se a revisão e a assinatura ainda forem as mesmas;
//   senão 409 e a prévia é refeita. O servidor recalcula tudo: o navegador
//   não decide que refeição pode ter o conteúdo trocado.
// - "chave" identifica o pedido: repetir a mesma requisição devolve o
//   resultado já gravado, sem aplicar de novo. Uma nova aplicação (outra
//   chave, depois de editar) continua possível.

import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { validarDocumento, type DocumentoDieta } from "@/lib/nutricao/dieta";
import {
  aplicarRotina,
  pendenciasDaProposta,
  proporRotina,
  refeicaoSemAlimentos,
  type AjustesDaRotina,
  type ResumoDaRotina,
} from "@/lib/nutricao/rotina";
import { registrarAcao } from "./auditoria";
import { obterPool } from "./banco";
import { UUID } from "./dietas";
import { recusar } from "./http";

export function assinaturaDaOrigem(documento: DocumentoDieta) {
  return createHash("sha256").update(JSON.stringify(documento)).digest("hex");
}

function lerAjustes(valor: unknown): AjustesDaRotina | null {
  if (valor === undefined || valor === null) return {};
  if (typeof valor !== "object" || Array.isArray(valor)) return null;
  const entradas = Object.entries(valor as Record<string, unknown>);
  if (entradas.length > 30) return null;
  const ajustes: AjustesDaRotina = {};
  const destinos = new Set<string>();
  for (const [origem, destino] of entradas) {
    if (!UUID.test(origem)) return null;
    if (destino === "nova") {
      ajustes[origem] = "nova";
      continue;
    }
    if (typeof destino !== "string" || !UUID.test(destino) || destinos.has(destino)) return null;
    destinos.add(destino);
    ajustes[origem] = destino;
  }
  return ajustes;
}

// Fonte da rotina: dieta anterior ("rotina") ou recordatório do paciente
// (v1.1). O registro guarda o tipo certo: um recordatório nunca é registrado
// como dieta anterior.
type FonteDaRotina = { tipo: "rotina" | "recordatorio"; id: string };

type RegistroDaRotina = {
  tipo: "rotina" | "recordatorio";
  id: string;
  em: string;
  aplicacao: "aplicar_rotina";
  chave: string;
  revisao_base: number;
  revisao: number;
  assinatura: string;
  correspondencias: { origem: string; destino: string; acao: string }[];
  resumo: ResumoDaRotina;
};

export async function aplicarRotinaNaDieta({
  id,
  modo,
  origem,
  fonte,
  dados,
  usuarioId,
}: {
  id: string;
  modo: "previa_rotina" | "aplicar_rotina";
  origem: FonteDaRotina;
  fonte: DocumentoDieta;
  dados: Record<string, unknown> | null;
  usuarioId: string;
}) {
  const origemId = origem.id;
  const ajustes = lerAjustes(dados?.ajustes);
  if (!ajustes) return recusar("Correspondências inválidas.", 400);
  const assinatura = assinaturaDaOrigem(fonte);

  if (modo === "previa_rotina") {
    const linha = await obterPool().query<{ revisao: number; rascunho: unknown }>(
      "select revisao, rascunho from public.dietas where id = $1",
      [id]
    );
    if (!linha.rows[0]) return recusar("Dieta não encontrada.", 404);
    const validacao = validarDocumento(linha.rows[0].rascunho);
    if ("erro" in validacao) return recusar(validacao.erro, 400);
    const destino = validacao.documento;
    return NextResponse.json({
      proposta: proporRotina(fonte, destino, ajustes),
      revisao: linha.rows[0].revisao,
      assinatura,
      destinos: destino.refeicoes.map((r) => ({ id: r.id, nome: r.nome, horario: r.horario, vazia: refeicaoSemAlimentos(r) })),
    });
  }

  const chave = String(dados?.chave ?? "");
  if (!UUID.test(chave)) return recusar("Pedido sem identificação. Refaça a prévia.", 400);
  const revisao = dados?.revisao;
  if (!Number.isInteger(revisao)) return recusar("Revisão da dieta não informada.", 400);

  const cliente = await obterPool().connect();
  try {
    await cliente.query("begin");
    const linha = await cliente.query<{
      patient_id: string;
      revisao: number;
      rascunho: unknown;
      origens: unknown[] | null;
      arquivada_em: string | null;
    }>("select patient_id, revisao, rascunho, origens, arquivada_em from public.dietas where id = $1 for update", [id]);
    const atual = linha.rows[0];
    if (!atual) {
      await cliente.query("rollback");
      return recusar("Dieta não encontrada.", 404);
    }

    // Repetição técnica do mesmo pedido: devolve o que já foi gravado.
    const repetido = (atual.origens ?? []).find(
      (o): o is RegistroDaRotina => Boolean(o) && typeof o === "object" && (o as RegistroDaRotina).chave === chave
    );
    if (repetido) {
      await cliente.query("rollback");
      return NextResponse.json({ id, revisao: atual.revisao, resumo: repetido.resumo, repetido: true });
    }

    if (atual.arquivada_em) {
      await cliente.query("rollback");
      return recusar("A dieta está arquivada.", 409);
    }
    if (atual.revisao !== revisao) {
      await cliente.query("rollback");
      return NextResponse.json(
        { erro: "A dieta mudou depois da prévia. Atualize a prévia antes de aplicar.", conflito: "revisao" },
        { status: 409 }
      );
    }
    if (dados?.assinatura !== assinatura) {
      await cliente.query("rollback");
      return NextResponse.json(
        { erro: "A dieta de origem mudou depois da prévia. Atualize a prévia antes de aplicar.", conflito: "origem" },
        { status: 409 }
      );
    }

    const validacao = validarDocumento(atual.rascunho);
    if ("erro" in validacao) {
      await cliente.query("rollback");
      return recusar(validacao.erro, 400);
    }
    const proposta = proporRotina(fonte, validacao.documento, ajustes);
    if (pendenciasDaProposta(proposta).length) {
      await cliente.query("rollback");
      return recusar("Escolha o destino das refeições marcadas na prévia antes de aplicar.", 400);
    }

    const { documento, resumo, criadas } = aplicarRotina(fonte, validacao.documento, proposta, {
      manterInformado: origem.tipo === "recordatorio",
    });
    const conferido = validarDocumento(documento);
    if ("erro" in conferido) {
      await cliente.query("rollback");
      return recusar(conferido.erro, 400);
    }

    const registro: RegistroDaRotina = {
      tipo: origem.tipo,
      id: origemId,
      em: new Date().toISOString(),
      aplicacao: "aplicar_rotina",
      chave,
      revisao_base: atual.revisao,
      revisao: atual.revisao + 1,
      assinatura,
      correspondencias: proposta.linhas.map((l) => ({
        origem: l.origemId,
        destino: l.destinoId ?? criadas[l.origemId],
        acao: l.acao,
      })),
      resumo,
    };

    const gravada = await cliente.query<{ revisao: number }>(
      `update public.dietas
          set rascunho = $2, rascunho_em = now(), revisao = revisao + 1, origens = coalesce(origens, '[]'::jsonb) || $3::jsonb
        where id = $1 returning revisao`,
      [id, JSON.stringify(conferido.documento), JSON.stringify([registro])]
    );

    await registrarAcao(
      cliente,
      { pacienteId: atual.patient_id, tabela: "dietas", registroId: id, usuarioId },
      "criacao",
      { importacao: { tipo: origem.tipo, id: origemId, aplicacao: "aplicar_rotina", em: registro.em, resumo } }
    );

    await cliente.query("commit");
    return NextResponse.json({ id, revisao: gravada.rows[0].revisao, resumo });
  } catch (erro) {
    await cliente.query("rollback");
    console.error("Erro ao aplicar a rotina:", erro);
    return recusar("Não foi possível aplicar a rotina.", 500);
  } finally {
    cliente.release();
  }
}
