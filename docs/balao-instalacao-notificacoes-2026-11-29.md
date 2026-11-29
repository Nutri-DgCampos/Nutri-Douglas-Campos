# Balão de instalação e notificações (área do paciente e do aluno)

Implementa a SPEC "Instalação e notificações para pacientes e alunos", versão 1.1 de 28/11/2026. Não há migração. Horários de relatórios, filas de envio, renovação e regras de acesso não mudaram, e nenhum push novo é enviado por conta própria.

## Como funciona

- **Instância única:** `components/paciente/BalaoDoAparelho.tsx` fica no layout da área do paciente (`app/area-paciente/layout.tsx`), um provedor só para pacientes da Nutrição e alunos do Treino. Ele substitui o antigo `AvisoDeInstalacao` (removido), e com isso não há dois convites concorrentes.
- **Novo acesso:** carga ou recarga da área, novo login, ou volta do app ao primeiro plano depois de pelo menos 60 s em segundo plano.
  - A cada novo acesso, o provedor reavalia o aparelho e mostra no máximo um balão.
  - Navegar entre as telas não cria outro balão.
  - Enquanto uma ativação ou instalação está em andamento (janela de permissão), a perda e a volta do foco não abrem nada.
- **OK e Escape:** fecham o balão daquele acesso. Não instalam, não pedem permissão e não cadastram nada. Não existe mais o adiamento de sete dias; a chave antiga `aviso-instalacao-adiado` é apagada.
- **Etapas:** o conteúdo depende só do que falta (`lib/balaoDoAparelho.ts`). Ao concluir uma etapa, o balão passa a mostrar só a restante. Concluídas as duas, mostra "Tudo pronto!…" com OK. Nos acessos seguintes, se tudo continuar confirmado, nada aparece.
- **Cartões "Notificações":** os cartões do início do paciente e do aluno do Treino (`components/paciente/CartaoDeNotificacoes.tsx`) leem o mesmo estado e abrem o balão já executando a ativação.

| Neste aparelho | Balão |
|---|---|
| Instalado e notificações confirmadas | Nenhum |
| Instalado, notificações pendentes | "Ative as notificações do aplicativo", com "Seu aplicativo já está instalado!" |
| Não instalado ou desconhecido, notificações pendentes | "Uma experiência melhor para você", com as duas ações |
| Não instalado ou desconhecido, notificações configuradas | Só instalação: "Suas notificações já estão configuradas neste navegador…" |

## Instalação (`lib/instalacao.ts`)

- **Instalado confirmado:** aberto pelo ícone (`display-mode: standalone` ou `navigator.standalone`) ou o evento `appinstalled` nesta página.
  - Aceitar o prompt do navegador não é confirmação.
  - O evento `beforeinstallprompt` é guardado para o clique e não é reutilizado depois de usado.
- **Desconhecido:** sem o evento, fora do iOS e da Samsung, não dá para saber se já foi instalado em outro navegador, perfil ou aparelho. Nesse caso o balão mostra a orientação condicional ("Se você ainda não instalou…") e "Como instalar".
- **Orientações "Como instalar":** iPhone/iPad, Android/Chrome, Samsung Internet (orienta abrir no Chrome, com link), navegadores internos de outros apps (Instagram, Facebook e semelhantes) e computador.
- **`app_instalado_em`:** continua sendo só histórico, com o registro de acesso existente. Não esconde o convite em nenhum aparelho.

## Notificações (`lib/notificacoesDoAparelho.ts`)

**Quando contam como configuradas:** todas as condições juntas.
- Ambiente seguro e compatível.
- Permissão concedida.
- Service worker com inscrição push local.
- Essa inscrição cadastrada no servidor para a conta da sessão.

Nenhuma delas sozinha basta. A permissão concedida não basta, e um aparelho inscrito não confirma outro.

