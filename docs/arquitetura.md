# Arquitetura do sistema

## Visão geral

O sistema é uma aplicação Next.js que usa uma interface única para operar várias máquinas. A diferença entre as máquinas fica concentrada em dois pontos principais:

- cadastro da máquina em `lib/machines`;
- regra de sequenciamento em `sequencing`.

A persistência dos dados não é feita em banco de dados próprio. O sistema lê e grava em uma planilha Google Sheets, usando rotas API do Next.js e um Google Apps Script publicado como Web App.

## Diagrama principal

```text
Interface
app/page.tsx
↓
Sequenciamento
sequencing/index.ts + algoritmo registrado
↓
API
app/api/fichas/*
↓
Apps Script
Web App externo
↓
Google Sheets
planilha fichas_usinagem
```

## Diagrama de seleção da regra por máquina

```text
machineId
↓
lib/machines
↓
sequencing/index.ts
↓
sequenciarXXXX.ts
```

Exemplo:

```text
machineId = "725"
↓
lib/machines/725.ts
↓
sequencing/index.ts
↓
sequencing/sequenciar725.ts
```

## Interface

`app/page.tsx` coordena a navegação, a máquina selecionada e o setup. As telas ficam em `components/`. O painel exibe cada fila assim que ela chega e sinaliza resultados parciais. A câmera é carregada ao abrir a tela de leitura.

- `hooks/useFilas.ts` reúne pedidos simultâneos da mesma URL e mantém filas e históricos separados por máquina.
- `lib/fichas.ts` normaliza colunas e converte linhas para `Peca`.
- `hooks/useSequenciamento.ts` controla a edição, o congelamento, o salvamento e a baixa de peças.
- `hooks/useLeitorQRCode.ts` gerencia a sessão de leitura e a inclusão de fichas.
- `app/dashboard.css` importa os estilos de `app/styles/` na ordem da cascata.

## Navegação e rascunhos

O hook `useNavegacao` acompanha o histórico do navegador. Cada tela tem um endereço, como `#editarSequencia/641`. Voltar e avançar restauram a tela sem executar o sequenciador novamente. O endereço contém apenas a tela e o ID da máquina.

`lib/rascunho.ts` compara a ordem atual de Desenho e Ordem MES com a última ordem carregada ou salva por máquina. Alterações pendentes ficam em memória durante a navegação na aba e impedem que uma nova consulta substitua o rascunho. Inclusões por QR e baixas confirmadas atualizam ambas as listas.

O aviso permanece até salvar a sequência ou restaurar a ordem anterior. Enquanto houver pendências, a página solicita confirmação ao navegador ao sair. O navegador guarda localmente as chaves da ordem original e da edição por máquina. A recuperação usa os dados atuais da planilha se a base for a mesma e as referências forem únicas. Quando a fila diverge, o operador pode baixar o rascunho antes de optar pela versão da planilha. É preciso usar o mesmo navegador, perfil e endereço, incluindo protocolo e porta. A gravação local pode falhar por falta de espaço ou restrições de privacidade.

### Edição e atualização

- O editor mantém até 30 movimentações. Ctrl+Z desfaz, Ctrl+Y ou Ctrl+Shift+Z refaz. Salvar, congelar ou alterar a composição da fila encerra o histórico de movimentos. Os filtros preservam a numeração da fila completa.
- O painel visível consulta filas sem edição pendente a cada minuto. As consultas simultâneas da mesma URL são compartilhadas. A abertura do resumo de produção solicita os históricos e conta fichas com data de produção de hoje, sem somar a coluna Quantidade.
- Os prazos usam a data local. A faixa próxima vai de hoje até três dias corridos. Datas ausentes ou inválidas ficam separadas. A contagem de congeladas depende das referências deste navegador.

### Gravações concorrentes

O cliente envia em `base` as referências ordenadas da última leitura confirmada. Antes de salvar ou registrar produção, `lib/gravarFila.ts` confere a ordem pelo CSV e impede gravações simultâneas da mesma máquina no processo do Next.js. Divergências retornam HTTP 409. Essa comparação não identifica alterações em campos fora de Desenho e Ordem MES.

A versão 21 do Web App, publicada em 15/12/2026 na implantação existente, executa a conferência e a escrita sob o mesmo bloqueio de script. Edições manuais diretas na planilha continuam possíveis. O código completo está em `docs/apps-script-leitura-qr.gs`. A ação de diagnóstico autenticada `verificarFila` recebe `maquinaId` e `base` e retorna `confere` sem gravar dados. As 12 filas passaram nessa conferência após a publicação.

As ações `salvarSequencia` e `produzidas` exigem `base`. Use a versão correspondente do Next.js e recarregue clientes antigos após preservar alterações em andamento. Se for necessário reverter o Web App, selecione a versão 20 na mesma implantação em **Implantar → Gerenciar implantações → Editar**. A reversão remove a comparação de ordem sob bloqueio e a distinção por Ordem MES no script.

