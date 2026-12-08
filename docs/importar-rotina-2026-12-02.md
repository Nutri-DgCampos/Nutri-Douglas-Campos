# Importar rotina preservando alimentos

Implementa a SPEC "Importar rotina preservando alimentos da dieta nova", versão 1.0 de 02/12/2026. Não há migração: a rastreabilidade usa a coluna `dietas.origens`, que já existia.

## O que mudou para o nutricionista

Na janela **Importar rotina**, depois de escolher a dieta anterior do paciente, há três aplicações:

1. **Aplicar horários e completar refeições vazias** (padrão): os alimentos já inseridos são mantidos. Refeições vazias ou ausentes recebem os alimentos anteriores em cinza.
2. **Criar outra dieta com a rotina anterior**: abre em outra aba; a dieta aberta não muda.
3. **Substituir todo o conteúdo pela rotina anterior**: só aparece quando a dieta aberta tem conteúdo e pede uma segunda confirmação ("Substituir…" e depois "Substituir todo o conteúdo").

Na aplicação principal, a prévia mostra, para cada refeição da dieta anterior:
- a refeição da dieta aberta que vai recebê-la (lista para trocar, ou criar uma nova naquele ponto);
- o horário atual riscado e o novo, quando são diferentes;
- a ação: **Manter alimentos**, **Trazer referências em cinza**, **Criar refeição** ou **Aplicar horário** (as duas refeições sem alimentos).

Associações incertas aparecem marcadas ("Escolha o destino"), com a sugestão. "Aplicar rotina" fica bloqueado até o nutricionista escolher. Depois de aplicar, o aviso mostra o resumo real, por exemplo: "Rotina aplicada: 4 horários atualizados, 1 refeição preenchida com referências e 2 refeições criadas. Os alimentos existentes foram mantidos."

## Regra (lib/nutricao/rotina.ts)

Função pura e determinística, usada pela prévia e pela gravação no servidor; nenhuma chamada de IA.

- **Períodos:** almoço e jantar são os limites (nomes normalizados: caixa, acentos, espaços; "janta" vale como jantar). Sem limite, o período vem do nome (café, desjejum, colação, manhã → manhã; tarde → tarde; ceia, noite → noite) e da ordem da prescrição.
- **Correspondência:** almoço com almoço e jantar com jantar. No mesmo período, primeiro o nome igual, depois a ordem relativa. Nunca pela posição global e nunca de um período para outro.
- **Ambígua (pede escolha):**
  - nomes diferentes pela ordem, exceto quando os dois nomes são reconhecidos e as quantidades batem (ex.: "Lanche da manhã" e "Colação");
  - refeição principal repetida;
  - período não identificável.
- **Refeição com conteúdo** (qualquer linha com alimento, nome, sugestão, medida, quantidade, substituição ou referência anterior, em qualquer opção): só o horário válido da origem é aplicado.
- **Refeição vazia:** mantém id, nome e observação e recebe as opções da origem como referências (`referencia: true`), com identificadores novos.
- **Refeição ausente:** criada antes da próxima refeição que já tem correspondente (por exemplo, o segundo lanche antes do almoço), com nome, horário e referências da origem e sem observação.
- **Horário:** horário válido da origem substitui o atual; origem sem horário não apaga o do destino e nada é estimado.
- **Fica como está na dieta aberta:** título, objetivo, observações gerais, hidratação, peso, gasto e nutrientes acompanhados. Observações e hidratação da dieta anterior não vêm.
- Referências continuam fora dos totais, do PDF e da área do paciente até serem confirmadas pelo fluxo existente.

## Servidor (lib/servidor/rotinaDaDieta.ts)

A rota `POST /api/nutricao/dietas/[id]/importar` ganhou `previa_rotina` e `aplicar_rotina`, aceitos só para `origem.tipo = "rotina"`. `substituir` e `nova` não mudaram.

