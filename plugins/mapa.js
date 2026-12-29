// Mete las calles y las letras del mapa a la app, tal cual, donde MapLibre las lee: asset://mapa/...
const { withDangerousMod } = require('expo/config-plugins'), fs = require('fs'), path = require('path');
module.exports = (config) => withDangerousMod(config, ['android', (c) => {
  fs.cpSync(path.join(c.modRequest.projectRoot, 'assets/mapa'), path.join(c.modRequest.platformProjectRoot, 'app/src/main/assets/mapa'), { recursive: true });
  return c;
}]);
