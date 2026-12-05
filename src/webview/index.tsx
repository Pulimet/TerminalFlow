import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import '@vscode/codicons/dist/codicon.css';
import './style.css';

const rootElement = document.getElementById('root');
if (rootElement) {
    const root = createRoot(rootElement);
    root.render(<App />);
}
