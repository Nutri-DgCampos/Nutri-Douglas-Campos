import ExcelJS from "exceljs";
import mammoth from "mammoth";
import { DIAS, GRUPOS, OUTROS_GRUPOS, planoValido } from "@/lib/treino";
import { lerArquivo, resolverCaminho, tipoDoArquivo } from "./arquivos";
import { obterPool } from "./banco";
import { publicarPrescricaoExterna } from "./treinoRegistros";
import { clienteDaIa, iaSimulada, registrarEntradaSimulada, registrarUsoDaIa } from "./ia";

// Leitura do treino enviado pelo paciente: a IA lê o arquivo (inclusive foto
// ou PDF escaneado), organiza por dia da semana e estima o gasto calórico.

const MODELO_DO_TREINO = "gpt-5.4-mini";

const INSTRUCOES = `
Você organiza o treino de musculação que um paciente de nutrição recebeu do educador físico.

Leia o treino anexado (pode ser foto, PDF escaneado, planilha ou texto) e devolva os dados estruturados.

Dias da semana:
- Se o treino indica os dias (segunda, terça...), use esses dias.
- Se usa "Treino A/B/C", "1º dia, 2º dia" ou similar, distribua na semana:
  2 treinos: seg, qui · 3: seg, qua, sex · 4: seg, ter, qui, sex · 5: seg a sex · 6: seg a sab · 7: seg a dom.
- titulo: nome curto do treino do dia (ex.: "Treino A - Peito e tríceps").

Exercícios (na ordem em que aparecem):
- nome: nome do exercício, com a primeira letra maiúscula (não tudo em maiúsculas).
- grupo: o grupo muscular principal trabalhado. Use "Cardio" para esteira, bicicleta, escada,
  corrida e aquecimentos aeróbicos, e "Outro" para alongamento, mobilidade e o que não for musculação.
- series e repeticoes: números inteiros. Faixa ("8 a 12") vira a média arredondada (10).
  Sem informação, use null.
- descanso_segundos: em segundos ("1 min" = 60). Sem informação, null.
- carga_kg: só se o treino informar a carga; senão null.
- observacao: instruções do treino para aquele exercício (ajuste de banco, cadência, tempo de esteira),
  em letras normais, ou null.

Gasto calórico:
- kcal_estimadas: estimativa do gasto de cada sessão completa (incluindo o cardio do dia),
  considerando o volume, os intervalos e o peso do paciente quando informado. Número inteiro.

comentario: duas ou três frases simples sobre o treino (divisão, frequência e intensidade), sem Markdown.

Regras: não invente exercícios; se algo estiver ilegível, ignore e mencione no comentario.
Escreva em português do Brasil.
`.trim();

const ESQUEMA = {
  type: "object",
  additionalProperties: false,
  required: ["dias", "comentario"],
  properties: {
    comentario: { type: "string" },
    dias: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["dia", "titulo", "kcal_estimadas", "exercicios"],
        properties: {
          dia: { type: "string", enum: DIAS.map((dia) => dia.chave) },
          titulo: { type: "string" },
          kcal_estimadas: { type: ["integer", "null"] },
          exercicios: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["nome", "grupo", "series", "repeticoes", "descanso_segundos", "carga_kg", "observacao"],
              properties: {
                nome: { type: "string" },
                grupo: { type: "string", enum: [...GRUPOS, ...OUTROS_GRUPOS] },
                series: { type: ["integer", "null"] },
                repeticoes: { type: ["integer", "null"] },
                descanso_segundos: { type: ["integer", "null"] },
                carga_kg: { type: ["number", "null"] },
                observacao: { type: ["string", "null"] },
              },
            },
          },
        },
      },
    },
  },
} as const;

