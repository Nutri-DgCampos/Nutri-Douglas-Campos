# Home pública e entrada do aplicativo

Implementa a SPEC "Home pública de Douglas Campos e entrada do aplicativo", versão 1.0 de 29/11/2026. Não há migração e não houve mudança de preços, benefícios, cobrança ou cadastro.

## Rotas finais

| Rota | O que é |
|---|---|
| `/` | Home pública (`app/page.tsx`), fora dos layouts com login. O navegador comum sempre vê a Home, mesmo com sessão. |
| `/#sobre`, `/#planos` | Seções da Home. O cabeçalho fixo não cobre os títulos (`scroll-mt`). |
| `/app` | Entrada do aplicativo (`app/app/page.tsx`): decide no servidor, pela sessão. |
| `/inicio` | Início do nutricionista (antes em `/`), protegido pelo layout `(nutricionista)`. |
| `/planos` | Continua funcionando (links divulgados e o botão do login), com a mesma fonte de dados. |

### Para onde `/app` leva

- Sem sessão: `/login`.
- Troca de senha pendente: `/trocar-senha`.
- Paciente: `/area-paciente`.
- Educador: `/treino/inicio`.
- Nutricionista: `/inicio`.

Cada destino confere o acesso de novo; por exemplo, a conta de educador desativada continua bloqueada.

### Destinos que passaram de `/` para a área autenticada

- **Menu "Início" do nutricionista:** `/inicio`.
- **Depois do login, sem link de retorno:** profissional vai para `/app`, paciente para `/area-paciente`.
- **Depois da troca de senha:** `/app`.
- **Avisos sem destino:** `/app`.
- **"Já sou paciente" e "Entrar no aplicativo":** `/app`. Sem sessão, o destino é o login; com sessão, a área autorizada.
- **Logout:** continua indo para `/login`.
- **Link de retorno:** `lib/voltar.ts` não aceita mais `/` como retorno.

## Planos e contato

- **Fonte única:** `lib/planos.ts` (`PLANOS` e `mensagemDeInteresse`).
  - Home e `/planos` leem dela. A Home mostra os quatro planos, com nome, destaque, preço, indicação e benefícios.
- **Fluxo de interesse:** `components/planos/ConversaDeInteresse.tsx`, compartilhado.
  - Tem indicação opcional e prévia da mensagem.
  - Abre o WhatsApp por `linkWhatsApp`; não envia nada sozinho.
- **Botões da Home:**
  - "Quero saber mais" abre esse fluxo com o plano do cartão.
  - "Fale comigo" e "Conversar pelo WhatsApp" abrem o contato configurado com a mensagem geral, sem plano.

## Login

Saíram o bloco "Ainda não possui cadastro?" (todas as variações do botão) e a consulta a `/api/cadastro-paciente` que existia só para ele.

Continuam:
- e-mail, senha e exibir senha;
- Entrar;
- Esqueci minha senha;
- Planos disponíveis;
- Política de privacidade.

A página `/cadastro-paciente` e as APIs não foram removidas.

## Aplicativo instalado (PWA)

- **Manifesto:** `start_url` passou a `/app`, com `"id": "/"`. O id antes era derivado do `start_url` `/`; fixá-lo evita que o navegador trate o app como um segundo aplicativo. Escopo e identidade não mudaram.
- **Instalações antigas que abrem `/`:** um script curto no layout raiz (`beforeInteractive`) leva a `/app`. Ele só age no modo instalado, detectado por `display-mode: standalone` no Android ou `navigator.standalone` no iOS. No navegador comum não faz nada.
  - Proteção contra laço: a marca do desvio só é apagada quando outra página carrega.
  - A autorização continua no servidor.
- **Service worker:**
  - Versão `home-1`, que apaga os caches antigos.
  - Avisos sem destino abrem `/app`. Os links de avisos para relatórios ou documentos continuam abrindo o próprio destino.
  - O registro usa `updateViaCache: "none"` e `update()`, para que uma versão antiga não fique presa no cache.
  - O service worker não guarda a página `/`.

## Fotos

As três fotos originais enviadas pelo Douglas (29/11/2026) estão em `public/home/`. Foram só redimensionadas para 1000 px de largura em WebP, sem retoque, e a pinta fica preservada.

| Arquivo | Foto |
|---|---|
| `retrato.webp` | Retrato de camisa preta, fundo cinza original |
| `trajetoria1.webp` | Foto em close, em pose de fisiculturismo |
| `trajetoria2.webp` | Foto em pé, de bermuda rosa |

- **Fundo:** as duas fotos da trajetória vieram com o fundo original (azul/roxo), não o verde-claro da arte. Trocar o fundo seria retoque. Se chegar uma versão com o fundo verde, basta substituir o arquivo.
- **Recorte:** os recortes usam `object-cover` alinhado ao topo (4:5). Na foto em pé, esse recorte deixa de fora o canto inferior direito, onde está a marca de imagem gerada/editada por IA (Gemini).

## Testes

- `tests/navegacao/home1129.mjs` (41, sem enviar mensagens: `window.open` é interceptado). Cobre:
  - textos e ordem das seções;
  - planos iguais à fonte, interesse por plano e indicação;
  - contato sem plano;
  - `/planos`;
  - login sem autocadastro;
  - destinos por perfil, troca de senha e conta desativada;
  - logout;
  - modo instalado no Android e no iOS;
  - manifesto e service worker;
  - celular.
- **Testes atualizados para as rotas novas:** `fumaca`, `inicio1129`, `rotulagem1124`, `treinoT2` e `cadastroAnamnese1110`.
