// Catálogo normativo do Módulo Tabela Nutricional (SPEC 24/11/2026, seção 6).
//
// Cada parâmetro aponta para o ato e o dispositivo de origem, nos textos
// materializados em docs/rotulagem/fontes (ver docs/rotulagem/FONTES.md, com
// data de consulta, URL e hash). Nada aqui vem de memória ou de IA: os
// valores foram copiados dos textos oficiais consultados em 28/11/2026.
//
// Escopo validado nesta versão (o resto fica "fora do escopo validado"):
// alimento convencional embalado na ausência do consumidor, pronto para o
// consumo tal como exposto à venda (sem preparo com adição de ingredientes),
// tabela no modelo vertical (IN 75, Anexo IX, item 1) com os constituintes
// obrigatórios do art. 5º, I a X, da RDC 429, e rotulagem frontal (lupa).

export const VERSAO_DO_CATALOGO = "anvisa-2026-11-28.1";

export type Referencia = { ato: "RDC 429/2020" | "IN 75/2020" | "RDC 727/2022" | "Lei 10.674/2003" | "TACO 4ª ed."; dispositivo: string };

const IN75 = (dispositivo: string): Referencia => ({ ato: "IN 75/2020", dispositivo });
const RDC429 = (dispositivo: string): Referencia => ({ ato: "RDC 429/2020", dispositivo });
const RDC727 = (dispositivo: string): Referencia => ({ ato: "RDC 727/2022", dispositivo });

export type Unidade = "kcal" | "g" | "mg" | "µg";

// Constituintes declarados na tabela (art. 5º, I a X, da RDC 429), com
// nome, ordem, indentação e unidade do Anexo XI da IN 75.
export type Constituinte =
  | "energia"
  | "carboidratos"
  | "acucares_totais"
  | "acucares_adicionados"
  | "proteinas"
  | "gorduras_totais"
  | "gorduras_saturadas"
  | "gorduras_trans"
  | "fibras"
  | "sodio";

export const CONSTITUINTES: { chave: Constituinte; nome: string; indentacao: 0 | 1 | 2; unidade: Unidade }[] = [
  { chave: "energia", nome: "Valor energético", indentacao: 0, unidade: "kcal" },
  { chave: "carboidratos", nome: "Carboidratos", indentacao: 0, unidade: "g" },
  { chave: "acucares_totais", nome: "Açúcares totais", indentacao: 1, unidade: "g" },
  { chave: "acucares_adicionados", nome: "Açúcares adicionados", indentacao: 2, unidade: "g" },
  { chave: "proteinas", nome: "Proteínas", indentacao: 0, unidade: "g" },
  { chave: "gorduras_totais", nome: "Gorduras totais", indentacao: 0, unidade: "g" },
  { chave: "gorduras_saturadas", nome: "Gorduras saturadas", indentacao: 1, unidade: "g" },
  { chave: "gorduras_trans", nome: "Gorduras trans", indentacao: 1, unidade: "g" },
  { chave: "fibras", nome: "Fibras alimentares", indentacao: 0, unidade: "g" },
  { chave: "sodio", nome: "Sódio", indentacao: 0, unidade: "mg" },
];
export const REFERENCIA_DOS_CONSTITUINTES = [RDC429("art. 5º, I a X"), IN75("Anexo XI")];

// VDR para alimentos em geral (IN 75, Anexo II). Açúcares totais não têm
// VDR: o %VD fica em branco (RDC 429, art. 12, § 1º).
export const VDR: Partial<Record<Constituinte, number>> = {
  energia: 2000,
  carboidratos: 300,
  acucares_adicionados: 50,
  proteinas: 50,
  gorduras_totais: 65,
  gorduras_saturadas: 20,
  gorduras_trans: 2,
  fibras: 25,
  sodio: 2000,
};
export const REFERENCIA_DO_VDR = [IN75("Anexo II"), RDC429("art. 12")];

