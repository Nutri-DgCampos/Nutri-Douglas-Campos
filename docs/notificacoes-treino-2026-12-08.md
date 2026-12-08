# Central de notificações do Módulo de Treino

Parte 2 da SPEC "Protocolos de dobras cutâneas e notificações do Treino" (08/12/2026). Migração **046** (só amplia a lista de tipos de aviso).

## O que o educador vê

- **Barra lateral:** "Notificações", com sino e contador de não lidas, igual à da Nutrição (mesmo componente, `SinoDeAvisos`). No celular, o sino fica na barra superior.
- **Lista:** aluno, evento, data e hora e o indicador de aviso novo. Ações:
  - **Abrir:** leva ao registro e marca só aquele aviso como lido, como na Nutrição (`/avisos/[id]`);
  - **Marcar como visto:** reduz o contador e mantém o item no histórico como "Visto".
- **Configurar:** leva a `/treino/configuracoes/notificacoes`, com as mesmas preferências da Nutrição ("Ativar alertas neste aparelho" e aparelhos cadastrados). O conteúdo virou o componente `NotificacoesDoProfissional`, usado pelos dois módulos.
- **Estados da lista:** carregando, vazio e, agora também, erro com "Tentar de novo" (vale para a Nutrição).

## Eventos

| Evento | Quando | Destino | Duplicação |
|---|---|---|---|
| Anamnese de treino respondida | Gatilho `aviso_anamnese` (migração 036), quando `respondido_em` é gravado. Rascunho e preenchimento em andamento não avisam. | `/treino/alunos/{aluno}/anamnese/{anamnese}` (ficha respondida) | `dedup_key` por anamnese, resposta e destinatário |
| Relatório semanal de treino | `fecharSemanas` (agendador e telas do Treino), ao criar o relatório da última semana fechada. Semanas recuperadas não avisam. | `/treino/relatorios/{relatório}` | Um aviso por relatório e destinatário; reprocessar não cria outro |

Os avisos que já existiam para o educador (desconforto, vínculo, renovação, pagamento e encerramento do plano) aparecem na mesma central, com o mesmo push.

## Autorização (no servidor)

- A lista, o contador, a marcação e a abertura são da conta conectada: a leitura é individual por profissional.
- **Educador:** só vê avisos de alunos com vínculo ativo com ele. Se o vínculo for encerrado, o aviso some da lista e do contador, e marcar ou abrir passa a ser recusado (a abertura não leva ao registro). Continuam visíveis o aviso sem aluno e o de pedido de vínculo (a resposta ao pedido trata de um aluno ainda sem vínculo).
- **Administrador (nutricionista):** sem mudança.

## Testes

- `tests/navegacao/notificacoesTreino1208.mjs` (24): educador sintético, anamnese respondida, relatório semanal, marcar como visto, reabrir a página, leitura individual, vínculo encerrado, Configurar, Nutrição como antes e celular.
