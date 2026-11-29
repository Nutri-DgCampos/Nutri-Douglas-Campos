import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import PlanosDaHome from "@/components/home/PlanosDaHome";
import { linkWhatsApp } from "@/lib/contato";
import { mensagemDeInteresse } from "@/lib/planos";
// PROVISÓRIAS (banco de imagens Unsplash, licença Unsplash): trocar pelas
// três fotos originais do Douglas antes de publicar. Fontes em
// docs/home-publica-2026-11-29.md.
import retrato from "@/public/home/retrato.webp";
import trajetoria1 from "@/public/home/trajetoria1.webp";
import trajetoria2 from "@/public/home/trajetoria2.webp";

// Home pública de Douglas Campos (SPEC 29/11/2026). Fica fora dos layouts
// que exigem login; o aplicativo instalado entra por /app (o desvio do modo
// instalado está no layout raiz).
export const metadata: Metadata = {
  title: "Douglas Campos | Acompanhamento nutricional",
  description: "Mais que uma dieta, um estilo de vida! Conhecimento, experiência e acompanhamento próximo para uma rotina com mais equilíbrio.",
  openGraph: {
    title: "Douglas Campos | Acompanhamento nutricional",
    description: "Conhecimento, experiência e acompanhamento próximo para uma rotina com mais equilíbrio.",
    type: "website",
    locale: "pt_BR",
  },
};

const CONTATO = linkWhatsApp(mensagemDeInteresse(null));

function Halter() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden>
      <path d="M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11" />
    </svg>
  );
}

function Cerebro() {
  return (
    <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M12 5.5v13M12 5.5A2.75 2.75 0 0 0 7 4.8a2.8 2.8 0 0 0-2.6 3.6A3 3 0 0 0 3.5 13a3 3 0 0 0 1.9 3.6A2.9 2.9 0 0 0 9 19.7a2.5 2.5 0 0 0 3-1.2M12 5.5a2.75 2.75 0 0 1 5-.7 2.8 2.8 0 0 1 2.6 3.6 3 3 0 0 1 .9 4.6 3 3 0 0 1-1.9 3.6 2.9 2.9 0 0 1-3.6 3.1 2.5 2.5 0 0 1-3-1.2M8 9.5c1.2 0 2 .8 2 2M16 9.5c-1.2 0-2 .8-2 2M8.5 15c1 0 1.8-.5 2.2-1.3M15.5 15c-1 0-1.8-.5-2.2-1.3" />
    </svg>
  );
}

const FORMACOES = [
  { titulo: "Graduação em Nutrição", icone: <i className="pi pi-graduation-cap text-2xl" aria-hidden /> },
  { titulo: "Pós-graduação em Educação Física", icone: <Halter /> },
  { titulo: "Pós-graduação em Psicologia Esportiva", icone: <Cerebro /> },
];

const botaoCheio =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary-700 px-6 py-3 font-semibold text-white no-underline transition hover:bg-primary-800 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-400";
const botaoVazado =
  "inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-primary-700 bg-white px-6 py-3 font-semibold text-primary-800 no-underline transition hover:bg-primary-50 focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-primary-400";

