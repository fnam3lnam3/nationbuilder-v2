import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import LegalRouter from './LegalRouter.tsx';
import './index.css';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <LegalRouter />
  </StrictMode>
);
