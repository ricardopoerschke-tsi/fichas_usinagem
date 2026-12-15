const MAQUINAS = {
  "6064": {
    fila: "6064",
    historico: "Historico_6064",
  },
  "5825": {
    fila: "5825",
    historico: "Historico_5825",
  },
  "1572": {
    fila: "1572",
    historico: "Historico_1572",
    proximaFila: "1516",
  },
  "1516": {
    fila: "1516",
    historico: "Historico_1516",
  },
  "725": {
    fila: "725",
    historico: "Historico_725",
  },
  "5759": {
    fila: "5759",
    historico: "Historico_5759",
    proximaFila: "1516",
  },
  "618": {
    fila: "618",
    historico: "Historico_618",
  },
  "6003": {
    fila: "6003",
    historico: "Historico_6003",
  },
  "904": {
    fila: "904",
    historico: "Historico_904",
  },
  "641": {
    fila: "641",
    historico: "Historico_641",
  },
  "646": {
    fila: "646",
    historico: "Historico_646",
  },
  "10708": {
    fila: "10708",
    historico: "Historico_10708",
  },
};

function doPost(e) {
  try {
    const body = JSON.parse(e.postData.contents);
    const tokenEsperado = obterTokenApi();

    if (!tokenEsperado || body.token !== tokenEsperado) {
      return resposta({ success: false, error: "Token inválido" });
    }

    if (body.acao === "lerFichaQr") {
      return lerFichaQr(body);
    }

    if (!body.maquinaId || !Object.prototype.hasOwnProperty.call(MAQUINAS, body.maquinaId)) {
      return resposta({
        success: false,
        error: "Máquina inválida ou não informada",
      });
    }

    if (body.acao === "verificarFila") {
      return resposta({ success: true, controle: "fila-mes-v1", confere: conferirOrdemAtual(body) });
    }

    const lock = LockService.getScriptLock();
    if (!lock.tryLock(10000)) {
      return resposta({ success: false, error: "Gravação em andamento. Tente novamente." });
    }
    try {
      if (body.acao === "adicionarFicha") return adicionarFicha(body);
      if (body.acao === "salvarSequencia" || body.acao === "produzidas") {
        if (!Array.isArray(body.base)) {
          return resposta({ success: false, error: "Atualize o sequenciador e reabra a máquina antes de gravar." });
        }
        if (!conferirOrdemAtual(body)) {
          return resposta({ success: false, conflito: true, error: "A fila mudou. Confira a planilha antes de gravar." });
        }
        return body.acao === "salvarSequencia" ? salvarSequencia(body) : moverProduzidas(body);
      }
    } finally {
      try { SpreadsheetApp.flush(); } finally { lock.releaseLock(); }
    }

    return resposta({
      success: false,
      error: "Ação inválida",
    });
  } catch (error) {
    return resposta({
      success: false,
      error: String(error),
    });
  }
}

function obterTokenApi() {
  return PropertiesService
    .getScriptProperties()
    .getProperty("APPS_SCRIPT_TOKEN") || "";
}






