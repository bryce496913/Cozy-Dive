import './style.css';
import { Application } from './app/Application';
import { startNewGameIfRequested } from './progress/NewGame';

// The app's JavaScript ran: index.html's old-browser notice stays away.
(window as Window & { __cozyBooted?: boolean }).__cozyBooted = true;
// A requested new game is wiped before anything reads saved progress.
try {
  startNewGameIfRequested(sessionStorage, localStorage);
} catch {
  /* storage unavailable: nothing saved to wipe */
}
const app = new Application(document.querySelector<HTMLDivElement>('#app')!);
if (import.meta.hot) import.meta.hot.dispose(() => app.dispose());
