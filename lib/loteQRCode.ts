// Antecipa consultas lentas, mas só grava uma ficha por vez, na ordem da câmera.
export function criarLote<T>(
  consultar: (codigo: string) => Promise<T>,
  gravar: (codigo: string, ficha: T) => Promise<void>,
  falhar: (codigo: string, erro: unknown) => void,
) {
  const capturados = new Set<string>();
  const fila: string[] = [];
  let consultas = 0;
  let anterior = Promise.resolve();

  function iniciar() {
    while (consultas < 3 && fila.length) {
      const codigo = fila.shift()!;
      consultas++;
      const resultado = consultar(codigo).then(
        ficha => ({ ok: true as const, ficha }),
        erro => ({ ok: false as const, erro }),
      ).finally(() => {
        consultas--;
        iniciar();
      });
      anterior = anterior.then(async () => {
        const item = await resultado;
        if (!item.ok) throw item.erro;
        await gravar(codigo, item.ficha);
      }).catch(erro => falhar(codigo, erro));
    }
  }

  return {
    capturar(codigo: string) {
      if (!codigo || capturados.has(codigo)) return false;
      capturados.add(codigo);
      fila.push(codigo);
      iniciar();
      return true;
    },
    repetir(codigo: string) {
      fila.push(codigo);
      iniciar();
    },
  };
}
