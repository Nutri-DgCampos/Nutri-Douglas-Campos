# Módulo Tabela Nutricional

Implementa a SPEC "Implementação completa do Módulo Tabela Nutricional", versão 1.0 de 24/11/2026. Reaproveita as decisões I1 a I4 de `docs/melhorias-2026-11-01.md` e executa as etapas R1 a R5. Migração 042, que só acrescenta. Fontes normativas em `docs/rotulagem/FONTES.md`.

## O que foi implementado

### Menu e acesso
- O menu lateral e o menu "Mais" do celular ganharam o item **"Módulo Tabela Nutricional"**, entre "Módulo de Nutrição" e "Módulo de Treino", com destaque quando aberto.
- A rota é `/tabela-nutricional` e funciona pelo menu, por URL direta e ao recarregar a página.
- Páginas: só o nutricionista entra (o layout de `(nutricionista)` decide no servidor); paciente e educador são redirecionados.
- APIs: exigem o nutricionista. A API genérica `/api/dados` não conhece as tabelas novas.
- PDFs: só pela rota autenticada.

### Clientes e receitas (R1)
- **Cliente comercial opcional:** nome ou razão social, documento e contatos, sem histórico clínico. Arquivar não apaga nada.
- **Receita:** cada uma guarda:
  - nome, cliente e descrição/preparo;
  - enquadramento e sólido (g) ou líquido (ml);
  - ingredientes da base (TACO e alimentos próprios) ou água;
  - quantidade em g, ml ou medida caseira da base;
  - densidade com fonte, quando a conversão g↔ml for necessária (1 g nunca vale 1 ml por padrão);
  - rendimento final medido, porção, medida caseira, conteúdo da embalagem e área do painel principal;
  - lista de ingredientes (nome, subingredientes e aditivos), alergênicos, glúten, lactose e layout.
- **Gravação:**
  - salvamento automático, com controle de revisão (edição em outra janela dá conflito e nada se perde);
  - validação completa no servidor (números finitos, limites, opções).
- **Operações:** duplicar, arquivar e reativar. A tela inicial tem busca e filtros por cliente e situação.

### Composição e lacunas (seção 4)
Cada valor é **valor** (inclusive zero informado), **traço** ou **indisponível**:
- **Traço da TACO:** vira intervalo de 0 até o teto da legenda (pp. 64 e 97). Traço manual sem teto fica indisponível.
- **Carboidratos da TACO:** carboidrato menos fibra, porque o carboidrato da TACO inclui a fibra (p. 13). Em alimento próprio, o profissional confirma se inclui.
- **Gorduras trans:** soma de 18:1t e 18:2t. Se faltar um dos dois, fica indisponível.
- **Açúcares totais e adicionados:** a base não tem. Entram só por complemento com fonte. Um checkbox não informa quantidade.
- **Complementos:** valem só para a formulação, com fonte e justificativa. A base de alimentos não muda (o teste confere).
- **Matriz de pendências:** aparece por ingrediente e nutriente. Indisponível nunca vira soma parcial.

### Motor de cálculo (R2)
Arquivo `lib/rotulagem/calculo.ts`. É a mesma função para a prévia e a emissão, executada no servidor.
- **Totais:** são intervalos. A célula só é declarada se os dois extremos arredondam igual; senão fica pendente.
- **Rendimento por perda só de água (I3):**
  - por 100 = N × 100 / Y;
  - por porção = N × P / Y;
  - sem fatores de retenção.
- **Arredondamento:** só na declaração (Anexo III).
- **Não significativos:** pelo Anexo IV, por 100 **e** por porção, com as condições de carboidratos, açúcares e gorduras.
- **Açúcares adicionados:** só zeram com os quatro critérios do Anexo XX confirmados.
- **Energia:** calculada dos valores arredondados (RDC 429, art. 32, § 1º). A fibra solúvel entra com fator 2; desconhecida, vira intervalo de 0 até a fibra total.
- **%VD:** sobre o valor arredondado da porção (art. 12), com os VDR do Anexo II. Sem VDR, a célula fica vazia.
- **Lupa:** avaliada por 100 g ou ml com os valores completos (art. 19). Ver o enquadramento abaixo.
- **Memória técnica:** composição de entrada, conversões, contribuições, totais, rendimento, valores antes e depois da apresentação, fórmula da energia e versão do catálogo.

