# Testes de navegação (Playwright)

Rodam contra o servidor de desenvolvimento local (`next dev -p 3100`, com `IA_SIMULADA=1`) e o banco local do Docker, usando os usuários de teste locais (`teste.nutri@local.test` e `teste.paciente@local.test`, que só existem no banco de desenvolvimento).

Precisam do `playwright-core` e do Microsoft Edge instalados (o pacote não faz parte das dependências do app):

```
npm install --no-save playwright-core
node tests/navegacao/fumaca.mjs
node tests/navegacao/encerramento1124.mjs
node tests/navegacao/treinoT1.mjs --limpar
node tests/navegacao/treinoT2.mjs --limpar
node tests/navegacao/treinoT3.mjs --limpar
node tests/navegacao/treinoT7b.mjs --limpar
node tests/navegacao/treinoT4a.mjs --limpar
node tests/navegacao/treinoT4b.mjs --limpar
node tests/navegacao/treinoT4c.mjs --limpar
node tests/navegacao/treinoT3b.mjs --limpar
node tests/navegacao/treinoT6.mjs --limpar
node tests/navegacao/treinoT8.mjs --limpar
node tests/navegacao/planoAtivo1104.mjs
node tests/navegacao/instalacaoSamsung.mjs
node tests/navegacao/medidas1104.mjs
node tests/navegacao/complementar1106.mjs --limpar
ARQUIVOS_DIR=<pasta do servidor> node tests/navegacao/cadastroAnamnese1110.mjs
node tests/navegacao/correcoes1110.mjs --limpar
node tests/navegacao/tmbGasto1110.mjs
node tests/navegacao/melhorias1101.mjs --limpar
node tests/navegacao/avisos1101.mjs --limpar
ARQUIVOS_DIR=<pasta do servidor> node tests/navegacao/fotos1101.mjs --limpar
```

Rode os testes do Treino com `--limpar`: cada um cria a própria prescrição de teste, e a mais recente que sobrar vira a vigente do paciente de teste no teste seguinte.

- `fumaca.mjs`: as telas principais da Nutrição e do paciente abrem sem erro.
- `treinoT1.mjs`: Módulo de Treino, etapa T1 (prescrição × registro do aluno).
- `treinoT2.mjs`: etapas T7a e T2. Cobre o cadastro do educador físico, o vínculo, a troca da senha provisória e o bloqueio da Nutrição para o educador. Também cobre o relato de desconforto e o alerta só para o educador vinculado, além da desativação do educador. Cria o usuário `teste.educador@local.test` e o apaga ao final.

- `treinoT7b.mjs`: etapa T7b (alunos próprios do educador). O educador cadastra o aluno pela tela. O teste confere que o nutricionista não alcança esse aluno em nenhuma rota, que o aluno vê só o Treino na Área do Paciente e que o relato de desconforto avisa só o educador dono. Cria e apaga `teste.educador.t7b@local.test` e `teste.aluno.t7b@local.test`.
- `treinoT4a.mjs`: etapa T4a. O teste confere:
  - o editor de musculação: o educador monta o treino pela tela, a faixa de repetições, os detalhes (≡), a Opção e o aviso de equipamento da academia;
  - o envio cria uma versão imutável e manda o aviso ao aluno;
  - permissões e revisão, PDF, IA simulada, importação, modelos, duplicação e arquivamento;
  - o `Meu treino` do aluno mostra a faixa e esconde os detalhes do editor.

  Cria e apaga `teste.educador.t4a@local.test`, `teste.outro.t4a@local.test` e `teste.aluno.t4a@local.test`.
