import { useState } from "react";
import { Moon, Palette, Sun } from "lucide-react";
import { type Pagina, type Tema } from "@/types/painel";
import { Sidebar } from "./Sidebar";

export function Configuracoes({ setPagina }: { setPagina: (pagina: Pagina) => void }) {
  const [tema, setTema] = useState<Tema>(() =>
    document.documentElement.dataset.theme === "light" ? "light" : "dark"
  );

  function aplicarTema(novoTema: Tema) {
    setTema(novoTema);
    document.documentElement.dataset.theme = novoTema;

    try {
      window.localStorage.setItem("fichas-usinagem-tema", novoTema);
    } catch {
      // O tema continua aplicado durante a sessão quando o armazenamento está indisponível.
    }
  }

  return (
    <div className="dashboard-shell">
      <Sidebar ativo="configuracoes" setPagina={setPagina} />

      <main className="dashboard-main settings-main">
        <header className="dashboard-header">
          <div>
            <span className="dashboard-eyebrow">Preferências visuais</span>
            <h1>Configurações</h1>
            <p>Personalize somente a aparência do sistema.</p>
          </div>

          <div className="dashboard-header__status">
            <span className="dashboard-header__status-icon">
              <Palette size={19} />
            </span>
            <div>
              <span>Tema atual</span>
              <strong>{tema === "dark" ? "Escuro" : "Claro"}</strong>
            </div>
          </div>
        </header>

        <section className="appearance-panel">
          <div className="appearance-panel__heading">
            <span className="appearance-panel__icon">
              <Palette size={25} />
            </span>
            <div>
              <h2>Aparência da interface</h2>
              <p>Escolha o tema que será usado neste navegador.</p>
            </div>
          </div>

          <div className="theme-options" role="radiogroup" aria-label="Tema">
            <button
              type="button"
              role="radio"
              aria-checked={tema === "dark"}
              className={`theme-option ${tema === "dark" ? "is-selected" : ""}`}
              onClick={() => aplicarTema("dark")}
            >
              <span className="theme-option__preview is-dark">
                <span />
                <span />
                <span />
              </span>
              <span className="theme-option__description">
                <span className="theme-option__title">
                  <Moon size={20} />
                  Tema escuro
                </span>
                <small>Visual atual aprovado, com fundo azul-escuro.</small>
              </span>
              <span className="theme-option__check" aria-hidden="true">
                ✓
              </span>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={tema === "light"}
              className={`theme-option ${tema === "light" ? "is-selected" : ""}`}
              onClick={() => aplicarTema("light")}
            >
              <span className="theme-option__preview is-light">
                <span />
                <span />
                <span />
              </span>
              <span className="theme-option__description">
                <span className="theme-option__title">
                  <Sun size={20} />
                  Tema claro
                </span>
                <small>Fundo claro, cards brancos e azul Tramontina.</small>
              </span>
              <span className="theme-option__check" aria-hidden="true">
                ✓
              </span>
            </button>
          </div>

          <div className="appearance-panel__note">
            A preferência é salva automaticamente neste navegador.
          </div>
        </section>

        <footer className="dashboard-footer">
          © 2026 Tramontina · Fichas de Usinagem
        </footer>
      </main>
    </div>
  );
}
