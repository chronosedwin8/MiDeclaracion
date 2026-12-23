import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "MiDeclaración — Declaración de renta para personas naturales",
  description: "Sube tus documentos y obtén el borrador de tu declaración de renta (Formulario 210) listo para presentar en la DIAN.",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es-CO">
      <body>
        <header className="barra">
          <Link href="/" className="marca">MiDeclaración</Link>
          <nav><Link href="/casos">Mis declaraciones</Link>{" · "}<Link href="/historico">Histórico</Link></nav>
        </header>
        <main>{children}</main>
        <footer style={{ maxWidth: 980, margin: "0 auto", padding: "0 24px 24px" }} className="nota">
          MiDeclaración prepara un borrador con la información que suministras. No es asesoría tributaria: tú revisas, firmas y presentas tu declaración en los servicios en línea de la DIAN.
        </footer>
      </body>
    </html>
  );
}
