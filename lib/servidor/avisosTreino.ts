// Aviso de treino disponível pelo WhatsApp (SPEC 08/12/2026), no servidor.
// Mesmo desenho do aviso de dieta (avisosDieta.ts):
// - a publicação cria o aviso daquela versão (registrarAvisoDeTreino, na
//   transação do "Enviar ao paciente") e substitui o aviso aberto da versão
//   anterior do mesmo programa;
// - abrir o WhatsApp só registra a tentativa; concluir exige a confirmação,
//   conferida de novo aqui;
// - a senha provisória só é conferida contra o hash, nunca lida ou gravada;
// - autorização do Treino: profissional que acompanha o aluno.

import bcrypt from "bcryptjs";
import type { PoolClient } from "pg";
import { emailValido } from "@/lib/avisoDieta";
import { MODELO_DO_AVISO_DE_TREINO, type ModalidadeDoAviso } from "@/lib/avisoTreino";
import { normalizarTelefoneWhatsApp } from "@/lib/whatsapp";
import { AvisoRecusado } from "./avisosDieta";
import { obterPool } from "./banco";
import { emailConfigurado } from "./email";
import { podeAcompanharAluno, type ProfissionalDeTreino } from "./treinoAcesso";

export { AvisoRecusado };

export async function registrarAvisoDeTreino(
  cliente: PoolClient,
  dados: { patientId: string; prescricaoId: string; programaId: string; modalidade: ModalidadeDoAviso; versao: number; profissionalId: string }
) {
  const criado = await cliente.query<{ id: string }>(
    `insert into public.treino_avisos_whatsapp (patient_id, prescricao_id, programa_id, modalidade, versao, profissional_id)
     values ($1, $2, $3, $4, $5, $6)
     on conflict (prescricao_id) do nothing
     returning id`,
    [dados.patientId, dados.prescricaoId, dados.programaId, dados.modalidade, dados.versao, dados.profissionalId]
  );
  const novo = criado.rows[0]?.id;
  if (!novo) return null;
  await cliente.query(
    `update public.treino_avisos_whatsapp
        set estado = 'substituido', substituido_por = $2, atualizado_em = now()
      where programa_id = $1 and id <> $2 and estado in ('pendente', 'aguardando_confirmacao')`,
    [dados.programaId, novo]
  );
  return novo;
}

type LinhaDoAviso = {
  id: string;
  patient_id: string;
  prescricao_id: string;
  programa_id: string | null;
  modalidade: ModalidadeDoAviso;
  versao: number;
  estado: string;
  confirmado_em: string | null;
  nome: string;
  telefone: string | null;
  auth_user_id: string | null;
  email: string | null;
  senha_provisoria: boolean | null;
  password_hash: string | null;
  titulo: string | null;
  publicada_em: string;
  arquivada: boolean;
};

async function lerAviso(id: string, cliente?: PoolClient, bloquear = false): Promise<LinhaDoAviso | null> {
  const r = await (cliente ?? obterPool()).query<LinhaDoAviso>(
    `select a.id, a.patient_id, a.prescricao_id, a.programa_id, a.modalidade, a.versao, a.estado, a.confirmado_em,
            p.name as nome, p.phone as telefone, p.auth_user_id,
            u.email, u.must_change_password as senha_provisoria, u.password_hash,
            t.titulo, t.publicada_em, t.arquivada_em is not null as arquivada
       from public.treino_avisos_whatsapp a
       join public.patients p on p.id = a.patient_id
       join public.treino_prescricoes t on t.id = a.prescricao_id
       left join public.users u on u.id = p.auth_user_id
      where a.id = $1
      ${bloquear ? "for update of a" : ""}`,
    [id]
  );
  return r.rows[0] ?? null;
}

// Só quem acompanha o aluno consulta, abre e confirma (mesma resposta para
// aviso inexistente e sem acesso).
async function avisoAutorizado(profissional: ProfissionalDeTreino, id: string, cliente?: PoolClient, bloquear = false) {
  const a = await lerAviso(id, cliente, bloquear);
  if (!a || !(await podeAcompanharAluno(profissional, a.patient_id))) return null;
  return a;
}

function pendenciasDoAviso(a: LinhaDoAviso) {
  const pendencias: { campo: "treino" | "acesso" | "email" | "telefone"; texto: string }[] = [];
  if (a.arquivada) pendencias.push({ campo: "treino", texto: "Este treino foi arquivado e não está mais disponível ao aluno." });
  if (!a.auth_user_id || !a.email) {
    pendencias.push({ campo: "acesso", texto: "O aluno ainda não tem acesso ao aplicativo. Cadastre o e-mail de acesso e a senha no cadastro do aluno." });
  } else if (!emailValido(a.email)) {
    pendencias.push({ campo: "email", texto: "O e-mail de acesso do aluno é inválido. Corrija no cadastro do aluno." });
  }
  if (!normalizarTelefoneWhatsApp(a.telefone)) {
    pendencias.push({
      campo: "telefone",
      texto: a.telefone?.trim()
        ? "O telefone do aluno não é um número válido de WhatsApp (DDD e número). Corrija no cadastro do aluno."
        : "O aluno está sem telefone. Cadastre o telefone com DDD no cadastro do aluno.",
    });
  }
  return pendencias;
}