// Leitura do treino enviado pelo aluno (SPEC 04/12/2026): os mesmos dados e
// regras de cálculo, mais a faixa original das repetições, as lacunas e se
// os dias foram distribuídos por convenção. O editor do profissional
// continua com INSTRUCOES/ESQUEMA_DO_EDITOR, sem estes campos.
const ESQUEMA_DO_ALUNO = (() => {
  const esquema = structuredClone(ESQUEMA) as unknown as {
    required: string[];
    properties: Record<string, unknown> & {
      dias: { items: { properties: { exercicios: { items: { required: string[]; properties: Record<string, unknown> } } } } };
    };
  };
  const item = esquema.properties.dias.items.properties.exercicios.items;
  item.properties.repeticoes_faixa = { type: ["string", "null"] };
  item.required = [...item.required, "repeticoes_faixa"];
  esquema.properties.lacunas = { type: "array", items: { type: "string" } };
  esquema.properties.dias_estimados = { type: "boolean" };
  esquema.required = [...esquema.required, "lacunas", "dias_estimados"];
  return esquema;
})();

const COMPLEMENTO_DO_ALUNO = `
Campos adicionais:
- repeticoes_faixa: quando o treino informa uma faixa de repetições ("8 a 12"), copie a faixa como está escrita; senão null.
- dias_estimados: true se o treino não indicava os dias da semana e você os distribuiu pela convenção acima; senão false.
- lacunas: frases curtas sobre o que não foi possível ler ou não estava informado (ex.: "Cargas não informadas no treino B"). Lista vazia se não houver.`;

// O contexto só muda quem enviou; as regras de leitura e de estimativa são
// as mesmas nos dois módulos.
function instrucoesDoAluno(contexto: string | null) {
  const base =
    contexto === "treino"
      ? INSTRUCOES.replace(
          "Você organiza o treino de musculação que um paciente de nutrição recebeu do educador físico.",
          "Você organiza o treino de musculação que um aluno do acompanhamento de treino enviou (recebido de um educador físico ou de outra fonte)."
        )
      : INSTRUCOES;
  return `${base}\n${COMPLEMENTO_DO_ALUNO}`;
}

// Grava o resultado só se esta ainda for a última tentativa de leitura: a
// resposta atrasada de uma tentativa antiga não sobrescreve a nova.
async function atualizar(id: string, tentativa: number, campos: Record<string, unknown>) {
  const nomes = Object.keys(campos);

  const resultado = await obterPool().query(
    `update public.treinos
        set ${nomes.map((nome, indice) => `${nome} = $${indice + 3}`).join(", ")}
      where id = $1 and tentativa = $2`,
    [id, tentativa, ...nomes.map((nome) => campos[nome])]
  );
  return (resultado.rowCount ?? 0) > 0;
}

// Leitura em andamento há mais que isso é considerada interrompida (servidor
// reiniciado no meio): pode ser refeita.
export const LEITURA_INTERROMPIDA_MINUTOS = 10;

async function textoDaPlanilha(conteudo: Buffer) {
  const planilha = new ExcelJS.Workbook();
  await planilha.xlsx.load(conteudo as unknown as ArrayBuffer);

  const linhas: string[] = [];

  planilha.eachSheet((aba) => {
    linhas.push(`# ${aba.name}`);

    aba.eachRow((linha) => {
      const celulas = (linha.values as unknown[])
        .slice(1)
        .map((valor) => {
          if (valor === null || valor === undefined) return "";
          if (typeof valor === "object" && "text" in valor) return String(valor.text);
          if (typeof valor === "object" && "result" in valor) return String(valor.result);
          if (typeof valor === "object" && "richText" in valor) {
            return (valor.richText as { text: string }[]).map((parte) => parte.text).join("");
          }
          return String(valor);
        });

      if (celulas.some((celula) => celula.trim() !== "")) {
        linhas.push(celulas.join(" | "));
      }
    });
  });

  return linhas.join("\n");
}

// Converte o envio em conteúdo para a IA: arquivo (PDF ou imagem) ou texto.
async function conteudoDoTreino(treino: {
  file_name: string | null;
  storage_path: string | null;
  texto_enviado: string | null;
}) {
  if (!treino.storage_path) {
    return { type: "input_text", text: `Treino:\n${treino.texto_enviado ?? ""}` } as const;
  }

  const destino = resolverCaminho("treinos", treino.storage_path);
  const tipo = tipoDoArquivo("treinos", treino.storage_path);

  if (!destino || !tipo) {
    throw new Error("Arquivo do treino inválido.");
  }

  return conteudoDoArquivo(await lerArquivo(destino), tipo, treino.file_name ?? "treino.pdf");
}

