// GERADO por scripts/rotulagem/extrair-porcoes.mjs a partir de
// docs/rotulagem/fontes/in75-2020.txt (IN 75/2020, Anexo V, com a retificação
// de 13/10/2022). Não editar à mão.

export type PorcaoDoAnexoV =
  | { tipo: "fixa"; valores: { valor: number; unidade: "g" | "ml" }[] }
  | { tipo: "especial"; texto: string };

export type GrupoDoAnexoV = { grupo: string; nome: string; energiaMedia: number | null };
export type ItemDoAnexoV = { id: string; grupo: string; produto: string; porcao: PorcaoDoAnexoV; medidas: string };

export const GRUPOS_DO_ANEXO_V: GrupoDoAnexoV[] = [
  {
    "grupo": "I",
    "nome": "Produtos de panificação, cereais, leguminosas, raízes, tubérculos e seus derivados",
    "energiaMedia": 150
  },
  {
    "grupo": "II",
    "nome": "Verduras, hortaliças e conservas vegetais",
    "energiaMedia": 30
  },
  {
    "grupo": "III",
    "nome": "Frutas, sucos, néctares e refrescos de frutas",
    "energiaMedia": 70
  },
  {
    "grupo": "IV",
    "nome": "Leites e derivados",
    "energiaMedia": 125
  },
  {
    "grupo": "V",
    "nome": "Carnes e ovos",
    "energiaMedia": 125
  },
  {
    "grupo": "VI",
    "nome": "Óleos, gorduras e sementes oleaginosas",
    "energiaMedia": 100
  },
  {
    "grupo": "VII",
    "nome": "Açúcares e produtos com energia proveniente de carboidratos e gorduras",
    "energiaMedia": 100
  },
  {
    "grupo": "VIII",
    "nome": "Molhos, temperos prontos, caldos, sopas, pratos semiprontos ou prontos para consumo e bebidas alcoólicas",
    "energiaMedia": null
  }
];

