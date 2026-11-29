# Semana atual no ciclo de acompanhamento

Implementa a SPEC "Semana atual no ciclo de acompanhamento", versão 1.0 de 29/11/2026. É só apresentação: não há migração, e nada muda nas datas, no `cycle_number`, na agenda de relatórios ou nas regras financeiras.

## Na ficha do paciente

O cartão "Ciclo de acompanhamento" (`components/nutricao/CartaoDoCiclo.tsx`) deixou de mostrar "Ciclo {cycle_number}". Agora mostra:
- **Semana N** do período vigente: `piso(dias desde start_date / 7) + 1`.
  - A troca é a cada 7 dias desde o início, e não na segunda-feira.
  - O dia é o de Brasília.
- **Tempo até o término**, contado até `end_date` sem somar um dia, com singular e plural.
  - Com menos de uma semana, só dias.
  - No último dia, "Termina hoje".
- **Datas** de início e término.
- **Selo** de situação.

## Estados especiais

| Situação | O que aparece |
|---|---|
| Depois do término | "Prazo do ciclo encerrado" (a semana não continua crescendo) |
| Início futuro | "Início previsto em DD/MM/AAAA" |
| Sem ciclo | "Sem acompanhamento vigente" |
| Datas inválidas | "Não foi possível calcular a semana" |
| Falha de consulta | Erro com "Tentar de novo" (não vira "sem ciclo") |

## Renovação e cadastro retroativo

- **Renovação:** o novo ciclo começa na Semana 1 pela própria `start_date`, seja qual for o `cycle_number`.
- **Cadastro retroativo:** usa a `start_date` já gravada, sem somar outra vez as semanas concluídas.

## Atualização

O cartão se atualiza ao abrir a ficha, ao voltar para a aba e a cada 60 segundos com a tela visível. A virada do dia em Brasília entra na primeira atualização seguinte.

## Código

A regra é pura, em `lib/semanaDoAcompanhamento.ts`. Ela reaprovita `diferencaEmDias` de `lib/cronograma.ts` sem mudar a função compartilhada `semanaDoCiclo`.

## Testes

- **`tests/semanaDoAcompanhamento.test.mjs`** (6):
  - limites de 7 dias e início no meio da semana;
  - exemplo da SPEC;
  - singular e plural;
  - estados especiais e renovação;
  - fuso do servidor.
- **`tests/navegacao/semana1129.mjs`** (8, com dados sintéticos): estados na tela, falha de consulta e celular.