### Enquadramento e declarações (R3)
- **Porção (Anexo V):** os 138 itens foram extraídos do texto oficial. O profissional escolhe entre:
  - a porção do Anexo V;
  - um alimento comparável (art. 9º, VIII), com justificativa;
  - embalagem individual (art. 9º, I), quando o conteúdo é de até duas porções;
  - porção por unidade (1 ovo, 1 colher), com valor e justificativa.
- **Porções por embalagem:** pelo Anexo VI.
- **Lupa:**
  - **Avaliação:** acima do limite, abaixo, pendente ou não se aplica.
  - **Vedações:** as do Anexo XVI, inclusive a condicional dos itens 1 a 6 (art. 18, § 2º).
  - **Opcional:** nos casos do art. 18, § 3º.
  - **Painel:** exige a área do painel principal.
- **Lista de ingredientes (RDC 727, arts. 11 e 12):**
  - ordem decrescente na formulação;
  - aditivos no fim, com função e nome ou INS;
  - ingredientes compostos com subingredientes;
  - água evaporada fora da lista;
  - conferência obrigatória.
- **Alergênicos:**
  - os 18 do Anexo III da RDC 727, com trigo, centeio, cevada e aveia separados;
  - cada um com estado e fonte;
  - "pode conter" exige o Programa de Controle de Alergênicos;
  - crustáceos exigem as espécies;
  - a frase única "ALÉRGICOS: ..." é gerada a partir disso.
- **Glúten (Lei 10.674) e lactose (RDC 727, art. 18):** "contém" ou "não contém", com fonte. Nada é deduzido da base.
- **Fora do escopo validado:** os produtos com regras especiais ficam marcados e não recebem rótulo final:
  - suplementos e fórmulas infantis e enterais;
  - fins especiais e erros inatos;
  - bebidas alcoólicas, aditivos e destinação industrial;
  - produtos que exigem preparo, embalagens múltiplas distintas e sal;
  - enriquecidos e produtos com alegações.
- **Alegações nutricionais:** não são oferecidas.

