# Envio de treino e fotos pelo aluno no Módulo de Treino

Implementa a SPEC "Envio de treino e fotos pelo aluno no módulo de Treino", versão 1.0 de 04/12/2026. Migração **044** (aditiva). Envios antigos continuam valendo e não são reanalisados.

## Aluno

- **Início do aluno só do Treino:**
  - cartão "Enviar treino" (depois do primeiro envio, "Treino enviado por você"), com Anexar treino / Enviar novo treino, Colar texto, Ver análise, Tentar novamente e Ver meu treino;
  - atalho "Fotos de evolução" e item **Fotos** no menu.
- **Treinos enviados** (`/area-paciente/treinos-enviados`, nova):
  - histórico por data e nome (arquivo ou "Texto colado"), com o estado de cada envio;
  - a análise abre o envio escolhido, nunca o mais recente nem a prescrição;
  - original: abrir o arquivo ou ver o texto enviado.
- **Meu treino** continua sendo a prescrição vigente com os registros de execução. "Ver análise" e "Ver meu treino" são botões separados.
- **Mesmo cadastro nos dois módulos:** a rota é a mesma (`/api/treinos`), então o paciente vê os mesmos envios e fotos na Nutrição e no Treino.
- **Rotas liberadas ao aluno só do Treino:** `/area-paciente/fotos`, `/area-paciente/treinos-enviados` e `/area-paciente/formularios` (o atalho da anamnese do Treino já existia, mas a tela voltava ao início). Dieta, exames e o resto da Nutrição continuam bloqueados.

## Envio e leitura

- **Formatos e limites, conferidos também no servidor:** PDF, JPG/PNG, DOCX, XLSX e TXT; até 20 MB por arquivo; até 30.000 caracteres para texto colado. O arquivo precisa estar na pasta do próprio aluno.
- **Cada envio é um registro novo:** os anteriores ficam. O mesmo arquivo reenviado (requisição repetida) não vira outro envio.
- **Leitura depois da resposta:** a leitura roda com `after()` do Next, suportado no servidor Node/Docker.
  - Cada leitura reserva uma tentativa (`tentativa`, `processando_desde`). Clique duplo ou nova tentativa durante a leitura devolvem 409, sem nova leitura.
  - O resultado só grava se ainda for a última tentativa: resposta atrasada não sobrescreve a nova.
  - Leitura parada há mais de 10 minutos (servidor reiniciado) aparece como "Leitura interrompida" e pode ser refeita.
- **Estados:** pendente, processando, concluído e falhou. Uma falha não apaga o arquivo; "Tentar novamente" relê sem novo upload. Os logs de erro trazem só o identificador e a mensagem.
- **IA:** mesmas instruções e regras de estimativa da Nutrição.
  - O texto do pedido só muda a identificação de quem enviou ("aluno do acompanhamento de treino") quando o envio veio da área do Treino.
  - Campos novos na leitura: `repeticoes_faixa` (faixa escrita no original), `lacunas` e `dias_estimados`.
  - O editor do profissional (importação T4a) não muda.
- `IA_SIMULADA=1` (fora de produção) também vale para esta leitura, para os testes.

## Volume e kcal (lib/treino.ts)

- **Volume:** `volumeDoExercicio`, `analiseDoVolume` e `kcalDaAnalise`, com a mesma conta de `volumePorGrupo`. Exemplo: 3 × 10 × 20 kg = 30 repetições e 600 kg de volume de carga.
- **Dado ausente:** fica "não informado" e o total, parcial (*).
- **Faixa de repetições:** total aproximado (≈), usando a média como hoje.
- **Gasto calórico estimado:** por sessão e na semana; parcial quando falta estimativa em alguma sessão. O texto deixa claro que é estimativa da leitura, e não gasto medido nem calorias informadas nos registros.
- **Peso** (`pesoDoAluno`), gravado com a análise (`peso_usado`, `peso_origem`, `peso_data`):
  - **Paciente da Nutrição:** a regra de antes (último relatório semanal, depois o peso inicial do cadastro). Só na falta dos dois, a avaliação física.
  - **Aluno só do Treino:** a avaliação física finalizada mais recente, depois o cadastro.
  - Sem peso, a análise diz isso. Nada é inferido das fotos; as fotos não vão para a IA.

## Prescrição do profissional

- `publicarPrescricaoExterna` deixou de publicar o anexo quando o aluno tem prescrição de musculação do profissional publicada e não arquivada (inclusive de plano vencido): o envio fica só com a análise. Assim, o anexo não substitui o programa, não arquiva nada, não mexe nos registros e não contorna o bloqueio por plano vencido.
- Sem prescrição do profissional (o fluxo da Nutrição), a regra é a de antes: o treino lido vale como prescrição externa.

## Fotos

- **Mesma tela e mesma tabela** (`fotos_evolucao`). Para o aluno do Treino, título "Fotos de evolução" e o aviso "Foto enviada ao seu profissional.".
- **Formatos e tamanho:** JPG, PNG ou WEBP, até 10 MB (na tela e no servidor). Uma, duas ou três posições.
- **Uma foto por posição e por dia:** a repetida recebe 409 e a anterior fica; trocar exige excluir. Outra data adiciona outro conjunto.
- **Rótulos:** "Frente", "Lado" e "Costas", iguais aos da Nutrição.
- **Permissões de arquivo:** o aluno só do Treino grava e lê `treinos` e `fotos` na própria pasta. `exames` ficou bloqueado também na leitura, que antes era permitida.
- **Rota `/api/fotos`:** aceita o aluno só do Treino, com o cadastro tirado da sessão.

## Profissional

- **Ficha do aluno no Treino:** "Treinos enviados pelo aluno" com escolha do envio, original, texto, análise, volume, kcal, peso usado e "Ler novamente". O aviso informa se o envio não substitui o treino vigente.
- **API:** `GET /api/treino/alunos/[id]` devolve `envios` (o campo `treino`, que é o mais recente, continua).
- **Fotos novas** aparecem no Comparativo do Treino pelas rotas protegidas de antes. O educador sem vínculo recebe 404 na ficha, na reanálise, nas fotos e no arquivo.

## Renovação

O cartão de encerramento do plano (sete dias finais) tem o atalho "Atualizar treino e fotos", marcado como opcional. Não é condição para renovar e não dispara push.

## Testes

- `tests/treinoEnviado.test.mjs` (5): volumes, 600 kg, dados ausentes, faixa e kcal parcial.
- `tests/navegacao/treinoEnvio1204.mjs` (63): ciclo completo com IA simulada, no celular e no computador.

## Limitações

- Conferir em aparelho real a escolha de arquivo e de foto (Android e iPhone).
- A recuperação de uma leitura interrompida não é automática: o aluno ou o profissional toca em "Tentar novamente".
