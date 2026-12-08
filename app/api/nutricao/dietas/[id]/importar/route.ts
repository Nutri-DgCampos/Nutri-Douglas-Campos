import { NextResponse } from "next/server";
import { documentoDoRecordatorio, recordatorioTemConteudo, validarRecordatorio } from "@/lib/nutricao/anamnese";
import { copiarDocumento, copiarOpcao, documentoTemConteudo, validarDocumento, type DocumentoDieta } from "@/lib/nutricao/dieta";
import { recordatorioServeDeRotina, rotinaDoRecordatorio } from "@/lib/nutricao/rotina";
import { registrarAcao } from "@/lib/servidor/auditoria";
import { obterPool } from "@/lib/servidor/banco";
import { UUID, buscarDieta, conteudoDeOrigem, novoDocumento } from "@/lib/servidor/dietas";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { aplicarRotinaNaDieta } from "@/lib/servidor/rotinaDaDieta";

export const runtime = "nodejs";

type Origem = { tipo: "dieta" | "rotina" | "modelo" | "recordatorio"; id: string };

// Importar para a dieta aberta:
// - "dieta": cópia de uma dieta do paciente ou de outro paciente (consultas
//   do paciente / outros pacientes). Sem o peso do paciente de origem.
// - "modelo": cópia de um modelo de dieta completa.
// - "rotina": organização de uma dieta anterior do mesmo paciente, com os
//   alimentos em cinza (fora dos cálculos até confirmar) e sem observações.
// - "recordatorio": refeições e alimentos informados pelo próprio paciente,
//   em cinza até o nutricionista escolher cada alimento na base. O
//   recordatório não muda; de outro paciente, nunca.
//
// modo "substituir" troca o conteúdo da dieta aberta (exige a revisão atual;
// a tela confirma antes quando há conteúdo); "nova" cria outra aba e deixa a
// dieta aberta como está. Só para a rotina: "previa_rotina" e
// "aplicar_rotina" aplicam horários e completam refeições vazias sem tocar
// nos alimentos já inseridos (lib/servidor/rotinaDaDieta.ts). A origem nunca
// é alterada.
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const contexto = await exigirNutricionista(request);
  if (contexto instanceof NextResponse) return contexto;

  const { id } = await params;
  if (!UUID.test(id)) return recusar("Dieta inválida.", 400);

  const dados = await request.json().catch(() => null);
  const origem = dados?.origem as Origem | undefined;
  const modo = (["nova", "substituir", "previa_rotina", "aplicar_rotina"] as const).find((m) => m === dados?.modo) ?? null;

  if (!origem || !["dieta", "rotina", "modelo", "recordatorio"].includes(origem.tipo) || !UUID.test(String(origem.id))) {
    return recusar("Origem inválida.", 400);
  }
  if (!modo) return recusar("Informe se substitui o conteúdo ou cria uma nova dieta.", 400);
  if (origem.id === id) return recusar("Escolha outra dieta como origem.", 400);
  const modoDeRotina = modo === "previa_rotina" || modo === "aplicar_rotina";
  // Aplicar horários e completar refeições vazias: só na janela Importar
  // rotina, com a dieta anterior ou o recordatório do paciente (v1.1).
  if (modoDeRotina && origem.tipo !== "rotina" && origem.tipo !== "recordatorio") {
    return recusar("Esta aplicação vale só para a rotina de uma dieta anterior ou do recordatório do paciente.", 400);
  }
  // Recordatório escolhido na janela Importar rotina (nas três aplicações):
  // conversão própria da rotina (refeições com horário sem alimento entram).
  const recordatorioComoRotina = origem.tipo === "recordatorio" && (modoDeRotina || dados?.rotina === true);
  // Identificação do pedido (clique duplo, reenvio): opcional em "nova" e
  // "substituir", obrigatória na aplicação da rotina.
  const chave = typeof dados?.chave === "string" && UUID.test(dados.chave) ? dados.chave : null;

  const destino = await buscarDieta(id);
  if (!destino) return recusar("Dieta não encontrada.", 404);
  if (destino.arquivada_em) return recusar("A dieta está arquivada.", 409);

  const pool = obterPool();

  // Conteúdo de origem
  let fonte: DocumentoDieta;
  if (origem.tipo === "recordatorio") {
    const rec = await pool.query<{ patient_id: string; conteudo: unknown }>(
      "select patient_id, conteudo from public.recordatorios where id = $1",
      [origem.id]
    );
    if (!rec.rows[0]) return recusar("Recordatório não encontrado.", 404);
    if (rec.rows[0].patient_id !== destino.patient_id) return recusar("O recordatório é de outro paciente.", 400);
    const validacao = validarRecordatorio(rec.rows[0].conteudo);
    if ("erro" in validacao) return recusar(validacao.erro, 400);
    if (recordatorioComoRotina) {
      if (!recordatorioServeDeRotina(validacao.valor)) return recusar("O recordatório não tem alimentos nem horários informados.", 400);
      fonte = rotinaDoRecordatorio(validacao.valor);
    } else {
      if (!recordatorioTemConteudo(validacao.valor)) return recusar("O recordatório não tem alimentos informados.", 400);
      fonte = documentoDoRecordatorio(validacao.valor);
    }
  } else if (origem.tipo === "modelo") {
    const modelo = await pool.query<{ conteudo: unknown; situacao: string }>(
      "select conteudo, situacao from public.modelos_nutricao where id = $1 and tipo = 'dieta' and arquivado_em is null",
      [origem.id]
    );
    if (!modelo.rows[0]) return recusar("Modelo não encontrado ou arquivado.", 404);
    // Biblioteca Mestre: modelo bloqueado só é usado depois de revisado e liberado.
    if (modelo.rows[0].situacao !== "liberado") {
      return recusar("Este modelo está bloqueado até a revisão do nutricionista. Revise e libere na biblioteca antes de usar.", 409);
    }
    const validacao = validarDocumento(modelo.rows[0].conteudo);
    if ("erro" in validacao) return recusar(validacao.erro, 400);
    fonte = validacao.documento;
  } else {
    const dieta = await conteudoDeOrigem(origem.id);
    if (!dieta) return recusar("Dieta de origem não encontrada.", 404);
    if (origem.tipo === "rotina" && dieta.patient_id !== destino.patient_id) {
      return recusar("A rotina vem de uma dieta anterior do mesmo paciente.", 400);
    }
    const validacao = validarDocumento(dieta.documento);
    if ("erro" in validacao) return recusar(validacao.erro, 400);
    fonte = validacao.documento;
  }

  if (modoDeRotina) {
    return aplicarRotinaNaDieta({
      id,
      modo,
      origem: { tipo: origem.tipo as "rotina" | "recordatorio", id: origem.id },
      fonte,
      dados,
      usuarioId: contexto.usuarioId,
    });
  }

  // O recordatório do Importar geral já vem montado (com o texto do
  // paciente); o da rotina ganha identificadores novos e mantém o texto; o
  // resto é copiado.
  const copia =
    origem.tipo === "recordatorio"
      ? recordatorioComoRotina
        ? {
            ...fonte,
            refeicoes: fonte.refeicoes.map((r) => {
              const opcoes = r.opcoes.map((o) => copiarOpcao(o, true, true));
              return { ...r, id: globalThis.crypto.randomUUID(), opcaoReferencia: opcoes[0].id, opcoes };
            }),
          }
        : fonte
      : copiarDocumento(fonte, origem.tipo === "rotina" ? "rotina" : "copia");
  const soEstrutura = origem.tipo === "rotina" || origem.tipo === "recordatorio";
  const registroDeOrigem = {
    tipo: origem.tipo,
    id: origem.id,
    em: new Date().toISOString(),
    ...(recordatorioComoRotina ? { como_rotina: true } : {}),
    ...(chave ? { chave } : {}),
  };

  const cliente = await pool.connect();
  try {
    await cliente.query("begin");
    // Mesmo pedido repetido (clique duplo, duas abas, reenvio): devolve o
    // resultado já gravado, sem criar outra aba nem substituir de novo.
    if (chave) {
      await cliente.query("select pg_advisory_xact_lock(hashtext($1))", [chave]);
      const anterior = await cliente.query<{ id: string; revisao: number }>(
        `select id, revisao from public.dietas
          where consulta_id = $1 and origens @> $2::jsonb limit 1`,
        [destino.consulta_id, JSON.stringify([{ chave }])]
      );
      if (anterior.rows[0]) {
        await cliente.query("rollback");
        return NextResponse.json({ id: anterior.rows[0].id, revisao: anterior.rows[0].revisao, repetido: true });
      }
    }

    if (modo === "substituir") {
      const atual = await buscarDieta(id, cliente, true);
      if (!atual || atual.revisao !== dados?.revisao) {
        await cliente.query("rollback");
        return recusar("A dieta foi alterada em outra janela. Recarregue antes de importar.", 409);
      }

      // Peso e nutrientes acompanhados continuam os desta dieta. Na rotina,
      // título e objetivo também (só a organização das refeições vem).
      // Título e objetivo da origem só entram quando estão preenchidos.
      const resultado: DocumentoDieta = {
        ...copia,
        titulo: (!soEstrutura && copia.titulo.trim()) || atual.rascunho.titulo,
        objetivo: (!soEstrutura && copia.objetivo.trim()) || atual.rascunho.objetivo,
        pesoReferencia: atual.rascunho.pesoReferencia,
        nutrientesAcompanhados: atual.rascunho.nutrientesAcompanhados,
        ...(atual.rascunho.gastoReferencia !== undefined ? { gastoReferencia: atual.rascunho.gastoReferencia } : {}),
      };

      const gravada = await cliente.query<{ revisao: number }>(
        `update public.dietas
            set rascunho = $2, rascunho_em = now(), revisao = revisao + 1, origens = origens || $3::jsonb
          where id = $1 returning revisao`,
        [id, JSON.stringify(resultado), JSON.stringify([{ ...registroDeOrigem, substituiu_conteudo: documentoTemConteudo(atual.rascunho) }])]
      );

      if (origem.tipo === "modelo") {
        await cliente.query("update public.modelos_nutricao set usos = usos + 1 where id = $1", [origem.id]);
      }

      await registrarAcao(
        cliente,
        { pacienteId: atual.patient_id, tabela: "dietas", registroId: id, usuarioId: contexto.usuarioId },
        "criacao",
        { importacao: registroDeOrigem }
      );

      await cliente.query("commit");
      return NextResponse.json({ id, revisao: gravada.rows[0].revisao });
    }

    // Nova dieta (aba) na mesma consulta.
    const base = await novoDocumento(destino.patient_id, copia.titulo || "Nova dieta");
    const resultado: DocumentoDieta = {
      ...copia,
      titulo:
        origem.tipo === "rotina"
          ? "Nova dieta (rotina anterior)"
          : origem.tipo === "recordatorio"
            ? "Nova dieta (recordatório)"
            : copia.titulo.trim() || "Nova dieta",
      objetivo: (!soEstrutura && copia.objetivo.trim()) || base.objetivo,
      pesoReferencia: base.pesoReferencia,
      nutrientesAcompanhados: base.nutrientesAcompanhados,
    };

    const criada = await cliente.query<{ id: string }>(
      `insert into public.dietas (patient_id, consulta_id, ordem, rascunho, criada_por, origens)
       values ($1, $2, (select coalesce(max(ordem), 0) + 1 from public.dietas where consulta_id = $2), $3, $4, $5)
       returning id`,
      [destino.patient_id, destino.consulta_id, JSON.stringify(resultado), contexto.usuarioId, JSON.stringify([registroDeOrigem])]
    );

    if (origem.tipo === "modelo") {
      await cliente.query("update public.modelos_nutricao set usos = usos + 1 where id = $1", [origem.id]);
    }

    await registrarAcao(
      cliente,
      { pacienteId: destino.patient_id, tabela: "dietas", registroId: criada.rows[0].id, usuarioId: contexto.usuarioId },
      "criacao",
      { titulo: resultado.titulo, importacao: registroDeOrigem }
    );

    await cliente.query("commit");
    return NextResponse.json({ id: criada.rows[0].id }, { status: 201 });
  } catch (erro) {
    await cliente.query("rollback");
    console.error("Erro ao importar dieta:", erro);
    return recusar("Não foi possível importar.", 500);
  } finally {
    cliente.release();
  }
}
