export function notificar(texto: string, sucesso = false) {
  window.dispatchEvent(new CustomEvent("fichas:aviso", { detail: { texto, sucesso } }));
}
