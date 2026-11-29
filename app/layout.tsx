import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import Script from "next/script";
import "primeicons/primeicons.css";
import "./globals.css";
import Provedores from "@/components/Provedores";
import VisualizadorDeDocumentos from "@/components/VisualizadorDeDocumentos";
import RegistrarServiceWorker from "./RegistrarServiceWorker";

// Corpo do texto e títulos. As fontes vêm dos pacotes @fontsource (as mesmas
// do Google Fonts, licença OFL) e são servidas pelo próprio app: o build não
// depende de acesso à internet.
const fonteCorpo = localFont({
  variable: "--fonte-corpo",
  src: "../node_modules/@fontsource-variable/figtree/files/figtree-latin-wght-normal.woff2",
  weight: "300 900",
  style: "normal",
  display: "swap",
});

const fonteTitulo = localFont({
  variable: "--fonte-titulo",
  src: "../node_modules/@fontsource-variable/bricolage-grotesque/files/bricolage-grotesque-latin-wght-normal.woff2",
  weight: "200 800",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Acompanhamento Nutricional",
  description: "Sistema de acompanhamento nutricional para pacientes.",
  applicationName: "Acompanhamento Nutricional",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Acompanhamento Nutricional",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Usa a área atrás do entalhe e da barra de gestos (aplicativo instalado).
  viewportFit: "cover",
  themeColor: "#06372b",
};

// Instalações antigas abrem "/" (o start_url anterior). No modo instalado
// (Android: display-mode standalone; iOS: navigator.standalone), "/" vai para
// /app, que decide o destino pela sessão no servidor. No navegador comum a
// Home pública continua em "/". Proteção contra laço: a marca do desvio só
// é apagada quando outra página carrega; voltar a "/" sem passar por outra
// tela não desvia de novo.
const DESVIO_DO_INSTALADO = `(function(){try{var k="desvio-instalado";if(location.pathname!=="/"){sessionStorage.removeItem(k);return}var i=(window.matchMedia&&window.matchMedia("(display-mode: standalone)").matches)||window.navigator.standalone===true;if(!i||sessionStorage.getItem(k))return;sessionStorage.setItem(k,"1");location.replace("/app")}catch(e){}})();`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pt-BR"
      className={`${fonteCorpo.variable} ${fonteTitulo.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Script id="desvio-do-instalado" strategy="beforeInteractive">
          {DESVIO_DO_INSTALADO}
        </Script>
        <Provedores>
          <RegistrarServiceWorker />
          {children}
          <VisualizadorDeDocumentos />
        </Provedores>
      </body>
    </html>
  );
}
