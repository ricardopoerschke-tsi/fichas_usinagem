export function formatarDataHoje() {
  const hoje = new Date();
  return hoje.toLocaleDateString("pt-BR");
}
