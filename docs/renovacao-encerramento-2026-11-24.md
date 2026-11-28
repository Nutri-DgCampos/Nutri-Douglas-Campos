# Renovação e encerramento da Nutrição e do Treino

Implementação da SPEC "Fluxo de renovação e encerramento da Nutrição e do Treino", versão 1.0 de 24/11/2026. Migração 039.

## Base e divergências

A SPEC analisou a revisão `04ba4f1`, a mesma do `main` no início desta implementação. A análise conferiu com o código:

- o aviso de "último relatório" usava a semana 4 fixa;
- a renovação ficava num cartão separado do relatório;
- não havia etapa de decisão no encerramento.

Não houve divergência entre a SPEC e o código.

## Parâmetros operacionais adotados (ajustáveis)

São os propostos na SPEC:

- **Treino, observações:** opcionais, até 5.000 caracteres, com contador.
- **Treino, decisão:** obrigatória e sem opção marcada de início.
- **Treino, janela:** os sete dias corridos finais do contrato, contando o vencimento (fuso de Brasília). Depois do vencimento, o formulário continua disponível enquanto não houver contrato seguinte com o mesmo profissional.
- **Nutrição:** a intenção é salva ao escolher e concluída com o envio do relatório. No Treino, observações e decisão vão juntas.
- **Nenhuma escolha de plano, frequência ou preço:** a renovação da Nutrição repete a frequência do ciclo; a do Treino usa o plano do contrato, ou "condições a confirmar" quando ele foi arquivado.

## Nutrição

**Quando aparece**
- A etapa aparece quando o último relatório previsto do ciclo está disponível: o 4º no semanal, o 2º no quinzenal e o único no mensal.
- O momento vem do calendário real (`segundasPrevistas`), pela janela de segunda e terça ou por uma liberação excepcional.
- A mensagem "Este é seu último relatório" também passou a seguir o último item do calendário.

**Tela inicial**
- Mostra a data real de encerramento (`end_date`) e dois botões de mesmo destaque.
- O botão "Preencher relatório" só aparece depois da escolha.
- Quando o salvamento é confirmado, o relatório abre. Se falhar, a tela continua na escolha, com a mensagem de erro.
- Na etapa final, o cartão de renovação antecipada dá lugar à pergunta.

**Formulário**
- O acesso direto pela URL também mostra a escolha antes do formulário.
- Com a escolha salva, o formulário mostra o aviso de encerramento e a escolha registrada, que pode ser trocada até o envio.
- Ao reabrir, a escolha é recuperada e a pergunta não se repete.

**Servidor**
- Rota `/api/area-paciente/nutricao/encerramento` (GET e PUT). O ciclo é sempre o ativo do paciente; o servidor não confia em identificadores enviados pela tela.
- Gravação idempotente: uma linha por ciclo em `nutricao_encerramentos`.
- O banco recusa o último relatório sem decisão (`nutricao_relatorio_permitido`, aplicada nas permissões da API).

**Envio do último relatório**
- Um gatilho conclui a decisão na mesma transação do relatório.
- **Renovar:** cria um pedido em `renewal_requests`, com o ciclo, a frequência e o último peso. Se já houver um pedido pendente do mesmo ciclo, ele é associado e nenhum outro é criado. Trocar a escolha antes do envio não gera pedido.
- **Não renovar:** cria o aviso "Enviou o último relatório e não deseja renovar".

**Nutricionista**
- Vê a decisão na página do relatório.
- Vê também a nova seção "Último relatório sem renovação" em Alertas, com os últimos 60 dias.

**Antes da implantação**
- Ciclos e relatórios anteriores não exigem nenhuma resposta retroativa.

## Treino

**Para o aluno**
- O cartão "Encerramento do plano de treino" aparece na tela inicial do aluno, em "Meu treino" e na tela inicial do paciente da Nutrição que tem contrato.
- Observações e decisão ficam na mesma tela. Sem decisão, o envio não acontece e o texto é mantido.
- Um rascunho local guarda o texto no aparelho, sem ser apresentado como salvo.

**Unicidade e repetição**
- Há um formulário por contrato. Várias modalidades no mesmo contrato não multiplicam a pergunta.
- Com dois profissionais, cada formulário identifica o seu.
- Repetir o mesmo envio não duplica nada.
- Trocar a decisão depois do envio é recusado; a correção fica com o profissional.

**Renovar**
- Cria um pedido em `treino_renovacoes`, ou associa o pedido pendente do mesmo profissional.
- Plano arquivado: o pedido sai sem plano, como "condições a confirmar".
- O aviso `encerramento_treino` vai só para o profissional do contrato e é gravado na mesma transação.

**Profissional**
- Na ficha (Plano e pagamento), vê a decisão, a data e o texto como texto simples.
- Quando o aluno não escreveu nada, aparece "Observações não informadas".

**O que não muda**
- Os relatórios semanais automáticos continuam como estavam.
- Nada libera treino bloqueado, renova, cobra ou cancela.

## Testes

- `tests/encerramento.test.mjs`: janela do Treino, observações e mensagem do último relatório.
- `tests/navegacao/encerramento1124.mjs`: 38 verificações. Inclui a regra da última semana no banco comparada com `lib/cronograma.ts` em 252 combinações, os dois fluxos de ponta a ponta, a ausência de duplicação, a recusa no servidor e as permissões.
- Regressão: `npm test` (152 testes), `fumaca`, `treinoT8`, `planoAtivo1104`, `medidas1104` e `avisos1101`.

## Implantação

A migração 039 só acrescenta tabelas, funções, um gatilho e dois tipos de aviso. O `deploy.sh` a aplica.
