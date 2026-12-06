import '../../src/style.css';
import { Application } from '../../src/app/Application';

// Stage 5: the complete Application (systems, UI, audio, collision, fish),
// started in the tank instead of the office so aquarium initialization is
// isolated from the office scene. The diagnostics overlay is on.
new Application(document.querySelector<HTMLDivElement>('#app')!, undefined, {
  startMode: 'aquarium',
});
