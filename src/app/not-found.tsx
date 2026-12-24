import Link from "next/link";

export default function NotFound() {
  return (
    <main className="bv-page flex min-h-screen items-center justify-center p-6 text-center text-[var(--bv-text)]">
      <div className="w-full max-w-lg">
        <p className="text-lg font-bold text-[var(--bv-muted)]">404</p>
        <h1 className="bv-page-title mt-2">Pagina non trovata</h1>
        <p className="bv-lead mx-auto mt-3">L’indirizzo è sbagliato oppure la pagina è stata spostata.</p>
        <Link href="/" className="bv-button-primary mt-7 px-5">
          Torna alla home
        </Link>
      </div>
    </main>
  );
}
