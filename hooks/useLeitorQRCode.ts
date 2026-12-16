import { useState, useEffect, useRef, useEffectEvent } from "react";
import type { Peca } from "@/types/peca";
import { notificar } from "@/lib/notificar";

type Leitura = {
  id: string;
  maquinaId: string;
  codigo: string;
  lote: string;
  numero: number;
  criada: number;
  status: "Enviando" | "Pendente" | "Adicionada" | "Já lida" | "Erro" | "Não enviada";
  detalhe: string;
  peca?: Peca;
};

const prefixo = "usinagem:qr:v1:";

async function enviar(dados: object) {
  const resposta = await fetch("/api/fichas/lotes", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados),
    signal: AbortSignal.timeout(10000),
  });
  const resultado = await resposta.json();
  if (!resposta.ok) throw new Error(resultado.error || "Falha no envio");
  return resultado;
}

export function falhou(item: Leitura) {
  return item.status === "Erro" || item.status === "Não enviada";
}

export function emAndamento(item: Leitura) {
  return item.status === "Enviando" || item.status === "Pendente";
}

export function useLeitorQRCode(adicionar: (id: string, peca: Peca) => boolean) {
  const [leituras, setLeituras] = useState<Leitura[]>([]);
  const [offline, setOffline] = useState(false);
  const envios = useRef(Promise.resolve());

  function registrar(item: Leitura) {
    try {
      if (emAndamento(item) || falhou(item)) {
        localStorage.setItem(prefixo + item.id, JSON.stringify(item));
      } else localStorage.removeItem(prefixo + item.id);
    } catch {
      notificar("Não foi possível guardar o acompanhamento das fichas neste celular.");
    }
    setLeituras(lista => lista.some(l => l.id === item.id)
      ? lista.map(l => l.id === item.id ? item : l)
      : [...lista, item]);
  }

  function enviarFicha(item: Leitura) {
    registrar({ ...item, status: "Enviando", detalhe: "" });
    envios.current = envios.current.then(async () => {
      try {
        const resposta = await enviar({ id: item.id, maquinaId: item.maquinaId, codigo: item.codigo });
        if (!resposta.recebido) throw new Error("Envio sem confirmação");
        registrar({ ...item, status: "Pendente", detalhe: "" });
      } catch (erro) {
        registrar({ ...item, status: "Não enviada", detalhe: erro instanceof Error ? erro.message : "Sem confirmação" });
      }
    });
  }

  useEffect(() => {
    try {
      const anteriores: Leitura[] = Object.keys(localStorage)
        .filter(chave => chave.startsWith(prefixo))
        .map(chave => JSON.parse(localStorage.getItem(chave)!));
      anteriores.sort((a, b) => a.criada - b.criada);
      const timer = window.setTimeout(() => {
        for (const item of anteriores) {
          registrar(item.status === "Enviando"
            ? { ...item, status: "Não enviada", detalhe: "Envio interrompido. Confirme novamente." }
            : item);
        }
      }, 0);
      return () => window.clearTimeout(timer);
    } catch {
      notificar("Não foi possível recuperar as leituras anteriores.");
    }
  }, []);

  const consultar = useEffectEvent(async () => {
    const pendentes = leituras.filter(l => l.status === "Pendente");
    if (!pendentes.length) return;
    try {
      const respostas: Leitura[] = await enviar({ ids: pendentes.map(l => l.id) });
      setOffline(false);
      let concluidas = 0;
      for (const item of pendentes) {
        const resposta = respostas.find(r => r.id === item.id);
        if (!resposta || resposta.status === "Pendente") continue;
        if (resposta.peca && !adicionar(item.maquinaId, resposta.peca)) continue;
        if (resposta.status !== "Erro") concluidas++;
        registrar({ ...item, ...resposta });
        if (resposta.status === "Erro") navigator.vibrate?.([150, 80, 150]);
      }
      if (concluidas === pendentes.length) {
        notificar("Processamento das fichas concluído.", true);
      }
    } catch {
      setOffline(true);
    }
  });

  useEffect(() => {
    let ativo = true;
    let timer: number;
    async function acompanhar() {
      await consultar();
      if (ativo) timer = window.setTimeout(acompanhar, 1500);
    }
    timer = window.setTimeout(acompanhar, 500);
    return () => { ativo = false; window.clearTimeout(timer); };
  }, []);

  function repetir(item: Leitura) {
    if (item.status === "Não enviada") return enviarFicha(item);
    descartar(item);
    enviarFicha({ ...item, id: crypto.randomUUID() });
  }

  function descartar(item: Leitura) {
    try { localStorage.removeItem(prefixo + item.id); } catch { /* Apenas na memória. */ }
    setLeituras(lista => lista.filter(l => l.id !== item.id));
  }

  function capturar(maquinaId: string, lote: string, codigo: string, numero: number) {
    enviarFicha({ id: crypto.randomUUID(), maquinaId, lote, codigo, numero, criada: Date.now(), status: "Enviando", detalhe: "" });
    navigator.vibrate?.(55);
  }

  return { leituras, offline, repetir, descartar, capturar };
}

export type ControleQR = ReturnType<typeof useLeitorQRCode>;