// Fatores de conversão do valor energético (IN 75, Anexo XXII). A energia é
// calculada com os valores arredondados declarados (RDC 429, art. 32, § 1º).
export const FATORES_DE_ENERGIA = {
  carboidratos_exceto_poliois: 4,
  proteinas: 4,
  gorduras: 9,
  alcool: 7,
  acidos_organicos: 3,
  fibras_soluveis_exceto_polidextrose: 2,
  polidextrose: 1,
  poliois: { lactitol: 2, xilitol: 2.4, maltitol: 2.1, sorbitol: 2.6, manitol: 1.6, eritritol: 0, isomalte: 2 },
  tagatose: 3,
} as const;
export const REFERENCIA_DA_ENERGIA = [IN75("Anexo XXII"), RDC429("art. 32, § 1º")];

// Quantidades não significativas para "demais alimentos" (IN 75, Anexo IV):
// o valor é expresso como 0 quando é menor ou igual ao limite por 100 g/ml
// E por porção, com as condições adicionais de cada constituinte.
export const NAO_SIGNIFICATIVOS: Partial<Record<Constituinte, number>> = {
  energia: 4,
  carboidratos: 0.5,
  acucares_totais: 0.5,
  proteinas: 0.5,
  gorduras_totais: 0.5,
  gorduras_saturadas: 0.1,
  gorduras_trans: 0.1,
  fibras: 0.5,
  sodio: 5,
};
export const REFERENCIA_DOS_NAO_SIGNIFICATIVOS = [IN75("Anexo IV"), RDC429("art. 7º, II, e art. 12, § 2º")];

// Açúcares adicionados só são expressos como 0 quando o produto atende ao
// atributo "sem adição de açúcares" (IN 75, Anexo IV, que remete ao Anexo
// XX). Os quatro critérios precisam ser confirmados pelo nutricionista.
export const CRITERIOS_SEM_ADICAO_DE_ACUCARES = [
  { chave: "sem_acucares_adicionados", texto: "O alimento não contém açúcares adicionados." },
  { chave: "sem_ingredientes_com_acucares_adicionados", texto: "O alimento não contém ingredientes que contenham açúcares adicionados." },
  {
    chave: "sem_substitutos_de_acucar",
    texto: "O alimento não contém ingredientes que contenham naturalmente açúcares e que sejam adicionados como substitutos dos açúcares para fornecer sabor doce.",
  },
  { chave: "sem_processo_que_aumente_acucares", texto: "Não é utilizado nenhum meio no processamento, como enzimas, que possa aumentar o conteúdo de açúcares no produto final." },
] as const;
export const REFERENCIA_DO_SEM_ADICAO_DE_ACUCARES = [IN75("Anexo IV (açúcares adicionados) e Anexo XX (sem adição de açúcares)"), RDC429("art. 3º, I")];

// Lupa (IN 75, Anexo XV): limite igual ou maior, por 100 g (sólido ou
// semissólido) ou 100 ml (líquido), no alimento tal como exposto à venda
// (RDC 429, art. 19).
export type NutrienteDaLupa = "acucares_adicionados" | "gorduras_saturadas" | "sodio";
export const LIMITES_DA_LUPA: Record<NutrienteDaLupa, { solido: number; liquido: number; unidade: Unidade; rotulo: string }> = {
  acucares_adicionados: { solido: 15, liquido: 7.5, unidade: "g", rotulo: "AÇÚCAR ADICIONADO" },
  gorduras_saturadas: { solido: 6, liquido: 3, unidade: "g", rotulo: "GORDURA SATURADA" },
  sodio: { solido: 600, liquido: 300, unidade: "mg", rotulo: "SÓDIO" },
};
export const REFERENCIA_DA_LUPA = [IN75("Anexo XV"), RDC429("arts. 18 e 19")];