// Estado do aviso da última versão publicada do programa (para o editor).
export async function avisoDoPrograma(profissional: ProfissionalDeTreino, programaId: string) {
  const r = await obterPool().query<{ id: string; patient_id: string; prescricao_id: string; estado: string; versao: number; modalidade: ModalidadeDoAviso; confirmado_em: string | null }>(
    `select a.id, a.patient_id, a.prescricao_id, a.estado, a.versao, a.modalidade, a.confirmado_em
       from public.treino_avisos_whatsapp a
      where a.programa_id = $1
      order by a.versao desc limit 1`,
    [programaId]
  );
  const a = r.rows[0];
  if (!a || !(await podeAcompanharAluno(profissional, a.patient_id))) return null;
  return { id: a.id, prescricaoId: a.prescricao_id, estado: a.estado, versao: a.versao, modalidade: a.modalidade, confirmado_em: a.confirmado_em };
}

export async function prepararAvisoDeTreino(profissional: ProfissionalDeTreino, id: string) {
  const a = await avisoAutorizado(profissional, id);
  if (!a) return null;
  return {
    id: a.id,
    pacienteId: a.patient_id,
    estado: a.estado,
    prescricaoId: a.prescricao_id,
    nome: a.nome,
    telefone: a.telefone,
    numero: normalizarTelefoneWhatsApp(a.telefone),
    email: a.email,
    treino: { modalidade: a.modalidade, versao: a.versao, titulo: a.titulo, publicada_em: a.publicada_em },
    acesso: a.senha_provisoria ? ("provisoria" as const) : ("propria" as const),
    recuperacaoDisponivel: emailConfigurado(),
    modelo: MODELO_DO_AVISO_DE_TREINO,
    pendencias: a.estado === "pendente" || a.estado === "aguardando_confirmacao" ? pendenciasDoAviso(a) : [],
  };
}

export async function conferirSenhaDoAluno(profissional: ProfissionalDeTreino, id: string, senha: string) {
  const a = await avisoAutorizado(profissional, id);
  if (!a || !a.password_hash || !a.senha_provisoria) return false;
  if (!senha || senha.length > 200) return false;
  return bcrypt.compare(senha, a.password_hash);
}

export async function abrirAvisoDeTreino(profissional: ProfissionalDeTreino, id: string) {
  const cliente = await obterPool().connect();
  try {
    await cliente.query("begin");
    const a = await avisoAutorizado(profissional, id, cliente, true);
    if (!a) throw new AvisoRecusado("Aviso não encontrado.", 404, "nao_encontrado");
    if (a.estado === "confirmado") throw new AvisoRecusado("Este aviso já foi confirmado.", 409, "confirmado");
    if (a.estado === "substituido") throw new AvisoRecusado("Há uma versão mais nova deste treino. Atualize o editor.", 409, "substituido");
    if (pendenciasDoAviso(a).length) throw new AvisoRecusado("Corrija as pendências do cadastro antes de avisar o aluno.", 409, "pendencias");
    await cliente.query(
      `update public.treino_avisos_whatsapp
          set estado = 'aguardando_confirmacao', aberto_em = now(), aberto_por = $2, atualizado_em = now()
        where id = $1`,
      [id, profissional.usuarioId]
    );
    await cliente.query("commit");
    return { estado: "aguardando_confirmacao" as const };
  } catch (erro) {
    await cliente.query("rollback").catch(() => undefined);
    throw erro;
  } finally {
    cliente.release();
  }
}

export async function adiarAvisoDeTreino(profissional: ProfissionalDeTreino, id: string) {
  const a = await avisoAutorizado(profissional, id);
  if (!a) return false;
  const r = await obterPool().query(
    "update public.treino_avisos_whatsapp set estado = 'pendente', atualizado_em = now() where id = $1 and estado = 'aguardando_confirmacao'",
    [id]
  );
  return (r.rowCount ?? 0) > 0;
}

// Confirmação idempotente: repetir (duas abas, clique duplo) não grava de
// novo. Confere a versão apresentada e se o treino continua disponível.
export async function confirmarAvisoDeTreino(profissional: ProfissionalDeTreino, id: string, prescricaoApresentada: string) {
  const cliente = await obterPool().connect();
  try {
    await cliente.query("begin");
    const a = await avisoAutorizado(profissional, id, cliente, true);
    if (!a) throw new AvisoRecusado("Aviso não encontrado.", 404, "nao_encontrado");
    if (a.prescricao_id !== prescricaoApresentada) {
      throw new AvisoRecusado("A versão apresentada não corresponde a este aviso. Atualize o editor.", 409, "versao");
    }
    if (a.estado === "confirmado") {
      await cliente.query("rollback");
      return { repetido: true, confirmado_em: a.confirmado_em };
    }
    if (a.estado === "substituido") {
      throw new AvisoRecusado("Uma versão mais nova deste treino foi publicada. O aviso continua pendente para a nova versão.", 409, "substituido");
    }
    if (a.estado !== "aguardando_confirmacao") throw new AvisoRecusado("Abra o WhatsApp e envie a mensagem antes de confirmar.", 409, "nao_aberto");
    if (a.arquivada) throw new AvisoRecusado("Este treino foi arquivado e não está mais disponível ao aluno.", 409, "inacessivel");
    const r = await cliente.query<{ confirmado_em: string }>(
      `update public.treino_avisos_whatsapp
          set estado = 'confirmado', confirmado_em = now(), confirmado_por = $2, modelo_mensagem = $3, atualizado_em = now()
        where id = $1 returning confirmado_em`,
      [id, profissional.usuarioId, MODELO_DO_AVISO_DE_TREINO]
    );
    await cliente.query("commit");
    return { repetido: false, confirmado_em: r.rows[0].confirmado_em };
  } catch (erro) {
    await cliente.query("rollback").catch(() => undefined);
    throw erro;
  } finally {
    cliente.release();
  }
}
