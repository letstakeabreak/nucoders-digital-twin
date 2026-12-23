import { Analytics } from '@vercel/analytics/react';
import { createRoot } from 'react-dom/client';
import { App } from './App.jsx';
import './style.css';

createRoot(document.getElementById('root')).render(<><App />{import.meta.env.PROD && location.hostname !== 'localhost' && <Analytics />}</>);
