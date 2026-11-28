import { hojeNoBrasil } from "@/lib/cronograma";
import {
  aberturaDoEncerramento,
  DECISAO_PARA_O_PROFISSIONAL,
  DECISOES_DE_RENOVACAO,
  observacoesDoAluno,
  type DecisaoDeRenovacao,
} from "@/lib/encerramento";
import { obterPool } from "./banco";
import { dispararFilaProfissional, enfileirarNaTransacao } from "./pushProfissional";

// Encerramento do plano de treino (SPEC Renovação e encerramento, 24/11/2026).
//
// Um formulário por contrato: observações livres (opcionais, até 5.000
// caracteres) e a decisão de renovar ou não, enviadas juntas. Abre nos sete
// dias finais do contrato (com o vencimento) e continua disponível depois
// dele enquanto não houver contrato seguinte com o mesmo profissional. Não
// libera treino nem registros bloqueados, não renova, não cobra e não cancela.
// "Renovar" cria um pedido em treino_renovacoes (ou associa o pendente do
// mesmo profissional) e avisa só o profissional do contrato.

export class EncerramentoDoTreinoInvalido extends Error {}

export type EncerramentoPendente = {
  contrato_id: string;
  profissional: string;
  plano_nome: string;
  vencimento: string;
  // Já existe pedido de renovação pendente com este profissional.
  pedido_pendente: boolean;
};

export type EncerramentoEnviado = {
  id: string;
  contrato_id: string;
  profissional: string;
  plano_nome: string;
  vencimento: string;
  decisao: DecisaoDeRenovacao;
  observacoes: string | null;
  condicoes_a_confirmar: boolean;
  enviado_em: string;
};

type ContratoCandidato = {
  id: string;
  profissional_id: string;
  profissional: string;
  plano_nome: string;
  inicio: string;
  vencimento: string;
  // Há contrato mais novo (não cancelado) com o mesmo profissional.
  tem_sucessor: boolean;
  enviado: boolean;
};

const PROFISSIONAL = "coalesce(e.nome, case when pr.role = 'nutricionista' then 'Administrador' end, 'Profissional')";

// Contratos do aluno que podem ter encerramento: o mais recente de cada
// profissional, não cancelado.
async function candidatos(patientId: string) {
  const r = await obterPool().query<ContratoCandidato>(
    `select c.id, c.profissional_id, ${PROFISSIONAL} as profissional, c.plano_nome,
            to_char(c.inicio, 'YYYY-MM-DD') as inicio, to_char(c.vencimento, 'YYYY-MM-DD') as vencimento,
            exists (select 1 from public.treino_contratos s
                     where s.patient_id = c.patient_id and s.profissional_id = c.profissional_id
                       and s.cancelado_em is null and s.id <> c.id
                       and (s.inicio > c.inicio or (s.inicio = c.inicio and s.criado_em > c.criado_em))) as tem_sucessor,
            exists (select 1 from public.treino_encerramentos t where t.contrato_id = c.id) as enviado
       from public.treino_contratos c
       left join public.educadores_fisicos e on e.usuario_id = c.profissional_id
       left join public.profiles pr on pr.id = c.profissional_id
      where c.patient_id = $1 and c.cancelado_em is null
      order by c.vencimento desc, c.criado_em desc`,
    [patientId]
  );
  return r.rows;
}

const disponivel = (c: ContratoCandidato, hoje: string) => !c.tem_sucessor && !c.enviado && hoje >= aberturaDoEncerramento(c.vencimento);

// Para a Área do Paciente: formulários pendentes e os enviados recentes (até
// 30 dias depois do envio, para a confirmação continuar visível).
export async function encerramentosDoAluno(patientId: string, hoje = hojeNoBrasil()) {
  const [lista, pedidos, enviados] = await Promise.all([
    candidatos(patientId),
    obterPool().query<{ profissional_id: string }>(
      "select distinct profissional_id from public.treino_renovacoes where patient_id = $1 and atendida_em is null",
      [patientId]
    ),
    obterPool().query<EncerramentoEnviado>(
      `select t.id, t.contrato_id, ${PROFISSIONAL} as profissional, c.plano_nome, to_char(c.vencimento, 'YYYY-MM-DD') as vencimento,
              t.decisao, t.observacoes, t.condicoes_a_confirmar, t.enviado_em
         from public.treino_encerramentos t
         join public.treino_contratos c on c.id = t.contrato_id
         left join public.educadores_fisicos e on e.usuario_id = t.profissional_id
         left join public.profiles pr on pr.id = t.profissional_id
        where t.patient_id = $1 and t.enviado_em > now() - interval '30 days'
        order by t.enviado_em desc`,
      [patientId]
    ),
  ]);
  const comPedido = new Set(pedidos.rows.map((p) => p.profissional_id));
  const pendentes: EncerramentoPendente[] = lista
    .filter((c) => disponivel(c, hoje))
    .map((c) => ({
      contrato_id: c.id,
      profissional: c.profissional,
      plano_nome: c.plano_nome,
      vencimento: c.vencimento,
      pedido_pendente: comPedido.has(c.profissional_id),
    }));
  // Dois contratos do mesmo profissional nunca aparecem juntos: só o mais recente é candidato.
  return { hoje, pendentes, enviados: enviados.rows };
}

