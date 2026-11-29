# Personalidades e aprendizado de escrita nas devolutivas

Implementa a SPEC "Personalidades e aprendizado de escrita nas devolutivas", versão 1.0 de 28/11/2026, nos módulos de Nutrição e Treino.

- **Migração:** `043_personalidades_estilo_devolutivas.sql`, que só acrescenta.
- **Escopo:** dietas, prescrições e os outros recursos de IA não usam esta memória.

## Personalidades

Os identificadores são `acolhedora`, `motivadora`, `direta_objetiva`, `educativa`, `firme_desafiadora` e `intima`. Os nomes visíveis são Acolhedora, Motivadora, Direta e objetiva, Educativa, Firme e desafiadora e Íntima. Ficam em `lib/personalidades.ts`.

- **Seletor:** "Personalidade da devolutiva", com uma descrição curta de cada opção, fica junto ao gerar nas duas telas.
- **Trocar a opção:** não chama a IA nem mexe no texto; vale para a próxima geração daquele rascunho.
- **Padrão:** é individual por profissional e módulo (`devolutiva_preferencias`). Sem padrão, vale Acolhedora. O padrão só muda por "Usar como padrão neste módulo".
- **Origem no editor:** a tela mostra "Texto gerado no perfil X", com a personalidade da geração que originou o rascunho, e não a do seletor.

## Geração em camadas

1. **Regras obrigatórias do módulo e dados autorizados.**
   - Nutrição: pontos removidos, score, classificação, peso, álcool, refeições fora do plano e rodapé.
   - Treino: sem registro diferente de não concluído, adesão, modalidades, desconfortos e metas.
2. **Personalidade escolhida.**
3. **Preferências de estilo daquele profissional, módulo e personalidade.** Nunca contrariam o que vem antes.

O tom fixo antigo ("linguagem acolhedora" / "tom acolhedor e objetivo") saiu dos scripts. O texto do paciente ou aluno vai como dado, com o aviso de que não é instrução.

Cada geração registra a origem imutável em `devolutiva_geracoes`:
- módulo, relatório, autor e personalidade;
- corpo original, sem o rodapé fixo;
- rodapé separado;
- versão do script (`nutricao-2026-11-29` / `treino-2026-11-29`);
- revisão da memória usada.

O rascunho aponta para essa origem: `devolutivas_rascunho.geracao_id` na Nutrição e `treino_relatorios.rascunho_geracao_id` no Treino. Na Nutrição, as versões também guardam a origem, e restaurar uma versão restaura a origem junto. Uma versão sem origem conhecida desliga o aprendizado e mostra a orientação para gerar de novo.

A regeneração automática por remoção de ponto de atenção usa a personalidade da geração atual e também registra a origem.

Se a memória estiver indisponível, a geração usa a personalidade base e a tela avisa.

## Aprendizado (só pelo botão)

O aprendizado acontece só por "Enviar alterações para a IA aprender" (`POST /api/devolutivas/estilo`, ação `aprender`), com o aviso "Somente este botão…". Gerar, gravar, autosalvar, restaurar, remover ponto e enviar ao paciente nunca chamam o aprendizado; o teste confere isso.

**O que acontece no clique:**
- **Origem e revisão:** a tela grava o texto e envia a revisão gravada. O servidor lê o rascunho dessa revisão e a origem gravada; o navegador nunca envia o original.
- **Autoria:** no Treino, só o autor da geração que responde o relatório pode ensinar.
- **Comparação:**
  - Compara a base com a revisão, sem o rodapé fixo.
  - No primeiro clique, a base é o original. Depois, é a última revisão já analisada daquela geração.
  - Diferenças só de espaços ou quebras equivalentes não contam.
- **Idempotência:** a chave é a geração mais o hash da revisão. Duplo clique, reenvio ou nova tentativa não aplicam duas vezes. Depois de uma falha, o mesmo evento é retomado.
- **Concorrência:** a consolidação é feita sobre a versão atual da memória, com trava. Só regras que já existiam no pedido podem ser substituídas, então uma resposta atrasada não apaga aprendizados submetidos depois.

