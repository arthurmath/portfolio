import { App } from './App';

const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Canvas #scene not found in document');
}

const app = new App(canvas);
app.start();

if (import.meta.hot) {
  import.meta.hot.dispose(() => app.dispose());
}
