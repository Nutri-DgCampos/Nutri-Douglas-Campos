import { NextResponse } from "next/server";
import { UUID } from "@/lib/servidor/dietas";
import { obterPool } from "@/lib/servidor/banco";
import {
  aprender,
  definirPadrao,
  desfazerAprendizado,
  estadoDoEvento,
  excluirRegra,
  limparPerfil,
  meuEstilo,
  origemDoRascunho,
  personalidadePadrao,
} from "@/lib/servidor/estiloDevolutiva";
import { exigirNutricionista, recusar } from "@/lib/servidor/http";
import { exigirProfissionalDeTreino } from "@/lib/servidor/treinoAcesso";
import { lerRelatorio } from "@/lib/servidor/treinoRelatorios";
import { ehModulo, ehPersonalidade, type Modulo } from "@/lib/personalidades";

export const runtime = "nodejs";
export const maxDuration = 120;

// Personalidades e aprendizado de escrita das devolutivas (SPEC 28/11/2026).
// Operações próprias, separadas de gerar, gravar e enviar: nenhuma delas
// chama o aprendizado. O profissional vem sempre da sessão; tudo (padrão,
// memória, histórico, excluir, desfazer, limpar) é só dele.

type Acesso = { usuarioId: string; podeResponder: (relatorioId: string) => Promise<boolean> };

async function exigirModulo(request: Request, modulo: Modulo): Promise<Acesso | NextResponse> {
  if (modulo === "nutricao") {
    const contexto = await exigirNutricionista(request);
    if (contexto instanceof NextResponse) return contexto;
    return {
      usuarioId: contexto.usuarioId,
      podeResponder: async (id) => ((await obterPool().query("select 1 from public.patient_reports where id = $1", [id])).rowCount ?? 0) > 0,
    };
  }
  const profissional = await exigirProfissionalDeTreino(request);
  if (profissional instanceof NextResponse) return profissional;
  // Treino: ver um relatório não basta; só quem responde (autoria) ensina.
  return { usuarioId: profissional.usuarioId, podeResponder: async (id) => Boolean((await lerRelatorio(profissional, id))?.pode_responder) };
}

const SEM_CACHE = { headers: { "Cache-Control": "private, no-store" } };

export async function GET(request: Request) {
  const url = new URL(request.url);
  const modulo = url.searchParams.get("modulo");
  if (!ehModulo(modulo)) return recusar("Módulo inválido.", 400);
  const acesso = await exigirModulo(request, modulo);
  if (acesso instanceof NextResponse) return acesso;

  const evento = url.searchParams.get("evento");
  if (evento) {
    if (!UUID.test(evento)) return recusar("Evento inválido.", 400);
    const estado = await estadoDoEvento(acesso.usuarioId, evento);
    return estado ? NextResponse.json(estado, SEM_CACHE) : recusar("Evento não encontrado.", 404);
  }

  const personalidade = url.searchParams.get("personalidade");
  if (personalidade !== null) {
    if (!ehPersonalidade(personalidade)) return recusar("Personalidade inválida.", 400);
    return NextResponse.json(await meuEstilo(acesso.usuarioId, modulo, personalidade), SEM_CACHE);
  }

  const relatorio = url.searchParams.get("relatorio");
  const padrao = await personalidadePadrao(acesso.usuarioId, modulo);
  if (!relatorio) return NextResponse.json({ padrao }, SEM_CACHE);
  if (!UUID.test(relatorio) || !(await acesso.podeResponder(relatorio))) return recusar("Relatório não encontrado.", 404);
  return NextResponse.json({ padrao, ...(await origemDoRascunho(acesso.usuarioId, modulo, relatorio)) }, SEM_CACHE);
}

const MENSAGENS: Record<string, string> = {
  aplicado: "Preferências de escrita atualizadas",
  sem_preferencias: "Não identifiquei novas preferências de escrita nesta alteração",
  falha: "Não foi possível analisar suas alterações. Seu texto foi preservado. Tente novamente",
  sem_alteracoes: "Não há alterações para analisar",
  analisando: "Analisando suas alterações...",
  sem_origem: "Este texto não tem uma geração da IA de origem conhecida. Gere um novo rascunho para ensinar.",
  revisao_mudou: "O texto mudou enquanto o pedido era preparado. Tente de novo.",
};

export async function POST(request: Request) {
  const dados = (await request.json().catch(() => null)) ?? {};
  if (!ehModulo(dados.modulo)) return recusar("Módulo inválido.", 400);
  const modulo: Modulo = dados.modulo;
  const acesso = await exigirModulo(request, modulo);
  if (acesso instanceof NextResponse) return acesso;

  switch (dados.acao) {
    case "padrao": {
      if (!ehPersonalidade(dados.personalidade)) return recusar("Personalidade inválida.", 400);
      await definirPadrao(acesso.usuarioId, modulo, dados.personalidade);
      return NextResponse.json({ padrao: dados.personalidade });
    }
    case "aprender": {
      if (!UUID.test(String(dados.relatorio)) || !Number.isInteger(dados.revisao)) return recusar("Dados inválidos.", 400);
      if (!(await acesso.podeResponder(dados.relatorio))) return recusar("Relatório não encontrado.", 404);
      const resultado = await aprender(acesso.usuarioId, modulo, dados.relatorio, dados.revisao);
      if (resultado.estado === "nao_encontrado") return recusar("Relatório não encontrado.", 404);
      const status = resultado.estado === "falha" ? 502 : resultado.estado === "revisao_mudou" || resultado.estado === "sem_origem" ? 409 : 200;
      return NextResponse.json({ ...resultado, mensagem: MENSAGENS[resultado.estado] }, { status });
    }
    case "excluir_regra": {
      if (!ehPersonalidade(dados.personalidade) || typeof dados.regra !== "string") return recusar("Dados inválidos.", 400);
      if (!(await excluirRegra(acesso.usuarioId, modulo, dados.personalidade, dados.regra))) return recusar("Preferência não encontrada.", 404);
      return NextResponse.json(await meuEstilo(acesso.usuarioId, modulo, dados.personalidade));
    }
    case "limpar": {
      if (!ehPersonalidade(dados.personalidade)) return recusar("Personalidade inválida.", 400);
      await limparPerfil(acesso.usuarioId, modulo, dados.personalidade);
      return NextResponse.json(await meuEstilo(acesso.usuarioId, modulo, dados.personalidade));
    }
    case "desfazer": {
      if (!UUID.test(String(dados.evento))) return recusar("Evento inválido.", 400);
      const feito = await desfazerAprendizado(acesso.usuarioId, dados.evento);
      if (!feito || feito.modulo !== modulo) return recusar("Aprendizado não encontrado ou já desfeito.", 404);
      return NextResponse.json({ ...feito, ...(await meuEstilo(acesso.usuarioId, modulo, feito.personalidade)) });
    }
  }
  return recusar("Ação inválida.", 400);
}