// Arquivo (PDF, imagem, Word, planilha ou texto) em conteúdo para a IA.
export async function conteudoDoArquivo(conteudo: Buffer, tipo: string, nome: string) {
  if (tipo === "application/pdf") {
    return {
      type: "input_file",
      filename: nome,
      file_data: `data:application/pdf;base64,${conteudo.toString("base64")}`,
    } as const;
  }

  if (tipo.startsWith("image/")) {
    return {
      type: "input_image",
      detail: "high",
      image_url: `data:${tipo};base64,${conteudo.toString("base64")}`,
    } as const;
  }

  let texto: string;

  if (tipo === "text/plain") {
    texto = conteudo.toString("utf8");
  } else if (tipo.includes("wordprocessingml")) {
    texto = (await mammoth.extractRawText({ buffer: conteudo })).value;
  } else {
    texto = await textoDaPlanilha(conteudo);
  }

  if (!texto.trim()) {
    throw new Error("Não foi encontrado texto no arquivo enviado.");
  }

  return { type: "input_text", text: `Treino:\n${texto.slice(0, 60_000)}` } as const;
}

export type PesoUsado = { valor: number; origem: string; data: string | null };

// Peso registrado do aluno para a estimativa de kcal (nunca inferido de
// fotos). Paciente da Nutrição: a regra de antes (último relatório semanal,
// depois o peso inicial do cadastro); só na falta dos dois, a avaliação
// física. Aluno próprio de educador (só Treino): a avaliação física
// finalizada mais recente, depois o peso do cadastro.
export async function pesoDoAluno(pacienteId: string): Promise<PesoUsado | null> {
  const resultado = await obterPool().query<{
    so_treino: boolean;
    relatorio: string | null;
    relatorio_data: string | null;
    avaliacao: string | null;
    avaliacao_data: string | null;
    cadastro: string | null;
  }>(
    `select p.educador_dono_id is not null as so_treino,
            r.weight::text as relatorio, to_char(r.criado, 'YYYY-MM-DD') as relatorio_data,
            a.peso as avaliacao, to_char(a.data, 'YYYY-MM-DD') as avaliacao_data,
            p.initial_weight::text as cadastro
       from public.patients p
       left join lateral (
         select weight, (created_at at time zone 'America/Sao_Paulo')::date as criado from public.patient_reports
          where patient_id = p.id and weight is not null order by created_at desc limit 1
       ) r on true
       left join lateral (
         select documento->>'peso' as peso, data from public.avaliacoes_fisicas
          where patient_id = p.id and status = 'finalizada' and nullif(documento->>'peso', '') is not null
          order by data desc, finalizada_em desc limit 1
       ) a on true
      where p.id = $1`,
    [pacienteId]
  );
  const linha = resultado.rows[0];
  if (!linha) return null;

  const valido = (v: string | null) => {
    const n = Number(v);
    return v !== null && Number.isFinite(n) && n > 0 && n < 500 ? n : null;
  };
  const candidatos: (PesoUsado | null)[] = [];
  const relatorio = valido(linha.relatorio);
  const avaliacao = valido(linha.avaliacao);
  const cadastro = valido(linha.cadastro);
  const doRelatorio = relatorio ? { valor: relatorio, origem: "Relatório semanal", data: linha.relatorio_data } : null;
  const daAvaliacao = avaliacao ? { valor: avaliacao, origem: "Avaliação física", data: linha.avaliacao_data } : null;
  const doCadastro = cadastro ? { valor: cadastro, origem: "Cadastro", data: null } : null;
  if (linha.so_treino) candidatos.push(daAvaliacao, doCadastro);
  else candidatos.push(doRelatorio, doCadastro, daAvaliacao);
  return candidatos.find(Boolean) ?? null;
}

