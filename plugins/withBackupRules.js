const { AndroidConfig, withAndroidManifest } = require('expo/config-plugins');

/**
 * O backup do Android não leva o token do aparelho nem a escuta de notificações.
 *
 * As regras moram em modules/lume (res/xml/elysium_backup*.xml) e já incluem a do
 * expo-secure-store, que por isso fica com `configureAndroidBackup: false` no app.json:
 * o manifesto só aceita um arquivo de regras.
 */
module.exports = function withBackupRules(config) {
  return withAndroidManifest(config, cfg => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(cfg.modResults);
    app.$['android:fullBackupContent'] = '@xml/elysium_backup';
    app.$['android:dataExtractionRules'] = '@xml/elysium_backup_extracao';
    return cfg;
  });
};
