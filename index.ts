import { registerRootComponent } from 'expo';

import './src/fecha'; // antes que App: de aquí sale qué recorridos hay
import App from './App';

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
