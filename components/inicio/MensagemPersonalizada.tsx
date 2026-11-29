"use client";

import { useState } from "react";
import { Button } from "primereact/button";
import { InputTextarea } from "primereact/inputtextarea";
import { avisar } from "@/lib/avisos";

// Bloco "Enviar notificação personalizada" dos inícios. Quem chama decide a
// confirmação e o envio (cada módulo tem sua rota e seus destinatários).
// onEnviar devolve true para limpar o campo.
export default function MensagemPersonalizada({
  descricao,
  rotuloDoBotao,
  valorInicial = "",
  onEnviar,
}: {
  descricao: string;
  rotuloDoBotao: string;
  valorInicial?: string;
  onEnviar: (mensagem: string) => Promise<boolean>;
}) {
  const [mensagem, setMensagem] = useState(valorInicial);
  const [enviando, setEnviando] = useState(false);

  async function enviar() {
    const texto = mensagem.trim();
    if (!texto || texto.length > 300) return avisar("Informe uma mensagem de até 300 caracteres.", "warn");
    if (enviando) return;
    setEnviando(true);
    try {
      if (await onEnviar(texto)) setMensagem("");
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="cartao mt-6 p-5 lg:p-6" aria-label="Enviar notificação personalizada">
      <h2 className="text-xl font-bold text-gray-900">Enviar notificação personalizada</h2>
      <p className="mt-1 text-sm text-gray-600">{descricao}</p>
      <InputTextarea
        value={mensagem}
        onChange={(e) => setMensagem(e.target.value)}
        maxLength={300}
        rows={4}
        autoResize
        className="mt-4 w-full"
        placeholder="Digite sua mensagem..."
        aria-label="Mensagem"
      />
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-xs tabular-nums text-gray-500">{mensagem.length}/300 caracteres</p>
        <Button type="button" onClick={enviar} loading={enviando} disabled={enviando} icon="pi pi-send" label={enviando ? "Enviando notificações..." : rotuloDoBotao} />
      </div>
    </section>
  );
}
