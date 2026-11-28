# WhatsApp nas listas de relatórios não enviados

Implementa a SPEC "WhatsApp nas listas de relatórios não enviados", versão 1.0 de 24/11/2026. Sem migração.

## O que mudou

**Nutrição**
- Cada linha de "Pacientes com relatório atrasado" (tela Relatórios) ganhou o botão "Abrir WhatsApp".
- Nome, número do relatório, status "Não enviado" e o restante da linha continuam iguais.

**Treino**
- Na "Lista de atenção" (painel do Treino), o botão aparece só quando a causa é "2 semanas seguidas sem registros".
- Os relatórios aguardando devolutiva não ganham botão. Eles são pendência do profissional, e não do aluno.
- Baixa adesão e meta não atingida também não ganham botão.
- O Treino não tem coleta manual de relatório. Os relatórios semanais são gerados sozinhos, por isso não há mensagem de "prazo encerrado" no Treino.

## Como funciona o botão

1. O clique em "Abrir WhatsApp" abre uma janela.
2. A janela pede ao servidor que confira a situação de novo, porque a lista pode estar desatualizada.
3. O servidor devolve uma de três respostas:
   - **Pronto:** a mensagem aparece para revisão, com o link "Abrir conversa no WhatsApp". O link abre `wa.me` em nova aba ou no aplicativo, e a lista continua aberta.
   - **Sem telefone:** o telefone está ausente ou é inválido. Aparecem "Cadastrar/corrigir telefone", que leva à ficha (só para quem pode editar o cadastro, ou seja, a clínica), e "Copiar mensagem". Nenhuma conversa é aberta.
   - **Não se aplica:** a situação mudou, por exemplo o relatório foi recebido, ainda está no prazo ou foi liberado. Aparece o motivo, sem mensagem.

**Detalhes do comportamento**
- O WhatsApp só abre com um clique do profissional num link de verdade. Assim não há bloqueio de pop-up, e o teclado e o celular funcionam.
- Se a cópia falhar, a mensagem fica selecionada para copiar à mão.
- O botão fica fora do link da ficha: clicar nele não abre o paciente.
- Nada é gravado: o relatório não muda, a pendência continua e não aparece "Mensagem enviada". Não há API do WhatsApp nem envio em massa.

## Mensagens

Todas usam o primeiro nome do cadastro. Sem nome, a mensagem começa com "Olá! Tudo bem?".

**Nutrição, prazo encerrado.** Vale quando o relatório não foi recebido, a terça-feira da semana prevista já passou (fuso de Brasília) e não há liberação válida.
- Texto da SPEC, com "relatório de acompanhamento nutricional".
- Para semana anterior: "da semana de dd/mm" no lugar de "desta semana".
- Próximo relatório já aberto hoje (janela ou liberação): "O próximo relatório já está disponível no aplicativo; responda apenas a ele."
- Sem outra coleta prevista: o texto do último relatório, sem prometer um próximo.
  - Contam como coleta os relatórios seguintes do ciclo ainda não vencidos, ou outro ciclo ativo posterior.
  - Nada é renovado automaticamente.

**A mensagem não se aplica quando:**
- o relatório já foi recebido;
- o relatório ainda está no prazo;
- o relatório tem liberação válida;
- o prazo terminou antes do cadastro retroativo;
- a semana não está no calendário.

**Treino, sem registros.** Texto da SPEC, com a semana mais recente das duas seguidas (semana de domingo, como no painel). Semanas em pausa já não entram na lista de atenção.

Nenhuma mensagem leva dados clínicos.

## Telefone

Regra única em `lib/whatsapp.ts` (`normalizarTelefoneWhatsApp`), usada também pela janela de link do paciente.

| Cadastro | Resultado |
|---|---|
| 10 ou 11 dígitos com DDD | Ganha 55 |
| Já com 55 (12 ou 13 dígitos) | Fica como está |
| Internacional ("+" ou "00" na frente, ou 12 a 15 dígitos) | Fica como está |
| Sem DDD, começando com 0, curto demais ou vazio | Inválido |

O sistema não inventa DDD nem corrige o número em silêncio.

## Autorização

**Nutrição:** `GET /api/nutricao/relatorios/whatsapp?ciclo=&semana=`
- Só o nutricionista.
- O paciente vem do ciclo e precisa ser da clínica (paciente de educador dá 404).

**Treino:** `GET /api/treino/relatorios/whatsapp?aluno=&modalidade=`
- Profissional do Treino com vínculo ativo, ou administrador.
- O aluno precisa estar na lista de atenção do próprio profissional, com a causa "sem registros".
- Sem vínculo dá 404. Fora da pendência, nenhum contato é devolvido.

As duas rotas respondem com `Cache-Control: private, no-store`.

## Arquivos

**Regras e servidor**
- `lib/whatsapp.ts`: telefone, link e textos.
- `lib/relatorioNaoEnviado.ts`: situação do relatório, pelo calendário de `lib/cronograma.ts`.
- `lib/servidor/whatsappRelatorios.ts`: conferência no servidor.
- As duas rotas acima.
- `lib/servidor/treinoRelatorios.ts`: a lista de atenção virou `alunosEmAtencao`, usada pelo painel e pela rota.

**Telas**
- `components/AtalhoWhatsApp.tsx`: o botão e a janela.
- `app/(nutricionista)/relatorios/page.tsx`.
- `components/treino/PainelDeRelatorios.tsx`.
- `components/nutricao/anamnese/JanelaLinkDoPaciente.tsx`: agora usa a normalização central.

## Testes

**`tests/whatsappRelatorio.test.mjs`** (13 testes)
- Telefones.
- Codificação do link com acentos, espaços e pontuação.
- Textos.
- Todas as situações do relatório.

**`tests/navegacao/whatsapp1124.mjs`** (48 verificações, com dados sintéticos e wa.me interceptado)
- Cobre os critérios de aceite 1 a 9.
- A parte da tela da Nutrição só roda de quarta a domingo, quando a lista aparece.

**Regressão**
- `npm test` (170), `treinoT3 --limpar`, `fumaca` e o build de produção.