// Alimentos em que a lupa é vedada (IN 75, Anexo XVI). Os itens 1 a 6 só
// valem sem ingredientes que agreguem açúcares adicionados ou valor
// significativo de gorduras saturadas ou sódio; nesse caso, a lupa vale só
// para o nutriente alterado (RDC 429, art. 18, § 2º).
export const LUPA_VEDADA: { item: number; texto: string; condicional: boolean }[] = [
  { item: 1, texto: "Frutas, hortaliças, leguminosas, tubérculos, cereais, nozes, castanhas, sementes e cogumelos", condicional: true },
  { item: 2, texto: "Farinhas", condicional: true },
  { item: 3, texto: "Carnes e pescados embalados, refrigerados ou congelados", condicional: true },
  { item: 4, texto: "Ovos", condicional: true },
  { item: 5, texto: "Leites fermentados", condicional: true },
  { item: 6, texto: "Queijos", condicional: true },
  { item: 7, texto: "Leites de todas as espécies de animais mamíferos", condicional: false },
  { item: 8, texto: "Leite em pó", condicional: false },
  { item: 9, texto: "Azeite de oliva e outros óleos vegetais, prensados a frio ou refinados", condicional: false },
  { item: 10, texto: "Sal destinado ao consumo humano", condicional: false },
  { item: 11, texto: "Fórmulas infantis", condicional: false },
  { item: 12, texto: "Fórmulas para nutrição enteral", condicional: false },
  { item: 13, texto: "Alimentos para controle de peso", condicional: false },
  { item: 14, texto: "Suplementos alimentares", condicional: false },
  { item: 15, texto: "Bebidas alcoólicas", condicional: false },
  { item: 16, texto: "Produtos destinados exclusivamente ao processamento industrial", condicional: false },
  { item: 17, texto: "Produtos destinados exclusivamente aos serviços de alimentação", condicional: false },
  { item: 18, texto: "Aditivos alimentares e coadjuvantes de tecnologia", condicional: false },
  { item: 19, texto: "Fórmulas dietoterápicas para erros inatos do metabolismo", condicional: false },
];
export const REFERENCIA_DA_LUPA_VEDADA = [IN75("Anexo XVI"), RDC429("art. 18, §§ 1º e 2º")];

// Lupa opcional (RDC 429, art. 18, § 3º).
export const LUPA_OPCIONAL = [
  { chave: "painel_menor_35", texto: "Embalagem com área de painel principal inferior a 35 cm²" },
  { chave: "embalado_a_pedido", texto: "Alimento embalado no ponto de venda a pedido do consumidor" },
  { chave: "preparado_no_local", texto: "Alimento preparado ou fracionado e comercializado no próprio estabelecimento" },
] as const;
export const REFERENCIA_DA_LUPA_OPCIONAL = [RDC429("art. 18, § 3º")];

// Produtos com regras especiais: fora do escopo validado desta versão.
export const FORA_DO_ESCOPO = [
  { chave: "suplemento", texto: "Suplemento alimentar", referencia: RDC429("arts. 5º, § 3º; 8º, § 1º; 9º, VI; 12, § 4º") },
  { chave: "formula_infantil", texto: "Fórmula infantil", referencia: RDC429("arts. 7º, § 2º; 8º, § 6º; 12, § 6º") },
  { chave: "enteral", texto: "Fórmula para nutrição enteral", referencia: RDC429("arts. 7º, § 2º; 8º, § 6º; 12, § 6º") },
  { chave: "fins_especiais", texto: "Alimento para fins especiais", referencia: RDC429("arts. 5º, § 2º; 9º, VII; 12, § 4º") },
  { chave: "erros_inatos", texto: "Fórmula dietoterápica para erros inatos do metabolismo", referencia: RDC429("arts. 5º, § 9º; 8º, § 1º") },
  { chave: "alcoolica", texto: "Bebida alcoólica", referencia: RDC429("arts. 5º, § 5º; 8º, § 3º") },
  { chave: "aditivo", texto: "Aditivo alimentar ou coadjuvante de tecnologia", referencia: RDC429("art. 9º, V") },
  { chave: "industrial", texto: "Destinado exclusivamente ao processamento industrial ou a serviços de alimentação", referencia: RDC429("arts. 4º, § 2º; 8º, § 2º; 12, § 6º") },
  { chave: "requer_preparo", texto: "Requer preparo com adição de outros ingredientes", referencia: RDC429("art. 8º, §§ 4º e 5º; art. 19, parágrafo único") },
  { chave: "embalagem_multipla_distinta", texto: "Embalagem múltipla com unidades distintas", referencia: RDC429("arts. 9º, III e IV; 13") },
  { chave: "sal", texto: "Sal (iodado ou hipossódico)", referencia: RDC429("art. 5º, §§ 1º e 6º") },
  { chave: "enriquecido", texto: "Enriquecido, restaurado ou com nutriente essencial ou substância bioativa adicionados", referencia: RDC429("art. 5º, XII e XIII") },
  { chave: "alegacao", texto: "Com alegação nutricional, funcional ou de saúde", referencia: RDC429("art. 5º, XI; arts. 24 a 30") },
] as const;