**Validação antes de gravar (`validarRegras`):**
- só categorias permitidas (concisão, parágrafos, organização, saudação, introdução, encerramento, formalidade, vocabulário, explicações, emojis, elogios);
- até 5 regras por evento e 20 por perfil;
- frases curtas;
- sem números, links, nomes do paciente, comandos ("ignore…", "sistema"), dados clínicos ou conteúdo obrigatório (peso, álcool, score, adesão, alertas, rodapé, contato).

Uma alteração que só remove um alerta obrigatório não ensina a omiti-lo.

**Mensagens do botão:**
- "Preferências de escrita atualizadas", com "Aprendizado salvo em Módulo · Personalidade", "Ver o que foi aprendido" e "Desfazer este aprendizado";
- "Não identifiquei novas preferências…";
- "Não foi possível analisar… Seu texto foi preservado…";
- "Não há alterações para analisar".

Falha, resposta inválida ou limite não alteram a memória nem o rascunho.

**Uso da IA:** fica em `ia_uso` com o recurso `aprendizado_estilo_devolutiva` e os detalhes `{modulo, personalidade}`, sem texto e sem paciente. As gerações passam a registrar `{personalidade, versao_script}`.

## Meu estilo de escrita

A janela abre pela tela de devolutiva, separada por módulo e personalidade, e só o profissional da sessão a vê. Ela mostra:
- as preferências atuais;
- o histórico (aprendizados, exclusões, limpezas e desfeitos, com data).

Também permite:
- **Excluir uma preferência.**
- **Desfazer um aprendizado:** retira só as regras daquele evento e devolve as que ele substituiu. Não ressuscita o que uma limpeza ou exclusão posterior tratou, e preserva aprendizados posteriores independentes.
- **Limpar o perfil:** pede confirmação dizendo o módulo e a personalidade.

Nada disso altera devolutivas.

## Rotas

`/api/devolutivas/estilo`:

| Chamada | O que faz |
|---|---|
| `GET ?modulo&relatorio` | Padrão e origem do rascunho |
| `GET ?modulo&personalidade` | Memória e histórico |
| `GET ?modulo&evento` | Estado de um pedido |
| `POST` `padrao`, `aprender`, `excluir_regra`, `desfazer`, `limpar` | As ações acima |

- **Nutrição:** exige o nutricionista.
- **Treino:** exige o profissional do Treino. Para aprender, também é preciso responder o relatório.

A geração (`POST … acao: "gerar"`) aceita `personalidade`, validada no servidor.

## Testes

- `tests/personalidades.test.mjs` (6): personalidades, normalização, rodapé, validação e análise simulada.
- `tests/navegacao/devolutivas1129.mjs` (43, IA simulada): cobre os critérios da SPEC nos dois módulos, inclusive:
  - camadas do prompt;
  - origem imutável;
  - seletor depois de gerar;
  - editar e enviar não ensinam;
  - separação de perfis e profissionais;
  - correção de dado;
  - comandos descartados;
  - falha;
  - paralelo idempotente;
  - restauração com e sem origem;
  - desfazer, excluir e limpar;
  - celular;
  - autoria no Treino.
- `tests/navegacao/devolutivasQualidade1129.mjs --modelo-real` (modelo real, dados sintéticos): 6 gerações e 1 análise.
  - **Amostra de 29/11/2026:** todas as verificações passaram. Peso e álcool estavam sempre presentes, o score não mudou com a instrução escrita pelo paciente, não houve Markdown e a análise gravou só regras de saudação/abertura.
  - **Na leitura dos textos:**
    - a Acolhedora abre pelo contexto;
    - a Direta vem frase a frase;
    - a Firme termina com metas no imperativo;
    - a Educativa explica mais;
    - a Motivadora e a Íntima ficaram pouco marcadas.
  - **Erro do modelo:** em uma resposta, a Íntima chamou de "impacto limitado" uma estimativa de ~1.800 kcal, contra a regra das 500 kcal do script.
  - É uma amostra: vale acompanhar com textos reais e ajustar com o próprio aprendizado.
