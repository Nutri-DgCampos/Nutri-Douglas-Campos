# Aviso pelo WhatsApp de treino disponível

Implementa a SPEC "Avisar pelo WhatsApp que o treino está disponível" (08/12/2026). Migração **049** (tabela `treino_avisos_whatsapp`, sem carga retroativa).

## No editor (Musculação, Corrida e Ciclismo)

- **Antes de publicar:** o rascunho não tem ação de aviso.
- **Depois de "Enviar ao paciente":** acima da barra de ações aparece "Versão N (modalidade) publicada" e **Avisar pelo WhatsApp**. O push do aplicativo ao aluno continua igual.
- **A janela é a mesma de Dietas**, agora o componente `AvisoPeloWhatsApp`:
  - mostra nome, telefone, e-mail de login, modalidade e versão;
  - tem o campo da senha provisória (conferida no servidor contra o hash, nunca gravada) e a prévia;
  - **Abrir WhatsApp** só registra a tentativa.
- **Ao voltar:** **Confirmar envio e concluir** e **Abrir WhatsApp novamente**. A confirmação mostra **Aviso enviado**, com data e hora.
- **O estado continua ao recarregar.** Cada versão publicada tem o seu aviso, e uma nova versão abre nova pendência. Se a versão aberta for substituída antes da confirmação, a confirmação é recusada e a versão nova fica pendente.
- **Telefone ou e-mail de acesso ausente ou inválido:** a janela indica o que corrigir e leva ao cadastro do aluno; o aviso continua pendente.

## Mensagem (lib/avisoTreino.ts)

Texto aprovado, com a modalidade em português ("*Meu treino*" sai em negrito no WhatsApp). O acesso depende do estado real da conta:
- **Senha provisória conferida:** "Senha provisória: …" e a orientação de troca.
- **Senha definitiva:** "Senha: utilize a senha que você já cadastrou.", mais "Se não lembrar, toque em 'Esqueci minha senha'…" só quando o envio de e-mails está configurado.
- **Senha provisória desconhecida:**
  - com e-mail configurado: orienta o "Esqueci minha senha";
  - sem e-mail configurado: a janela pede a senha ou que se defina uma nova no cadastro (mesmas opções de Dietas).

A versão registrada na confirmação é `treino-disponivel-v1`. O texto com credenciais não vai para o banco nem para os logs.

## Servidor

- **Lógica:** `lib/servidor/avisosTreino.ts`. O aviso nasce em `enviarAoAluno`, na mesma transação da versão publicada.
- **Rotas:**
  - `GET /api/treino/programas/[id]/aviso`: estado do aviso da última versão;
  - `POST /api/treino/avisos-whatsapp/[id]`: ações `preparar`, `conferir_senha`, `abrir`, `adiar` e `confirmar`.
- **Autorização do Treino:** só quem acompanha o aluno consulta, abre e confirma.
- **Confirmação idempotente:** confirmar duas vezes mantém um único registro.

## Dietas

A janela de Dietas passou a usar o mesmo componente, sem mudança de comportamento. O aviso de conclusão agora diz "Aviso pelo WhatsApp concluído para …".

## Testes

- `tests/avisoTreino.test.mjs` (4): texto aprovado e variantes de acesso.
- `tests/navegacao/treinoWhatsapp1208.mjs` (27): rascunho, publicação nas três modalidades, conferência, senha errada e certa, abrir e recarregar, confirmar duas vezes, nova versão, senha definitiva, recuperação indisponível, telefone e e-mail ausentes, outro profissional, push, privacidade.