### PDF, versões e histórico (R4)
- **Prévia em PDF:**
  - usa o mesmo motor e o mesmo layout da emissão;
  - com pendências, sai marcada "RASCUNHO — DADOS PENDENTES" fora da arte (sem marca-d'água).
- **Etiqueta:**
  - página com a largura escolhida (padrão 70 mm) e tabela no modelo vertical (Anexos IX e XII);
  - 10 pt no título e 8 pt no restante, todas as linhas com a mesma altura, preto sobre branco;
  - se não couber, a emissão é recusada, com a largura necessária. No teste, a tabela-padrão precisa de 64 mm: cabe em 70 mm e não cabe em 40 mm.
- **Lupa:**
  - em vetor, com a geometria do Anexo XVIII: Y = altura do "A"; Z = largura visível do "I"; módulos de 3Y × 8Y; borda de 1Z; margens de 2Z; lupa inclinada 30°;
  - em Liberation Sans Narrow negrito (equivalente livre da Arial Narrow; ver "Fontes tipográficas");
  - tamanho da fonte pela ocupação mínima do painel, dentro dos limites da faixa.
- **A4:** número de cópias, margens, espaçamento e marcas de corte opcionais fora da arte. Quebra de página pela altura real. Imprimir a 100%.
- **Outras páginas do PDF:**
  - lista de ingredientes e advertências, com altura mínima de 2 mm (1 mm com painel até 100 cm²);
  - aviso de que a etiqueta não é o rótulo completo;
  - memória técnica.
- **Finalizar:** acontece numa única transação:
  1. trava a receita e confere a revisão;
  2. recalcula e exige zero pendências e a conferência do nutricionista;
  3. gera o PDF e grava o arquivo em pasta privada (`<ARQUIVOS_DIR>/rotulagem/<receita>/`, sem sobrescrever);
  4. registra a versão com o hash.
- **Falhas e duplo clique:**
  - falhou o arquivo, não há versão;
  - falhou o registro, o arquivo é apagado;
  - duplo clique devolve a mesma versão.
- **Versão imutável:** um gatilho no banco garante que só a situação muda (emitida, substituída ou revogada).
- **Versão nova:** a anterior passa a "substituída".
- **Revogar:** pede motivo e preserva o registro e o PDF.
- **Reimpressão:** entrega o mesmo arquivo, conferido pelo hash.

### Fontes tipográficas
A norma exige Arial ou Helvetica na tabela e **Arial Narrow** na lupa. Decisão do cliente (29/11/2026):
- **Tabela, lista e textos:** Helvetica, fonte padrão do PDF (Base 14): não é embutida e não depende de arquivo licenciado. As larguras vêm das métricas AFM do próprio gerador de PDF.
- **Lupa:** Liberation Sans Narrow Bold 1.07.5, clone métrico livre da Arial Narrow (larguras idênticas; altura do "A" cerca de 4% menor, medida pelo cálculo da lupa). O arquivo e a licença (GPL v2 com exceção de incorporação em documentos) estão em `lib/rotulagem/fontes/`, e o build os leva ao servidor (`outputFileTracingIncludes`).
- **Aviso:** como a lupa não usa a Arial Narrow exigida, todas as páginas do PDF trazem no rodapé, fora da arte: "Não pode ser comercializado devido à fonte da lupa (Arial) não estar de acordo com a ANVISA."
- `ROTULAGEM_FONTES_DIR` não é mais usada.

## Testes

**`tests/rotulagemNormas.test.mjs`** (7)
- Anexo III, %VD e Anexo VI.
- Limites dos Anexos IV e XV.
- Anexo V conferido contra o texto.

**`tests/rotulagemCalculo.test.mjs`** (10)
- Caso numérico da SPEC.
- Lacunas, traço e não significativos.
- Açúcares e o Anexo XX.
- Energia e fibra solúvel.
- Lupa nos limites, abaixo, igual e acima, para sólido e líquido.
- Vedações, rendimento e embalagem.

**`tests/rotulagemComposicao.test.mjs`** (8)
- TACO: carboidrato menos fibra, teto do traço, trans.
- Complementos e água.
- Geometria da lupa.

**`tests/navegacao/rotulagem1124.mjs`** (48 verificações, com dados sintéticos)
- Menu e rota.
- Clientes e receitas, conflito de revisão, validação.
- Caso da SPEC de ponta a ponta.
- Finalização, duplo clique, imutabilidade, reimpressão idêntica.
- Alteração posterior que não muda a versão, substituição e revogação.
- 40 mm recusado, A4 com 12 cópias.
- Conversões, medida caseira e densidade.
- Lupa num líquido, rascunho com pendências, fora do escopo.
- Duplicar e arquivar.
- Autorização: paciente, educador e sem sessão.
- Celular.
- O PDF é medido com o pdf.js: 70 mm, fontes TrueType embutidas, páginas e textos.

**`tests/navegacao/renderizarPdf.mjs`**
- Renderiza uma página de PDF em PNG, para conferência visual.

**Regressão**
- `npm test` (195), `fumaca` e o build de produção.

## Implantação

1. Deploy normal. A migração 042 cria as três tabelas e o gatilho.
2. Desde 29/11/2026 não é preciso copiar fontes: a Helvetica é padrão do PDF e a fonte da lupa vai no build.

## Limites desta versão

**Modelos e declarações**
- Só o modelo vertical. Ficam de fora:
  - os modelos horizontal, quebrado, agregado e linear;
  - a declaração simplificada (Anexo X);
  - vitaminas e minerais.
- Não há alegações nutricionais.

**Lupa**
- A lupa é gerada na disposição vertical, uma das mostradas no Anexo XVII.

**Escopo do produto**
- Alimentos que requerem preparo e os demais produtos com regras especiais ficam fora do escopo validado.

**Tipografia**
- A lupa usa uma fonte equivalente à Arial Narrow, e não a própria: o PDF traz o aviso de que não pode ser comercializado. Para uso comercial, seria preciso a Arial Narrow licenciada.

**Natureza do resultado**
- O sistema não certifica o produto perante a ANVISA.
- A etiqueta nutricional não substitui o rótulo completo.

## Implementado, validado e publicado

- **Implementado e validado localmente:** tudo acima. Os testes passam e o PDF foi medido e conferido visualmente.
- **Migração 042:** aplicada só no banco local.
- **Publicado:** nada até o deploy.
