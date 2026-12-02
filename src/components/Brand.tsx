// src/components/Brand.tsx
// Teknodoz logo + product name + release badge. The logo file is used exactly as supplied.
import { APP_VERSION, EARLY_ACCESS, releaseLabel } from '../version';

const LOGO = `${import.meta.env.BASE_URL}brand/teknodoz-logo.png`;

export function Brand({ compact = false }: { compact?: boolean }) {
  const { short, channel } = releaseLabel();
  return (
    <div className={`brand ${compact ? 'compact' : ''}`}>
      <img className="brand-logo" src={LOGO} alt="Teknodoz" width={879} height={250} />
      {!compact && <span className="brand-name">UGC Blocking Studio</span>}
      <span className="beta-badge" title={`Sürüm ${APP_VERSION} · ${EARLY_ACCESS}`}>
        {short}
        {channel ? ` ${channel}` : ''}
      </span>
    </div>
  );
}