// Número de porções na embalagem (IN 75, Anexo VI).
export const REFERENCIA_DAS_PORCOES_NA_EMBALAGEM = [IN75("Anexo VI"), RDC429("art. 10")];

// Medidas caseiras (IN 75, Anexo VII), em ml.
export const UTENSILIOS: { nome: string; capacidadeMl: number | null; descricao: string }[] = [
  { nome: "Xícara de chá", capacidadeMl: 200, descricao: "200 cm³ ou ml" },
  { nome: "Copo", capacidadeMl: 200, descricao: "200 cm³ ou ml" },
  { nome: "Colher de sopa", capacidadeMl: 10, descricao: "10 cm³ ou ml" },
  { nome: "Colher de chá", capacidadeMl: 5, descricao: "5 cm³ ou ml" },
  { nome: "Prato raso", capacidadeMl: null, descricao: "22 cm de diâmetro" },
  { nome: "Prato fundo", capacidadeMl: 250, descricao: "250 cm³ ou ml" },
];
export const REFERENCIA_DOS_UTENSILIOS = [IN75("Anexo VII"), RDC429("art. 11")];

// Formatação padrão da tabela (IN 75, Anexo XII) e mínimos da formatação
// reduzida. 1 pt = 0,353 mm (RDC 429, art. 3º, XXVII).
export const MM_POR_PONTO = 0.353;
export const FORMATACAO_DA_TABELA = {
  padrao: { titulo: 10, subtitulos: 8, titulosDasColunas: 8, constituintes: 8, valores: 8, rodape: 6, fontes: ["Arial", "Helvetica"] },
  reduzida: { titulo: 8, subtitulos: 6, titulosDasColunas: 6, constituintes: 6, valores: 6, rodape: 6, fontes: ["Arial", "Helvetica", "Arial Narrow", "Helvetica Condensed"] },
  rodapeVd: "*Percentual de valores diários fornecidos pela porção.",
  cores: "Caracteres e linhas 100% pretos em fundo branco (RDC 429, art. 16, I).",
} as const;
export const REFERENCIA_DA_FORMATACAO = [IN75("Anexos IX e XII"), RDC429("arts. 15 e 16")];

// Lupa: formatação (IN 75, Anexo XVIII).
export const FORMATACAO_DA_LUPA = {
  fonte: "Arial Narrow",
  // Tamanho da fonte (pt) por área do painel principal.
  fontePorPainel: [
    { de: 35, ate: 100, minimo: null, maximo: 9 },
    { de: 100, ate: null, minimo: 9, maximo: 15 },
  ],
  // Percentual mínimo de ocupação do painel principal por número de blocos
  // informativos (título "ALTO EM" + nutrientes).
  ocupacao: [
    { de: 35, ate: 100, porBlocos: { 2: 3.5, 3: 5.25, 4: 7 } },
    { de: 100, ate: null, porBlocos: { 2: 2, 3: 3, 4: 4 } },
  ],
  // Medidas relativas: Y = altura da letra "A" de "ALTO EM"; Z = largura da
  // letra "I" de "SÓDIO".
  medidas: { borda: "1Z", margem: "2Z", entreBlocos: "2Z", modulo: { altura: "3Y", largura: "8Y" }, lupaInclinacao: 30 },
} as const;
export const REFERENCIA_DA_FORMATACAO_DA_LUPA = [IN75("Anexos XVII e XVIII"), RDC429("arts. 21 e 22")];

