import { EditorApp } from './EditorApp';
import { EditorUI } from './EditorUI';

const canvas = document.getElementById('scene') as HTMLCanvasElement | null;
const panel = document.getElementById('editor-panel') as HTMLDivElement | null;
if (!canvas || !panel) throw new Error('Missing #scene or #editor-panel');

const app = new EditorApp(canvas);
const ui = new EditorUI(panel, app);

app.start();
ui.mount();

if (import.meta.hot) {
  import.meta.hot.dispose(() => {
    app.dispose();
    ui.unmount();
  });
}
