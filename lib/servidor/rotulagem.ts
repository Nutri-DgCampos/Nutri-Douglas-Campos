import { calcular, type EntradaDoCalculo, type IngredienteDoCalculo, type Pendencia, type ResultadoDoCalculo } from "@/lib/rotulagem/calculo";
import { composicaoDoIngrediente, type ComposicaoDaBase } from "@/lib/rotulagem/composicao";
import { FORA_DO_ESCOPO, LUPA_VEDADA, VERSAO_DO_CATALOGO } from "@/lib/rotulagem/normas/catalogo";
import { PORCOES_DO_ANEXO_V } from "@/lib/rotulagem/normas/porcoes";
import { advertenciaDeAlergenicos, advertenciasGerais, listaDeIngredientes, receitaVazia, validarDados, type DadosDaReceita, type ItemDaReceita } from "@/lib/rotulagem/receita";
import { obterPool } from "./banco";

// Módulo Tabela Nutricional (SPEC 24/11/2026): clientes, receitas e
// avaliação. Só o nutricionista (as rotas exigem). O navegador manda a
// formulação; números do rótulo saem sempre do cálculo feito aqui, com a
// composição lida da base.

export class RotulagemInvalida extends Error {}
export class RevisaoDesatualizada extends Error {}

// ---------------------------------------------------------------------------
// Clientes

export type Cliente = { id: string; nome: string; documento: string | null; contato: string | null; email: string | null; telefone: string | null; observacoes: string | null; arquivado_em: string | null; receitas: number };

function textoOpcional(v: unknown, limite: number, onde: string) {
  if (v === undefined || v === null || v === "") return null;
  if (typeof v !== "string") throw new RotulagemInvalida(`${onde}: texto inválido.`);
  const t = v.trim();
  if (t.length > limite) throw new RotulagemInvalida(`${onde}: mais de ${limite} caracteres.`);
  return t || null;
}

function dadosDoCliente(d: Record<string, unknown>) {
  const nome = textoOpcional(d.nome, 200, "Nome");
  if (!nome) throw new RotulagemInvalida("Informe o nome ou a razão social.");
  return {
    nome,
    documento: textoOpcional(d.documento, 30, "Documento"),
    contato: textoOpcional(d.contato, 200, "Contato"),
    email: textoOpcional(d.email, 200, "E-mail"),
    telefone: textoOpcional(d.telefone, 40, "Telefone"),
    observacoes: textoOpcional(d.observacoes, 2000, "Observações"),
  };
}

export async function listarClientes(incluirArquivados = false): Promise<Cliente[]> {
  const r = await obterPool().query<Cliente>(
    `select c.id, c.nome, c.documento, c.contato, c.email, c.telefone, c.observacoes, c.arquivado_em,
            (select count(*)::int from public.rotulagem_receitas r where r.cliente_id = c.id) as receitas
       from public.rotulagem_clientes c
      where $1 or c.arquivado_em is null
      order by c.arquivado_em nulls first, c.nome`,
    [incluirArquivados]
  );
  return r.rows;
}

export async function criarCliente(usuarioId: string, d: Record<string, unknown>) {
  const v = dadosDoCliente(d);
  const r = await obterPool().query<{ id: string }>(
    `insert into public.rotulagem_clientes (nome, documento, contato, email, telefone, observacoes, criado_por)
     values ($1, $2, $3, $4, $5, $6, $7) returning id`,
    [v.nome, v.documento, v.contato, v.email, v.telefone, v.observacoes, usuarioId]
  );
  return r.rows[0].id;
}

export async function alterarCliente(id: string, d: Record<string, unknown>) {
  if (d.acao === "arquivar" || d.acao === "desarquivar") {
    const r = await obterPool().query(`update public.rotulagem_clientes set arquivado_em = ${d.acao === "arquivar" ? "now()" : "null"}, atualizado_em = now() where id = $1`, [id]);
    return (r.rowCount ?? 0) > 0;
  }
  const v = dadosDoCliente(d);
  const r = await obterPool().query(
    `update public.rotulagem_clientes set nome = $2, documento = $3, contato = $4, email = $5, telefone = $6, observacoes = $7, atualizado_em = now()
      where id = $1`,
    [id, v.nome, v.documento, v.contato, v.email, v.telefone, v.observacoes]
  );
  return (r.rowCount ?? 0) > 0;
}

