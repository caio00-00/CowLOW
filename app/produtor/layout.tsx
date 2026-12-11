"use client";
import { usePathname } from "next/navigation";
import { BarraConexao, Guarda, MenuProdutor, TopoProdutor } from "@/components/ui";

export default function LayoutProdutor({ children }: { children: React.ReactNode }) {
  const caminho = usePathname();
  return (
    <Guarda papeis={["produtor", "tecnico", "admin"]}>
      <BarraConexao />
      <TopoProdutor />
      {/* a chave reinicia a animação de entrada a cada troca de tela */}
      <main key={caminho} className="mx-auto max-w-xl animate-subir px-4 pt-5 pb-36">
        {children}
      </main>
      <MenuProdutor />
    </Guarda>
  );
}