function lerFichaQr(body) {
  const spreadsheetId = extrairSpreadsheetId(body.urlQr);

  if (!spreadsheetId) {
    return resposta({
      success: false,
      error: "O QR Code não contém um link válido do Google Sheets",
    });
  }

  let planilha;

  try {
    planilha = SpreadsheetApp.openById(spreadsheetId);
  } catch (error) {
    return resposta({
      success: false,
      error: "Não foi possível acessar a planilha da ficha",
      details: String(error),
    });
  }

  const abas = planilha.getSheets();

  if (abas.length === 0) {
    return resposta({
      success: false,
      error: "A planilha da ficha não possui abas",
    });
  }

  const aba = abas[0];
  const valores = aba.getDataRange().getDisplayValues();

  // O modelo atual da ficha ocupa B2:E18. Nas linhas mescladas, o conteúdo
  // completo fica armazenado na primeira célula da mesclagem (coluna B).
  const observacaoLinha = valorCelula(valores, "B6");
  const processoInterno = valorCelula(valores, "B7");
  const processoExterno = valorCelula(valores, "B8");
  const novoModelo = normalizarRotulo(processoInterno).startsWith("processo interno");

  const ficha = {
    quantidadeCorte: valorCelula(valores, "B5") || localizarAbaixo(valores, ["Quant. Corte", "Quantidade Corte"]),
    quantidade: valorCelula(valores, "C5") || localizarAbaixo(valores, ["Quant. Final", "Quantidade Final"]),
    material: valorCelula(valores, "D5") || localizarAbaixo(valores, ["Material"]),
    dimensoes: valorCelula(valores, "E5") || localizarAbaixo(valores, ["Dimensões", "Dimensoes"]),
    observacoes: novoModelo ? observacaoLinha : localizarAbaixo(valores, ["Observação", "Observacao"]),
    processoInterno: novoModelo ? processoInterno : "",
    processoExterno: novoModelo ? processoExterno : "",
    desenho: valorCelula(valores, "C10") || localizarAbaixo(valores, ["Nº Desenho", "N° Desenho", "No Desenho"]),
    descricao: valorCelula(valores, "D10") || localizarAbaixo(valores, ["Descrição", "Descricao"]),
    projeto: valorCelula(valores, "E10") || localizarAbaixo(valores, ["Projeto"]),
    ordemFabricacao: valorCelula(valores, "C11") || localizarDireita(valores, ["Ordem Fab.", "Ordem Fab", "Ordem Fabricação"]),
    referencia: valorCelula(valores, "E11") || localizarDireita(valores, ["Referência", "Referencia"]),
    numeroMaquina: valorCelula(valores, "C12") || localizarDireita(valores, ["Nº Máq.", "N° Máq.", "Nº Maq.", "No Maq."]),
    secao: valorCelula(valores, "E12") || localizarDireita(valores, ["Seção", "Secao"]),
    solicitacao: valorCelula(valores, "C13") || localizarDireita(valores, ["Solicitação", "Solicitacao"]),
    codigoGpp: valorCelula(valores, "E13") || localizarDireita(valores, ["Código GPP", "Codigo GPP"]),
    materialUrgente: valorCelula(valores, "C14") || localizarDireita(valores, ["Material URG"]),
    peso: localizarDireita(valores, ["Peso"]),
    motivo: novoModelo ? valorCelula(valores, "B15") : localizarAbaixo(valores, ["Motivo"]),
    linkIsfSoft: novoModelo ? valorCelula(valores, "B16") : "",
    responsavel: valorCelula(valores, "C17") || localizarDireita(valores, ["Responsável", "Responsavel"]),
    ordemMes: valorCelula(valores, "C3") || localizarDireita(valores, ["MES"]),
    sap: valorCelula(valores, "E3"),
    dataSolicitado: valorCelula(valores, "C18") || localizarDireita(valores, ["Data Solicitado", "Data Solicitação"]),
    prazoUsinagem: valorCelula(valores, "E17") || localizarDireita(valores, ["Data Usinagem", "Prazo Usinagem"]),
    dataFinal: valorCelula(valores, "E18"),
    dataEntrada: localizarDireita(valores, ["Data Entrada"]),
  };

  if (!ficha.desenho && !ficha.referencia && !ficha.ordemMes) {
    return resposta({
      success: false,
      error: "A planilha foi aberta, mas não possui o formato esperado de ficha",
    });
  }

  return resposta({
    success: true,
    spreadsheetId,
    tituloPlanilha: planilha.getName(),
    nomeAba: aba.getName(),
    ficha,
  });
}

