import { NextResponse } from "next/server";
import type { PlanoEndurance } from "@/lib/treinoEndurance";
import { LIMITE_DO_CONTEXTO, anamneseDoTreino, detalhesDoPedido, validarAnamneseDoPedido, type FonteDaAnamnese } from "@/lib/servidor/anamneseDoTreino";
import { idadeEmAnos, sugerirEndurance } from "@/lib/servidor/assistenteEndurance";
import { sugerirTreino } from "@/lib/servidor/assistenteTreino";
import { obterPool } from "@/lib/servidor/banco";
import { iaDisponivel, situacaoDoLimite } from "@/lib/servidor/ia";
import { academiaDoAluno } from "@/lib/servidor/treinoBiblioteca";
import { lerPrograma } from "@/lib/servidor/treinoPrescricoes";
import { UUID } from "@/lib/servidor/dietas";
import { recusar } from "@/lib/servidor/http";
import { exigirProfissionalDeTreino } from "@/lib/servidor/treinoAcesso";

export const runtime = "nodejs";
export const maxDuration = 120;

type Parametros = { params: Promise<{ id: string }> };

// Auxílio da IA no editor (musculação, corrida e ciclismo). O aluno vem
// sempre do programa autorizado, nunca do navegador.
//
// GET: o que vai para a IA (dados básicos e a anamnese do Treino elegível,
// para o profissional revisar) e o limite do dia. Não chama a IA nem gasta
// pedido.
// POST: devolve uma sugestão para revisar. Nada é gravado nem enviado ao
// aluno aqui. A anamnese só vai quando a tela manda { incluir: true } com a
// mesma ficha e as mesmas respostas da prévia (SPEC 24/11/2026).
export async function GET(request: Request, { params }: Parametros) {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const { id } = await params;
  const programa = UUID.test(id) ? await lerPrograma(profissional, id) : null;
  if (!programa) return recusar("Treino não encontrado.", 404);

  const [aluno, academia, limite] = await Promise.all([
    obterPool().query<{ birth_date: string | null; sex: string | null }>("select birth_date::text, sex from public.patients where id = $1", [programa.patient_id]),
    programa.modalidade === "musculacao" ? academiaDoAluno(programa.patient_id) : Promise.resolve(null),
    situacaoDoLimite(),
  ]);
  const idade = idadeEmAnos(aluno.rows[0]?.birth_date ?? null);
  const basico = [
    `Título e objetivo do treino: ${programa.titulo || "(sem título)"}; ${programa.objetivo || "objetivo não informado"}`,
    `Aluno: ${idade !== null ? `${idade} anos` : "idade não informada"}; sexo ${aluno.rows[0]?.sex ?? "não informado"}`,
    programa.modalidade === "musculacao"
      ? `Academia: ${academia ? `${academia.nome}${academia.domestica ? " (em casa)" : ""}` : "não informada"}; biblioteca de exercícios`
      : "Zonas cadastradas do aluno",
    programa.modalidade === "musculacao" ? "Rascunho atual do treino" : "Planilha atual",
  ];

  // Falha de consulta não é "sem anamnese": a tela oferece nova tentativa.
  let anamnese: FonteDaAnamnese | null = null;
  let falhaNaAnamnese = false;
  try {
    anamnese = await anamneseDoTreino(profissional, programa.patient_id);
  } catch (erro) {
    console.error("Erro ao consultar a anamnese do treino:", erro instanceof Error ? erro.message : "erro desconhecido");
    falhaNaAnamnese = true;
  }

  return NextResponse.json(
    { disponivel: iaDisponivel(), limite, limiteDoContexto: LIMITE_DO_CONTEXTO, revisao: programa.revisao, basico, anamnese, falhaNaAnamnese },
    { headers: { "Cache-Control": "private, no-store" } }
  );
}

export async function POST(request: Request, { params }: Parametros) {
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  const { id } = await params;
  if (!UUID.test(id)) return recusar("Treino não encontrado.", 404);
  const dados = (await request.json().catch(() => null)) ?? {};
  const pedido = typeof dados.pedido === "string" ? dados.pedido.trim() : "";
  if (pedido.length < 3) return recusar("Escreva o que a IA deve fazer.", 400);
  if (pedido.length > 2000) return recusar("Pedido com mais de 2000 caracteres.", 400);
  const programa = await lerPrograma(profissional, id);
  if (!programa) return recusar("Treino não encontrado.", 404);

  // A tela grava antes de pedir: a IA lê a mesma versão do rascunho. Cliente
  // antigo (sem revisão e sem anamnese) segue o contrato anterior.
  const novoCliente = dados.anamnese !== undefined;
  if ((novoCliente || dados.revisao !== undefined) && dados.revisao !== programa.revisao) {
    return NextResponse.json(
      { erro: "O treino mudou desde a última gravação. Tente de novo.", error: "O treino mudou desde a última gravação.", codigo: "programa_mudou" },
      { status: 409 }
    );
  }

  let anamnese;
  try {
    anamnese = await validarAnamneseDoPedido(profissional, programa.patient_id, dados.anamnese);
  } catch (erro) {
    console.error("Erro ao conferir a anamnese do treino:", erro instanceof Error ? erro.message : "erro desconhecido");
    return recusar("Não foi possível conferir a anamnese agora. Nada foi enviado à IA; tente de novo.", 500);
  }
  if ("status" in anamnese) {
    return NextResponse.json({ erro: anamnese.erro, error: anamnese.erro, codigo: anamnese.codigo, anamnese: anamnese.anamnese ?? null }, { status: anamnese.status });
  }

  const pedidoId = globalThis.crypto.randomUUID();
  const detalhes = detalhesDoPedido(pedidoId, programa.modalidade, id, anamnese);
  const resultado =
    programa.modalidade === "musculacao"
      ? await sugerirTreino(profissional, id, pedido, anamnese, detalhes)
      : await sugerirEndurance(profissional, { ...programa, plano: programa.plano as PlanoEndurance }, programa.modalidade, pedido, anamnese, detalhes);
  if (!resultado.ok) return recusar(resultado.erro, resultado.status);

  // Qual contexto foi usado neste resultado (vale mesmo se a ficha mudar depois).
  return NextResponse.json({
    sugestao: resultado.sugestao,
    contexto: {
      pedido: pedidoId,
      anamnese: anamnese.incluida
        ? {
            incluida: true,
            id: anamnese.fonte.id,
            titulo: anamnese.fonte.titulo,
            data: anamnese.fonte.data,
            situacao: anamnese.fonte.situacao,
            textoEnviado: anamnese.ajustado ? anamnese.texto : null,
          }
        : { incluida: false },
    },
  });
}
