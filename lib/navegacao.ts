import type { Pagina } from "../types/painel";
import { machinesById } from "./machines";

export function destino(hash: string) {
  const [pagina, id, ...extras] = hash.slice(1).split("/");
  if (pagina === "configuracoes" && !id) return { pagina, maquina: null } as const;

  if (id && !extras.length && Object.hasOwn(machinesById, id)) {
    switch (pagina) {
      case "maquina":
      case "historico":
      case "adicionarFichas":
      case "verSequencia":
      case "editarSequencia":
        return { pagina, maquina: machinesById[id] } as const;
    }
  }
  return { pagina: "home", maquina: null } as const;
}

export function endereco(pagina: Pagina, id?: string) {
  if (pagina === "configuracoes") return "#configuracoes";
  if (pagina === "home" || !id) return "";
  return "#" + pagina + "/" + id;
}

// Os botões Voltar reutilizam a entrada anterior sem apagar o caminho de ida.
export function navegar(janela: Window, hash: string, voltar: boolean) {
  const { history, location } = janela;
  if (location.hash === hash) return;
  if (voltar && history.state?.origemSequenciador === hash) {
    history.back();
    return;
  }
  history.pushState(
    { origemSequenciador: location.hash },
    "",
    location.pathname + location.search + hash
  );
  janela.dispatchEvent(new Event("sequenciador:navegar"));
}
