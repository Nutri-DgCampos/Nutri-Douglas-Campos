// Testes antigos da área do paciente: o balão de instalação e notificações
// (SPEC 28/11/2026) aparece a cada acesso, porque o navegador de teste nunca
// tem notificações configuradas. Quando ele bloquear uma ação, é fechado por
// "OK", como faria o paciente. O próprio balão é testado em balao1129.mjs.
export function fecharBalaoDoAparelho(pagina) {
  const balao = pagina.locator('[role="dialog"][aria-modal="true"]').filter({
    has: pagina.getByRole("heading", { name: /^(Uma experiência melhor para você|Ative as notificações do aplicativo|Instale o Solução Fit DLC|Tudo pronto!)$/ }),
  });
  return pagina.addLocatorHandler(balao, (b) => b.getByRole("button", { name: "OK", exact: true }).click(), { noWaitAfter: true });
}