// Alergênicos (RDC 727, Anexo III) e advertências (arts. 13 a 15).
export const ALERGENICOS: { chave: string; nome: string; nomeComum: string }[] = [
  // Item 1 do Anexo III ("trigo, centeio, cevada, aveia e suas estirpes
  // hibridizadas"), separado porque a advertência usa o nome comum de cada um.
  { chave: "trigo", nome: "Trigo (e estirpes hibridizadas)", nomeComum: "TRIGO" },
  { chave: "centeio", nome: "Centeio (e estirpes hibridizadas)", nomeComum: "CENTEIO" },
  { chave: "cevada", nome: "Cevada (e estirpes hibridizadas)", nomeComum: "CEVADA" },
  { chave: "aveia", nome: "Aveia (e estirpes hibridizadas)", nomeComum: "AVEIA" },
  { chave: "crustaceos", nome: "Crustáceos", nomeComum: "CRUSTÁCEOS" },
  { chave: "ovos", nome: "Ovos", nomeComum: "OVOS" },
  { chave: "peixes", nome: "Peixes", nomeComum: "PEIXES" },
  { chave: "amendoim", nome: "Amendoim", nomeComum: "AMENDOIM" },
  { chave: "soja", nome: "Soja", nomeComum: "SOJA" },
  { chave: "leites", nome: "Leites de todas as espécies de animais mamíferos", nomeComum: "LEITE" },
  { chave: "amendoa", nome: "Amêndoa (Prunus dulcis)", nomeComum: "AMÊNDOA" },
  { chave: "avelas", nome: "Avelãs (Corylus spp.)", nomeComum: "AVELÃ" },
  { chave: "castanha_caju", nome: "Castanha-de-caju (Anacardium occidentale)", nomeComum: "CASTANHA-DE-CAJU" },
  { chave: "castanha_para", nome: "Castanha-do-brasil ou castanha-do-pará (Bertholletia excelsa)", nomeComum: "CASTANHA-DO-BRASIL" },
  { chave: "macadamias", nome: "Macadâmias (Macadamia spp.)", nomeComum: "MACADÂMIA" },
  { chave: "nozes", nome: "Nozes (Juglans spp.)", nomeComum: "NOZES" },
  { chave: "pecas", nome: "Pecãs (Carya spp.)", nomeComum: "PECÃ" },
  { chave: "pistaches", nome: "Pistaches (Pistacia spp.)", nomeComum: "PISTACHE" },
  { chave: "pinoli", nome: "Pinoli (Pinus spp.)", nomeComum: "PINOLI" },
  { chave: "castanhas", nome: "Castanhas (Castanea spp.)", nomeComum: "CASTANHA" },
  { chave: "latex", nome: "Látex natural", nomeComum: "LÁTEX NATURAL" },
];
export const REFERENCIA_DOS_ALERGENICOS = [RDC727("Anexo III; arts. 13 a 15")];

// Lactose (RDC 727, art. 18): "CONTÉM LACTOSE" acima de 100 mg por 100 g ou
// ml do alimento tal como exposto à venda.
export const LACTOSE_MG_POR_100 = 100;
export const REFERENCIA_DA_LACTOSE = [RDC727("arts. 18 e 19")];

// Glúten (Lei 10.674/2003, art. 1º): "CONTÉM GLÚTEN" ou "NÃO CONTÉM GLÚTEN".
export const REFERENCIA_DO_GLUTEN: Referencia[] = [{ ato: "Lei 10.674/2003", dispositivo: "art. 1º" }];

// Lista de ingredientes (RDC 727, arts. 11 e 12).
export const REFERENCIA_DOS_INGREDIENTES = [RDC727("arts. 11 e 12")];

// Composição da TACO (fonte dos ingredientes da base).
// - "Os valores de carboidratos incluem a fibra alimentar total" (TACO 4ª
//   ed., Metodologia analítica, p. 13): na rotulagem, carboidratos = carboidrato
//   da TACO menos a fibra (a RDC 429, art. 3º, VIII e XIV, separa os dois).
// - "Tr" é valor positivo abaixo do limite de quantificação ou arredondado
//   para baixo (legenda das tabelas, p. 64 e p. 97): o cálculo usa um
//   intervalo de zero até o limite superior abaixo, nunca zero direto.
export const REFERENCIA_DA_TACO: Referencia[] = [
  { ato: "TACO 4ª ed.", dispositivo: "Metodologia analítica, p. 13 (carboidratos incluem a fibra alimentar total)" },
  { ato: "TACO 4ª ed.", dispositivo: "Legendas das tabelas, p. 64 e 97 (traço e limites de quantificação)" },
];
// Maior valor que um "Tr" da TACO pode representar, por 100 g, conforme a
// legenda (o maior entre o arredondamento usado na coluna e o limite de
// quantificação).
export const TETO_DO_TRACO_DA_TACO: Record<string, number> = {
  proteinas: 0.1,
  lipidios: 0.1,
  carboidratos: 0.1,
  fibras: 0.1,
  sodio: 0.5,
  ag_saturados: 0.05,
  ag_18_1_trans: 0.05,
  ag_18_2_trans: 0.05,
};
