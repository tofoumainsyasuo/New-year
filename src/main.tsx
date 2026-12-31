import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { CapsuleConfigProvider } from './context/CapsuleConfigContext';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <CapsuleConfigProvider>
    <App />
  </CapsuleConfigProvider>
);