- **Prévia:** o editor grava o que estiver pendente antes; a prévia é calculada sobre o rascunho gravado e devolve a revisão e a assinatura (sha256) da dieta de origem.
- **Aplicação:** uma transação com a dieta bloqueada:
  - mesma `chave` já gravada → devolve o resultado anterior (`repetido: true`), sem aplicar de novo;
  - dieta arquivada → 409;
  - revisão diferente → 409 (`conflito: "revisao"`);
  - origem mudou → 409 (`conflito: "origem"`);
  - associação ambígua sem escolha → 400;
  - documento final passa por `validarDocumento`.
- **Rastreabilidade:** `dietas.origens` recebe origem, chave, revisão anterior e nova, assinatura, correspondências (com os ids das refeições criadas) e resumo. A auditoria clínica registra a importação.
- **Repetição:** aplicar de novo a mesma rotina sobre o resultado não duplica nada (as refeições criadas são reconhecidas pelo nome e período). Uma nova aplicação depois de editar continua possível, com outra chave.
- Só o rascunho muda: nada é enviado ao paciente e versões enviadas não mudam.

## Testes

- `tests/rotina.test.mjs` (17): critérios 1 a 11 na regra pura.
- `tests/navegacao/rotina1202.mjs` (37): o fluxo completo na tela e na API, inclusive conflitos, clique duplo, ambiguidade resolvida na prévia e celular.

## Versão 1.1 (05/12/2026): recordatório como fonte

- **Janela:** "Importar rotina" tem a escolha da fonte: **Dieta anterior do paciente** ou **Recordatório do paciente**. A falta de dieta anterior aparece só na própria fonte ("Você pode usar o recordatório do paciente") e não bloqueia a janela.
- **Lista de recordatórios:**
  - mostra a data da consulta, a situação e a data da resposta ou atualização, com o mais recente marcado;
  - estados distintos de carregando, erro (com "Tentar de novo") e lista vazia;
  - só aparecem recordatórios com algum alimento ou horário válido.
- **Trocar a fonte ou o registro:** limpa a escolha, os ajustes e a prévia, e descarta a resposta atrasada da seleção anterior.
- **As três aplicações** funcionam com o recordatório. Os textos falam em "rotina do recordatório" e nunca em "dieta anterior".
- **Conversão** (`rotinaDoRecordatorio` em `lib/nutricao/rotina.ts`):
  - usa os identificadores persistidos do recordatório, então a mesma origem gera o mesmo documento e a mesma assinatura;
  - a refeição com horário válido e sem alimento entra só com nome e horário; os placeholders ficam de fora;
  - os itens chegam em cinza (`referencia: true`) com o texto do paciente em `informado` (por exemplo, "Pão com manteiga — 2 unidades"), sem alimento da base, sem gramas e sem conversão de medida;
  - observações do recordatório não entram.
- **Texto informado pelo paciente:** `copiarOpcao` ganhou o parâmetro `manterInformado`. Só a rotina vinda do recordatório leva esse texto; a dieta anterior continua sem ele.
- **Servidor:**
  - `previa_rotina` e `aplicar_rotina` aceitam `origem.tipo = "recordatorio"`;
  - `nova` e `substituir` vindos da janela da rotina enviam `rotina: true` e uma `chave`. O pedido repetido devolve o resultado gravado (uma aba só; substituir aplicado uma vez);
  - o registro em `dietas.origens` guarda o tipo `recordatorio`;
  - o recordatório de outro paciente é recusado nas três aplicações.
- **O recordatório não muda:** conteúdo, estado e leitura ficam iguais.
- **O Importar geral do recordatório continua como antes:** só as refeições com alimentos.
- **Testes:** `tests/rotina.test.mjs` (21) e `tests/navegacao/rotina1205.mjs` (27, paciente sintético sem dieta anterior).

## Limitações

- O reconhecimento de períodos é por nomes previstos (lista em `lib/nutricao/rotina.ts`). Nomes livres sem limites reconhecíveis viram associações para o nutricionista confirmar na prévia.
- Uma refeição criada fica no lugar indicado pela sequência da origem. A ordem da dieta não é refeita pelo relógio.
