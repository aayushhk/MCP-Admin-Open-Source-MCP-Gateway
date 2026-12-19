import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { DynamicVariablesProvider } from './contexts/DynamicVariablesContext';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <DynamicVariablesProvider>
      <App />
    </DynamicVariablesProvider>
  </StrictMode>,
);
