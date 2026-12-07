import type { Metadata } from "next";
import Link from "next/link";
import { AlternarTema, SCRIPT_DO_TEMA } from "@/components/ui/AlternarTema";
import { Navegacao } from "@/components/ui/Navegacao";
import { emModoDemo } from "@/lib/demo";
import estilosDemo from "./demo.module.css";
import { classesDasFontes } from "./fontes";
import "./globals.css";

export const metadata: Metadata = {
  title: "Quadrinhos · Portal do autor",
  description: "Upload em lote inteligente, corte em painéis, moderação e leitor por idioma.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    // `data-theme` é posto pelo script do <head> antes da hidratação: o aviso de diferença é esperado e só vale aqui.
    <html lang="pt-BR" className={classesDasFontes} suppressHydrationWarning>
      <head>
        {/* Aplica o tema salvo no cookie `tema` antes da pintura; sem cookie, vale o do sistema. Não torna as rotas dinâmicas. */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_DO_TEMA }} />
      </head>
      <body>
        {emModoDemo() ? (
          <p className={estilosDemo.faixa} role="note">
            <strong>Demonstração somente leitura</strong> — rode localmente para enviar episódios.
          </p>
        ) : null}
        <header className="topo">
          <Link href="/" className="marca">Quadrinhos · Upload inteligente</Link>
          <Navegacao />
          <AlternarTema />
        </header>
        <main className="conteudo">{children}</main>
      </body>
    </html>
  );
}
