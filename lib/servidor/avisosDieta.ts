// Aviso de dieta disponível pelo WhatsApp (SPEC 05/12/2026), no servidor.
//
// - A publicação cria o aviso (registrarAvisoDeDieta, na mesma transação do
//   envio) e marca como "substituido" o aviso ainda não confirmado de uma
//   publicação anterior do mesmo paciente.
// - Abrir o WhatsApp só muda o estado para "aguardando_confirmacao"; a
//   conclusão exige a confirmação explícita do nutricionista, conferida de
//   novo aqui (versão apresentada, dieta ainda acessível).
// - Dados de acesso: o e-mail do login (users.email) e o estado da senha. A
//   senha provisória nunca é lida nem gravada: quando o nutricionista a
//   digita, só se confere se bate com o hash.
// - Só pacientes da clínica (aluno próprio de educador fica de fora).

import bcrypt from "bcryptjs";
import type { PoolClient } from "pg";
import { emailValido, MODELO_DO_AVISO } from "@/lib/avisoDieta";
import { normalizarTelefoneWhatsApp } from "@/lib/whatsapp";
import { obterPool } from "./banco";
import { emailConfigurado } from "./email";

export async function registrarAvisoDeDieta(cliente: PoolClient, pacienteId: string, entregaId: string) {
  const criado = await cliente.query<{ id: string }>(
    `insert into public.dieta_avisos_whatsapp (patient_id, entrega_id)
     select p.id, $2 from public.patients p where p.id = $1 and p.educador_dono_id is null
     on conflict (entrega_id) do nothing
     returning id`,
    [pacienteId, entregaId]
  );
  const novo = criado.rows[0]?.id;
  if (!novo) return null;
  await cliente.query(
    `update public.dieta_avisos_whatsapp
        set estado = 'substituido', substituido_por = $2, atualizado_em = now()
      where patient_id = $1 and id <> $2 and estado in ('pendente', 'aguardando_confirmacao')`,
    [pacienteId, novo]
  );
  return novo;
}

export type AvisoAberto = {
  id: string;
  patient_id: string;
  nome: string;
  entrega_id: string;
  estado: "pendente" | "aguardando_confirmacao";
  data_dieta: string;
  publicada_em: string;
  aberto_em: string | null;
};

// Avisos ainda não confirmados (um por paciente: o da publicação mais
// recente; os anteriores ficam "substituido").
export async function avisosAbertos(): Promise<AvisoAberto[]> {
  const resultado = await obterPool().query<AvisoAberto>(
    `select a.id, a.patient_id, p.name as nome, a.entrega_id, a.estado,
            to_char(e.diet_date, 'YYYY-MM-DD') as data_dieta, e.created_at as publicada_em, a.aberto_em
       from public.dieta_avisos_whatsapp a
       join public.patients p on p.id = a.patient_id and p.educador_dono_id is null
       join public.diet_deliveries e on e.id = a.entrega_id
      where a.estado in ('pendente', 'aguardando_confirmacao')
      order by e.created_at`
  );
  return resultado.rows;
}

type LinhaDoAviso = {
  id: string;
  patient_id: string;
  entrega_id: string;
  estado: string;
  nome: string;
  telefone: string | null;
  auth_user_id: string | null;
  email: string | null;
  senha_provisoria: boolean | null;
  password_hash: string | null;
  data_dieta: string;
  entrega_status: string;
  // A entrega está entre as duas mais recentes (o que o paciente vê).
  acessivel: boolean;
  titulo: string | null;
  versao: number | null;
};

async function lerAviso(id: string, cliente?: PoolClient, bloquear = false): Promise<LinhaDoAviso | null> {
  const resultado = await (cliente ?? obterPool()).query<LinhaDoAviso>(
    `select a.id, a.patient_id, a.entrega_id, a.estado, p.name as nome, p.phone as telefone, p.auth_user_id,
            u.email, u.must_change_password as senha_provisoria, u.password_hash,
            to_char(e.diet_date, 'YYYY-MM-DD') as data_dieta, e.status as entrega_status,
            e.id in (select d.id from public.diet_deliveries d
                      where d.patient_id = a.patient_id and d.status = 'concluida'
                      order by d.created_at desc, d.id desc limit 2) as acessivel,
            v.conteudo->'documento'->>'titulo' as titulo, v.numero as versao
       from public.dieta_avisos_whatsapp a
       join public.patients p on p.id = a.patient_id and p.educador_dono_id is null
       join public.diet_deliveries e on e.id = a.entrega_id
       left join public.users u on u.id = p.auth_user_id
       left join public.dietas_versoes v on v.entrega_id = e.id
      where a.id = $1
      ${bloquear ? "for update of a" : ""}`,
    [id]
  );
  return resultado.rows[0] ?? null;
}

// O que impede montar a mensagem (cada item diz o que corrigir).
function pendenciasDoAviso(a: LinhaDoAviso) {
  const pendencias: { campo: "dieta" | "acesso" | "email" | "telefone"; texto: string }[] = [];
  if (a.entrega_status !== "concluida" || !a.acessivel) {
    pendencias.push({ campo: "dieta", texto: "A dieta não está mais disponível ao paciente. Revise a publicação no Módulo de Nutrição." });
  }
  if (!a.auth_user_id || !a.email) {
    pendencias.push({ campo: "acesso", texto: "O paciente ainda não tem acesso ao aplicativo. Cadastre o acesso (e-mail e senha) no cadastro do paciente." });
  } else if (!emailValido(a.email)) {
    pendencias.push({ campo: "email", texto: "O e-mail de acesso do paciente é inválido. Corrija no cadastro do paciente." });
  }
  if (!normalizarTelefoneWhatsApp(a.telefone)) {
    pendencias.push({
      campo: "telefone",
      texto: a.telefone?.trim()
        ? "O telefone do paciente não é um número válido de WhatsApp (DDD e número). Corrija no cadastro do paciente."
        : "O paciente está sem telefone. Cadastre o telefone com DDD no cadastro do paciente.",
    });
  }
  return pendencias;
}