// ---------------------------------------------------------------------------
// Receitas

export type ResumoDaReceita = {
  id: string;
  nome: string;
  cliente_id: string | null;
  cliente: string | null;
  arquivada_em: string | null;
  atualizado_em: string;
  revisao: number;
  ultima_versao: number | null;
  ultima_versao_em: string | null;
  // rascunho: nunca finalizada; finalizada: igual à última versão; alterada:
  // mudou depois da última versão.
  situacao: "rascunho" | "finalizada" | "alterada";
};

export async function listarReceitas(filtro: { busca?: string; clienteId?: string | null; arquivadas?: boolean }): Promise<ResumoDaReceita[]> {
  const parametros: unknown[] = [filtro.arquivadas === true];
  const condicoes = ["($1 or r.arquivada_em is null)"];
  if (filtro.busca) {
    parametros.push(`%${filtro.busca.replace(/[%_\\]/g, (c) => `\\${c}`)}%`);
    condicoes.push(`public.normalizar_texto(r.nome) like public.normalizar_texto($${parametros.length})`);
  }
  if (filtro.clienteId) {
    parametros.push(filtro.clienteId);
    condicoes.push(`r.cliente_id = $${parametros.length}`);
  }
  const r = await obterPool().query<ResumoDaReceita & { revisao_da_versao: number | null }>(
    `select r.id, r.nome, r.cliente_id, c.nome as cliente, r.arquivada_em, r.atualizado_em, r.revisao,
            v.numero as ultima_versao, v.finalizada_em as ultima_versao_em, v.revisao_da_receita as revisao_da_versao
       from public.rotulagem_receitas r
       left join public.rotulagem_clientes c on c.id = r.cliente_id
       left join lateral (select numero, finalizada_em, revisao_da_receita from public.rotulagem_versoes
                           where receita_id = r.id order by numero desc limit 1) v on true
      where ${condicoes.join(" and ")}
      order by r.arquivada_em nulls first, r.atualizado_em desc
      limit 300`,
    parametros
  );
  return r.rows.map(({ revisao_da_versao, ...l }) => ({
    ...l,
    situacao: l.ultima_versao === null ? "rascunho" : revisao_da_versao === l.revisao ? "finalizada" : "alterada",
  }));
}

export type Receita = { id: string; nome: string; cliente_id: string | null; dados: DadosDaReceita; revisao: number; arquivada_em: string | null; atualizado_em: string };

export async function lerReceita(id: string): Promise<Receita | null> {
  const r = await obterPool().query<Receita>(
    "select id, nome, cliente_id, dados, revisao, arquivada_em, atualizado_em from public.rotulagem_receitas where id = $1",
    [id]
  );
  const linha = r.rows[0];
  if (!linha) return null;
  // Receita gravada é sempre válida; o vazio completa campos novos.
  const v = validarDados({ ...receitaVazia(), ...linha.dados });
  return { ...linha, dados: "dados" in v ? v.dados : receitaVazia() };
}

async function clienteValido(clienteId: unknown) {
  if (clienteId === null || clienteId === undefined || clienteId === "") return null;
  if (typeof clienteId !== "string") throw new RotulagemInvalida("Cliente inválido.");
  const r = await obterPool().query("select 1 from public.rotulagem_clientes where id = $1", [clienteId]);
  if (!r.rowCount) throw new RotulagemInvalida("Cliente não encontrado.");
  return clienteId;
}

export async function criarReceita(usuarioId: string, d: Record<string, unknown>) {
  const nome = textoOpcional(d.nome, 200, "Nome");
  if (!nome) throw new RotulagemInvalida("Informe o nome do produto ou receita.");
  const cliente = await clienteValido(d.clienteId);
  const r = await obterPool().query<{ id: string }>(
    "insert into public.rotulagem_receitas (nome, cliente_id, dados, criado_por) values ($1, $2, $3, $4) returning id",
    [nome, cliente, JSON.stringify(receitaVazia()), usuarioId]
  );
  return r.rows[0].id;
}

