"use client";

import { useSyncExternalStore } from "react";

// Instalação do aplicativo (PWA).
//
// O Chrome e o Edge avisam que o site pode ser instalado com o evento
// "beforeinstallprompt", que chega uma única vez, logo na carga da página.
// Ele é guardado aqui para o botão "Instalar aplicativo" usar quando o
// paciente tocar nele. No iPhone não existe esse evento: a instalação é
// pelo menu Compartilhar → "Adicionar à Tela de Início".
//
// Samsung Internet (04/11/2026): o app que ele gera ao instalar é feito para
// uma versão antiga do Android, e o Play Protect do Android 14 em diante
// bloqueia ("App de risco bloqueado"). Nesse navegador a orientação é
// instalar pelo Chrome, com um link que abre a mesma página no Chrome.
//
// Limites (SPEC do balão, 28/11/2026, seção 4): o site não enumera as
// instalações de outros navegadores, perfis ou aparelhos, e a ausência do
// evento não prova nada. Por isso existe "desconhecido", separado de
// "instalado". Só contam como instalação confirmada neste contexto: aberto
// pelo ícone (display-mode standalone / navigator.standalone) ou o evento
// "appinstalled" desta página.

type EventoDeInstalacao = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let convite: EventoDeInstalacao | null = null;
let instaladoAgora = false;
const ouvintes = new Set<() => void>();
const avisar = () => ouvintes.forEach((ouvir) => ouvir());

if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (evento) => {
    // Sem isso o navegador pode mostrar a própria barra e consumir o convite.
    evento.preventDefault();
    convite = evento as EventoDeInstalacao;
    avisar();
  });
  window.addEventListener("appinstalled", () => {
    convite = null;
    instaladoAgora = true;
    avisar();
  });
  // Mudança de modo (ex.: a mesma página passa a rodar como app).
  try {
    window.matchMedia("(display-mode: standalone)").addEventListener("change", avisar);
  } catch {
    // Navegador antigo: sem reavaliação automática.
  }
}

// instalado: aberto pelo ícone ou instalação confirmada nesta página.
// pode-instalar: o navegador ofereceu o evento nativo (não instalado neste
// navegador/perfil). samsung/ios: só orientação manual. desconhecido: sem
// informação suficiente (pode estar instalado em outro lugar).
export type SituacaoDaInstalacao = "instalado" | "pode-instalar" | "samsung" | "ios" | "desconhecido";

export function ehSamsungInternet(agente: string) {
  return /SamsungBrowser\//i.test(agente);
}

export function ehIos() {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

// Aberto pelo ícone (o contexto atual É o aplicativo instalado).
export function abertoComoAplicativo() {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

// Link que abre o endereço no Chrome do Android; sem o Chrome, a loja abre
// na página dele.
export function linkParaChrome(endereco: string) {
  const url = new URL(endereco);
  const loja = "https://play.google.com/store/apps/details?id=com.android.chrome";
  return `intent://${url.host}${url.pathname}${url.search}#Intent;scheme=${url.protocol.replace(":", "")};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(loja)};end`;
}

function situacao(): SituacaoDaInstalacao {
  if (typeof window === "undefined") return "desconhecido";
  if (instaladoAgora || abertoComoAplicativo()) return "instalado";
  // Antes do convite: o Samsung Internet também oferece instalar.
  if (ehSamsungInternet(navigator.userAgent)) return "samsung";
  if (convite) return "pode-instalar";
  return ehIos() ? "ios" : "desconhecido";
}

function assinar(ouvir: () => void) {
  ouvintes.add(ouvir);
  return () => ouvintes.delete(ouvir);
}

export function useSituacaoDaInstalacao() {
  return useSyncExternalStore(assinar, situacao, () => "desconhecido" as const);
}

// Abre a janela de instalação do navegador (só no clique). O evento é
// consumido: não é reutilizado depois de aceito ou recusado. "aceito" não é
// a confirmação técnica; essa vem do evento appinstalled.
export async function instalar(): Promise<"aceito" | "recusado" | "indisponivel"> {
  if (!convite) return "indisponivel";
  const evento = convite;
  convite = null;
  avisar();
  await evento.prompt();
  const escolha = await evento.userChoice;
  avisar();
  return escolha.outcome === "accepted" ? "aceito" : "recusado";
}
