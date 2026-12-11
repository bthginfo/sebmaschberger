import Link from "next/link";
export default function NotFound() {
  return (
    <main className="system-page">
      <div>
        <p>Ihre Website</p>
        <h1>Diese Seite haben wir nicht gefunden.</h1>
        <p>
          Vielleicht hat sich die Adresse geändert. Auf unserer Startseite finden Sie unsere Leistungen, Ansprechpartner
          und Kontaktmöglichkeiten.
        </p>
        <Link href="/">Zur Startseite</Link>
      </div>
    </main>
  );
}
