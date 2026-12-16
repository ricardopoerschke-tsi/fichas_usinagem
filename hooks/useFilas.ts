import { useState, useEffect, useRef, useCallback, useEffectEvent } from "react";
import { type Peca } from "@/types/peca";
import { type Machine } from "@/types/machine";
import { machines } from "@/lib/machines";
import { carregarFichas } from "@/lib/fichas";

import { notificar } from "@/lib/notificar";
import { recuperarFila, serializarFila, alterarFila, type Alteracao, type Fila } from "@/lib/rascunho";

const chave = (id: string) => "usinagem:rascunho:v1:" + id;
const VALIDADE = 60_000;

export function useFilas() {
  const producaoAberta = useRef(false);
  const [horarios, setHorarios] = useState<Record<string, number>>({});
  const [conflitos, setConflitos] = useState<Record<string, string>>({});
  const conhecidos = useRef(new Map<string, string | null>());
  const anteriores = useRef<Record<string, Fila>>({});
  const [estados, setEstados] = useState<Record<string, Fila>>({});
  const filas = Object.fromEntries(Object.entries(estados).map(([id, fila]) => [id, fila.atual]));
  const pendentesDeSalvar = Object.keys(estados).filter((id) => estados[id].pendente);
  const [historicos, setHistoricos] = useState<Record<string, Peca[]>>({});
  const [carregando, setCarregando] = useState<Record<string, boolean>>({});
  const [erros, setErros] = useState<Record<string, boolean>>({});
  const tentativas = useRef(new Map<string, number>());
  const pendentes = useRef(new Map<string, Promise<void>>());

  useEffect(() => {
    for (const [id, fila] of Object.entries(estados)) {
      const anterior = anteriores.current[id];
      if (anterior === fila || (!fila.pendente && !anterior?.pendente)) continue;
      try {
        const valor = fila.pendente ? serializarFila(fila) : null;
        if (localStorage.getItem(chave(id)) !== conhecidos.current.get(id)) {
          notificar("Outra aba alterou o rascunho da máquina " + id + ". Esta edição ficou apenas na memória.");
          continue;
        }
        if (valor) localStorage.setItem(chave(id), valor);
        else localStorage.removeItem(chave(id));
        conhecidos.current.set(id, valor);
      } catch {
        notificar("Não foi possível guardar o rascunho local. Salve antes de sair.");
      }
    }
    anteriores.current = estados;
  }, [estados]);

  const atualizarFila = useCallback((id: string, acao: Alteracao) => {
    setEstados((atual) => ({ ...atual, [id]: alterarFila(atual[id], acao) }));
  }, []);

  function adicionarQR(id: string, peca: Peca) {
    // Uma resposta iniciada antes da gravação pode trazer a fila antiga.
    const maquina = machines.find(m => m.id === id);
    if (!maquina || !estados[id]) return false;
    pendentes.current.delete(maquina.apiFila);
    atualizarFila(id, { tipo: "adicionar", peca });
    return true;
  }

  const carregar = useCallback((machine: Machine, historico = false, renovar = false) => {
    const url = historico ? machine.apiHistorico : machine.apiFila;
    const anterior = pendentes.current.get(url);
    if (anterior && !renovar) return anterior;

    tentativas.current.set(url, Date.now());
    const pedido = carregarFichas(url, historico)
      .then((pecas) => {
        if (pendentes.current.get(url) !== pedido) return;
        const id = machine.id;
        setHorarios(atual => ({ ...atual, [url]: Date.now() }));
        setErros(atual => atual[url] ? { ...atual, [url]: false } : atual);
        if (historico) {
          setHistoricos(atual => ({ ...atual, [id]: pecas }));
          return;
        }
        if (!conhecidos.current.has(id)) {
          try {
            const texto = localStorage.getItem(chave(id));
            conhecidos.current.set(id, texto);
            if (texto) {
              const recuperada = recuperarFila(pecas, texto);
              if (!recuperada) {
                setConflitos(atual => ({ ...atual, [id]: texto }));
              } else if (recuperada.pendente) {
                setEstados(atual => ({ ...atual, [id]: recuperada }));
                notificar("Rascunho recuperado para a máquina " + id, true);
                return;
              } else {
                localStorage.removeItem(chave(id));
                conhecidos.current.set(id, null);
              }
            }
          } catch {
            notificar("Armazenamento local indisponível. Salve antes de sair.");
          }
        }
        atualizarFila(id, { tipo: "carregar", pecas });
      })
      .catch((error) => {
        if (pendentes.current.get(url) !== pedido) return;
        console.error("Erro ao carregar", url, error);
        setErros((atual) => ({ ...atual, [url]: true }));
      })
      .finally(() => {
        if (pendentes.current.get(url) === pedido) pendentes.current.delete(url);
      });
    pendentes.current.set(url, pedido);
    return pedido;
  }, [atualizarFila]);

  function vencido(url: string) {
    return erros[url] || !horarios[url] || Date.now() - horarios[url] >= VALIDADE;
  }

  function atualizarPainel(forcar = false) {
    if (forcar && pendentesDeSalvar.length) {
      notificar("Os rascunhos foram mantidos. Atualizando as demais filas.");
    }
    if (forcar && producaoAberta.current) carregarProducao(true);
    for (const m of machines) {
      const ultima = tentativas.current.get(m.apiFila) ?? 0;
      if (!estados[m.id]?.pendente && (forcar || Date.now() - ultima >= VALIDADE)) void carregar(m);
    }
  }

  function carregarProducao(aberta: boolean) {
    producaoAberta.current = aberta;
    if (!aberta) return;
    for (const m of machines) {
      if (Date.now() - (tentativas.current.get(m.apiHistorico) ?? 0) >= VALIDADE) void carregar(m, true);
    }
  }

  const atualizarVisiveis = useEffectEvent(() => {
    if (window.location.hash) {
      producaoAberta.current = false;
      return;
    }
    if (document.hidden) return;
    atualizarPainel();
    if (producaoAberta.current) carregarProducao(true);
  });

  useEffect(() => {
    const timer = window.setInterval(atualizarVisiveis, 15000);
    document.addEventListener("visibilitychange", atualizarVisiveis);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", atualizarVisiveis);
    };
  }, []);

  useEffect(() => {
    for (const machine of machines) void carregar(machine);
  }, [carregar]);

  function abrirMaquina(machine: Machine) {
    producaoAberta.current = false;
    if (vencido(machine.apiHistorico)) void carregar(machine, true);
    if (estados[machine.id]?.pendente ||
        (!vencido(machine.apiFila) && !pendentes.current.has(machine.apiFila))) return;
    setCarregando(atual => ({ ...atual, [machine.id]: true }));
    void carregar(machine).finally(() => {
      setCarregando(atual => ({ ...atual, [machine.id]: false }));
    });
  }

  async function recarregar(machine: Machine) {
    const id = machine.id;
    if (!window.confirm("Descartar a edição local da máquina " + id + " e carregar a ordem da planilha?")) return;
    setCarregando(atual => ({ ...atual, [id]: true }));
    try {
      const pecas = await carregarFichas(machine.apiFila);
      if (localStorage.getItem(chave(id)) === conhecidos.current.get(id)) {
        localStorage.removeItem(chave(id));
        conhecidos.current.set(id, null);
      }
      setConflitos(atual => ({ ...atual, [id]: "" }));
      setEstados(atual => ({ ...atual, [id]: alterarFila(undefined, { tipo: "carregar", pecas }) }));
      setHorarios(atual => ({ ...atual, [machine.apiFila]: Date.now() }));
      setErros(atual => ({ ...atual, [machine.apiFila]: false }));
    } catch {
      notificar("Não foi possível recarregar. A edição foi mantida.");
    } finally {
      setCarregando(atual => ({ ...atual, [id]: false }));
    }
  }

  function atualizarHistorico(machine: Machine) {
    setErros((atual) => ({ ...atual, [machine.apiHistorico]: false }));
    void carregar(machine, true, true);
  }

  return { estados, horarios, conflitos, recarregar, atualizarPainel, carregarProducao, filas, pendentesDeSalvar, historicos, erros, abrirMaquina, atualizarFila, atualizarHistorico, carregando, adicionarQR };
}
