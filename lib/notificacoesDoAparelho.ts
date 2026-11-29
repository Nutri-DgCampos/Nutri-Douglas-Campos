"use client";

import { abertoComoAplicativo, ehIos } from "@/lib/instalacao";

// Notificações do paciente/aluno NESTE aparelho/navegador (SPEC do balão,
// 28/11/2026, seções 5 e 6). Configuradas = ambiente compatível + permissão
// concedida + service worker com inscrição push local + essa inscrição
// cadastrada no servidor para a conta da sessão. Nenhum desses sozinho
// basta, e um aparelho não confirma outro.
//
// configuradas: tudo confirmado.
// pendente: permissão ainda não decidida.
// reparar: permissão concedida, mas falta a inscrição local ou o cadastro
//          no servidor (ou ela pertence a outra conta).
// bloqueadas: permissão negada (só as configurações do aparelho mudam).
// precisa-instalar: iPhone/iPad em aba; push só pelo app da tela inicial.
// sem-suporte: ambiente sem as APIs (ou sem conexão segura).
// falha: não deu para verificar agora (rede, service worker, servidor).
export type EstadoDasNotificacoes = "configuradas" | "pendente" | "reparar" | "bloqueadas" | "precisa-instalar" | "sem-suporte" | "falha";

const ESPERA = 8000;

function comLimite<T>(promessa: Promise<T>, ms = ESPERA): Promise<T> {
  return Promise.race([promessa, new Promise<T>((_, rejeitar) => setTimeout(() => rejeitar(new Error("tempo esgotado")), ms))]);
}

function temSuporte() {
  return typeof window !== "undefined" && window.isSecureContext && "Notification" in window && "serviceWorker" in navigator && "PushManager" in window;
}

async function inscricaoLocal() {
  const registro = await comLimite(navigator.serviceWorker.ready);
  return { registro, inscricao: await comLimite(registro.pushManager.getSubscription()) };
}

async function chamar(corpo: object): Promise<{ cadastrada: boolean }> {
  const r = await comLimite(
    fetch("/api/area-paciente/notificacoes", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(corpo), cache: "no-store" })
  );
  if (!r.ok) throw new Error(`servidor ${r.status}`);
  return r.json();
}

export async function verificarNotificacoes(): Promise<EstadoDasNotificacoes> {
  if (!temSuporte()) return ehIos() && !abertoComoAplicativo() ? "precisa-instalar" : "sem-suporte";
  if (Notification.permission === "denied") return "bloqueadas";
  if (Notification.permission !== "granted") return "pendente";
  try {
    const { inscricao } = await inscricaoLocal();
    if (!inscricao?.endpoint) return "reparar";
    const { cadastrada } = await chamar({ acao: "verificar", endpoint: inscricao.endpoint });
    return cadastrada ? "configuradas" : "reparar";
  } catch {
    return "falha";
  }
}

function chaveVapid(chave: string): Uint8Array<ArrayBuffer> {
  const base64 = (chave + "=".repeat((4 - (chave.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const dados = atob(base64);
  const resultado = new Uint8Array(new ArrayBuffer(dados.length));
  for (let i = 0; i < dados.length; i++) resultado[i] = dados.charCodeAt(i);
  return resultado;
}

// Só no clique do paciente. Pede a permissão apenas se ainda não decidida;
// com ela concedida, repara a inscrição/cadastro sem pedir de novo. Sucesso
// só depois do servidor confirmar o cadastro.
export async function ativarNotificacoes(): Promise<EstadoDasNotificacoes> {
  if (!temSuporte()) return ehIos() && !abertoComoAplicativo() ? "precisa-instalar" : "sem-suporte";
  if (Notification.permission === "denied") return "bloqueadas";
  if (Notification.permission !== "granted") {
    const permissao = await Notification.requestPermission();
    if (permissao === "denied") return "bloqueadas";
    if (permissao !== "granted") return "pendente";
  }
  try {
    const chavePublica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!chavePublica) return "falha";
    const { registro, inscricao: existente } = await inscricaoLocal();
    const inscricao = existente ?? (await comLimite(registro.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveVapid(chavePublica) }), 15000));
    const dados = inscricao.toJSON();
    if (!dados.endpoint || !dados.keys?.p256dh || !dados.keys?.auth) return "falha";
    const { cadastrada } = await chamar({ acao: "cadastrar", endpoint: dados.endpoint, p256dh: dados.keys.p256dh, auth: dados.keys.auth });
    return cadastrada ? "configuradas" : "falha";
  } catch {
    return "falha";
  }
}
