// src/main.tsx
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { PhoneCam } from './media/PhoneCam';
import { parsePhoneHash } from './media/phone';
import { DeviceTest } from './diagnostics/DeviceTest';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

/**
 * Three entry points on one URL:
 *  #phone=<studio id>  phone camera opened from the studio's QR
 *  #test               standalone device test (send this link to beta testers)
 *  anything else       the studio
 */
function Root() {
  const [hash, setHash] = useState(window.location.hash);
  useEffect(() => {
    const on = () => setHash(window.location.hash);
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  const phoneHost = parsePhoneHash(hash);
  if (phoneHost) return <PhoneCam hostId={phoneHost} />;
  if (hash === '#test') {
    return (
      <div className="devtest-page">
        <DeviceTest onClose={() => (window.location.hash = '')} />
      </div>
    );
  }
  return <App />;
}

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
