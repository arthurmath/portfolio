import { App } from './App';

const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Canvas #scene not found in document');
}

const app = new App(canvas);
app.start();

// Clean up artifacts when Hot Module Replacement (calls App.dispose)
if (import.meta.hot) {
  import.meta.hot.dispose(() => app.dispose());
}
