export function obterConfiguracaoAppsScript() {
  const url = process.env.APPS_SCRIPT_URL?.trim();
  const token = process.env.APPS_SCRIPT_TOKEN?.trim();

  if (!url || !token) {
    throw new Error(
      "Configuração do Apps Script ausente. Defina APPS_SCRIPT_URL e APPS_SCRIPT_TOKEN."
    );
  }

  return { url, token };
}
