// O google-services.json fica fora do git. Sem ele o app monta do mesmo jeito, só não recebe aviso com o app fechado.
const { existsSync } = require("node:fs");
const { join } = require("node:path");

module.exports = ({ config }) => {
  if (!existsSync(join(__dirname, config.android.googleServicesFile))) delete config.android.googleServicesFile;
  return config;
};
