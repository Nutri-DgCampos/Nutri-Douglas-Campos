import Link from "next/link";

// Cartão de indicador dos inícios (Nutrição e Treino). valor: número já
// contado, "carregando" ou "falha" (mostra "—", nunca zero).
export default function CartaoDoInicio({
  titulo,
  valor,
  icone,
  destino,
  atencao = false,
}: {
  titulo: string;
  valor: number | "carregando" | "falha";
  icone: string;
  destino: string;
  atencao?: boolean;
}) {
  return (
    <Link href={destino} className="cartao block p-4 no-underline transition hover:border-primary-300 lg:p-5" aria-label={`${titulo}: ${valor === "carregando" ? "carregando" : valor === "falha" ? "não foi possível carregar" : valor}`}>
      <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${atencao ? "bg-atencao-50 text-atencao-700" : "bg-primary-50 text-primary-700"}`}>
        <i className={`pi ${icone}`} aria-hidden />
      </span>
      <p className="mt-3 font-[family-name:var(--fonte-titulo)] text-3xl font-bold tabular-nums text-gray-900">{valor === "carregando" ? "..." : valor === "falha" ? "—" : valor}</p>
      <p className="mt-0.5 text-sm text-gray-500">{titulo}</p>
    </Link>
  );
}
