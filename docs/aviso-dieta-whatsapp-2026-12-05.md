# Aviso de dieta disponível pelo WhatsApp

Implementa a SPEC "Aviso de dieta disponível pelo WhatsApp", versão 1.0 de 05/12/2026. Migração **045** (aditiva, sem carga retroativa).

## Tela Dietas

- **Botão antigo:** "Preparar dieta" saiu dos cartões. A busca de paciente embaixo continua mostrando a última dieta e o histórico de PDFs, e o envio por PDF antigo continua lá.
- **Botões do cartão:** "Módulo de Nutrição" (também marca como vistos os formulários recebidos, como fazia o botão antigo) e o botão verde **Avisar pelo WhatsApp**.
- **Estados do cartão:**
  - **Aguardando elaboração:** o aviso fica desabilitado, com a explicação "Publique a dieta no Módulo de Nutrição para avisar o paciente".
  - **Dieta disponível · aviso pendente:** o aviso está liberado.
  - **Aguardando confirmação de envio:** "Abrir WhatsApp novamente", "Ainda não enviei" e "Confirmar envio e concluir" ("Confirme somente se você já enviou a mensagem ao paciente pelo WhatsApp.").
- **Um cartão por paciente.** Publicar não tira mais o paciente da lista; só a confirmação salva no servidor tira, e o contador acompanha.

## Fluxo

1. **Publicar** pelo Módulo de Nutrição ("Enviar ao paciente") ou pelo envio antigo de PDF cria o aviso **pendente** daquela entrega (`dieta_avisos_whatsapp`). Se havia um aviso ainda não confirmado de uma publicação anterior, ele fica **substituido**, sem ser marcado como enviado.
2. **Avisar pelo WhatsApp** abre a conferência: nome completo, telefone, e-mail do login e dieta (título, versão e data). Se faltar algo, a janela explica o que corrigir e mostra "Abrir cadastro do paciente"; o WhatsApp fica bloqueado.
   - **Sem acesso:** o paciente não tem login no aplicativo.
   - **E-mail inválido:** o e-mail do login não é válido.
   - **Telefone ausente ou inválido.**
   - **Dieta indisponível:** a entrega não está mais entre as duas que o paciente vê.
3. **Abrir WhatsApp** abre `wa.me/{número}?text=...` no clique e registra "aguardando confirmação". Se o navegador bloquear, a janela oferece o link "Abrir WhatsApp novamente".
4. **Confirmar envio e concluir** grava o envio informado pelo profissional: quem confirmou, quando e a versão do texto.
   - **Idempotente:** duas abas ou clique duplo resultam numa única confirmação.
   - **Mesma versão:** se outra publicação substituiu a dieta depois que o WhatsApp foi aberto, a confirmação é recusada e o aviso da nova versão continua pendente.
   - **Dieta acessível:** se a dieta deixou de estar disponível ao paciente, a confirmação é recusada.
5. **"Ainda não enviei", "Cancelar", fechar ou recarregar a página** mantêm a pendência; nada se conclui sozinho.

## Mensagem (lib/avisoDieta.ts)

Texto da SPEC, com o primeiro nome e o e-mail do login (nunca o e-mail de contato). A versão depende do estado real do acesso:
- **Senha provisória:** o nutricionista digita a senha, se souber. O servidor só confere se ela bate com o hash e não grava a senha. A mensagem leva a senha e a orientação de troca.
- **Senha própria:** "Senha: utilize a senha que você já cadastrou...".
- **Senha provisória desconhecida:** "Para definir ou recuperar sua senha, toque em 'Esqueci minha senha'...". Se o envio de e-mails (SMTP) não estiver configurado, essa recuperação não funciona: a janela pede a senha ou que o nutricionista defina uma nova no cadastro.

Todas as versões recomendam instalar o aplicativo e ativar as notificações. O link do WhatsApp codifica acentos, quebras de linha, emoji e caracteres especiais. A senha e o texto com credenciais nunca vão para o banco, o histórico ou os logs: o registro guarda só `modelo_mensagem` (`dieta-disponivel-v2` desde os tutoriais de instalação, 10/12/2026).

## Servidor

- **Lógica:** `lib/servidor/avisosDieta.ts`.
- **Rotas:**
  - `GET /api/nutricao/avisos-dieta`: avisos abertos;
  - `POST /api/nutricao/avisos-dieta/[id]`: ações `preparar`, `conferir_senha`, `abrir`, `adiar` e `confirmar`.
- **Acesso:** só o nutricionista, e só para pacientes da clínica.
- A publicação, o ciclo, a renovação e as notificações automáticas não mudaram; o aviso é uma ação manual adicional.

## Testes

- `tests/avisoDieta.test.mjs` (6): texto exato das três versões e codificação do link.
- `tests/navegacao/avisoDieta1205.mjs` (29): fluxo completo com pacientes sintéticos, `window.open` interceptado (nenhuma mensagem real).

## Implantação

Aviso só para publicações feitas depois da implantação. Dietas publicadas antes não ganham aviso nem são dadas como avisadas.