function adicionarFicha(body) {
  const ficha = body.ficha || {};
  const desenho = String(ficha.desenho || "").trim();
  const ordemMes = String(ficha.ordemMes || "").trim();

  if (!desenho || !ordemMes) {
    return resposta({
      success: false,
      error: "Desenho e MES são obrigatórios para adicionar a ficha",
    });
  }

  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = MAQUINAS[body.maquinaId];
  const aba = ss.getSheetByName(config.fila);

  if (!aba || aba.getLastRow() === 0) {
    return resposta({
      success: false,
      error: "Aba da máquina ou cabeçalho não encontrado",
    });
  }

  const ultimaColuna = aba.getLastColumn();
  const cabecalho = aba.getRange(1, 1, 1, ultimaColuna).getDisplayValues()[0];
  const indiceDesenho = localizarIndiceCabecalho(cabecalho, ["Desenho"]);
  const indiceOrdemMes = localizarIndiceCabecalho(cabecalho, [
    "Ordem mes",
    "Ordem MES",
    "MES",
  ]);
  const indicePrazo = localizarIndiceCabecalho(cabecalho, ["Prazo"]);
  const indiceProcessos = localizarIndiceCabecalho(cabecalho, ["Processos"]);
  const indiceUrgente = localizarIndiceCabecalho(cabecalho, ["Urgente"]);
  const indiceObservacoes = localizarIndiceCabecalho(cabecalho, ["Observações", "Observacoes"]);
  const prazoUsinagem = String(
    ficha.prazoUsinagem || ficha.dataEntrada || ""
  ).trim();
  const processos = [ficha.processoInterno, ficha.processoExterno]
    .map((valor) => String(valor || "").trim())
    .filter(Boolean)
    .join(" | ");
  const urgente = String(ficha.materialUrgente || "").trim();
  const observacoes = [
    ficha.observacoes,
    ficha.referencia ? `Referência: ${ficha.referencia}` : "",
    ficha.codigoGpp ? `Código GPP: ${ficha.codigoGpp}` : "",
  ]
    .map((valor) => String(valor || "").trim())
    .filter(Boolean)
    .join(" | ");

  if (indiceDesenho < 0 || indiceOrdemMes < 0) {
    return resposta({
      success: false,
      error: "Cabeçalhos Desenho e Ordem mes não encontrados na aba de destino",
    });
  }

  if (aba.getLastRow() >= 2) {
    const existentes = aba
      .getRange(2, 1, aba.getLastRow() - 1, ultimaColuna)
      .getDisplayValues();

    const indiceDuplicada = existentes.findIndex((linha) =>
      String(linha[indiceDesenho]).trim().toUpperCase() === desenho.toUpperCase() &&
      String(linha[indiceOrdemMes]).trim().toUpperCase() === ordemMes.toUpperCase()
    );

    if (indiceDuplicada >= 0) {
      const numeroLinha = indiceDuplicada + 2;
      let fichaAtualizada = false;
      fichaAtualizada = atualizarSeNecessario(aba, numeroLinha, indicePrazo, prazoUsinagem, existentes[indiceDuplicada]) || fichaAtualizada;
      fichaAtualizada = atualizarSeNecessario(aba, numeroLinha, indiceProcessos, processos, existentes[indiceDuplicada]) || fichaAtualizada;
      fichaAtualizada = atualizarSeNecessario(aba, numeroLinha, indiceUrgente, urgente, existentes[indiceDuplicada]) || fichaAtualizada;
      fichaAtualizada = atualizarSeNecessario(aba, numeroLinha, indiceObservacoes, observacoes, existentes[indiceDuplicada]) || fichaAtualizada;

      return resposta({
        success: true,
        adicionada: false,
        duplicada: true,
        atualizada: fichaAtualizada,
        maquinaId: body.maquinaId,
        desenho,
        ordemMes,
      });
    }
  }

  const novaLinha = new Array(ultimaColuna).fill("");
  definirValorCabecalho(novaLinha, cabecalho, ["Sequência", "Sequencia"], proximaSequencia(aba, cabecalho));
  definirValorCabecalho(novaLinha, cabecalho, ["Desenho"], desenho);
  definirValorCabecalho(novaLinha, cabecalho, ["Ordem mes", "Ordem MES", "MES"], ordemMes);
  definirValorCabecalho(novaLinha, cabecalho, ["Descrição", "Descricao"], ficha.descricao);
  definirValorCabecalho(novaLinha, cabecalho, ["Quantidade", "Quant."], ficha.quantidade);
  definirValorCabecalho(novaLinha, cabecalho, ["Material"], ficha.material);
  definirValorCabecalho(novaLinha, cabecalho, ["Dimensões", "Dimensoes"], ficha.dimensoes);
  definirValorCabecalho(novaLinha, cabecalho, ["Ordem", "Ordem Fab."], ficha.ordemFabricacao);
  definirValorCabecalho(novaLinha, cabecalho, ["Prazo"], prazoUsinagem);
  definirValorCabecalho(novaLinha, cabecalho, ["Processos"], processos);
  definirValorCabecalho(novaLinha, cabecalho, ["Urgente"], urgente);
  definirValorCabecalho(novaLinha, cabecalho, ["Observações", "Observacoes"], observacoes);

  aba.getRange(aba.getLastRow() + 1, 1, 1, ultimaColuna).setValues([novaLinha]);

  return resposta({
    success: true,
    adicionada: true,
    duplicada: false,
    maquinaId: body.maquinaId,
    desenho,
    ordemMes,
  });
}

