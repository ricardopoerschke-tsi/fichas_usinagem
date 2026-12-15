import { useEffect, useState } from "react";
import { X } from "lucide-react";

export function Notificacoes() {
  const [aviso, definir] = useState<{ texto: string; sucesso: boolean }>();
  useEffect(() => {
    let timer: number;
    function receber(evento: Event) {
      const mensagem = (evento as CustomEvent).detail;
      definir(mensagem);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => definir(undefined), mensagem.sucesso ? 4000 : 10000);
    }
    window.addEventListener("fichas:aviso", receber);
    return () => {
      window.removeEventListener("fichas:aviso", receber);
      window.clearTimeout(timer);
    };
  }, []);
  if (!aviso) return null;
  return (
    <div role={aviso.sucesso ? "status" : "alert"} className={aviso.sucesso ? "aviso ok" : "aviso"}>
      {aviso.texto}
      <button aria-label="Fechar aviso" onClick={() => definir(undefined)}><X size={18} /></button>
    </div>
  );
}