export async function salvarReceita(id: string, d: Record<string, unknown>) {
  const nome = textoOpcional(d.nome, 200, "Nome");
  if (!nome) throw new RotulagemInvalida("Informe o nome do produto ou receita.");
  const cliente = await clienteValido(d.clienteId);
  const v = validarDados(d.dados);
  if ("erro" in v) throw new RotulagemInvalida(v.erro);
  const r = await obterPool().query<{ revisao: number; atualizado_em: string }>(
    `update public.rotulagem_receitas set nome = $2, cliente_id = $3, dados = $4, revisao = revisao + 1, atualizado_em = now()
      where id = $1 and revisao = $5 and arquivada_em is null returning revisao, atualizado_em`,
    [id, nome, cliente, JSON.stringify(v.dados), d.revisao]
  );
  if (!r.rows[0]) {
    const existe = await obterPool().query<{ arquivada_em: string | null }>("select arquivada_em from public.rotulagem_receitas where id = $1", [id]);
    if (!existe.rows[0]) return null;
    throw new RevisaoDesatualizada(existe.rows[0].arquivada_em ? "A receita está arquivada: desarquive para editar." : "A receita foi alterada em outra janela. Recarregue antes de continuar.");
  }
  return r.rows[0];
}

export async function alterarReceita(usuarioId: string, id: string, acao: unknown) {
  const pool = obterPool();
  if (acao === "arquivar" || acao === "desarquivar") {
    const r = await pool.query(`update public.rotulagem_receitas set arquivada_em = ${acao === "arquivar" ? "now()" : "null"}, atualizado_em = now() where id = $1`, [id]);
    return (r.rowCount ?? 0) > 0 ? { ok: true as const } : null;
  }
  if (acao === "duplicar") {
    const r = await pool.query<{ id: string }>(
      `insert into public.rotulagem_receitas (nome, cliente_id, dados, criado_por, duplicada_de)
       select left(nome || ' (cópia)', 200), cliente_id,
              jsonb_set(dados, '{declaracoes,conferidoPeloNutricionista}', 'false'::jsonb, true), $2, id
         from public.rotulagem_receitas where id = $1
       returning id`,
      [id, usuarioId]
    );
    return r.rows[0] ? { ok: true as const, id: r.rows[0].id } : null;
  }
  throw new RotulagemInvalida("Ação inválida.");
}

// ---------------------------------------------------------------------------
// Avaliação: cálculo + enquadramento + declarações

type AlimentoDaBase = { id: string; nome: string; fonte: string; unidade_base: "g" | "ml"; densidade_g_ml: number | null };

async function dadosDosAlimentos(ids: string[]) {
  if (!ids.length) return { alimentos: new Map<string, AlimentoDaBase>(), composicoes: new Map<string, ComposicaoDaBase>(), medidas: new Map<string, { alimento_id: string; nome: string; quantidade: number }>() };
  const pool = obterPool();
  const [a, n, m] = await Promise.all([
    pool.query<AlimentoDaBase>("select id, nome, fonte, unidade_base, densidade_g_ml::float as densidade_g_ml from public.alimentos where id = any($1::uuid[])", [ids]),
    pool.query<{ alimento_id: string; nutriente: string; valor: number | null; traco: boolean; fonte: string | null }>(
      "select alimento_id, nutriente, valor::float as valor, traco, fonte from public.alimentos_nutrientes where alimento_id = any($1::uuid[])",
      [ids]
    ),
    pool.query<{ id: string; alimento_id: string; nome: string; quantidade: number }>(
      "select id, alimento_id, nome_singular as nome, quantidade::float as quantidade from public.medidas_caseiras where alimento_id = any($1::uuid[])",
      [ids]
    ),
  ]);
  const composicoes = new Map<string, ComposicaoDaBase>();
  for (const l of n.rows) {
    const c = composicoes.get(l.alimento_id) ?? {};
    c[l.nutriente] = { valor: l.valor, traco: l.traco, fonte: l.fonte };
    composicoes.set(l.alimento_id, c);
  }
  return { alimentos: new Map(a.rows.map((x) => [x.id, x])), composicoes, medidas: new Map(m.rows.map((x) => [x.id, x])) };
}