function atualizarSeNecessario(aba, numeroLinha, indiceColuna, novoValor, linhaAtual) {
  const valor = String(novoValor || "").trim();

  if (indiceColuna < 0 || !valor) return false;
  if (String(linhaAtual[indiceColuna] || "").trim() === valor) return false;

  aba.getRange(numeroLinha, indiceColuna + 1).setValue(valor);
  return true;
}

function localizarIndiceCabecalho(cabecalho, aliases) {
  const procurados = aliases.map(normalizarRotulo);

  return cabecalho.findIndex((valor) =>
    procurados.includes(normalizarRotulo(valor))
  );
}

function definirValorCabecalho(linha, cabecalho, aliases, valor) {
  const indice = localizarIndiceCabecalho(cabecalho, aliases);

  if (indice >= 0) {
    linha[indice] = valor === undefined || valor === null ? "" : valor;
  }
}

function proximaSequencia(aba, cabecalho) {
  const indice = localizarIndiceCabecalho(cabecalho, ["Sequência", "Sequencia"]);

  if (indice < 0 || aba.getLastRow() < 2) return 1;

  const sequencias = aba
    .getRange(2, indice + 1, aba.getLastRow() - 1, 1)
    .getValues()
    .flat()
    .map((valor) => Number(valor))
    .filter((valor) => Number.isFinite(valor));

  return sequencias.length > 0 ? Math.max(...sequencias) + 1 : 1;
}

function extrairSpreadsheetId(urlQr) {
  const texto = String(urlQr || "").trim();
  const resultado = texto.match(
    /^https:\/\/docs\.google\.com\/spreadsheets\/d\/([a-zA-Z0-9_-]+)(?:\/|$)/
  );

  return resultado ? resultado[1] : "";
}

function valorCelula(valores, enderecoA1) {
  const resultado = String(enderecoA1 || "").toUpperCase().match(/^([A-Z]+)([0-9]+)$/);

  if (!resultado) return "";

  let coluna = 0;
  for (const letra of resultado[1]) {
    coluna = coluna * 26 + letra.charCodeAt(0) - 64;
  }

  const linha = Number(resultado[2]) - 1;
  coluna -= 1;

  if (!valores[linha] || coluna < 0 || coluna >= valores[linha].length) return "";
  return String(valores[linha][coluna] || "").trim();
}

function localizarAbaixo(valores, rotulos) {
  const posicao = localizarRotulo(valores, rotulos);

  if (!posicao) return "";

  return primeiroValor(
    valores,
    posicao.linha + 1,
    posicao.coluna,
    1,
    "abaixo"
  );
}

