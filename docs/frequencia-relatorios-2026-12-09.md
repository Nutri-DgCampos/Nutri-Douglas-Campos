# Frequência dos relatórios

Implementa a SPEC "Alteração da frequência dos relatórios" (09/12/2026). Migração **048** (só amplia os tipos de aviso).

## Onde fica

A única tela em que o paciente escolhe Semanal, Quinzenal ou Mensal é o cartão **Renove seu acompanhamento nutricional**, na área do paciente. Ali ele escolhe a frequência do pedido de renovação, e é aí que "Mensal" se confundia com pagamento mensal. A SPEC foi aplicada nesse cartão.

## Paciente

- **Antes das opções:** título **Frequência dos relatórios**, a explicação aprovada e a frequência atual (a do pedido pendente ou, se não houver pedido, a do cadastro).
- **Opções com descrição:**
  - Semanal: "Você preenche um relatório a cada semana."
  - Quinzenal: "Você preenche um relatório a cada 15 dias."
  - Mensal: "Você preenche um relatório uma vez por mês."
- **Antes de salvar:** a confirmação com as opções reais, por exemplo "Você está mudando de relatórios semanais para relatórios mensais. 'Mensal' se refere aos relatórios. Confira as condições de pagamento do seu plano separadamente."
  - O botão é "Confirmar mudança na frequência dos relatórios".
  - Se a escolha for igual à atual, o botão é "Confirmar frequência dos relatórios".
  - Há "Cancelar".
- **Depois de salvar:** a tela mostra o que o servidor devolveu. Com o pedido pendente, aparece "Frequência dos relatórios pedida: X" e **Alterar frequência**, que permite trocas sucessivas. Se der erro, a tela mostra a mensagem e nada muda.

## Servidor (`/api/area-paciente/frequencia`)

- **Uma transação**, com o paciente bloqueado:
  - sem pedido pendente: cria o pedido de renovação, como o cartão já fazia;
  - com pedido pendente: troca a frequência pedida.
- **O aviso à Nutrição** sai quando o valor salvo é diferente do anterior. O anterior é a frequência do pedido pendente ou, sem pedido, a do cadastro.
  - Vai para cada nutricionista, com "Mariana alterou a frequência dos relatórios de Semanal para Mensal.", data e hora.
  - "Abrir" leva à ficha `/pacientes/{id}`.
  - Uma requisição repetida, identificada pela chave, não duplica o aviso.
- **O que não gera aviso:** cancelar, confirmar a mesma opção ou uma falha ao salvar.
- **O aviso "Solicitou a renovação do plano"**, criado junto com o pedido, continua como antes.
- **Regras que não mudam:** a frequência pedida passa a valer no próximo ciclo, quando o nutricionista publica a nova dieta, e o cadastro e o ciclo ativo não mudam na hora. Pagamento e condições comerciais seguem à parte.
- **Acesso:** só o próprio paciente da Nutrição pode alterar; o aluno só do Treino é recusado.

## Testes

- `tests/frequenciaRelatorios.test.mjs` (3): textos aprovados, confirmação e aviso.
- `tests/navegacao/frequencia1209.mjs` (19): explicação antes das opções; cancelar; falha; Semanal → Mensal → Quinzenal; mesma opção; requisição repetida; Abrir e Marcar como visto; só nutricionistas; regras preservadas; celular.
