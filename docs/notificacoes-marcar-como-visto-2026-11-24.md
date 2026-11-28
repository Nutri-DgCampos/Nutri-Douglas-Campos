# Marcar notificações como vistas sem abrir

Implementa a SPEC "Marcar notificações como vistas sem abrir", versão 1.0 de 24/11/2026. Sem migração.

## O que mudou

No painel do sino, cada aviso tem agora duas ações separadas:

| Ação | Resultado |
|---|---|
| **Abrir** | Igual a antes: marca só esse aviso como lido e leva ao conteúdo, por `/avisos/[id]`. |
| **Marcar como visto** | Grava a leitura só desse aviso e fica na mesma tela, com o painel aberto. |

**Depois que o servidor confirma**
- Somem a bolinha e o destaque de não lido.
- O contador passa a mostrar o total devolvido pelo servidor.
- No lugar do botão aparece "Visto", com ícone e texto, sem depender da cor.
- "Abrir" continua disponível, e o aviso segue no histórico.

**O que não mudou**
- Abrir o sino continua não marcando nada.
- Avisos já lidos também mostram "Visto".
- Não há "marcar todos", exclusão nem "desfazer".

**Onde vale**
- O sino aparece para a clínica nas áreas de Nutrição e de Treino, nas variantes barra (celular) e menu lateral (computador).
- Os educadores continuam sem sino na tela, como antes; não fazia parte desta entrega. Mesmo assim, a rota aceita a conta do educador.
- A área do paciente não mudou.

## Interação

- O botão fica fora do link: o clique não navega, não fecha o painel e não rola a lista.
- Enquanto grava, só aquele aviso mostra "Marcando..." e fica bloqueado. Os outros continuam livres.
- Ao concluir, o foco vai para o "Abrir" do mesmo aviso e o leitor de tela anuncia "Aviso marcado como visto."
- O conteúdo do aviso continua abrindo com o mouse. Pelo teclado, o caminho é "Abrir" (o conteúdo saiu da ordem do Tab para não haver dois links iguais seguidos).
- No celular, os dois controles ficam lado a lado, com alvo de toque maior.

## Servidor

`PATCH /api/avisos/[id]` com `{ "acao": "marcar_como_visto" }`.

**Acesso**
- Usa a guarda de sempre (`exigirProfissionalDeTreino`): confere a origem, a sessão e o perfil de profissional (clínica ou educador ativo).
- O usuário vem da sessão.
- O id precisa ser um UUID.
- Aviso inexistente e aviso de outra conta recebem a mesma resposta: 404 "Aviso não encontrado.".

**O que grava**
- Só `lido_em = coalesce(lido_em, now())`, no aviso do próprio usuário. Repetir não muda o primeiro horário.
- Qualquer outro campo enviado é ignorado.

**O que devolve**
- `{ aviso: { id, lido_em }, naoLidos }`. A contagem é a de todos os não lidos da conta, pelo número de registros e não pelo campo `quantidade`.
- Não redireciona nem consulta o destino.

**Implementação**
- `lib/servidor/avisos.ts` ganhou `marcarAvisoComoVisto`.
- A atualização é a mesma de `abrirAviso`, que continua igual por fora.
- Nada muda na pendência de origem, nos outros avisos, nas regras de criação e agrupamento, nem na fila de push.

## Estado na tela

**Estado compartilhado**
- As duas variantes do sino ficam montadas juntas e agora usam um estado único.
- Isso inclui uma só consulta a cada minuto e ao voltar para a janela.

**Respostas fora de ordem**
- Uma consulta mais antiga que outra já aplicada é descartada.
- Uma consulta que saiu antes de uma marcação confirmada é refeita.
- Assim, uma resposta antiga não traz de volta um aviso como não lido.

**Falhas**
- **Recusa do servidor (4xx):** nada mudou. O aviso continua não lido, aparece a mensagem de erro e dá para tentar de novo.
- **Resultado incerto (rede caiu ou erro 500):** a tela consulta o servidor antes de concluir. Se a leitura foi gravada, mostra "Visto"; se não foi, mostra o erro. Se nem a consulta responder, avisa que vai conferir de novo e tenta outra vez depois de 5 segundos, sem dizer que nada foi salvo.

## Testes

**`tests/navegacao/vistos1124.mjs`** (35 verificações, com dados sintéticos e sem push)

Rota:
- Idempotência e dois pedidos ao mesmo tempo.
- Mais de 30 avisos e aviso agrupado.
- Campos extras ignorados.
- Outra conta, educador, paciente, sem sessão e outra origem.

Sino:
- Barra e menu com o mesmo contador.
- Carregamento por item, foco e anúncio, teclado.
- Erro com nova tentativa, resposta perdida depois de gravar, consulta antiga atrasada.
- Duas abas e recarga.
- "Abrir".
- Área do Treino e celular.
- Pendência de origem intacta.

**Regressão:** `npm test` (170), `avisos1101`, `fumaca` e o build de produção.
