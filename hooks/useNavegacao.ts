import { useEffect, useEffectEvent, useRef, useState } from "react";
import type { Machine } from "@/types/machine";
import type { Pagina } from "@/types/painel";
import { destino, endereco, navegar } from "@/lib/navegacao";

export function useNavegacao(aoAbrir: (maquina: Machine) => void, pendente: boolean) {
  const [tela, setTela] = useState(() => destino(""));
  const ultimoHash = useRef<string | null>(null);

  const sincronizar = useEffectEvent(() => {
    const hash = window.location.hash;
    if (ultimoHash.current === hash) return;
    ultimoHash.current = hash;
    const proxima = destino(hash);
    if (proxima.maquina && proxima.maquina.id !== tela.maquina?.id) {
      aoAbrir(proxima.maquina);
    }
    setTela(proxima);
  });

  useEffect(() => {
    const eventos = ["popstate", "hashchange", "sequenciador:navegar"];
    for (const evento of eventos) window.addEventListener(evento, sincronizar);
    sincronizar();
    return () => {
      for (const evento of eventos) window.removeEventListener(evento, sincronizar);
    };
  }, []);

  useEffect(() => {
    if (!pendente) return;
    function avisar(evento: BeforeUnloadEvent) {
      evento.preventDefault();
      evento.returnValue = true;
    }
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [pendente]);

  function setPagina(pagina: Pagina) {
    const voltar = pagina === "home" || pagina === "maquina";
    navegar(window, endereco(pagina, tela.maquina?.id), voltar);
  }

  function abrir(maquina: Machine) {
    navegar(window, endereco("maquina", maquina.id), false);
  }

  return { ...tela, abrir, setPagina };
}
