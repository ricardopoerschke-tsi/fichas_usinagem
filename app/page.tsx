"use client";

import { useState } from "react";
import { useNavegacao } from "@/hooks/useNavegacao";
import type { Setup } from "@/types/painel";
import { Notificacoes } from "@/components/Notificacoes";
import { Configuracoes } from "@/components/Configuracoes";
import { Painel } from "@/components/Painel";
import { Maquina } from "@/components/Maquina";
import { useFilas } from "@/hooks/useFilas";

export default function Sequenciador() {
  const [setupAtual, setSetupAtual] = useState<Setup>("morsa");
  const {
    estados, horarios, conflitos, recarregar, atualizarPainel, carregarProducao,
    filas, historicos, abrirMaquina, atualizarFila, atualizarHistorico,
    erros, carregando, pendentesDeSalvar,
  } = useFilas();
  const { pagina, maquina, abrir, setPagina } = useNavegacao(
    abrirMaquina, pendentesDeSalvar.length > 0
  );

  function renderizarTela() {
    if (pagina === "configuracoes") return <Configuracoes setPagina={setPagina} />;
    if (pagina === "home" || !maquina) {
      return <Painel horarios={horarios} historicos={historicos} atualizar={() => atualizarPainel(true)}
        carregarProducao={carregarProducao} erros={erros} pecasPorMaquina={filas} setPagina={setPagina} abrir={abrir} />;
    }

    if (carregando[maquina.id] || erros[maquina.apiFila] || !filas[maquina.id]) {
      return (
        <main className="machine-workspace">
          <button className="machine-back-button" onClick={() => setPagina("home")}>Voltar</button>
          <p role="status">{erros[maquina.apiFila]
            ? "Erro ao carregar a fila"
            : "Carregando fila"} da máquina {maquina.numero}</p>
        </main>
      );
    }

    const conflito = conflitos[maquina.id];
    if (conflito) {
      return (
        <main className="machine-workspace">
          <section className="machine-workspace__content conflito">
            <h1>Rascunho da máquina {maquina.numero}</h1>
            <p>A fila mudou ou contém referências ambíguas. A ordem local foi preservada e não foi aplicada à planilha.</p>
            <a download={`rascunho-${maquina.id}.json`} href={"data:application/json;charset=utf-8," + encodeURIComponent(conflito)}>Baixar rascunho</a>
            <button onClick={() => recarregar(maquina)}>Usar fila da planilha</button>
            <button onClick={() => setPagina("home")}>Voltar</button>
          </section>
        </main>
      );
    }
    return (
      <Maquina
        key={maquina.id}
        maquina={maquina}
        pagina={pagina}
        setPagina={setPagina}
        fila={estados[maquina.id]}
        recarregar={() => recarregar(maquina)}
        alterar={(acao) => atualizarFila(maquina.id, acao)}
        historico={historicos[maquina.id]}
        erroHistorico={erros[maquina.apiHistorico]}
        atualizarHistorico={() => atualizarHistorico(maquina)}
        setupAtual={setupAtual}
        setSetupAtual={setSetupAtual}
      />
    );
  }

  return (
    <>
      <Notificacoes />
      {pendentesDeSalvar.length > 0 && (
        <aside className="aviso-rascunho" role="status">
          <strong>Sequência não salva</strong>
          <span>{pendentesDeSalvar.length === 1 ? "Máquina" : "Máquinas"} {pendentesDeSalvar.join(", ")}</span>
          <span>Use “Salvar sequência” para enviar as alterações à planilha.</span>
        </aside>
      )}
      {renderizarTela()}
    </>
  );
}
