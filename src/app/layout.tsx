import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quadrinhos · Portal do autor",
  description: "Upload em lote inteligente, corte em painéis, moderação e leitor por idioma.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR">
      <body>
        <header className="topo">
          <Link href="/" className="marca">Quadrinhos · Portal do autor</Link>
          <nav aria-label="Principal" className="menu">
            <Link href="/autor">Autor</Link>
            <Link href="/moderacao">Moderação</Link>
            <Link href="/ler">Leitor</Link>
            <Link href="/papel">Papel</Link>
          </nav>
        </header>
        <main className="conteudo">{children}</main>
      </body>
    </html>
  );
}