function localizarDireita(valores, rotulos) {
  const posicao = localizarRotulo(valores, rotulos);

  if (!posicao) return "";

  return primeiroValor(
    valores,
    posicao.linha,
    posicao.coluna + 1,
    1,
    "direita"
  );
}

function localizarRotulo(valores, rotulos) {
  const procurados = rotulos.map(normalizarRotulo);

  for (let linha = 0; linha < valores.length; linha += 1) {
    for (let coluna = 0; coluna < valores[linha].length; coluna += 1) {
      const atual = normalizarRotulo(valores[linha][coluna]);

      if (atual && procurados.includes(atual)) {
        return { linha, coluna };
      }
    }
  }

  return null;
}

function primeiroValor(valores, linhaInicial, colunaInicial, limite, direcao) {
  for (let deslocamento = 0; deslocamento < limite; deslocamento += 1) {
    const linha = direcao === "abaixo"
      ? linhaInicial + deslocamento
      : linhaInicial;
    const coluna = direcao === "direita"
      ? colunaInicial + deslocamento
      : colunaInicial;

    if (!valores[linha] || coluna >= valores[linha].length) continue;

    const valor = String(valores[linha][coluna] || "").trim();

    if (valor) return valor;
  }

  return "";
}

function normalizarRotulo(valor) {
  return String(valor || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[º°]/g, "o")
    .replace(/[^a-zA-Z0-9]+/g, " ")
    .trim()
    .toLowerCase();
}



function chaveFicha(item) {
  return JSON.stringify([item.desenho, item.ordemMes].map(valor =>
    String(valor == null ? "" : valor).trim().toUpperCase()
  ));
}

// O CSV usa os valores exibidos. Nunca compare identificadores com números convertidos.
function conferirOrdemAtual(body) {
  if (!Array.isArray(body.base)) return false;
  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MAQUINAS[body.maquinaId].fila);
  if (!aba) return false;
  const linhas = aba.getDataRange().getDisplayValues();
  const cabecalho = linhas.shift();
  const desenho = localizarIndiceCabecalho(cabecalho, ["Desenho"]);
  const mes = localizarIndiceCabecalho(cabecalho, ["Ordem mes", "Ordem MES", "MES"]);
  if (desenho < 0 || mes < 0 || linhas.length !== body.base.length) return false;
  return linhas.every((linha, i) => linha[desenho].trim() &&
    chaveFicha({ desenho: linha[desenho], ordemMes: linha[mes] }) === body.base[i]);
}

function salvarSequencia(body) {
  const aba = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MAQUINAS[body.maquinaId].fila);
  const dados = aba.getDataRange().getValues();
  const cabecalho = dados.shift();
  if (!Array.isArray(body.sequencia) || body.sequencia.length !== dados.length ||
      dados.length !== body.base.length || new Set(body.base).size !== dados.length) {
    return resposta({ success: false, error: "Fila incompleta ou com chaves Desenho + MES repetidas." });
  }

  const porChave = new Map(body.base.map((chave, i) => [chave, dados[i]]));
  const novaOrdem = [];
  for (const item of body.sequencia) {
    const chave = chaveFicha(item);
    const linha = porChave.get(chave);
    if (!linha) {
      return resposta({ success: false, error: "Ficha desconhecida ou repetida na sequência." });
    }
    porChave.delete(chave);
    linha[0] = novaOrdem.length + 1;
    novaOrdem.push(linha);
  }

  if (novaOrdem.length) {
    aba.getRange(2, 1, novaOrdem.length, cabecalho.length).setValues(novaOrdem);
  }
  return resposta({ success: true, maquinaId: body.maquinaId });
}

