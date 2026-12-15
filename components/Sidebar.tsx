import Image from "next/image";
import { Home, LayoutGrid, Settings } from "lucide-react";
import { type Pagina } from "@/types/painel";

export function Sidebar({ ativo, setPagina }: {
  ativo: "home" | "configuracoes";
  setPagina: (pagina: Pagina) => void;
}) {
  return (
    <aside className="dashboard-sidebar">
      <div className="dashboard-brand">
        <Image
          src="/tramontina-logo.png"
          alt="Tramontina"
          width={1831}
          height={281}
          priority
          className="dashboard-brand__logo"
        />
      </div>

      <nav className="dashboard-nav" aria-label="Navegação principal">
        <button
          type="button"
          className={`dashboard-nav__item ${ativo === "home" ? "is-active" : ""}`}
          onClick={() => setPagina("home")}
        >
          <Home size={20} strokeWidth={1.9} />
          <span>Início</span>
        </button>
        <button
          type="button"
          className="dashboard-nav__item"
          onClick={() => setPagina("home")}
        >
          <LayoutGrid size={20} strokeWidth={1.9} />
          <span>Máquinas</span>
        </button>
        <button
          type="button"
          className={`dashboard-nav__item ${ativo === "configuracoes" ? "is-active" : ""}`}
          onClick={() => setPagina("configuracoes")}
        >
          <Settings size={20} strokeWidth={1.9} />
          <span>Configurações</span>
        </button>
      </nav>

      <div className="dashboard-sidebar__flow">
        <span>Fluxo disponível</span>
        <p>
          Selecione uma máquina para criar ou consultar sequências, histórico
          e produzidas.
        </p>
      </div>

      <div className="dashboard-system">
        <div>
          <strong>Sistema</strong>
          <span>Fichas de usinagem</span>
        </div>
        <span className="dashboard-system__online" title="Sistema online" />
      </div>
    </aside>
  );
}