// Envio único por contrato. Repetir o mesmo envio (clique duplo, nova
// tentativa após falha de rede) devolve o que já foi gravado, sem duplicar.
export async function enviarEncerramento(patientId: string, dados: Record<string, unknown>, hoje = hojeNoBrasil()) {
  const decisao = dados.decisao;
  if (typeof decisao !== "string" || !DECISOES_DE_RENOVACAO.includes(decisao as DecisaoDeRenovacao)) {
    throw new EncerramentoDoTreinoInvalido("Informe se deseja renovar o plano.");
  }
  const obs = observacoesDoAluno(dados.observacoes);
  if ("erro" in obs) throw new EncerramentoDoTreinoInvalido(obs.erro);
  if (typeof dados.contratoId !== "string") throw new EncerramentoDoTreinoInvalido("Plano não encontrado.");

  const cliente = await obterPool().connect();
  try {
    await cliente.query("begin");
    // Trava o contrato: envios simultâneos do mesmo formulário viram um só.
    const r = await cliente.query<{ id: string; profissional_id: string; plano_id: string | null; plano_nome: string; vencimento: string; plano_ativo: boolean; nome: string }>(
      `select c.id, c.profissional_id, c.plano_id, c.plano_nome, to_char(c.vencimento, 'YYYY-MM-DD') as vencimento,
              (p.id is not null and p.arquivado_em is null) as plano_ativo, pa.name as nome
         from public.treino_contratos c
         join public.patients pa on pa.id = c.patient_id
         left join public.treino_planos p on p.id = c.plano_id
        where c.id = $1 and c.patient_id = $2 and c.cancelado_em is null
        for update of c`,
      [dados.contratoId, patientId]
    );
    const contrato = r.rows[0];
    if (!contrato) throw new EncerramentoDoTreinoInvalido("Plano não encontrado.");

    const existente = await cliente.query<{ id: string; decisao: string; observacoes: string | null }>(
      "select id, decisao, observacoes from public.treino_encerramentos where contrato_id = $1",
      [contrato.id]
    );
    if (existente.rows[0]) {
      await cliente.query("rollback");
      const e = existente.rows[0];
      if (e.decisao === decisao && (e.observacoes ?? null) === obs.texto) return e.id;
      throw new EncerramentoDoTreinoInvalido("Você já enviou as observações e a decisão deste plano. Para mudar, fale com o seu profissional.");
    }

    const candidato = (await candidatos(patientId)).find((c) => c.id === contrato.id);
    if (!candidato || candidato.tem_sucessor || hoje < aberturaDoEncerramento(contrato.vencimento)) {
      throw new EncerramentoDoTreinoInvalido("O encerramento deste plano não está disponível.");
    }

    let renovacaoId: string | null = null;
    let condicoes = false;
    if (decisao === "renovar") {
      const pendente = await cliente.query<{ id: string }>(
        `select id from public.treino_renovacoes
          where patient_id = $1 and profissional_id = $2 and atendida_em is null
          order by criada_em desc limit 1`,
        [patientId, contrato.profissional_id]
      );
      renovacaoId = pendente.rows[0]?.id ?? null;
      if (!renovacaoId) {
        // Plano arquivado ou removido: o pedido sai sem plano, como
        // "condições a confirmar com o profissional".
        condicoes = !contrato.plano_ativo;
        const novo = await cliente.query<{ id: string }>(
          "insert into public.treino_renovacoes (patient_id, profissional_id, plano_id, observacao) values ($1, $2, $3, $4) returning id",
          [patientId, contrato.profissional_id, contrato.plano_ativo ? contrato.plano_id : null, "Pedido feito no encerramento do plano."]
        );
        renovacaoId = novo.rows[0].id;
      }
    }

    const novo = await cliente.query<{ id: string }>(
      `insert into public.treino_encerramentos
         (contrato_id, patient_id, profissional_id, decisao, observacoes, treino_renovacao_id, condicoes_a_confirmar)
       values ($1, $2, $3, $4, $5, $6, $7) returning id`,
      [contrato.id, patientId, contrato.profissional_id, decisao, obs.texto, renovacaoId, condicoes]
    );
    const id = novo.rows[0].id;
    await enfileirarNaTransacao(cliente, [contrato.profissional_id], {
      tipo: "encerramento_treino",
      pacienteId: patientId,
      titulo: "Encerramento do plano de treino",
      corpo: `${contrato.nome} enviou o encerramento do plano ${contrato.plano_nome}: ${DECISAO_PARA_O_PROFISSIONAL[decisao as DecisaoDeRenovacao].toLowerCase()}.`,
      destino: `/treino/alunos/${patientId}`,
      referenciaId: id,
    });
    await cliente.query("commit");
    dispararFilaProfissional();
    return id;
  } catch (erro) {
    await cliente.query("rollback").catch(() => undefined);
    throw erro;
  } finally {
    cliente.release();
  }
}

// Para o profissional, na ficha do aluno: os encerramentos dos contratos dele.
export async function encerramentosParaProfissional(profissionalId: string, patientId: string) {
  const r = await obterPool().query<EncerramentoEnviado>(
    `select t.id, t.contrato_id, ${PROFISSIONAL} as profissional, c.plano_nome, to_char(c.vencimento, 'YYYY-MM-DD') as vencimento,
            t.decisao, t.observacoes, t.condicoes_a_confirmar, t.enviado_em
       from public.treino_encerramentos t
       join public.treino_contratos c on c.id = t.contrato_id
       left join public.educadores_fisicos e on e.usuario_id = t.profissional_id
       left join public.profiles pr on pr.id = t.profissional_id
      where t.patient_id = $1 and t.profissional_id = $2
      order by t.enviado_em desc`,
    [patientId, profissionalId]
  );
  return r.rows;
}