// Leitura simulada (IA_SIMULADA=1, fora de produção): resultado fixo para os
// testes. "FALHAR-IA" no texto simula falha; "DEMORAR-IA" segura 3 s.
async function leituraSimulada(treino: { texto_enviado: string | null }) {
  const texto = treino.texto_enviado ?? "";
  if (texto.includes("DEMORAR-IA")) await new Promise((r) => setTimeout(r, 3000));
  if (texto.includes("FALHAR-IA")) throw new Error("Leitura simulada com falha.");
  return {
    comentario: "Leitura simulada (testes): treino dividido em A e B.",
    dias_estimados: true,
    lacunas: ["Carga não informada na remada baixa."],
    dias: [
      {
        dia: "seg",
        titulo: "Treino A - Peito",
        kcal_estimadas: 320,
        exercicios: [
          { nome: "Supino reto", grupo: "Peito", series: 3, repeticoes: 10, repeticoes_faixa: null, descanso_segundos: 60, carga_kg: 20, observacao: null },
          { nome: "Crucifixo", grupo: "Peito", series: 3, repeticoes: 10, repeticoes_faixa: "8 a 12", descanso_segundos: 60, carga_kg: 10, observacao: null },
        ],
      },
      {
        dia: "qui",
        titulo: "Treino B - Costas",
        kcal_estimadas: null,
        exercicios: [
          { nome: "Remada baixa", grupo: "Costas", series: 4, repeticoes: 12, repeticoes_faixa: null, descanso_segundos: 90, carga_kg: null, observacao: null },
        ],
      },
    ],
  };
}

export async function analisarTreino(id: string) {
  // Reserva a leitura: uma por vez por envio (clique duplo ou nova tentativa
  // concorrente não duplicam). Leitura interrompida há mais de 10 minutos
  // pode ser refeita.
  const reserva = await obterPool().query<{
    tentativa: number;
    patient_id: string;
    file_name: string | null;
    storage_path: string | null;
    texto_enviado: string | null;
    contexto_envio: string | null;
  }>(
    `update public.treinos
        set status = 'processando', erro = null, tentativa = tentativa + 1, processando_desde = now()
      where id = $1
        and (status <> 'processando' or processando_desde is null
             or processando_desde < now() - make_interval(mins => $2))
      returning tentativa, patient_id, file_name, storage_path, texto_enviado, contexto_envio`,
    [id, LEITURA_INTERROMPIDA_MINUTOS]
  );

  const treino = reserva.rows[0];

  if (!treino) {
    return;
  }

  const { tentativa } = treino;

  try {
    const peso = await pesoDoAluno(treino.patient_id);
    const quem = treino.contexto_envio === "treino" ? "aluno" : "paciente";
    const pedido = `${instrucoesDoAluno(treino.contexto_envio)}\n\nPeso do ${quem}: ${peso ? `${peso.valor} kg` : "não informado"}.`;

    let dados: Record<string, unknown>;
    if (iaSimulada()) {
      await registrarEntradaSimulada("treino", pedido);
      dados = await leituraSimulada(treino);
      await registrarUsoDaIa({ recurso: "treino", modelo: "simulada", pacienteId: treino.patient_id });
    } else {
      const conteudo = await conteudoDoTreino(treino);
      try {
        const resposta = await clienteDaIa().responses.create({
          model: MODELO_DO_TREINO,
          input: [{ role: "user", content: [{ type: "input_text", text: pedido }, conteudo] }],
          text: {
            format: { type: "json_schema", name: "treino", strict: true, schema: ESQUEMA_DO_ALUNO as unknown as Record<string, unknown> },
          },
        });
        void registrarUsoDaIa({ recurso: "treino", modelo: MODELO_DO_TREINO, uso: resposta.usage, pacienteId: treino.patient_id });
        dados = JSON.parse(resposta.output_text);
      } catch (erro) {
        void registrarUsoDaIa({ recurso: "treino", modelo: MODELO_DO_TREINO, sucesso: false, pacienteId: treino.patient_id });
        throw erro;
      }
    }

    const plano = { dias: dados.dias };

    if (!planoValido(plano) || plano.dias.length === 0) {
      throw new Error("Não foi possível identificar os exercícios do treino.");
    }

    // Um dia por chave, na ordem da semana.
    const ordem = DIAS.map((dia) => dia.chave as string);
    const dias = plano.dias
      .filter((dia, indice) => plano.dias.findIndex((outro) => outro.dia === dia.dia) === indice)
      .sort((a, b) => ordem.indexOf(a.dia) - ordem.indexOf(b.dia));

    const lacunas = Array.isArray(dados.lacunas)
      ? (dados.lacunas as unknown[]).filter((l): l is string => typeof l === "string" && l.trim() !== "").map((l) => l.trim().slice(0, 300)).slice(0, 20)
      : [];

    const gravado = await atualizar(id, tentativa, {
      status: "concluido",
      plano: JSON.stringify({ dias }),
      comentario_ia: typeof dados.comentario === "string" ? dados.comentario.trim() : null,
      analisado_em: new Date().toISOString(),
      dias_estimados: dados.dias_estimados === true,
      lacunas,
      peso_usado: peso?.valor ?? null,
      peso_origem: peso?.origem ?? null,
      peso_data: peso?.data ?? null,
      processando_desde: null,
    });
    // Treino lido vira prescrição externa só quando não há prescrição do
    // profissional (regra em publicarPrescricaoExterna).
    if (gravado) await publicarPrescricaoExterna(id);
  } catch (erro) {
    // Só o identificador e a mensagem: nunca o documento.
    console.error("Erro ao analisar treino:", id, erro instanceof Error ? erro.message : String(erro));

    await atualizar(id, tentativa, {
      status: "falhou",
      erro: (erro instanceof Error ? erro.message : String(erro)).slice(0, 500),
      processando_desde: null,
    });
  }
}