// Dados da janela de conferência. Nunca devolve hash nem senha.
export async function prepararAviso(id: string) {
  const a = await lerAviso(id);
  if (!a) return null;
  return {
    id: a.id,
    pacienteId: a.patient_id,
    estado: a.estado,
    entregaId: a.entrega_id,
    nome: a.nome,
    telefone: a.telefone,
    numero: normalizarTelefoneWhatsApp(a.telefone),
    email: a.email,
    dieta: { data: a.data_dieta, titulo: a.titulo, versao: a.versao },
    // Estado real do acesso: senha própria ou provisória.
    acesso: a.senha_provisoria ? ("provisoria" as const) : ("propria" as const),
    // "Esqueci minha senha" só funciona com o envio de e-mails configurado.
    recuperacaoDisponivel: emailConfigurado(),
    modelo: MODELO_DO_AVISO,
    pendencias: a.estado === "pendente" || a.estado === "aguardando_confirmacao" ? pendenciasDoAviso(a) : [],
  };
}

// Confere a senha provisória digitada pelo nutricionista contra o hash, sem
// gravar nem registrar o valor. Só enquanto o acesso ainda é provisório.
export async function conferirSenhaProvisoria(id: string, senha: string) {
  const a = await lerAviso(id);
  if (!a || !a.password_hash || !a.senha_provisoria) return false;
  if (!senha || senha.length > 200) return false;
  return bcrypt.compare(senha, a.password_hash);
}

export class AvisoRecusado extends Error {
  constructor(
    mensagem: string,
    readonly status: number,
    readonly motivo: string
  ) {
    super(mensagem);
  }
}

// Abrir o WhatsApp: só registra a tentativa ("aguardando confirmação").
export async function abrirAviso(id: string, usuarioId: string) {
  const cliente = await obterPool().connect();
  try {
    await cliente.query("begin");
    const a = await lerAviso(id, cliente, true);
    if (!a) throw new AvisoRecusado("Aviso não encontrado.", 404, "nao_encontrado");
    if (a.estado === "confirmado") throw new AvisoRecusado("Este aviso já foi confirmado.", 409, "confirmado");
    if (a.estado === "substituido") throw new AvisoRecusado("Há uma publicação mais nova para este paciente. Atualize a lista.", 409, "substituido");
    if (pendenciasDoAviso(a).length) throw new AvisoRecusado("Corrija as pendências do cadastro antes de avisar o paciente.", 409, "pendencias");
    await cliente.query(
      `update public.dieta_avisos_whatsapp
          set estado = 'aguardando_confirmacao', aberto_em = now(), aberto_por = $2, atualizado_em = now()
        where id = $1`,
      [id, usuarioId]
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

// "Ainda não enviei": volta a pendente (nada é concluído).
export async function adiarAviso(id: string) {
  const r = await obterPool().query(
    `update public.dieta_avisos_whatsapp set estado = 'pendente', atualizado_em = now()
      where id = $1 and estado = 'aguardando_confirmacao'
        and patient_id in (select id from public.patients where educador_dono_id is null)`,
    [id]
  );
  return (r.rowCount ?? 0) > 0;
}

// Confirmação do envio informado pelo nutricionista. Idempotente: a mesma
// confirmação repetida (duas abas, clique duplo) responde "já confirmado"
// sem gravar de novo. Confere a versão apresentada e se a dieta continua
// acessível ao paciente.
export async function confirmarAviso(id: string, entregaApresentada: string, usuarioId: string) {
  const cliente = await obterPool().connect();
  try {
    await cliente.query("begin");
    const a = await lerAviso(id, cliente, true);
    if (!a) throw new AvisoRecusado("Aviso não encontrado.", 404, "nao_encontrado");
    if (a.entrega_id !== entregaApresentada) {
      throw new AvisoRecusado("A dieta apresentada não corresponde a este aviso. Atualize a lista.", 409, "versao");
    }
    if (a.estado === "confirmado") {
      await cliente.query("rollback");
      return { repetido: true };
    }
    if (a.estado === "substituido") {
      throw new AvisoRecusado(
        "Existe uma nova versão da dieta publicada depois que o WhatsApp foi aberto. O aviso continua pendente para a nova versão.",
        409,
        "substituido"
      );
    }
    if (a.estado !== "aguardando_confirmacao") {
      throw new AvisoRecusado("Abra o WhatsApp e envie a mensagem antes de confirmar.", 409, "nao_aberto");
    }
    if (a.entrega_status !== "concluida" || !a.acessivel) {
      throw new AvisoRecusado("A dieta não está mais disponível ao paciente. Revise a publicação antes de concluir.", 409, "inacessivel");
    }
    await cliente.query(
      `update public.dieta_avisos_whatsapp
          set estado = 'confirmado', confirmado_em = now(), confirmado_por = $2, modelo_mensagem = $3, atualizado_em = now()
        where id = $1`,
      [id, usuarioId, MODELO_DO_AVISO]
    );
    await cliente.query("commit");
    return { repetido: false };
  } catch (erro) {
    await cliente.query("rollback").catch(() => undefined);
    throw erro;
  } finally {
    cliente.release();
  }
}
