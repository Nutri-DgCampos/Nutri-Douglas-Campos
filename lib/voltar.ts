// Link de retorno pedido antes do login (SPEC Início, 28/11/2026, seção 6):
// abrir uma ficha ou relatório sem sessão leva ao login e, depois dele, de
// volta ao mesmo endereço, em vez de sempre ao início.
//
// Só caminhos internos: começa com "/" (nunca "//" nem "/\", que o navegador
// trataria como outro site), sem caracteres de controle, mesmo origin depois
// de resolvido. O paciente só volta para a própria área; o profissional
// nunca para a área do paciente. Telas de autenticação não são destino. A
// tela de destino continua conferindo a permissão no servidor.

const TELAS_DE_AUTENTICACAO = ["/login", "/trocar-senha", "/redefinir-senha", "/cadastro-paciente"];

function dentroDe(caminho: string, base: string) {
  return caminho === base || caminho.startsWith(`${base}/`);
}

export function destinoDeVolta(voltar: string | null | undefined, paciente: boolean): string | null {
  if (!voltar || voltar.length > 512) return null;
  if (!voltar.startsWith("/") || voltar.startsWith("//") || voltar.startsWith("/\\")) return null;
  if (/[\u0000-\u001f\u007f\\]/.test(voltar)) return null;
  let url: URL;
  try {
    url = new URL(voltar, "https://interno.invalid");
  } catch {
    return null;
  }
  if (url.origin !== "https://interno.invalid") return null;
  const caminho = url.pathname;
  // "/" é a Home pública, não uma área do aplicativo.
  if (caminho === "/") return null;
  if (TELAS_DE_AUTENTICACAO.some((t) => dentroDe(caminho, t))) return null;
  if (caminho.startsWith("/api/") || caminho.startsWith("/_next/")) return null;
  const areaDoPaciente = dentroDe(caminho, "/area-paciente");
  if (paciente !== areaDoPaciente) return null;
  return `${caminho}${url.search}${url.hash}`;
}

// Endereço do login que guarda o retorno ("/" é a Home pública: não é
// retorno).
export function loginComVolta(caminho: string | null | undefined) {
  return caminho && caminho !== "/" && caminho.startsWith("/") && !caminho.startsWith("//") ? `/login?voltar=${encodeURIComponent(caminho)}` : "/login";
}
