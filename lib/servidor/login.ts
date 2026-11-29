import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { loginComVolta } from "@/lib/voltar";

// Sem sessão: login guardando o endereço pedido (x-caminho, posto pelo
// proxy.ts), para voltar a ele depois de entrar.
export async function redirecionarAoLogin(): Promise<never> {
  redirect(loginComVolta((await headers()).get("x-caminho")));
}
