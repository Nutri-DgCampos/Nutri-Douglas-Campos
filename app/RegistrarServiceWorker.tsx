"use client";

import { useEffect } from "react";
// Captura o convite de instalação do navegador desde a primeira carga.
import "@/lib/instalacao";

export default function RegistrarServiceWorker() {
  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { updateViaCache: "none" })
        .then((registro) => registro.update().catch(() => undefined))
        .catch((erro) => {
          console.error("Erro ao registrar Service Worker:", erro);
        });
    }
  }, []);

  return null;
}