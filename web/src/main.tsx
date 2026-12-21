import { createRoot } from 'react-dom/client';
import App from './App';
import { ThemeProvider } from './theme/ThemeProvider';
import { SoundProvider } from './sound/SoundProvider';
import './styles.css';

createRoot(document.getElementById('root')!).render(
  <ThemeProvider>
    <SoundProvider>
      <App />
    </SoundProvider>
  </ThemeProvider>,
);
