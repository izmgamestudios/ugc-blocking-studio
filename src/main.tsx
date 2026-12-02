// src/main.tsx
import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { PhoneCam } from './media/PhoneCam';
import { parsePhoneHash } from './media/phone';
import { DeviceTest } from './diagnostics/DeviceTest';
import { FeedbackForm } from './feedback/FeedbackForm';
import './styles.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root missing');

/**
 * Three entry points on one URL:
 *  #phone=<studio id>  phone camera opened from the studio's QR
 *  #test               standalone device test (send this link to beta testers)
 *  #feedback           standalone feedback form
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
  if (hash === '#test' || hash === '#feedback') return <StandaloneTest feedbackFirst={hash === '#feedback'} />;
  return <App />;
}

/** Device test and feedback on their own page (phones; no studio loaded). */
function StandaloneTest({ feedbackFirst }: { feedbackFirst: boolean }) {
  const [report, setReport] = useState<string | null>(feedbackFirst ? '' : null);
  return (
    <div className="devtest-page">
      {report === null ? (
        <DeviceTest onClose={() => (window.location.hash = '')} onSendFeedback={(r) => setReport(r)} />
      ) : (
        <div className="devtest">
          <FeedbackForm page="test" deviceReport={report || undefined} onClose={() => setReport(null)} />
        </div>
      )}
    </div>
  );
}

createRoot(root).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