export default function HomePublica() {
  return (
    <div className="min-h-dvh bg-white text-gray-900">
      <header className="sticky top-0 z-30 border-b border-gray-100 bg-white/95 pt-[env(safe-area-inset-top)] backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="#inicio" className="min-w-0 no-underline">
            <span className="block font-[family-name:var(--fonte-titulo)] text-xl font-bold leading-tight text-primary-900 sm:text-2xl">Douglas Campos</span>
            <span className="block text-xs text-primary-700 sm:text-sm">Acompanhamento nutricional</span>
          </a>
          <nav aria-label="Seções" className="flex items-center gap-1 sm:gap-4">
            <a href="#sobre" className="hidden rounded-lg px-2 py-2 font-semibold text-gray-800 no-underline hover:text-primary-700 sm:inline-block">
              Sobre mim
            </a>
            <a href="#planos" className="hidden rounded-lg px-2 py-2 font-semibold text-gray-800 no-underline hover:text-primary-700 sm:inline-block">
              Planos
            </a>
            <Link href="/app" className="inline-flex min-h-11 items-center rounded-xl bg-primary-700 px-4 font-semibold text-white no-underline hover:bg-primary-800">
              Já sou paciente
            </Link>
          </nav>
        </div>
      </header>

      <main>
        <section id="inicio" className="relative overflow-hidden" aria-labelledby="titulo-principal">
          <div className="pointer-events-none absolute -right-40 -top-24 h-[34rem] w-[34rem] rounded-full bg-primary-50" aria-hidden />
          <div className="relative mx-auto grid max-w-6xl items-center gap-8 px-4 py-10 sm:px-6 md:grid-cols-2 md:py-16">
            <div>
              <h1 id="titulo-principal" className="font-[family-name:var(--fonte-titulo)] text-4xl font-extrabold leading-[1.05] text-primary-900 sm:text-5xl lg:text-6xl">
                Mais que uma dieta, um estilo de{" "}
                <span className="relative inline-block">
                  vida!
                  <svg viewBox="0 0 120 12" className="absolute -bottom-2 left-0 h-3 w-full text-primary-500" preserveAspectRatio="none" aria-hidden>
                    <path d="M2 9C30 3 80 2 118 6" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" />
                  </svg>
                </span>
              </h1>
              <p className="mt-6 max-w-md text-lg text-gray-700 sm:text-xl">Conhecimento, experiência e acompanhamento próximo para uma rotina com mais equilíbrio.</p>
              <div className="mt-8 flex flex-wrap gap-3">
                <a href="#planos" className={botaoCheio}>
                  Conheça os planos
                </a>
                <a href={CONTATO} target="_blank" rel="noopener noreferrer" className={botaoVazado}>
                  Fale comigo
                </a>
              </div>
            </div>
            <div className="mx-auto w-full max-w-md md:max-w-none">
              <Image
                src={retrato}
                alt="Douglas Campos de camisa preta, com as mãos juntas"
                priority
                unoptimized
                sizes="(min-width: 768px) 50vw, 100vw"
                className="aspect-[4/5] w-full rounded-3xl bg-gray-200 object-cover object-top shadow-[0_24px_60px_-30px_rgb(6_55_43/0.55)]"
              />
            </div>
          </div>
        </section>

        <section id="sobre" className="scroll-mt-20" aria-labelledby="titulo-sobre">
          <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
            <div className="grid gap-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:items-center">
              <h2 id="titulo-sobre" className="font-[family-name:var(--fonte-titulo)] text-3xl font-extrabold leading-tight text-primary-900 sm:text-4xl">
                Olá, sou Douglas Campos
              </h2>
              <p className="border-primary-200 text-lg text-gray-700 md:border-l-4 md:pl-6">
                Atendo pessoas que buscam emagrecimento e qualidade de vida, além de atletas que desejam melhorar sua performance. Atuo há 20 anos na área e sou ex-atleta de fisiculturismo.
              </p>
            </div>
            <ul className="mt-8 grid gap-4 sm:grid-cols-3" aria-label="Formação acadêmica">
              {FORMACOES.map((f) => (
                <li key={f.titulo} className="flex items-center gap-4 rounded-2xl bg-primary-50/60 p-4">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-primary-700">{f.icone}</span>
                  <span className="font-semibold leading-snug text-gray-900">{f.titulo}</span>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="planos" className="scroll-mt-20 bg-primary-50" aria-labelledby="titulo-planos">
          <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
            <h2 id="titulo-planos" className="text-center font-[family-name:var(--fonte-titulo)] text-3xl font-extrabold text-primary-900 sm:text-4xl">
              Escolha seu acompanhamento
            </h2>
            <PlanosDaHome />
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-4 py-12 sm:px-6" aria-labelledby="titulo-trajetoria">
          <div className="grid items-center gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <Image
                src={trajetoria1}
                alt="Douglas Campos em pose de fisiculturismo, em close"
                unoptimized
                loading="lazy"
                sizes="(min-width: 1024px) 30vw, 50vw"
                className="aspect-[4/5] w-full rounded-3xl bg-primary-100 object-cover object-top"
              />
              <Image
                src={trajetoria2}
                alt="Douglas Campos em pé, em pose de fisiculturismo"
                unoptimized
                loading="lazy"
                sizes="(min-width: 1024px) 30vw, 50vw"
                className="aspect-[4/5] w-full rounded-3xl bg-primary-100 object-cover object-top"
              />
            </div>
            <div>
              <h2 id="titulo-trajetoria" className="font-[family-name:var(--fonte-titulo)] text-3xl font-extrabold leading-tight text-primary-900 sm:text-4xl">
                Experiência que também vem da prática
              </h2>
              <p className="mt-4 text-lg text-gray-700">20 anos de atuação e uma trajetória também vivida no esporte.</p>
            </div>
          </div>
        </section>

        <section className="px-4 pb-10 sm:px-6" aria-labelledby="titulo-contato">
          <div className="mx-auto flex max-w-6xl flex-col items-start gap-5 rounded-3xl bg-gradient-to-r from-primary-900 to-primary-700 px-6 py-8 text-white sm:flex-row sm:items-center sm:justify-between sm:px-10">
            <h2 id="titulo-contato" className="font-[family-name:var(--fonte-titulo)] text-2xl font-extrabold leading-tight sm:text-3xl">
              Vamos conversar sobre seus objetivos?
            </h2>
            <a
              href={CONTATO}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-12 shrink-0 items-center gap-2 rounded-xl bg-[#25d366] px-6 py-3 font-semibold text-primary-900 no-underline hover:bg-[#1fbe5b] focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <i className="pi pi-whatsapp text-xl" aria-hidden />
              Conversar pelo WhatsApp
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-gray-100 pb-[env(safe-area-inset-bottom)]">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-6 sm:px-6">
          <span className="font-[family-name:var(--fonte-titulo)] text-lg font-bold text-primary-900">Douglas Campos</span>
          <span className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            <Link href="/privacidade" className="text-gray-700 underline-offset-4 hover:underline">
              Política de privacidade
            </Link>
            <Link href="/app" className="text-gray-700 underline-offset-4 hover:underline">
              Entrar no aplicativo
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
