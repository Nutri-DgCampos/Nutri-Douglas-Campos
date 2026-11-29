# Fontes normativas do Módulo Tabela Nutricional

As fontes foram consultadas e baixadas em **28/11/2026**, com a autorização I1 do cliente (docs/melhorias-2026-11-01.md, seção 4).

Os originais estão em `docs/rotulagem/fontes/`. Ao lado de cada original há o texto extraído (`.txt`), que serviu de base para o catálogo normativo. O texto foi extraído por `html_para_texto.py`, um conversor HTML→texto que mantém as tabelas como linhas separadas por `|`.

## Atos

| Ato | Situação no AnvisaLegis | Arquivo | SHA-256 do original |
|---|---|---|---|
| RDC 429, de 08/10/2020 (rotulagem nutricional) | "Vigente com Alterações". O texto consolidado inclui as RDC 460/2020, 729/2022, 819/2023 e 976/2025 | `rdc429-2020.html` | `eab3dd4dce2085f789e037306714b42ba2403fcf418b6147323b19873ef5fa74` |
| IN 75, de 08/10/2020 (requisitos técnicos) | "Vigente com Alterações". Inclui as retificações de 13/10/2022 e 17/05/2024 e a RDC 460/2020 (Anexo XVI, item 19) | `in75-2020.html` | `79371f6e0815d01286b2a0e68df3994f26b7e2b40673340d25d66461967eff3f` |
| RDC 727, de 01/07/2022 (rotulagem geral) | Texto consolidado (seqAto 002) | `rdc727-2022.html` | `0e2e25db25b7de2521b93f981ba0576da3a5a562bca7ec5accb9753d8bf1ee98` |
| Lei 10.674, de 16/05/2003 (glúten) | Planalto | `lei10674-2003.htm` | `3b0d4cdf87b28742c50fd4bf8f9de4c01f12a88f2686d75ae1cd7bd75e1d9a1b` |

## Endereços

- **RDC 429/2020:** https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=9434&cod_modulo=310&numeroAto=00000429&orgao=RDC%2FDC%2FANVISA%2FMS&seqAto=000&tipo=RDC&valorAno=2020
- **IN 75/2020:** https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=9431&cod_modulo=310&link=S&numeroAto=00000075&orgao=DC%2FANVISA%2FMS&seqAto=000&tipo=INM&valorAno=2020
- **RDC 727/2022:** https://anvisalegis.datalegis.net/action/ActionDatalegis.php?acao=abrirTextoAto&cod_menu=8542&cod_modulo=310&link=S&numeroAto=00000727&orgao=RDC%2FDC%2FANVISA%2FMS&seqAto=002&tipo=RDC&valorAno=2022
- **Lei 10.674/2003:** https://www.planalto.gov.br/ccivil_03/leis/2003/l10.674.htm
- **Imagens dos anexos da IN 75:** https://anexosportal.datalegis.net/imagens/<número>, guardadas em `in75-imagens/`.

## Imagens dos anexos da IN 75

Os modelos gráficos não vêm como texto, só como imagem:

| Anexo | Conteúdo | Arquivos |
|---|---|---|
| IX | Modelos da tabela: vertical, horizontal, vertical quebrado, horizontal quebrado e agregado | `1881706`, `1881704`, `1881703`, `1881702`, `1881705` (`.png`) |
| XIII | Modelo linear | `1881725.jpeg` |
| XVII | Modelos da lupa, itens 1 a 7 (todas as combinações de nutrientes, em cada disposição) | `1881694` a `1881700` (`.png`) |

Os hashes de cada imagem estão no fim deste documento.

## Fonte de composição

**TACO, 4ª edição revisada e ampliada** (NEPA/UNICAMP, 2011). PDF de https://www.nepa.unicamp.br/wp-content/uploads/sites/27/2023/10/taco_4_edicao_ampliada_e_revisada.pdf. O mesmo arquivo está em cfn.org.br. SHA-256 começando por `2002aec5615b5b1395aa`.

O PDF não foi copiado para o repositório; ficam a referência e os trechos usados:
- **Metodologia analítica, p. 13:** "Os valores de carboidratos incluem a fibra alimentar total." Por isso, na rotulagem, carboidratos = carboidrato da TACO menos a fibra.
- **Legendas, p. 64 e 97:** "Tr" é valor positivo, arredondado para baixo ou abaixo do limite de quantificação. Por isso o cálculo trata o traço como um intervalo, e não como zero.

## O que não foi adotado

- **Consulta Pública 1.400/2026:** é proposta. Não é norma vigente e não substitui a RDC 727/2022.
- **Perguntas e respostas da ANVISA:** material interpretativo, não consultado nesta versão.

## Onde cada regra está no código

Os parâmetros estão em `lib/rotulagem/normas/catalogo.ts`, cada um com ato e dispositivo. Versão: `anvisa-2026-11-28.1`.

| Regra | Arquivo | Origem |
|---|---|---|
| Arredondamento, %VD e porções por embalagem | `arredondamento.ts` | Anexos III e VI |
| Porções | `porcoes.ts` | Gerado do texto do Anexo V por `scripts/rotulagem/extrair-porcoes.mjs` |

Os testes em `tests/rotulagemNormas.test.mjs` usam resultados escritos à mão a partir dos textos.

## Hashes das imagens

```
5c4c08e5bfaf1ff67ffd3389e7bcb57c1b546e44140c7ca128c4d805f580add7  1881694.png
94f3d1344dec5033f72f2f7aa5d82175c5da1b722513c023a55eda9886c9a467  1881695.png
0fa805ce49232ce21a466f00652cdb0de9d19d0f8faaf4436b4ac96600305dff  1881696.png
ce511625a7b8b66c9cdf751649809b1c684d39e733e2d16416f2e4df91984bb8  1881697.png
e0fe8eb9a74c0cfa3baca7930c53a74a3017e696af2b99072ef51aa80854f96a  1881698.png
3e4e00ca63da1256ad5973269b86359a141a3ea5af086c745ff145fa6dfcb689  1881699.png
0da101df60d62d637d32048d519eb0ca39f0a8fc1702f8b2ec7438831cf7c7c3  1881700.png
fe3c43c387acaa2657d01a09ce7ba2b962070a1278d3e267eac991d410200476  1881702.png
14f26973e94845e5314278f9b00f4c705e3a20d5c5d1a2fa053df02292105bc5  1881703.png
758ce839609fc52960df9b57e59f211f8496f7e6dc352f7e7f1e764ebd752b31  1881704.png
53080077a7e519ae1b4b7639934924386ade50671c1c45387db3dd36013f9b57  1881705.png
ce51f5e93c585b233ad3108bd78dd25798b3ea17ebf22743e1ba1f397129f133  1881706.png
a30824b628df03ea0b4fde42709f36c583013af997b4ec7f5e580c87f61677e3  1881725.jpeg
```
