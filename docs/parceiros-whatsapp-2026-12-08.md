# Parceiros no WhatsApp e cliques mensais

Implementa a SPEC "Parceiros no WhatsApp e cliques mensais" (08/12/2026). Migração **047** (tabela `parceiros_cliques`).

## Área do paciente

- **Início:** o atalho **Parceiros** virou o mesmo botão de "Planos disponíveis" do login (classe `botao-destaque`: laranja, ícone de estrela e pulso). Com "reduzir movimento" no aparelho, a animação para, pela regra global de `prefers-reduced-motion`. O destino continua sendo a lista de parceiros.
- **Lista de parceiros:** o telefone válido virou link para o WhatsApp, acessível por toque, mouse e teclado. Abre a conversa no celular ou o WhatsApp Web no computador, com a mensagem aprovada:
  > Olá! Sou paciente do nutricionista Douglas Campos. Encontrei seu contato na área de Parceiros do Solução Fit DLC e gostaria de saber mais sobre os benefícios disponíveis para pacientes. Pode me passar mais informações?
- **Telefone:** usa o mesmo tratamento do resto do sistema (`normalizarTelefoneWhatsApp` e `linkWhatsApp`). Telefone ausente ou inválido fica como texto, sem link e sem evento.

## Contagem

- **Cada toque** no telefone registra um evento com identificador gerado no aparelho (`POST /api/parceiros/cliques`). O reenvio técnico do mesmo evento não duplica; um novo toque gera outro evento, então toques repetidos contam.
- **O que não conta:** abrir a lista, recarregar a página e atualizar o painel.
- **Validação no servidor:** só pacientes registram, e só para parceiro com telefone válido. A hora do evento é a do servidor.
- **O que mede:** cliques. O aplicativo não sabe se a mensagem foi enviada.

## Painel do nutricionista

- **Indicador:** "Cliques em parceiros neste mês" fica no bloco **Acesso ao aplicativo** da tela Pacientes. Só mostra a contagem; não é filtro, e os chips continuam iguais.
- **Período:** `GET /api/parceiros/cliques` conta o mês civil de Brasília, da meia-noite do dia 1 à meia-noite do mês seguinte. Com `?mes=AAAA-MM`, consulta meses anteriores; o histórico fica guardado.
- **Acesso:** só o nutricionista, com a contagem agregada e só de pacientes da clínica.

## Testes

- `tests/navegacao/parceiros1208.mjs` (21): visual e movimento reduzido; link e mensagem; telefones inválido e internacional; 3 + 1 toques = 4; reenvio sem duplicar; painel; virada do mês; histórico; autorização; celular.
