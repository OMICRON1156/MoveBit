import React from 'react';
import ReactDOM from 'react-dom/client';
import './styles/fluent-tokens.css';
import './styles/fluent-controls.css';
import { initGlobalG2Observer } from './utils/g2Curve';
import { App } from './App';

initGlobalG2Observer();

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