const decimal = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 3 });

// Quantidade na base da composição do ingrediente (g ou ml), ou o motivo.
type Conversao = { erro: string } | { quantidade: number; base: "g" | "ml"; conversao: string };

function converter(item: ItemDaReceita, alimento: AlimentoDaBase | null, medidas: Map<string, { alimento_id: string; nome: string; quantidade: number }>): Conversao {
  // Água: sem composição a converter, a base é a própria unidade escolhida.
  const baseDoIngrediente: "g" | "ml" = item.tipo === "agua" ? (item.unidade === "g" ? "g" : "ml") : alimento?.unidade_base ?? "g";
  if (item.quantidade === null) return { erro: "Informe a quantidade." };
  if (item.unidade === "medida") {
    const m = item.medidaId ? medidas.get(item.medidaId) : null;
    if (!m || (alimento && m.alimento_id !== alimento.id)) return { erro: "Escolha uma medida caseira do alimento." };
    return { quantidade: item.quantidade * m.quantidade, base: baseDoIngrediente, conversao: `${decimal(item.quantidade)} × ${m.nome} (${decimal(m.quantidade)} ${baseDoIngrediente} cada)` };
  }
  if (item.unidade === baseDoIngrediente) return { quantidade: item.quantidade, base: baseDoIngrediente, conversao: `${decimal(item.quantidade)} ${baseDoIngrediente}` };
  // g ↔ ml só com densidade (nunca 1 g = 1 ml por padrão). Água: a
  // densidade também precisa ser informada se a unidade for g.
  const densidade = item.densidade?.gPorMl ?? alimento?.densidade_g_ml ?? null;
  const fonte = item.densidade ? item.densidade.fonte : alimento?.densidade_g_ml ? "base de alimentos" : null;
  if (!densidade || !fonte) return { erro: `Informe a densidade (g/ml) com a fonte para converter ${item.unidade} em ${baseDoIngrediente}.` };
  const quantidade = item.unidade === "ml" ? item.quantidade * densidade : item.quantidade / densidade;
  return { quantidade, base: baseDoIngrediente, conversao: `${decimal(item.quantidade)} ${item.unidade} com densidade ${decimal(densidade)} g/ml (${fonte}) = ${decimal(quantidade)} ${baseDoIngrediente}` };
}

export type AvaliacaoDaReceita = {
  resultado: ResultadoDoCalculo;
  porcaoUsada: { valor: number | null; texto: string };
  lista: ReturnType<typeof listaDeIngredientes>;
  alergenicos: ReturnType<typeof advertenciaDeAlergenicos>;
  gerais: ReturnType<typeof advertenciasGerais>;
  pendencias: Pendencia[];
  foraDoEscopo: string[];
  // rascunho: sem ingredientes; com_pendencias; pronta: pronta para revisão
  // e finalização (falta só a conferência final, quando não marcada).
  situacao: "rascunho" | "com_pendencias" | "pronta";
  versaoDoCatalogo: string;
  composicaoUsada: { itemId: string; alimentoId: string | null; nome: string; fonte: string; quantidade: number | null; base: string; conversao: string | null; composicao: IngredienteDoCalculo["composicao"] }[];
};

