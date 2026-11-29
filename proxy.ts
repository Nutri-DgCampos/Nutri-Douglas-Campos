import { NextResponse, type NextRequest } from "next/server";

// Passa o endereço pedido aos layouts (cabeçalho x-caminho), para que o
// redirecionamento ao login guarde o link de retorno. Não decide acesso:
// sessão e permissões continuam conferidas nos layouts e nas rotas.
export function proxy(request: NextRequest) {
  const headers = new Headers(request.headers);
  headers.set("x-caminho", `${request.nextUrl.pathname}${request.nextUrl.search}`);
  return NextResponse.next({ request: { headers } });
}

export const config = {
  // Só páginas: fora API, arquivos do Next e arquivos com extensão
  // (sw.js, manifest, ícones, imagens).
  matcher: ["/((?!api/|_next/|.*\\..*).*)"],
};