export const PORCOES_DO_ANEXO_V: ItemDoAnexoV[] = [
  {
    "id": "V-I-1",
    "grupo": "I",
    "produto": "Amidos e féculas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-2",
    "grupo": "I",
    "produto": "Arroz cru",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-3",
    "grupo": "I",
    "produto": "Aveia em flocos sem outros ingredientes",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-4",
    "grupo": "I",
    "produto": "Barra de cereais com até 10% de gordura",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-5",
    "grupo": "I",
    "produto": "Batata, mandioca e outros tubérculos, cozidos em água embalada à vácuo",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 150,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou xícara"
  },
  {
    "id": "V-I-6",
    "grupo": "I",
    "produto": "Batata e mandioca pré-frita congelada",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 85,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou xícaras"
  },
  {
    "id": "V-I-7",
    "grupo": "I",
    "produto": "Produtos à base de tubérculos e cereais pré-fritos ou congelados",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 85,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-8",
    "grupo": "I",
    "produto": "Biscoito salgados, integrais e grissines",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-9",
    "grupo": "I",
    "produto": "Bolos, todos os tipos sem recheio",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Fatia ou fração"
  },
  {
    "id": "V-I-10",
    "grupo": "I",
    "produto": "Canjica (grão cru)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-11",
    "grupo": "I",
    "produto": "Cereal matinal pesando até 45 g por xícara",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-12",
    "grupo": "I",
    "produto": "Cereal matinal pesando mais do que 45 g por xícara",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-13",
    "grupo": "I",
    "produto": "Cereais integrais crus",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 45,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-14",
    "grupo": "I",
    "produto": "Farinhas de cereais e tubérculos, todos os tipos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-15",
    "grupo": "I",
    "produto": "Farelo de cereais e germe de trigo",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-16",
    "grupo": "I",
    "produto": "Farinha láctea",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-17",
    "grupo": "I",
    "produto": "Farofa pronta",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 35,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-18",
    "grupo": "I",
    "produto": "Massa alimentícia seca",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 80,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Pratos ou xícaras"
  },
  {
    "id": "V-I-19",
    "grupo": "I",
    "produto": "Massa desidratada com recheio",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 70,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Pratos ou xícaras"
  },
  {
    "id": "V-I-20",
    "grupo": "I",
    "produto": "Massas frescas com e sem recheios",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 100,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Pratos ou xícaras"
  },
  {
    "id": "V-I-21",
    "grupo": "I",
    "produto": "Pães embalados fatiados ou não, com ou sem recheio",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-I-22",
    "grupo": "I",
    "produto": "Pães embalados de consumo individual, chipa paraguaia",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-23",
    "grupo": "I",
    "produto": "Pão doce sem frutas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-24",
    "grupo": "I",
    "produto": "Pão croissant, outros produtos de panificação, salgados ou doces sem recheio",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-25",
    "grupo": "I",
    "produto": "Pão de batata, pão de queijo e outros resfriados e congelados com recheio e massas para pães",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-I-26",
    "grupo": "I",
    "produto": "Pão de batata, pão de queijo e outros resfriados e congelados sem recheio, chipa paraguaia",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-I-27",
    "grupo": "I",
    "produto": "Pipoca",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 25,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-28",
    "grupo": "I",
    "produto": "Torradas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-29",
    "grupo": "I",
    "produto": "Tofu",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Fatias"
  },
  {
    "id": "V-I-30",
    "grupo": "I",
    "produto": "Trigo para quibe e proteína texturizada de soja",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-31",
    "grupo": "I",
    "produto": "Leguminosas secas, todas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-I-32",
    "grupo": "I",
    "produto": "Pós para preparar flans e sobremesas",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 120 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-33",
    "grupo": "I",
    "produto": "Sagu",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-34",
    "grupo": "I",
    "produto": "Massas para pasteis e panquecas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-35",
    "grupo": "I",
    "produto": "Massa para tortas salgadas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Frações"
  },
  {
    "id": "V-I-36",
    "grupo": "I",
    "produto": "Massa para pizza",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Fatias"
  },
  {
    "id": "V-I-37",
    "grupo": "I",
    "produto": "Farinha de rosca",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-38",
    "grupo": "I",
    "produto": "Preparações à base de soja tipo: milanesa, almondegas e hambúrguer",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 80,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-I-39",
    "grupo": "I",
    "produto": "Mistura para sopa paraguaia y chipaguazú",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 150 g"
    },
    "medidas": "Fatias"
  },
  {
    "id": "V-I-40",
    "grupo": "I",
    "produto": "Pré-mistura para preparar bori-bori",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 80 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-41",
    "grupo": "I",
    "produto": "Pré-mistura para preparar chipa paraguaia e mbeyu e outros pães",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 50 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-I-42",
    "grupo": "I",
    "produto": "Preparado desidratados para purês de tubérculos",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para 150 g"
    },
    "medidas": "Colheres de sopa ou xícaras"
  },
  {
    "id": "V-I-43",
    "grupo": "I",
    "produto": "Pós para preparar bolos e tortas",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 60 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-44",
    "grupo": "II",
    "produto": "Concentrado de vegetais triplo (extrato)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-45",
    "grupo": "II",
    "produto": "Concentrado de vegetais",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 15,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-46",
    "grupo": "II",
    "produto": "Purê ou polpa de vegetais, incluindo tomate",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-47",
    "grupo": "II",
    "produto": "Molho de tomate ou à base de tomate e outros vegetais",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-48",
    "grupo": "II",
    "produto": "Picles e alcaparras",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 15,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-49",
    "grupo": "II",
    "produto": "Sucos de vegetais, frutas e sojas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 200,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Copos"
  },
  {
    "id": "V-II-50",
    "grupo": "II",
    "produto": "Vegetais desidratados em conserva (tomate seco)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-51",
    "grupo": "II",
    "produto": "Vegetais desidratados para sopa",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-52",
    "grupo": "II",
    "produto": "Vegetais desidratados para purê",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 150 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-II-53",
    "grupo": "II",
    "produto": "Vegetais em conserva (alcachofra, aspargo, cogumelos, pimentão, pepino e palmito) em salmoura, vinagre e azeite",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou xícaras"
  },
  {
    "id": "V-II-54",
    "grupo": "II",
    "produto": "Jardineira e outras conservas de vegetais e legumes (cenouras, ervilhas, milho, tomate pelado e outros)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 130,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-II-55",
    "grupo": "II",
    "produto": "Vegetais empanados",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 80,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-III-56",
    "grupo": "III",
    "produto": "Polpa de frutas para refresco, sucos concentrados de frutas e desidratados",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 200 ml"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-III-57",
    "grupo": "III",
    "produto": "Polpa de frutas para sobremesas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-III-58",
    "grupo": "III",
    "produto": "Suco, néctar e bebidas de frutas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 200,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Copos"
  },
  {
    "id": "V-III-59",
    "grupo": "III",
    "produto": "Frutas desidratadas (peras, pêssegos, abacaxi, ameixas, partes comestíveis)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou colheres de sopa"
  },
  {
    "id": "V-III-60",
    "grupo": "III",
    "produto": "Uva passa",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-III-61",
    "grupo": "III",
    "produto": "Fruta em conserva, incluindo salada de frutas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 140,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou colheres de sopa"
  },
  {
    "id": "V-IV-62",
    "grupo": "IV",
    "produto": "Bebida láctea",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 200,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Copos"
  },
  {
    "id": "V-IV-63",
    "grupo": "IV",
    "produto": "Leites fermentados, iogurte, todos os tipos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 200,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Copos"
  },
  {
    "id": "V-IV-64",
    "grupo": "IV",
    "produto": "Leite fluido, todos os tipos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 200,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Copos"
  },
  {
    "id": "V-IV-65",
    "grupo": "IV",
    "produto": "Leite evaporado",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 200 ml"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-IV-66",
    "grupo": "IV",
    "produto": "Queijo ralado",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-IV-67",
    "grupo": "IV",
    "produto": "Queijo cottage, ricota desnatado, queijo minas, requeijão desnatado e petit-suisse",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-IV-68",
    "grupo": "IV",
    "produto": "Outros queijos (ricota, semiduros, branco, requeijão, queijo cremoso, fundidos e em pasta)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa ou fatias"
  },
  {
    "id": "V-IV-69",
    "grupo": "IV",
    "produto": "Leite em pó",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 200 ml"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-IV-70",
    "grupo": "IV",
    "produto": "Sobremesas lácteas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 120,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou xícaras"
  },
  {
    "id": "V-IV-71",
    "grupo": "IV",
    "produto": "Pós para preparar sobremesas lácteas",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 120 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-IV-72",
    "grupo": "IV",
    "produto": "Pós para preparar sorvetes",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 50 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-V-73",
    "grupo": "V",
    "produto": "Almôndegas à base de carnes",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 80,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-V-74",
    "grupo": "V",
    "produto": "Anchovas em conserva",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 15,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-V-75",
    "grupo": "V",
    "produto": "Apresuntado e corned beef",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Fatias"
  },
  {
    "id": "V-V-76",
    "grupo": "V",
    "produto": "Atum, sardinha, pescado, mariscos, outros peixes em conserva com ou sem molhos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou colheres de sopa"
  },
  {
    "id": "V-V-77",
    "grupo": "V",
    "produto": "Caviar",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de chá"
  },
  {
    "id": "V-V-78",
    "grupo": "V",
    "produto": "Charque",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Frações ou pratos"
  },
  {
    "id": "V-V-79",
    "grupo": "V",
    "produto": "Hambúrguer à base de carnes",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 80,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-V-80",
    "grupo": "V",
    "produto": "Linguiça, salsicha, todos os tipos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 50,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou frações"
  },
  {
    "id": "V-V-81",
    "grupo": "V",
    "produto": "Kani-kama",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou colheres de sopa"
  },
  {
    "id": "V-V-82",
    "grupo": "V",
    "produto": "Preparações de carnes temperados, defumadas, cozidas ou não",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 100,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-V-83",
    "grupo": "V",
    "produto": "Preparações de carnes com farinhas ou empanadas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 130,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-V-84",
    "grupo": "V",
    "produto": "Embutidos, fiambre e presunto",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-V-85",
    "grupo": "V",
    "produto": "Peito de peru, blanquet",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-V-86",
    "grupo": "V",
    "produto": "Patês (presunto, fígado e bacon etc)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de chá"
  },
  {
    "id": "V-V-87",
    "grupo": "V",
    "produto": "Ovo",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade que corresponda a 1 unidade"
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VI-88",
    "grupo": "VI",
    "produto": "Óleos vegetais, todos os tipos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 13,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-89",
    "grupo": "VI",
    "produto": "Azeitona",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VI-90",
    "grupo": "VI",
    "produto": "Bacon em pedaços - defumado ou fresco",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Fatias"
  },
  {
    "id": "V-VI-91",
    "grupo": "VI",
    "produto": "Banha e gorduras animais",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-92",
    "grupo": "VI",
    "produto": "Gordura vegetal",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-93",
    "grupo": "VI",
    "produto": "Maionese e molhos à base de maionese",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 12,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-94",
    "grupo": "VI",
    "produto": "Manteiga, margarina e similares",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 10,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-95",
    "grupo": "VI",
    "produto": "Molhos para saladas à base de óleo (todos os tipos)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 13,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-96",
    "grupo": "VI",
    "produto": "Chantilly",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-97",
    "grupo": "VI",
    "produto": "Creme de leite",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 15,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-98",
    "grupo": "VI",
    "produto": "Leite de coco",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 15,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VI-99",
    "grupo": "VI",
    "produto": "Coco ralado",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 12,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de chá"
  },
  {
    "id": "V-VI-100",
    "grupo": "VI",
    "produto": "Sementes oleaginosas (misturados, cortados, picados, inteiros)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 15,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VII-101",
    "grupo": "VII",
    "produto": "Açúcar, todos os tipos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 5,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de chá"
  },
  {
    "id": "V-VII-102",
    "grupo": "VII",
    "produto": "Achocolatado em pó, pós com base de cacau, chocolate em pó e cacau em pó",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VII-103",
    "grupo": "VII",
    "produto": "Doces em corte (goiaba, marmelo, figo, batata etc)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Fatias"
  },
  {
    "id": "V-VII-104",
    "grupo": "VII",
    "produto": "Doces em pasta (abóbora, goiaba, leite, banana, mocotó)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VII-105",
    "grupo": "VII",
    "produto": "Geleias diversas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VII-106",
    "grupo": "VII",
    "produto": "Glicose de milho, mel, melado, cobertura de frutas, leite condensado e outros xaropes (cassis, groselha, framboesa, amora, guaraná etc)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VII-107",
    "grupo": "VII",
    "produto": "Pó para gelatina",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 120 g"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VII-108",
    "grupo": "VII",
    "produto": "Sobremesa de gelatina pronta",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 120,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-109",
    "grupo": "VII",
    "produto": "Frutas inteiras em conserva para adornos (cereja maraschino, framboesa)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-110",
    "grupo": "VII",
    "produto": "Balas, pirulitos e pastilhas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-111",
    "grupo": "VII",
    "produto": "Goma de mascar",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 3,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-112",
    "grupo": "VII",
    "produto": "Chocolates, bombons e similares",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 25,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou frações"
  },
  {
    "id": "V-VII-113",
    "grupo": "VII",
    "produto": "Confeitos de chocolate e drageados em geral",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 25,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou colheres de sopa"
  },
  {
    "id": "V-VII-114",
    "grupo": "VII",
    "produto": "Sorvetes de massa",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        },
        {
          "valor": 130,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Bolas ou unidades"
  },
  {
    "id": "V-VII-115",
    "grupo": "VII",
    "produto": "Sorvetes individuais",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        },
        {
          "valor": 130,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-116",
    "grupo": "VII",
    "produto": "Barra de cereais com mais de 10% de gorduras, torrones, pé de moleque e paçoca",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou frações"
  },
  {
    "id": "V-VII-117",
    "grupo": "VII",
    "produto": "Bebidas não alcoólicas, carbonadas ou não (chás, bebidas à base de soja e refrigerantes)",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 200,
          "unidade": "ml"
        }
      ]
    },
    "medidas": "Xícaras ou copos"
  },
  {
    "id": "V-VII-118",
    "grupo": "VII",
    "produto": "Pós para preparo de refresco",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 200 ml"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VII-119",
    "grupo": "VII",
    "produto": "Biscoito doce, com ou sem recheio",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-120",
    "grupo": "VII",
    "produto": "Brownies e alfajores",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-121",
    "grupo": "VII",
    "produto": "Frutas cristalizadas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou colheres de sopa"
  },
  {
    "id": "V-VII-122",
    "grupo": "VII",
    "produto": "Panetone",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 80,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-VII-123",
    "grupo": "VII",
    "produto": "Bolo com frutas",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-VII-124",
    "grupo": "VII",
    "produto": "Bolos e similares com recheio ou cobertura",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 60,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou fatias"
  },
  {
    "id": "V-VII-125",
    "grupo": "VII",
    "produto": "Pão croissant, produtos de panificação, salgados ou doces com recheio ou cobertura",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 40,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades"
  },
  {
    "id": "V-VII-126",
    "grupo": "VII",
    "produto": "Snacks à base de cereais e farinhas para petisco",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 25,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Xícaras"
  },
  {
    "id": "V-VII-127",
    "grupo": "VII",
    "produto": "Mistura para preparo de docinho, cobertura para bolos, tortas e sorvetes etc",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-128",
    "grupo": "VIII",
    "produto": "Caldo (carne, galinha, legumes etc) e pós para sopa incluindo (bori-bori, pirá caldo, shoyo)",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para 250 ml"
    },
    "medidas": "Unidades, colheres de sopa ou frações"
  },
  {
    "id": "V-VIII-129",
    "grupo": "VIII",
    "produto": "Catchup e mostarda",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 12,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-130",
    "grupo": "VIII",
    "produto": "Molhos à base de soja ou vinagre",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade que corresponda a 1 colher de sopa"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-131",
    "grupo": "VIII",
    "produto": "Molhos à base de produtos lácteos ou caldos",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade que corresponda a 2 colheres de sopa"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-132",
    "grupo": "VIII",
    "produto": "Pós para preparar molhos",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para preparar 2 colheres de sopa"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-133",
    "grupo": "VIII",
    "produto": "Misso",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 20,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-134",
    "grupo": "VIII",
    "produto": "Missoshiro",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade suficiente para 200 ml"
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-135",
    "grupo": "VIII",
    "produto": "Extrato de soja",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 30,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de sopa"
  },
  {
    "id": "V-VIII-136",
    "grupo": "VIII",
    "produto": "Pratos preparados prontos e semipronto não incluídos em outros itens da tabela",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 100,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Unidades ou frações"
  },
  {
    "id": "V-VIII-137",
    "grupo": "VIII",
    "produto": "Tempero completos",
    "porcao": {
      "tipo": "fixa",
      "valores": [
        {
          "valor": 5,
          "unidade": "g"
        }
      ]
    },
    "medidas": "Colheres de chá"
  },
  {
    "id": "V-VIII-138",
    "grupo": "VIII",
    "produto": "Bebidas alcoólicas",
    "porcao": {
      "tipo": "especial",
      "texto": "Quantidade equivalente a 10 g de etanol"
    },
    "medidas": "Unidades ou copos"
  }
];
