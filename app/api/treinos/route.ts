import fs from "node:fs/promises";
import { after, NextResponse } from "next/server";
import { BUCKETS, resolverCaminho, tipoDoArquivo } from "@/lib/servidor/arquivos";
import { obterPool } from "@/lib/servidor/banco";
import { origemPermitida, recusar } from "@/lib/servidor/http";
import { obterContexto } from "@/lib/servidor/sessao";
import { LEITURA_INTERROMPIDA_MINUTOS, analisarTreino } from "@/lib/servidor/treinos";

export const runtime = "nodejs";

// Treinos enviados pelo próprio aluno/paciente (identidade só pela sessão),
// do mais recente para o mais antigo, com a análise de cada envio. O mesmo
// cadastro vê os mesmos envios na Nutrição e no Treino.
export async function GET(request: Request) {
  if (!origemPermitida(request)) return recusar("Origem não permitida.", 403);
  const contexto = await obterContexto();
  if (!contexto) return recusar("Usuário não autenticado.", 401);
  if (!contexto.pacienteId) return recusar("Somente pacientes enviam treinos.", 403);

  const resultado = await obterPool().query(
    `select id, status, file_name, storage_path, texto_enviado, contexto_envio, created_at, analisado_em,
            plano, comentario_ia, lacunas, dias_estimados, peso_usado::float as peso_usado, peso_origem,
            to_char(peso_data, 'YYYY-MM-DD') as peso_data,
            case when status = 'falhou' then erro end as erro,
            (status = 'processando' and (processando_desde is null or processando_desde < now() - make_interval(mins => $2))) as interrompida
       from public.treinos where patient_id = $1
      order by created_at desc limit 50`,
    [contexto.pacienteId, LEITURA_INTERROMPIDA_MINUTOS]
  );
  return NextResponse.json({ envios: resultado.rows });
}

// Registra o treino enviado pelo paciente (arquivo já gravado na pasta dele,
// ou texto colado) e dispara a leitura pela IA depois da resposta. Cada envio
// é um registro novo: os anteriores e as análises deles ficam.
export async function POST(request: Request) {
  if (!origemPermitida(request)) {
    return recusar("Origem não permitida.", 403);
  }

  const contexto = await obterContexto();

  if (!contexto) {
    return recusar("Usuário não autenticado.", 401);
  }

  const pacienteId = contexto.pacienteId;

  if (!pacienteId) {
    return recusar("Somente pacientes enviam treinos.", 403);
  }

  const dados = await request.json().catch(() => null);
  const texto = typeof dados?.texto === "string" ? dados.texto.trim() : "";
  const caminho = typeof dados?.caminho === "string" ? dados.caminho : "";
  const nome = typeof dados?.nome === "string" ? dados.nome.trim().slice(0, 200) : "";
  // Área de onde veio o envio. Aluno só do Treino: sempre "treino".
  const contextoEnvio = contexto.somenteTreino ? "treino" : dados?.contexto === "treino" ? "treino" : "nutricao";

  if (texto) {
    if (texto.length > 30_000) {
      return recusar("O texto do treino é muito longo.", 413);
    }
  } else {
    const destino = resolverCaminho("treinos", caminho);

    // Propriedade, formato e tamanho conferidos aqui, além da tela.
    if (!destino || !caminho.startsWith(`${pacienteId}/`) || !nome || !tipoDoArquivo("treinos", caminho)) {
      return recusar("Treino inválido. Envie PDF, Word, Excel, imagem (JPG ou PNG) ou texto.", 400);
    }

    try {
      const info = await fs.stat(destino);
      if (info.size > BUCKETS.treinos.tamanhoMaximo) return recusar("O arquivo deve ter no máximo 20 MB.", 413);
    } catch {
      return recusar("O arquivo do treino não foi encontrado.", 400);
    }

    // O mesmo arquivo não vira dois envios (reenvio da mesma requisição).
    const repetido = await obterPool().query<{ id: string }>(
      "select id from public.treinos where patient_id = $1 and storage_path = $2",
      [pacienteId, caminho]
    );
    if (repetido.rows[0]) return NextResponse.json({ sucesso: true, id: repetido.rows[0].id, repetido: true });
  }

  const resultado = await obterPool().query<{ id: string }>(
    `insert into public.treinos (patient_id, file_name, storage_path, texto_enviado, contexto_envio)
     values ($1, $2, $3, $4, $5)
     returning id`,
    [pacienteId, texto ? null : nome, texto ? null : caminho, texto || null, contextoEnvio]
  );

  const id = resultado.rows[0].id;

  // A leitura leva alguns segundos e continua depois da resposta; a tela
  // acompanha o andamento.
  after(() => analisarTreino(id));

  return NextResponse.json({ sucesso: true, id }, { status: 201 });
}
