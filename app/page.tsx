"use client";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { LoaderCircle, Settings } from "lucide-react";
import { useSessao } from "@/components/Sessao";
import { LogoVaca } from "@/components/ui";
import { supabaseConfigurado } from "@/lib/supabase";

export default function Raiz() {
  const { carregando, sessao, perfil } = useSessao();
  const router = useRouter();
  useEffect(() => {
    if (carregando || !supabaseConfigurado()) return;
    if (!sessao) router.replace("/entrar");
    else if (perfil?.papel === "tecnico") router.replace("/tecnico");
    else if (perfil?.papel === "admin") router.replace("/admin");
    else if (perfil) router.replace("/produtor");
  }, [carregando, sessao, perfil, router]);

  if (!supabaseConfigurado())
    return (
      <main className="mx-auto flex min-h-screen max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
        <LogoVaca className="h-36 animate-crescer" />
        <div className="cartao space-y-2 text-left">
          <p className="flex items-center gap-2 font-extrabold"><Settings className="h-5 w-5 text-pasto-600" /> Falta configurar o Supabase</p>
          <p className="text-base text-mata-900/70">
            Copie <code>.env.example</code> para <code>.env.local</code>, preencha as chaves e reinicie o servidor (veja o README).
          </p>
        </div>
      </main>
    );

  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-8 p-6">
      <LogoVaca className="h-44 animate-crescer" />
      <LoaderCircle className="h-7 w-7 animate-spin text-pasto-600" aria-label="Carregando" />
    </main>
  );
}
