import { obterPool } from "./banco";

const UUID_DO_AVISO = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Sino de avisos do profissional (histórico em notificacoes_profissionais).
// O estado de leitura é por conta, no servidor: vale em todos os aparelhos.
// Só abrir o conteúdo pelo aviso marca como lido (abrir o sino não marca).

export type Aviso = {
  id: string;
  tipo: string;
  titulo: string;
  corpo: string;
  quantidade: number;
  criada_em: string;
  lido_em: string | null;
};

// Quem consulta: o usuário e se é administrador (nutricionista). Educador
// físico só vê avisos de alunos com vínculo ativo com ele (SPEC 08/12/2026):
// vínculo encerrado tira o aviso da lista, do contador, da marcação e da
// abertura. Continuam visíveis o aviso sem aluno e o aviso de pedido de
// vínculo (resposta ao pedido, que trata de um aluno ainda sem vínculo).
export type Leitor = { usuarioId: string; admin: boolean };

function visivel(leitor: Leitor, alias = "n") {
  return leitor.admin
    ? "true"
    : `(${alias}.patient_id is null or ${alias}.tipo = 'vinculo' or exists (select 1 from public.treino_vinculos v
          where v.patient_id = ${alias}.patient_id and v.profissional_id = ${alias}.usuario_id and v.fim is null))`;
}

async function contarNaoLidos(leitor: Leitor) {
  const contagem = await obterPool().query<{ n: number }>(
    `select count(*)::int as n from public.notificacoes_profissionais n
      where n.usuario_id = $1 and n.lido_em is null and ${visivel(leitor)}`,
    [leitor.usuarioId]
  );
  return contagem.rows[0].n;
}

export async function avisosDoUsuario(leitor: Leitor, limite = 30) {
  const [lista, naoLidos] = await Promise.all([
    obterPool().query<Aviso>(
      `select n.id, n.tipo, n.titulo, n.corpo, n.quantidade, n.criada_em, n.lido_em
         from public.notificacoes_profissionais n
        where n.usuario_id = $1 and ${visivel(leitor)}
        order by n.criada_em desc
        limit $2`,
      [leitor.usuarioId, limite]
    ),
    contarNaoLidos(leitor),
  ]);
  return { avisos: lista.rows, naoLidos };
}

// Marca só este aviso como lido, se for do próprio usuário. Idempotente: o
// primeiro horário de leitura nunca muda. Não toca na pendência de origem,
// em outros avisos nem na fila de push. null: aviso inexistente, de outra
// conta ou de aluno sem vínculo (mesma resposta para todos os casos).
async function marcarLido(leitor: Leitor, id: string) {
  const r = await obterPool().query<{ id: string; lido_em: string; destino: string }>(
    `update public.notificacoes_profissionais n
        set lido_em = coalesce(n.lido_em, now())
      where n.id = $1 and n.usuario_id = $2 and ${visivel(leitor)}
      returning n.id, n.lido_em, n.destino`,
    [id, leitor.usuarioId]
  );
  return r.rows[0] ?? null;
}

// "Abrir": marca o aviso como lido e devolve o destino.
export async function abrirAviso(leitor: Leitor, id: string) {
  const destino = (await marcarLido(leitor, id))?.destino;
  // Só caminhos internos.
  return destino && destino.startsWith("/") && !destino.startsWith("//") ? destino : null;
}

// "Marcar como visto" no sino (SPEC 24/11/2026): mesma leitura do "Abrir",
// sem consultar nem abrir o destino. Devolve o estado confirmado do aviso e
// a contagem atual de não lidos da conta inteira.
export async function marcarAvisoComoVisto(leitor: Leitor, id: string) {
  if (!UUID_DO_AVISO.test(id)) return null;
  const aviso = await marcarLido(leitor, id);
  if (!aviso) return null;
  return { aviso: { id: aviso.id, lido_em: aviso.lido_em }, naoLidos: await contarNaoLidos(leitor) };
}

// Nome curto do aparelho a partir do navegador, para a lista em Configurações.
export function descricaoDoAparelho(agente: string | null) {
  const a = agente ?? "";
  const navegador = /Edg\//.test(a) ? "Edge" : /OPR\//.test(a) ? "Opera" : /Firefox\//.test(a) ? "Firefox" : /Chrome\//.test(a) ? "Chrome" : /Safari\//.test(a) ? "Safari" : "Navegador";
  const sistema = /Android/.test(a) ? "Android" : /iPhone|iPad/.test(a) ? "iPhone/iPad" : /Windows/.test(a) ? "Windows" : /Mac OS X/.test(a) ? "Mac" : /Linux/.test(a) ? "Linux" : "";
  return sistema ? `${navegador} no ${sistema}` : navegador;
}
