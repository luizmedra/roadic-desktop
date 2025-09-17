import React from 'react';
import ReactDOM from 'react-dom/client';
import './index.css';
// FIX: Use a named import for App as it does not have a default export.
import { App } from './App';

ReactDOM.createRoot(document.getElementById('app-root') as HTMLElement).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);
