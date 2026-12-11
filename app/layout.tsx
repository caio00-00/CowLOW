import type { Metadata, Viewport } from "next";
import "@fontsource-variable/nunito";
import "./globals.css";
import { ProvedorSessao } from "@/components/Sessao";
import { RegistrarSW } from "@/components/RegistrarSW";

export const metadata: Metadata = {
  title: "LacZap — custo do litro de leite",
  description: "Registre gastos e leite por voz, veja o custo por litro e cuide do pasto.",
  applicationName: "LacZap",
  appleWebApp: { capable: true, title: "LacZap", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  themeColor: "#f6f1e8",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" className="h-full antialiased">
      <body className="min-h-full">
        <ProvedorSessao>{children}</ProvedorSessao>
        <RegistrarSW />
      </body>
    </html>
  );
}