- `treinoT4b.mjs`: etapa T4b (corrida e pedal do aluno, tênis, bicicleta, consumo, calorias informadas, limite do tênis pelo profissional). Cria e apaga `teste.educador.t4b@local.test` e dois alunos `teste.*aluno.t4b@local.test`.
- `treinoT4c.mjs`: etapa T4c (editores de corrida e ciclismo, zonas e Coggan, ajustar volume, totais dos mockups corrigidos, sessões planejadas no Meu treino e registro ligado à sessão; desde 15/11, observações gerais da planilha no editor, no Meu treino e no PDF, com pypdf). Cria e apaga `teste.educador.t4c@local.test`, `teste.outro.t4c@local.test` e `teste.aluno.t4c@local.test`.
- `treinoT3b.mjs`: etapa T3b (relatório por modalidade, nota 60/25/15, pontos, reagendado R4/R4b, atenção por modalidade, relatório completo do aluno). Monta duas semanas fechadas no banco; cria e apaga `teste.educador.t3b@local.test` e `teste.aluno.t3b@local.test`.
- `treinoT5.mjs`: etapa T5 (uso sem internet: página e dados guardados, fila, envio ao voltar, sem duplicar, relato que ainda não chegou, registro recusado). Rode contra o **build de produção** (`npx next build` e `npx next start -p 3100`, com as mesmas variáveis): o modo de desenvolvimento não funciona sem rede. Cria e apaga `teste.educador.t5@local.test` e `teste.aluno.t5@local.test`.
- `treinoT6.mjs`: etapa T6 (anamnese privada do educador, avaliação física compartilhada com autor e só o autor altera, perfil e logotipo do educador nos PDFs). Usa o paciente de teste da clínica, vinculado a `teste.educador.t6@local.test`; apaga tudo com `--limpar`.
- `treinoT8.mjs`: etapa T8. Cobre planos e tolerância do educador, contrato pela ficha, comprovante do aluno e confirmação, bloqueio por profissional com o plano vencido (R9, S2) e sem alerta de desconforto (S7), pedido de renovação, desativar e reativar e a exclusão a pedido do aluno (R10). Cria e apaga `teste.educador.t8@local.test`, `teste.outro.t8@local.test` e `teste.aluno.t8@local.test`. Com a mesma `ARQUIVOS_DIR` do servidor, confere também a remoção do comprovante.
- `treinoT3.mjs`: etapa T3 (relatório semanal, devolutiva, atraso, lista de atenção e pausa). Cria duas semanas de registros do paciente de teste e apaga tudo com `--limpar`.

