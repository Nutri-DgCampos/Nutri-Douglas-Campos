# Quatro lembretes push do relatório nutricional

Implementação da SPEC "Quatro lembretes push do relatório nutricional", versão 1.0 de 24/11/2026. Migração 040.

## O que mudou

Na semana com relatório previsto, o paciente que ainda não respondeu recebe até quatro lembretes, todos no horário de Brasília:

| Dia | Horário | Chave (final) | Situação |
|---|---|---|---|
| Segunda | 09:00 | `segunda` | já existia |
| Segunda | 18:00 | `segunda_18` | nova |
| Terça | 09:00 | `terca_09` | nova |
| Terça | 18:00 | `terca` | já existia |

**Janela de envio**
- Cada lembrete só sai dentro da sua janela: do horário, inclusive, até uma hora depois, exclusive.
- Se a janela passar, o lembrete é cancelado e não é recuperado num horário seguinte.

**O que se manteve**
- Textos por dia, tipo `lembrete_relatorio`, destino `/area-paciente/acompanhamento` e a fila existente.
- O cron (`cron/agendador.sh`) não mudou: processa a fila a cada minuto e agenda a cada 5 minutos.

**Configuração única**
- `lib/lembretesRelatorio.ts` concentra dias, horários, janelas, chaves e textos.
- O agendador (`lib/servidor/lembretesRelatorio.ts`, chamado por `/api/agendar-relatorios`) e o processador da fila (`lib/servidor/filaDeNotificacoes.ts`) usam essa mesma configuração.
- As chaves antigas continuam reconhecidas, então nada se repete na implantação.

## Quando o paciente responde

"Respondeu" significa que o relatório daquela semana foi gravado (`scheduled_week_start` do ciclo).

**Três proteções**
1. **Agendador:** não cria o lembrete se a resposta já existe.
2. **Banco (migração 040):** ao gravar o relatório, um gatilho cancela, na mesma transação, os lembretes pendentes do mesmo ciclo e da mesma semana, com as chaves antigas e as novas.
3. **Processador:** antes do push, confere de novo a resposta, o ciclo, a semana e a janela. Com vários aparelhos, confere outra vez antes de cada aparelho seguinte.

**Se a conferência falhar**
- O lembrete volta para a fila sem push e é conferido de novo na próxima tentativa, dentro da janela.

**Limites**
- Um push já entregue ao provedor não tem como ser desfeito.
- Lembretes de outra semana ou ciclo e os demais avisos do paciente não são afetados.

## Correção do plano

O aviso enviado na correção do plano (`relatorio_liberado:{ciclo}:{semana}`) continua substituindo só o lembrete de segunda às 09:00. Os outros três horários seguem normalmente.

## Testes

**`tests/lembretesRelatorio.test.mjs`**
- Horários e janelas nos instantes antes e depois de 09:00, 10:00, 18:00 e 19:00.
- Fuso do servidor.
- Chaves antigas e novas.
- Textos.

**`tests/navegacao/lembretes1124.mjs`** (21 verificações)
- Roda com o agendador e o processador reais, contra o banco local, com relógio controlado e push simulado. Conta as tentativas de envio, e não só as linhas da fila.
- Cobre todos os critérios de aceite, inclusive a falha na verificação (com a tabela de relatórios indisponível de propósito).
- Precisa de `DATABASE_URL` e de `node --experimental-transform-types`.

**Regressão**
- `npm test` (157), `fumaca`, `planoAtivo1104`, `medidas1104`, `avisos1101`, `encerramento1124` e o build de produção.

Os testes nunca enviam push de verdade.

## Implantação e conferência do cron

A migração 040 só acrescenta uma função e um gatilho.

Depois do deploy, confira numa segunda-feira com relatório previsto:
- se o cron chamou `/api/agendar-relatorios` às 18h;
- se foram criados lembretes `segunda_18` (consulta só de leitura na fila).