export async function avaliarReceita(d: DadosDaReceita): Promise<AvaliacaoDaReceita> {
  const ids = [...new Set(d.ingredientes.flatMap((i) => (i.alimentoId ? [i.alimentoId] : [])))];
  const { alimentos, composicoes, medidas } = await dadosDosAlimentos(ids);
  const pendencias: Pendencia[] = [];
  const ingredientes: IngredienteDoCalculo[] = [];
  const composicaoUsada: AvaliacaoDaReceita["composicaoUsada"] = [];
  const massa = new Map<string, number | null>();

  for (const item of d.ingredientes) {
    const alimento = item.alimentoId ? alimentos.get(item.alimentoId) ?? null : null;
    const nome = item.tipo === "agua" ? "Água" : alimento?.nome ?? item.alimentoNome ?? "Alimento";
    if (item.tipo === "alimento" && !alimento) {
      pendencias.push({ onde: nome, motivo: "Alimento não encontrado na base." });
      massa.set(item.id, null);
      continue;
    }
    const conv = converter(item, alimento, medidas);
    const composicao = composicaoDoIngrediente(item, alimento ? composicoes.get(alimento.id) ?? {} : {}, alimento?.fonte ?? "agua");
    composicaoUsada.push({
      itemId: item.id,
      alimentoId: alimento?.id ?? null,
      nome,
      fonte: alimento?.fonte ?? "agua",
      quantidade: "quantidade" in conv ? conv.quantidade : null,
      base: "base" in conv ? conv.base : "",
      conversao: "conversao" in conv ? conv.conversao : null,
      composicao,
    });
    if ("erro" in conv) {
      pendencias.push({ onde: nome, motivo: conv.erro });
      massa.set(item.id, null);
      // Sem quantidade convertida, o ingrediente não entra: todos os totais pendentes.
      ingredientes.push({ id: item.id, nome, quantidade: 0, base: "g", conversao: "sem conversão", composicao: {} });
      continue;
    }
    // Massa para ordenar a lista: na base do ingrediente (g; ml só converte com densidade).
    massa.set(item.id, conv.base === "g" ? conv.quantidade : item.densidade?.gPorMl || alimento?.densidade_g_ml ? conv.quantidade * (item.densidade?.gPorMl ?? alimento!.densidade_g_ml!) : item.tipo === "agua" ? conv.quantidade : null);
    ingredientes.push({ id: item.id, nome, quantidade: conv.quantidade, base: conv.base, conversao: conv.conversao, composicao });
  }

  // Enquadramento.
  const foraDoEscopo = d.enquadramento.foraDoEscopo.map((chave) => FORA_DO_ESCOPO.find((f) => f.chave === chave)?.texto ?? chave);
  if (!d.enquadramento.prontoParaConsumo) foraDoEscopo.push("Requer preparo com adição de outros ingredientes");
  for (const f of foraDoEscopo) pendencias.push({ onde: "Enquadramento", motivo: `Fora do escopo validado desta versão: ${f}. O rótulo final não é emitido.` });
  if (!d.enquadramento.categoria) pendencias.push({ onde: "Enquadramento", motivo: "Descreva a categoria do alimento." });

  // Porção (Anexo V; RDC 429, art. 9º).
  const item = d.porcao.itemAnexoV ? PORCOES_DO_ANEXO_V.find((p) => p.id === d.porcao.itemAnexoV) ?? null : null;
  const unidade = d.base;
  const doAnexo = item && item.porcao.tipo === "fixa" ? item.porcao.valores.find((v) => v.unidade === unidade)?.valor ?? null : null;
  let porcao: number | null = null;
  if (!item) pendencias.push({ onde: "Porção", motivo: "Escolha o produto correspondente no Anexo V da IN 75." });
  else if (d.porcao.origem === "anexo_v" || d.porcao.origem === "similar") {
    if (doAnexo === null) pendencias.push({ onde: "Porção", motivo: item.porcao.tipo === "especial" ? `A porção do Anexo V é "${item.porcao.texto}": use "porção definida por unidade" com o valor e a justificativa, ou trate como fora do escopo.` : `O item escolhido não tem porção em ${unidade}.` });
    porcao = doAnexo;
    if (d.porcao.origem === "similar" && !d.porcao.justificativa) pendencias.push({ onde: "Porção", motivo: "Justifique o alimento comparável (RDC 429, art. 9º, VIII)." });
  } else if (d.porcao.origem === "anexo_v_unidade") {
    if (item.porcao.tipo !== "especial" || /preparar/i.test(item.porcao.texto)) pendencias.push({ onde: "Porção", motivo: "Esta opção vale só para porções por unidade (ex.: 1 ovo, 1 colher de sopa)." });
    if (!d.porcao.valor || !d.porcao.justificativa) pendencias.push({ onde: "Porção", motivo: "Informe o valor da unidade e como ele foi medido." });
    porcao = d.porcao.valor;
  } else if (d.porcao.origem === "embalagem_individual") {
    // Art. 9º, I: porção = conteúdo total, se até 2 porções do Anexo V.
    const conteudo = d.embalagem.conteudo;
    if (!conteudo || doAnexo === null) pendencias.push({ onde: "Porção", motivo: "Informe o conteúdo da embalagem e o item do Anexo V." });
    else if (conteudo > 2 * doAnexo) pendencias.push({ onde: "Porção", motivo: "A embalagem tem mais de duas porções do Anexo V: não é embalagem individual (RDC 429, art. 3º, XII)." });
    porcao = conteudo;
  }
  if (!d.porcao.medidaCaseira) pendencias.push({ onde: "Porção", motivo: "Informe a medida caseira (RDC 429, art. 11)." });
  if (!d.embalagem.conteudo) pendencias.push({ onde: "Embalagem", motivo: "Informe o conteúdo líquido da embalagem." });

  // Lupa: vedada, condicional ou opcional.
  const vedada = d.enquadramento.lupaVedadaItem ? LUPA_VEDADA.find((l) => l.item === d.enquadramento.lupaVedadaItem) ?? null : null;
  const entrada: EntradaDoCalculo = {
    base: d.base,
    rendimento: d.rendimento ?? 0,
    porcao: porcao ?? 0,
    conteudoDaEmbalagem: d.embalagem.conteudo,
    ingredientes,
    semAdicaoDeAcucares: d.semAdicaoDeAcucares,
    lupa: {
      vedada: Boolean(vedada && (!vedada.condicional || !d.enquadramento.lupaSomenteNutrientes?.length)),
      opcional: Boolean(d.enquadramento.lupaOpcional),
      somenteNutrientes: vedada?.condicional ? d.enquadramento.lupaSomenteNutrientes : null,
    },
  };
  const resultado = calcular(entrada);
  const alta = resultado.lupa.some((l) => l.estado === "alto");
  if (alta && d.layout.incluirLupa && !d.embalagem.areaPainelPrincipalCm2) {
    pendencias.push({ onde: "Lupa", motivo: "Informe a área do painel principal (define o tamanho mínimo da lupa; IN 75, Anexo XVIII)." });
  }
  if (alta && !d.layout.incluirLupa && !d.enquadramento.lupaOpcional) {
    pendencias.push({ onde: "Lupa", motivo: "A lupa é obrigatória: só pode ser omitida nos casos do art. 18, § 3º, da RDC 429." });
  }
  if (alta && d.embalagem.areaPainelPrincipalCm2 !== null && d.embalagem.areaPainelPrincipalCm2 < 35 && !d.enquadramento.lupaOpcional) {
    pendencias.push({ onde: "Lupa", motivo: "Painel principal menor que 35 cm²: marque a lupa como opcional (RDC 429, art. 18, § 3º, I) se for o caso." });
  }

  const lista = listaDeIngredientes(d, (i) => massa.get(i.id) ?? null);
  const alergenicos = advertenciaDeAlergenicos(d);
  const gerais = advertenciasGerais(d);
  for (const m of lista.pendencias) pendencias.push({ onde: "Lista de ingredientes", motivo: m });
  if (!d.declaracoes.listaConfirmada) pendencias.push({ onde: "Lista de ingredientes", motivo: "Confira e confirme a lista de ingredientes." });
  for (const m of alergenicos.pendencias) pendencias.push({ onde: "Alergênicos", motivo: m });
  for (const m of gerais.pendencias) pendencias.push({ onde: "Advertências", motivo: m });

  const todas = [...pendencias, ...resultado.pendencias];
  return {
    resultado,
    porcaoUsada: { valor: porcao, texto: porcao ? `${decimal(porcao)} ${unidade}` : "—" },
    lista,
    alergenicos,
    gerais,
    pendencias: todas,
    foraDoEscopo,
    situacao: !d.ingredientes.length ? "rascunho" : todas.length ? "com_pendencias" : "pronta",
    versaoDoCatalogo: VERSAO_DO_CATALOGO,
    composicaoUsada,
  };
}