function moverProduzidas(body) {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  const config = MAQUINAS[body.maquinaId];

  const fila = ss.getSheetByName(config.fila);
  const historico = ss.getSheetByName(config.historico);

  if (!fila || !historico) {
    return resposta({
      success: false,
      error: "Aba de fila ou histórico não encontrada",
    });
  }

  const dados = fila.getDataRange().getValues();
  const cabecalho = dados[0];
  const linhas = dados.slice(1);

  if (!Array.isArray(body.pecas) || !body.pecas.length || linhas.length !== body.base.length) {
    return resposta({ success: false, error: "Seleção de fichas inválida." });
  }
  const produzidas = new Set(body.pecas.map(chaveFicha));
  const encontradas = body.base.filter(chave => produzidas.has(chave));
  if (produzidas.size !== body.pecas.length || encontradas.length !== produzidas.size ||
      new Set(encontradas).size !== produzidas.size) {
    return resposta({ success: false, error: "Ficha ausente ou ambígua. Confira Desenho e Ordem MES." });
  }
  const proximaFila = config.proximaFila ? ss.getSheetByName(config.proximaFila) : null;
  if (config.proximaFila && !proximaFila) {
    return resposta({ success: false, error: "Aba de destino não encontrada." });
  }

  const restantes = [];
  const moverHistorico = [];
  const moverProximaFila = [];

  linhas.forEach((linha, i) => {
    const linhaFila = linha.slice(0, cabecalho.length);
    if (produzidas.has(body.base[i])) {
      moverHistorico.push([
        ...linhaFila,
        new Date(),
      ]);

      moverProximaFila.push(linhaFila);
    } else {
      restantes.push(linhaFila);
    }
  });

  if (historico.getLastRow() === 0) {
    historico.appendRow([
      ...cabecalho,
      "Data Produção",
    ]);
  }

  if (moverHistorico.length > 0) {
    historico
      .getRange(
        historico.getLastRow() + 1,
        1,
        moverHistorico.length,
        moverHistorico[0].length
      )
      .setValues(moverHistorico);
  }

  if (proximaFila && moverProximaFila.length > 0) {
    garantirCabecalho(proximaFila, cabecalho);

    const linhasProximaFila = prepararLinhasParaProximaFila(
      proximaFila,
      cabecalho,
      moverProximaFila
    );

    if (linhasProximaFila.length > 0) {
      proximaFila
        .getRange(
          proximaFila.getLastRow() + 1,
          1,
          linhasProximaFila.length,
          cabecalho.length
        )
        .setValues(linhasProximaFila);
    }
  }

  if (restantes.length) {
    fila.getRange(2, 1, restantes.length, cabecalho.length).setValues(restantes);
  }
  fila.getRange(restantes.length + 2, 1, moverHistorico.length, cabecalho.length).clearContent();

  return resposta({
    success: true,
    maquinaId: body.maquinaId,
    movidas: moverHistorico.length,
    enviadasProximaFila: config.proximaFila ? moverProximaFila.length : 0,
  });
}

function garantirCabecalho(aba, cabecalho) {
  if (aba.getLastRow() === 0) {
    aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
    return;
  }

  const primeiraLinha = aba
    .getRange(1, 1, 1, cabecalho.length)
    .getValues()[0];

  const temCabecalho = primeiraLinha.some((celula) => String(celula).trim() !== "");

  if (!temCabecalho) {
    aba.getRange(1, 1, 1, cabecalho.length).setValues([cabecalho]);
  }
}

function prepararLinhasParaProximaFila(aba, cabecalho, linhas) {
  const ultimaLinha = aba.getLastRow();

  let proximaSequencia = 1;

  if (ultimaLinha >= 2) {
    const sequencias = aba
      .getRange(2, 1, ultimaLinha - 1, 1)
      .getValues()
      .flat()
      .map((valor) => Number(valor))
      .filter((valor) => !Number.isNaN(valor));

    if (sequencias.length > 0) {
      proximaSequencia = Math.max(...sequencias) + 1;
    }
  }

  return linhas.map((linha, index) => {
    const novaLinha = linha.slice(0, cabecalho.length);
    novaLinha[0] = proximaSequencia + index;
    return novaLinha;
  });
}

function resposta(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
