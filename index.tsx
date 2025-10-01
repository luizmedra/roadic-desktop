import React from 'react';
import ReactDOM from 'react-dom/client';
import './src/index.css';
// FIX: The App component is a named export, so it must be imported using curly braces.
import { App } from './src/App';

ReactDOM.createRoot(document.getElementById('app-root') as HTMLElement).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>
);