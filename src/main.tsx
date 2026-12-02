// src/main.tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { PhoneCam } from './media/PhoneCam';
import { parsePhoneHash } from './media/phone';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

// A phone that scanned the studio's QR opens the same app in phone-camera mode (#phone=<studio id>).
const phoneHost = parsePhoneHash(window.location.hash);

createRoot(root).render(<StrictMode>{phoneHost ? <PhoneCam hostId={phoneHost} /> : <App />}</StrictMode>);