// ---------------------------------------------------------------------------
// Importação no editor do profissional (T4a). Só organiza o texto ou o
// arquivo em sessões para revisão: não publica, não estima calorias e guarda
// a faixa de repetições (Q7).

const INSTRUCOES_DO_EDITOR = `${INSTRUCOES}

Ajustes deste pedido (importação pelo profissional de educação física):
- Faixa de repetições ("8 a 12", "8-12"): repeticoes = menor valor e repeticoes_max = maior valor. Número único: repeticoes = o número e repeticoes_max = null.
- kcal_estimadas: sempre null (o sistema não estima calorias).`;

const ESQUEMA_DO_EDITOR = (() => {
  const esquema = structuredClone(ESQUEMA) as unknown as {
    properties: { dias: { items: { properties: { exercicios: { items: { required: string[]; properties: Record<string, unknown> } } } } } };
  };
  const item = esquema.properties.dias.items.properties.exercicios.items;
  item.properties.repeticoes_max = { type: ["integer", "null"] };
  item.required = [...item.required, "repeticoes_max"];
  return esquema;
})();

export type ConteudoParaIa = Awaited<ReturnType<typeof conteudoDoArquivo>> | { type: "input_text"; text: string };

export async function lerTreinoNoEditor(conteudo: ConteudoParaIa, registro: { usuarioId: string; pacienteId: string }) {
  if (iaSimulada()) {
    await registrarUsoDaIa({ recurso: "importacao_treino", modelo: "simulada", ...registro });
    return {
      comentario: "Leitura simulada (testes).",
      dias: [
        {
          dia: "seg",
          titulo: "Treino A - Importado",
          kcal_estimadas: null,
          exercicios: [
            { nome: "Agachamento livre", grupo: "Quadríceps", series: 4, repeticoes: 8, repeticoes_max: 12, descanso_segundos: 90, carga_kg: null, observacao: null },
            { nome: "Cadeira extensora", grupo: "Quadríceps", series: 3, repeticoes: 12, repeticoes_max: null, descanso_segundos: 60, carga_kg: 40, observacao: null },
          ],
        },
      ],
    };
  }
  try {
    const resposta = await clienteDaIa().responses.create(
      {
        model: MODELO_DO_TREINO,
        input: [{ role: "user", content: [{ type: "input_text", text: INSTRUCOES_DO_EDITOR }, conteudo] }],
        text: { format: { type: "json_schema", name: "treino", strict: true, schema: ESQUEMA_DO_EDITOR as unknown as Record<string, unknown> } },
      },
      { timeout: 110_000, maxRetries: 0 }
    );
    await registrarUsoDaIa({ recurso: "importacao_treino", modelo: MODELO_DO_TREINO, uso: resposta.usage, ...registro });
    return JSON.parse(resposta.output_text) as { comentario: string; dias: unknown[] };
  } catch (erro) {
    await registrarUsoDaIa({ recurso: "importacao_treino", modelo: MODELO_DO_TREINO, sucesso: false, ...registro });
    throw erro;
  }
}