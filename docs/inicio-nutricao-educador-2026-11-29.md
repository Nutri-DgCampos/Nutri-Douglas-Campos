# Início da Nutrição e do Educador Físico

Implementa a SPEC "Início da Nutrição e do Educador Físico", versão 1.0 de 28/11/2026. Não há migração: as contagens usam as tabelas existentes.

## Nutrição: Pacientes ativos

O início da Nutrição fica em `/inicio` desde a SPEC da Home pública (`docs/home-publica-2026-11-29.md`); antes ficava em `/`.

- O cartão passou a se chamar **Pacientes ativos**. Fica na mesma posição, com o mesmo ícone.
- Conta só `patients.payment_status = 'Ativo'`, em consulta agregada no servidor (`count` com `head`, sem baixar os cadastros).
- A API genérica mantém o isolamento da clínica, que exclui alunos próprios de educadores.
- O cartão recarrega ao entrar, ao recuperar foco ou visibilidade e a cada 60 s. Em caso de falha, mostra "—".
- O clique abre `/pacientes?status=Ativo`. A lista mostra o filtro "Status: Ativo", que pode ser removido.
  - O menu Pacientes continua mostrando todos os status.
  - Valores aceitos em `?status=`: Ativo, Pendente e Cancelado.
- Relatórios, alertas, pagamentos e notificações da Nutrição não mudaram.
- Os cartões e o bloco de mensagem agora são componentes compartilhados (`components/inicio/`). O texto padrão e a confirmação da Nutrição continuam os mesmos.

## Educador: tela Início (`/treino/inicio`)

- **Cabeçalho:** "Olá, {primeiro nome}" (o nome vem da sessão, no servidor; sem nome, só "Olá"), "Aqui está o resumo dos seus alunos." e **Novo aluno**.
  - Novo aluno usa o cadastro do Treino, com o pedido de vínculo para e-mail já cadastrado.
- **Cartões:** quatro, calculados no servidor (`lib/servidor/treinoInicio.ts`) para o profissional da sessão.

| Cartão | Unidade e regra | Destino |
|---|---|---|
| Alunos ativos | Aluno distinto com `treino_vinculos.fim is null` com o educador e `patients.desativado_em is null`. Não usa `payment_status`. | `/treino?filtro=ativos` (filtro "Só ativos", removível) |
| Relatórios aguardando devolutiva | Relatório do educador com `devolutiva is null`. O rascunho não resolve. Antes de contar, fecha as semanas encerradas, como o painel faz. | `/treino#relatorios` |
| Alunos na lista de atenção | Aluno distinto de `alunosEmAtencao` (duas modalidades contam um) | `/treino#atencao` |
| Comprovantes a conferir | Contrato do educador não cancelado, com comprovante e sem confirmação | `/treino/comprovantes` (cada item abre `/treino/alunos/{id}#contratos`) |

- As pendências não são filtradas por "ativos": o histórico de um aluno desativado continua contando.
- **Atualização:** ao entrar, ao recuperar foco ou visibilidade e a cada 60 s.
- **Falha:** um indicador que falha volta como `null` sem apagar os outros. A tela mostra "—", uma mensagem curta e "Tentar de novo".

## Mensagem aos alunos

- **Rotas:** `GET` e `POST /api/treino/notificacao-personalizada`. A rota da Nutrição continua exclusiva do nutricionista.
- **Destinatários:** calculados no servidor. São as inscrições push dos alunos ativos do educador, sem repetir o mesmo aparelho.
- **Confirmação:** mostra o número de alunos e o de aparelhos.
  - Sem destinatários, avisa e não envia.
  - Aceita de 1 a 300 caracteres.
  - Um envio por profissional de cada vez (409 se já houver um em andamento).
- **Notificação:** título "🏋️ Acompanhamento de Treino", que abre `/area-paciente/treino`.
- **Resultado:** separa aparelhos aceitos pelo serviço de push e falhas, sem afirmar leitura. As inscrições expiradas (404/410) são removidas, como na Nutrição.

## Acesso, menu e entrada

- **Acesso:** as três rotas novas e a página exigem sessão, papel de educador e conta ativa (`exigirEducadorDoTreino`). O nutricionista recebe 403 nas rotas, e a página o leva a `/`.
- **Menu do educador:** "Início" (ícone de casa) antes de Alunos, no computador e no celular.
  - Alunos não fica marcado em `/treino/inicio`, `/treino/comprovantes`, `/treino/planos` nem `/treino/perfil`.
  - Os itens agora aceitam `prefixos` e `excluir`.
- **Entrada:** o educador que entra por `/` vai para `/treino/inicio`, e não mais para `/treino`.
- **Link de retorno:** um link aberto sem sessão volta a ele depois do login.
  - `proxy.ts` passa o caminho pedido no cabeçalho `x-caminho`, e os layouts levam a `/login?voltar=...`.
  - O login só aceita caminhos internos (`lib/voltar.ts`). O paciente só volta para `/area-paciente…`, e o profissional nunca vai para ela.
  - O proxy não decide acesso: as telas continuam conferindo no servidor.

## Testes

- `tests/voltar.test.mjs` (4): regra do link de retorno.
- `tests/navegacao/inicio1129.mjs` (46, só com dados sintéticos e push.invalid):
  - unidades de contagem, isolamento entre dois educadores, aluno compartilhado e status financeiro independente;
  - destinos dos cartões e menu;
  - mensagem (confirmação, validações, sem destinatários);
  - falha parcial;
  - link de retorno;
  - cartão e filtro da Nutrição;
  - celular.