As capturas de tela ficam em `tests/navegacao/visual/`, fora do git.
- `melhorias1101.mjs`, `avisos1101.mjs`, `fotos1101.mjs`: melhorias de 01/11/2026 (cópia de alimento, avisos ao nutricionista, fotos no link e sobreposição). Ver `docs/melhorias-2026-11-01.md`. O de fotos precisa da mesma `ARQUIVOS_DIR` do servidor de desenvolvimento.
- `planoAtivo1104.mjs`: correção do plano com o ciclo ativo (SPEC Plano Ativo, Opção B, S9–S12). Monta três semanas vencidas no ciclo do paciente de teste, corrige de mensal para semanal pela tela e confere que o paciente responde no mesmo dia. Também confere salvar de novo, semanal para mensal e reaplicar. Restaura o ciclo no fim, mesmo se falhar. Ver `docs/correcao-plano-ativo-2026-11-04.md`.
- `instalacaoSamsung.mjs`: aviso "Instale o aplicativo" no Samsung Internet. O Play Protect do Android 14 em diante bloqueia o app gerado por esse navegador, então o aviso orienta a instalar pelo Chrome. Simula o navegador com o paciente de teste.
- `medidas1104.mjs`: peso do relatório semanal digitado com vírgula e conferido antes do envio (o peso "76500" dava só "Erro ao salvar relatório"). A faixa de peso, água e sono está em `tests/medidas.test.mjs`.
- `complementar1106.mjs`: SPEC complementar de 06/11 (treino enviado acessível e "Ver versão enviada", observações do treino, cronômetro de descanso com relógio controlado, hidratação pré-preenchida, PDF de medicações com período e sem identificação do nutricionista). Precisa do `pypdf` no Python, para extrair o texto dos PDFs. Cria e apaga `teste.educador.c1106@local.test` e `teste.aluno.c1106@local.test`. Ver `docs/spec-complementar-2026-11-06.md`.
- `cadastroAnamnese1110.mjs`: SPEC de cadastro, anamnese, fotos e identidade do Treino (10/11). Cobre "Solução Fit DLC", nascimento/sexo/altura e avaliação física, dados físicos do paciente da clínica pelo vínculo, modelos de anamnese privados e compartilhados, envio pelo link e leitura cruzada sem as notas do autor, fotos do cadastro na tela Treino e planos intactos. Usa e restaura o paciente de teste. Precisa da mesma `ARQUIVOS_DIR` do servidor (fotos). Ver `docs/spec-cadastro-anamnese-fotos-2026-11-10.md`.
- `correcoes1110.mjs`: correções do Módulo de Treino (10/11). Cobre o título "Olá, [nome]" só para o educador, o "Cadastrar aluno" sempre vazio e sem autopreenchimento, o pedido de vínculo para e-mail já cadastrado (quem decide, duplicado, paciente da clínica para o nutricionista, dono inativo, e-mail de profissional ou inexistente) e o treino publicado pelo profissional aparecendo na Área do Paciente. Cria e apaga três educadores e um aluno próprio `C1110b`. Ver `docs/correcoes-treino-2026-11-10.md`.
- `tmbGasto1110.mjs`: TMB e gasto energético (SPEC de 10/11, decisões D1 a D12). Cobre o lembrete por fórmula, Tinsley só com MLG, "Fator de atividade" (FAO 2004 ajustável dentro da faixa e tradicionais fixos, sem combinar), "Rotina semanal" (MET corrigido pela TMB, minutos fora do estilo de vida, dia com e sem treino), DRIs, troca de abas com rascunho preservado, finalização com premissas congeladas, PDF, rascunho antigo "TMB × NAF" intacto, avaliações finalizadas do paciente intactas e celular sem rolagem lateral. Cria e apaga uma consulta e duas avaliações marcadas `TESTE TMB1110`. Precisa do pypdf. Ver `docs/modulo-nutricao/06-proposta-tmb-gasto-2026-11-10.md`.
- `biblioteca1114.mjs`: Biblioteca Mestre V3 (14/11). Importa os pilotos pelo script (idempotente) e cobre as contagens da biblioteca completa (161 liberadas, 15 bloqueadas e 40 treinos, com os clínicos, de gestação e bariátricos bloqueados), o PDF da dieta feita a partir de modelo (com pypdf), o código e a situação na lista, a etiqueta "Bloqueado até revisão", a recusa do servidor ao usar um modelo bloqueado, a dieta criada do EMG-002 com as orientações ao paciente e sem as orientações ao nutricionista, a edição das orientações, a liberação pelo nutricionista, os modelos de treino com código e orientações, a musculação sem carga, as orientações ao aluno de COR-001 e CIC-001 nas observações do plano (15/11) e o celular sem rolagem lateral. Precisa de DATABASE_URL do banco local (roda o importador). Cria e apaga o modelo `TST-901` e uma consulta marcada `TESTE BIB1114`. Ver `docs/modulo-nutricao/07-biblioteca-mestre-2026-11-14.md`.
- `encerramento1124.mjs`: SPEC de renovação e encerramento (24/11/2026). A regra da última semana no banco é comparada com `lib/cronograma.ts`. Na Nutrição: escolha antes do último relatório (tela inicial e acesso direto), troca, recusa no servidor sem decisão, pedido único no "renovar", aviso e Alertas no "não renovar". No Treino: formulário dos sete dias finais, sem escolha não envia, sem duplicar, dois profissionais, contrato sucessor, plano arquivado e outro paciente recusado. Usa e restaura o paciente de teste; cria e apaga `teste.educador.e1124`, `teste.outro.e1124` e `teste.aluno.e1124@local.test`. Ver `docs/renovacao-encerramento-2026-11-24.md`.
- `lembretes1124.mjs`: SPEC dos quatro lembretes do relatório (24/11/2026). Roda sem o servidor e sem navegador: chama o agendador e o processador reais contra o banco local, com relógio controlado e push simulado (nenhum push real). Precisa de `DATABASE_URL` exportada e de `node --experimental-transform-types tests/navegacao/lembretes1124.mjs`. Usa e restaura o ciclo do paciente de teste. Ver `docs/lembretes-relatorio-2026-11-24.md`.
- `whatsapp1124.mjs`: SPEC do WhatsApp nas listas de relatórios não enviados (24/11/2026). Precisa do next dev na 3100 e de `node --experimental-transform-types`. Na Nutrição: rota de preparo (desta semana, semana anterior, próximo aberto, último sem sucessor, liberação, recebido depois da carga), telefones, autorização e a tela (nova aba, teclado, celular, cópia com e sem falha, dois pacientes). No Treino: só a falta de registros ganha o botão, com pausa, vínculo e devolutiva pendente conferidos. Só dados sintéticos: cria e apaga os pacientes `... W1124` e os usuários `teste.*.w1124@local.test`. O wa.me é interceptado, então nenhuma mensagem é enviada. A parte da tela só roda de quarta a domingo, como a própria lista. Ver `docs/whatsapp-relatorio-nao-enviado-2026-11-24.md`.
- `vistos1124.mjs`: SPEC de marcar notificações como vistas sem abrir (24/11/2026). Precisa do next dev na 3100 e de `node --experimental-transform-types`. Cobre a rota `PATCH /api/avisos/[id]`: idempotência, contagem com mais de 30 avisos e com aviso agrupado, isolamento entre contas e recusa a paciente, a quem está sem sessão e a outra origem. Cobre também o sino: barra e menu, falhas e recuperação, consulta antiga, duas abas, teclado, celular e o "Abrir". Só dados sintéticos e sem push: cria e apaga os avisos `v1124:*`, o "Paciente V1124" e `teste.educador.v1124@local.test`. Ver `docs/notificacoes-marcar-como-visto-2026-11-24.md`.
- `anamneseIa1124.mjs`: SPEC da consulta da anamnese pela IA de treino (24/11/2026) e lembrete na estrela do editor. Precisa do next dev na 3100 com `IA_SIMULADA=1` e `IA_SIMULADA_REGISTRO=<arquivo>`, com a mesma variável exportada no terminal do teste (o teste lê o texto que iria à IA). Rode com `node --experimental-transform-types`. Só dados sintéticos: usuários `*.a1124@local.test` e alunos `... A1124`. Ver `docs/ia-treino-anamnese-2026-11-24.md`.
- `anamneseIaQualidade1124.mjs --modelo-real`: teste de qualidade com a OpenAI de verdade (critério 5): restrição do ombro e lesão sem detalhes, com aluno fictício. Gasta 2 pedidos. Precisa do next dev SEM `IA_SIMULADA`. O resultado é uma amostra do modelo.
- `rotulagem1124.mjs`: Módulo Tabela Nutricional (SPEC 24/11/2026). Precisa do next dev na 3100 e de `ARQUIVOS_DIR` exportado também no terminal do teste (a Helvetica é padrão do PDF e a fonte da lupa está em `lib/rotulagem/fontes`), porque ele apaga os PDFs que criou. Rode com `node --experimental-transform-types`. Só dados sintéticos: alimentos, receitas e clientes "... R1124" e o usuário `teste.educador.r1124@local.test`. O PDF é medido com o pdf.js. Ver `docs/rotulagem/MODULO-TABELA-NUTRICIONAL.md`.
- `renderizarPdf.mjs <arquivo.pdf> <página> <escala> <saída.png>`: renderiza uma página de PDF com o pdf.js no navegador do Playwright, para conferência visual.
- `semana1129.mjs`: SPEC da semana atual no ciclo (29/11/2026): cartão da ficha com Semana N, tempo até o término e os estados especiais. Só dados sintéticos ("Paciente S1129"). Rode com o next dev na 3100.
- `inicio1129.mjs`: SPEC do Início da Nutrição e do Educador Físico (28/11/2026): Pacientes ativos e filtro, tela Início do educador (contagens, isolamento entre dois educadores, destinos, mensagem push para push.invalid, falha parcial), link de retorno após o login e celular. Só dados sintéticos ("... I1129"). Rode com o next dev na 3100.
- `home1129.mjs`: SPEC da Home pública e entrada do aplicativo (29/11/2026): textos e ordem, os quatro planos da fonte única, interesse/WhatsApp (window.open interceptado), login sem autocadastro, /app por perfil, logout, modo instalado (Android e iOS simulados), manifesto, service worker e celular. Educador sintético "... H1129". Rode com o next dev na 3100.
- `balao1129.mjs`: SPEC do balão de instalação e notificações (28/11/2026, v1.1), em cenário SIMULADO (permissão, inscrição push, modo instalado e prompt falsificados no navegador): etapas, OK/Escape, novo acesso, ativação/reparo confirmados no servidor, bloqueio, iPhone em aba, falha, instalação nativa, API e acessibilidade. Paciente sintético "... B1129"; inscrições em push.invalid. Rode com o next dev na 3100.
- `devolutivas1129.mjs`: SPEC das personalidades e do aprendizado de escrita nas devolutivas (28/11/2026), nos dois módulos, com IA simulada. Exige `IA_SIMULADA_REGISTRO` exportado (o mesmo arquivo do next dev) para conferir o que iria à IA. Dados sintéticos "... D1129".
- `devolutivasQualidade1129.mjs --modelo-real <saida.md>`: conferência dos seis tons e de uma análise com o modelo REAL (dados sintéticos, alguns centavos). Rode com o next dev SEM IA_SIMULADA.
- `rotina1202.mjs`: SPEC Importar rotina preservando alimentos (02/12/2026): prévia com ação por refeição, aplicação sobre a dieta aberta (horários, alimentos preservados, refeição vazia com referências, refeição criada no período), resumo real, origem intacta, repetição sem duplicar, conflito de revisão e de origem, ambiguidade resolvida na prévia, cancelar, criar outra dieta, substituir explícito e celular. Paciente de teste "Paciente Teste Dieta", consultas finalizadas marcadas "TESTE ROT1202". Rode com o next dev na 3100.
- `balaoDoAparelho.mjs`: auxiliar dos testes antigos da área do paciente; fecha o balão por "OK" quando ele bloqueia uma ação.