## Cadastro das máquinas em `lib/machines`

Cada máquina possui um arquivo em `lib/machines`.

Exemplo de responsabilidade de um cadastro:

```ts
{
  id: "725",
  numero: "725",
  nome: "Induma CNC",
  tipo: "Fresa CNC",
  material: "Aço",
  sheetName: "725",
  historySheetName: "Historico_725",
  apiFila: "/api/fichas/725",
  apiHistorico: "/api/fichas/historico/725"
}
```

O arquivo `lib/machines/index.ts` exporta:

- `machines`: lista usada para montar a tela inicial;
- `machinesById`: mapa usado para validações e buscas por `machineId`.

## Regras de sequenciamento em `sequencing`

Cada ID tem uma entrada em `sequencing/index.ts`. As máquinas 6003, 904, 641, 646 e 10708 usam `sequenciarPadrao`. As demais mantêm algoritmos próprios.

Para mudar somente a 641, por exemplo, crie `sequencing/sequenciar641.ts`, importe a função no registro e troque apenas a entrada da 641 para `"641": sequenciar641`. A função pode chamar `sequenciarPadrao` quando fizer sentido. Adicione um teste específico e confira as demais máquinas com `npm test`.

Responsabilidades dessa camada:

- receber uma lista de peças;
- aplicar critérios de prioridade e agrupamento;
- devolver uma nova lista ordenada;
- manter as regras específicas isoladas por máquina.

### Congelamento da sequência

O arquivo `sequencing/congelamento.ts` aplica uma regra transversal a todas as
estratégias:

- identifica a última peça congelada por `Desenho + Ordem MES`;
- localiza novamente essa peça na fila atual;
- preserva todas as posições até ela;
- envia somente a parte posterior para a estratégia da máquina;
- concatena a parte congelada com a parte recalculada.

A criação e a comparação da referência ficam centralizadas nesse arquivo. Se
um identificador único de peça for disponibilizado no futuro, a substituição
deve ser feita nessa camada, sem alterar cada algoritmo de máquina.

O estado do congelamento é separado por `machineId` e persistido no navegador
por `lib/congelamentoSequenciaStorage.ts`.

## APIs do Next.js

As APIs ficam em `app/api/fichas`.

### Leitura da fila e do histórico

As rotas `/api/fichas/[maquinaId]` e `/api/fichas/historico/[maquinaId]` delegam a leitura a `lib/planilhas.ts`. O serviço valida o ID em `machinesById`, seleciona a aba cadastrada e converte o CSV com PapaParse. IDs desconhecidos retornam 404. A fila da 1572 usa exportação por GID para preservar valores alfanuméricos. A 5825 tem conversão própria de colunas e filtro de desenhos vazios no histórico.

### Rota de salvar sequência

```text
POST /api/fichas/salvar
```

Responsabilidades:

- receber `maquinaId`;
- receber a lista de sequência no formato
  `{ sequencia, desenho, ordemMes? }`;
- validar máquina cadastrada;
- encaminhar a ação `salvarSequencia` para o Apps Script;
- devolver ao frontend a resposta real da integração.

### Rota de produzidas

```text
POST /api/fichas/produzidas
```

Responsabilidades:

- receber `maquinaId`;
- receber a lista de desenhos marcados como produzidos;
- receber também as referências `{ desenho, ordemMes }`, preparando a
  integração para desenhos duplicados;
- encaminhar a ação `produzidas` para o Apps Script;
- retornar o resultado da movimentação.

## Comunicação com Apps Script

As rotas de escrita não alteram diretamente a planilha. Elas enviam um `POST` para o Web App do Apps Script.

Fluxo:

```text
Frontend
↓
API Next.js
↓
POST para Apps Script
↓
Apps Script valida token e ação
↓
Apps Script altera Google Sheets
↓
Resposta retorna para API
↓
Resposta retorna para o frontend
```

Ações usadas atualmente:

- `salvarSequencia`;
- `produzidas`.

## Persistência no Google Sheets

O Google Sheets funciona como armazenamento principal.

Para cada máquina existe:

- aba da fila ativa;
- aba de histórico.

O salvamento da sequência atualiza a ordem da aba da fila. A marcação de produzidas remove as peças da fila e move os dados para a respectiva aba de histórico.

## Responsabilidades por camada

| Camada | Responsabilidade |
| --- | --- |
| `app/page.tsx` | Navegação, seleção de máquina e setup |
| `components/` | Elementos visuais reutilizáveis |
| `lib/machines` | Cadastro declarativo das máquinas |
| `lib/congelamentoSequenciaStorage.ts` | Persistência do congelamento por máquina no navegador |
| `sequencing` | Regras de ordenação e agrupamento |
| `app/api/fichas/*` | Leitura da planilha e ponte com Apps Script |
| Apps Script | Escrita e movimentação de linhas na planilha |
| Google Sheets | Armazenamento operacional das filas e históricos |
