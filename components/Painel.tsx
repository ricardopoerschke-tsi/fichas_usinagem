import { dia, prazo } from "@/lib/indicadores";
import { dataInicioHoje } from "@/sequencing/regrasFluxoProdutivo";
import { localizarLimiteCongelado } from "@/sequencing/congelamento";
import { carregarCongelamentoSequencia } from "@/lib/congelamentoSequenciaStorage";
import { Activity, RefreshCw, Boxes, CircleCheck, ListChecks, AlertTriangle } from "lucide-react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { type Pagina } from "@/types/painel";
import { machines } from "@/lib/machines";
import { Sidebar } from "./Sidebar";
import { MachineCard } from "@/components/MachineCard";

export function Painel({ horarios, historicos, atualizar, carregarProducao, erros, pecasPorMaquina, setPagina, abrir }: {
  horarios: Record<string, number>;
  historicos: Record<string, Peca[]>;
  atualizar: () => void;
  carregarProducao: (aberta: boolean) => void;
  erros: Record<string, boolean>;
  pecasPorMaquina: Record<string, Peca[]>;
  setPagina: (pagina: Pagina) => void;
  abrir: (machine: Machine) => void;
}) {
  const comFalhas = machines.some((m) => erros[m.apiFila]);
  const carregando = machines.some((m) => !pecasPorMaquina[m.id] && !erros[m.apiFila]);
  const pecasTodasFilas = machines.flatMap(
    (machine) => pecasPorMaquina[machine.id] ?? []
  );
  const hoje = new Date(dataInicioHoje());
  const prazos = { atrasadas: 0, proximas: 0, noPrazo: 0, semData: 0 };
  for (const peca of pecasTodasFilas) prazos[prazo(peca.prazo, hoje)]++;
  const congeladas = machines.reduce((total, m) => {
    const fila = pecasPorMaquina[m.id];
    if (!fila) return total;
    return total + localizarLimiteCongelado(fila, carregarCongelamentoSequencia(m.id)) + 1;
  }, 0);
  const totalFila = pecasTodasFilas.length;
  const pecasUrgentes = pecasTodasFilas.filter((peca) => peca.urgente).length;
  const ordensEmAndamento = new Set(
    pecasTodasFilas
      .map((peca) => peca.ordem?.trim())
      .filter(
        (ordem): ordem is string =>
          Boolean(ordem) && ordem !== "-" && ordem !== "Sem OF"
      )
  ).size;
  const maiorQuantidade = Math.max(
    ...machines.map((machine) => pecasPorMaquina[machine.id]?.length ?? 0),
    0
  );

  return (
    <div className="dashboard-shell">
      <Sidebar ativo="home" setPagina={setPagina} />

      <main className="dashboard-main">
        <header className="dashboard-header">
          <div>
            <span className="dashboard-eyebrow">Fichas de usinagem</span>
            <h1>Máquinas</h1>
            <p>Selecione uma máquina para visualizar e organizar as fichas.</p>
          </div>

          <div className="dashboard-header__status">
            <span className="dashboard-header__status-icon">
              <Activity size={19} />
            </span>
            <div>
              <span>Status do painel</span>
              <strong>{comFalhas ? "Dados parciais" : carregando ? "Carregando filas…" : "Operação conectada"}</strong>
            </div>
          </div>
        </header>

        <div className="indicadores">
          <span className="atrasadas"><b>{prazos.atrasadas}</b> Atrasadas</span>
          <span className="proximas"><b>{prazos.proximas}</b> Hoje até 3 dias</span>
          <span className="no-prazo"><b>{prazos.noPrazo}</b> Mais de 3 dias</span>
          <span><b>{prazos.semData}</b> Sem data válida</span>
          <span><b>{congeladas}</b> Congeladas</span>
          <button onClick={atualizar}><RefreshCw size={16} /> Atualizar filas</button>
        </div>
        <details className="producao" onToggle={e => carregarProducao(e.currentTarget.open)}>
          <summary>Produção de hoje por máquina</summary>
          <div>
            {machines.map(m => (
              <span key={m.id}>
                {m.numero} · {m.nome}
                <b>{erros[m.apiHistorico] ? "Indisponível" : historicos[m.id]?.filter(
                  p => dia(p.dataProduzido, hoje) === hoje.getTime()
                ).length ?? "…"}</b>
              </span>
            ))}
          </div>
          <small>Contagem de fichas registradas no histórico com data de produção de hoje.</small>
        </details>
        <section id="maquinas" className="machines-section">
          <div className="machines-grid">
            {machines.map((machine) => {
              const fila = pecasPorMaquina[machine.id]?.length ?? 0;
              const progresso =
                maiorQuantidade > 0
                  ? Math.max(8, Math.round((fila / maiorQuantidade) * 100))
                  : 0;

              return (
                <MachineCard
                  key={machine.id}
                  machine={machine}
                  fila={erros[machine.apiFila] ? "—" : pecasPorMaquina[machine.id]?.length ?? "…"}
                  status={erros[machine.apiFila] ? "Falha na leitura" : pecasPorMaquina[machine.id] ? "Ativa" : "Carregando…"}
                  atualizado={horarios[machine.apiFila]}
                  progresso={progresso}
                  onClick={() => abrir(machine)}
                />
              );
            })}
          </div>
        </section>

        <section className="dashboard-stats" aria-label="Resumo das máquinas">
          <div className="dashboard-stat">
            <span className="dashboard-stat__icon is-blue">
              <Boxes size={26} />
            </span>
            <div>
              <span>Peças aguardando</span>
              <strong>{totalFila}</strong>
              <small>nas filas das máquinas</small>
            </div>
          </div>

          <div className="dashboard-stat">
            <span className="dashboard-stat__icon is-green">
              <AlertTriangle size={26} />
            </span>
            <div>
              <span>Peças urgentes</span>
              <strong>{pecasUrgentes}</strong>
              <small>classificadas como urgentes</small>
            </div>
          </div>

          <div className="dashboard-stat">
            <span className="dashboard-stat__icon is-orange">
              <CircleCheck size={26} />
            </span>
            <div>
              <span>Máquinas cadastradas</span>
              <strong>{machines.length}</strong>
              <small>em lib/machines</small>
            </div>
          </div>

          <div className="dashboard-stat">
            <span className="dashboard-stat__icon is-purple">
              <ListChecks size={26} />
            </span>
            <div>
              <span>Ordens em andamento</span>
              <strong>{ordensEmAndamento}</strong>
              <small>OFs distintas nas filas</small>
            </div>
          </div>
        </section>

        <footer className="dashboard-footer">
          © 2026 Tramontina · Fichas de Usinagem
        </footer>
      </main>
    </div>
  );
}