**Rota `POST /api/area-paciente/notificacoes`:**
- `verificar {endpoint}`: confere se a inscrição está cadastrada para esta conta. Inscrição de outra conta conta como não cadastrada.
- `cadastrar {endpoint, p256dh, auth}`: grava ou reassocia ao paciente da sessão, sem duplicar (o endpoint é único).
- O `patient_id` nunca vem do navegador. Nada de outras contas é devolvido.
- Sem sessão: 401. Profissional: 403; as inscrições de profissionais continuam separadas.
- Endpoint fora de https: 400.

**Ativação:**
- A permissão só é pedida no clique, e só quando ainda não foi decidida.
- Com a permissão já concedida, o clique repara a inscrição ou o cadastro sem pedir de novo.
- O sucesso só aparece depois que o servidor confirma.

**Estados especiais:**
- **Bloqueada:** "Como habilitar notificações" mostra os passos por ambiente e "Verificar novamente". Nunca pede de novo e não sugere reinstalar.
- **iPhone/iPad em aba:** "Ativar notificações" orienta adicionar à Tela de Início e abrir pelo ícone (iOS 16.4 ou mais recente).
- **Sem suporte:** sem botão impossível.
- **Falha de rede, service worker ou servidor:** mostra "Não foi possível verificar/configurar as notificações agora", nunca como recusa. As esperas são limitadas a 8 s, e 15 s para criar a inscrição.

## Acessibilidade e visual

- **Estrutura:** diálogo modal central e branco, com cantos arredondados, sombra e fundo escurecido. O ícone de celular com sino é verde.
- **Botões:** ação principal em verde-escuro, secundária contornada, OK em verde-menta. Sem "X". Tocar no fundo não fecha.
- **Leitor de tela:** título e descrição acessíveis (`aria-labelledby` e `aria-describedby`).
- **Foco:**
  - Começa no primeiro controle, inclusive ao trocar de vista.
  - Fica contido no diálogo enquanto ele está aberto.
  - Volta ao elemento anterior ao fechar.
- **Andamento e erros:** aparecem dentro do balão. Só a ação em andamento fica desabilitada; o OK continua disponível.
- **Telas baixas:** o balão rola por dentro.

## Adesão (seção 9 da SPEC)

- `patients.app_instalado_em` registra um uso observado pelo app. Não prova que o app continua instalado.
- A contagem em `push_subscriptions` mostra cadastros de aparelhos. Não prova que todos continuam recebendo.
- Tocar em "OK" ou em instalar não marca nada.

## Testes

- `tests/balaoDoAparelho.test.mjs` (8): a regra do conteúdo.
- `tests/navegacao/balao1129.mjs` (39, **cenário simulado**): permissão, service worker e inscrição, modo instalado, iPhone em aba e evento de instalação são simulados no navegador de teste. Cobre:
  - textos e etapas;
  - nenhum pedido de permissão no carregamento;
  - OK e Escape;
  - navegação interna e volta ao primeiro plano;
  - recarga com o adiamento antigo;
  - ativação, reparo e inscrição de outra conta;
  - permissão bloqueada;
  - iPhone em aba;
  - falha de verificação;
  - instalação nativa;
  - API (identidade da sessão);
  - acessibilidade.
- `tests/navegacao/instalacaoSamsung.mjs`: atualizado para o balão.
- **Testes antigos da área do paciente:** usam `tests/navegacao/balaoDoAparelho.mjs`, que fecha o balão por OK quando ele bloqueia uma ação.

**Pendente de conferência em aparelho real:**
- Android com Chrome (prompt nativo, `appinstalled`, permissão).
- iPhone/iPad em aba e pelo ícone.
- Samsung Internet.
- Computador.

Essa conferência e a validação em produção ficam registradas à parte. Nenhuma notificação foi enviada a pacientes reais nos testes; as inscrições de teste apontam para push.invalid.

**Observação:** o nome que aparece sob o ícone instalado vem do manifesto ("Acompanhamento Nutricional" / "Acomp. Nutricional"). Os textos do balão usam "Solução Fit DLC", conforme a SPEC. Se for preciso alinhar o nome do ícone, isso é uma mudança de manifesto à parte.
