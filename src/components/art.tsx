import type { CSSProperties, ReactNode } from 'react';
import type { CategoryId } from '../lib/types';

/*
 * The app's drawings: one for every aisle, the basket of the empty list, and the pot on the stove.
 * Drawn here instead of using emoji, which look different on every phone.
 */

const line = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const shine = { ...line, stroke: '#fff', strokeOpacity: 0.6, strokeWidth: 2.2 };

const AISLES: Record<CategoryId, { tint: string; art: ReactNode }> = {
  produce: { tint: '#3fa34d', art: <>
    <path d="M7 27C7 17 13 9 24 7c2 9 0 18-6 24-3 3-7 4-9 2-2-1-2-4-2-6z" fill="#62bd6e" />
    <path d="M11 32C13 24 17 16 23 9" {...line} stroke="#2f8a46" strokeWidth="1.8" />
    <path d="M29 17c8 0 13 5.5 13 12.5S37 42 29 42s-13-5.5-13-12.5S21 17 29 17z" fill="#e5533d" />
    <path d="M29 17c-3-.5-6.5.5-8.5 2.8 2.8.9 5 .8 6.5-.3 0 2.3.8 4.4 2 5.7 1.2-1.3 2-3.4 2-5.7 1.5 1.1 3.7 1.2 6.5.3C35.5 17.5 32 16.5 29 17z" fill="#3f9b50" />
    <path d="M29 18v-4" {...line} stroke="#2f8a46" strokeWidth="2.4" />
    <path d="M20.5 30c.2-2.6 1.4-4.7 3.3-6" {...shine} />
  </> },
  meat: { tint: '#d9534f', art: <>
    <path d="M7 27c0-10 9-17 20-17 9 0 15 5.5 15 13.5C42 33 33 40 22 40 13 40 7 35.5 7 27z" fill="#f6d2c2" />
    <path d="M10.8 27c0-7.8 7.2-13.2 16.2-13.2 7 0 11.2 4 11.2 9.8C38.2 31.3 31 36.3 22 36.3c-6.5 0-11.2-3.2-11.2-9.3z" fill="#d6453d" />
    <path d="M30.5 18c3 0 4.8 1.8 4.8 4.3s-1.8 4.3-4.4 4.3-4.4-1.7-4.4-4.3 1.6-4.3 4-4.3z" fill="#fdf1ea" />
    <circle cx="30.8" cy="22.3" r="1.7" fill="#eec0ac" />
    <path d="M15 28.5c2.2-3 4.8-4.5 7.8-5.2M18.5 32.3c2.4-1.9 4.9-2.9 7.8-3.3" {...line} stroke="#f29c8f" strokeWidth="1.9" />
  </> },
  dairy: { tint: '#4a90d9', art: <>
    <path d="M11 18l4.5-7h13l4.5 7v21.5a2 2 0 0 1-2 2H13a2 2 0 0 1-2-2z" fill="#fff" />
    <path d="M11 18l4.5-7h13l4.5 7z" fill="#c9def5" />
    <rect x="15.5" y="7" width="13" height="4.6" rx="1.2" fill="#3f86d2" />
    <path d="M11 24.5h22v10.5H11z" fill="#3f86d2" />
    <path d="M17 29.7c0-1.9 2-3.1 5-3.1s5 1.2 5 3.1-2 3.1-5 3.1-5-1.2-5-3.1z" fill="#fff" />
    <path d="M37 25.5c3.2 0 6 5.3 6 9.3a6 6 0 0 1-12 0c0-4 2.8-9.3 6-9.3z" fill="#f3cfa4" />
    <path d="M34 33.5c.1-1.6.6-3 1.5-4" {...shine} />
  </> },
  bakery: { tint: '#d9902f', art: <>
    <path d="M5.5 24c0-6.5 5.5-11 18.5-11s18.5 4.5 18.5 11c0 2.9-1.5 4.9-3.3 5.6V35a2.5 2.5 0 0 1-2.5 2.5H11.3A2.5 2.5 0 0 1 8.8 35v-5.4C7 28.9 5.5 26.9 5.5 24z" fill="#cf7f2c" />
    <path d="M8.2 23.6c0-4.9 4.9-8.1 15.8-8.1s15.8 3.2 15.8 8.1c0 2.1-1.1 3.4-2.9 3.6H11.1c-1.8-.2-2.9-1.5-2.9-3.6z" fill="#f0b466" />
    <path d="M16.5 17l-2.6 6.6M25.3 16.2l-2.6 7M34 17.2l-2.6 6.6" {...line} stroke="#c9762a" strokeWidth="2.5" />
  </> },
  pantry: { tint: '#c96f2e', art: <>
    <path d="M10.5 12h27v24.5c0 2.9-6 5-13.5 5s-13.5-2.1-13.5-5z" fill="#aeb8c0" />
    <path d="M10.5 18.5c3 1.9 8 3 13.5 3s10.5-1.1 13.5-3v14.7c-3 1.9-8 3-13.5 3s-10.5-1.1-13.5-3z" fill="#dc5a31" />
    <ellipse cx="24" cy="12" rx="13.5" ry="4.8" fill="#dfe5e9" />
    <ellipse cx="24" cy="12" rx="9.7" ry="3" fill="#b9c2c9" />
    <path d="M24 24c3.3 0 5.6 2 5.6 4.6s-2.3 4.6-5.6 4.6-5.6-2-5.6-4.6S20.7 24 24 24z" fill="#ffd98a" />
  </> },
  drinks: { tint: '#1fa3a3', art: <>
    <path d="M19.5 7h9v6c0 2.5 4.5 4.5 4.5 10v15.5a3 3 0 0 1-3 3H18a3 3 0 0 1-3-3V23c0-5.5 4.5-7.5 4.5-10z" fill="#25a59d" />
    <rect x="18.3" y="4.5" width="11.4" height="4.6" rx="1.6" fill="#f0684a" />
    <path d="M15 24.5h18V35H15z" fill="#fff" />
    <path d="M15 30c3-2.4 6-2.4 9 0s6 2.4 9 0v5H15z" fill="#f0684a" />
    <path d="M19.5 16.5c-1 1.3-1.8 2.7-1.9 4.5" {...shine} />
  </> },
  snacks: { tint: '#9a5fc4', art: <>
    <path d="M23.5 7.5A16.7 16.7 0 1 0 40.5 27c-2.6.9-5-.3-5.9-2.6-3.1.7-5.7-1-6.1-4-3.1-.3-5-2.9-4.2-6-1.3-1.8-1.6-4.6-.8-6.9z" fill="#d69e59" />
    <g fill="#6b3f22">
      <circle cx="17" cy="19.5" r="2.5" /><circle cx="14.3" cy="28.5" r="2.2" /><circle cx="23.5" cy="27" r="2.6" />
      <circle cx="21.5" cy="35.3" r="2.2" /><circle cx="31.3" cy="32.5" r="2.2" />
    </g>
    <circle cx="33" cy="13" r="1.9" fill="#d69e59" /><circle cx="38.3" cy="17.3" r="1.3" fill="#d69e59" />
  </> },
  frozen: { tint: '#4fb3d9', art: <>
    <rect x="21.3" y="31" width="5.4" height="12" rx="2.7" fill="#e0b27a" />
    <path d="M13 17.5a11 11 0 0 1 22 0V32a3 3 0 0 1-3 3H16a3 3 0 0 1-3-3z" fill="#54bfe6" />
    <path d="M13 25v-7.5a11 11 0 0 1 22 0V22c-2.2 2.9-4.6 2.9-6.2.8-1.7 3-4.6 3-6.2.4C20.7 26.8 15.3 27.7 13 25z" fill="#f27fa5" />
    <path d="M17.8 17c.4-2.8 1.9-4.7 4-5.5" {...shine} />
  </> },
  cleaning: { tint: '#3b8fe0', art: <>
    <path d="M18.5 6.5H31c3 0 4.7 1.5 5.2 4.5h-6.7v4.5h-8V11.8L17.7 16l-2-1.8z" fill="#f2b632" />
    <path d="M21 15.5h9v4c3.7 1.8 5.5 4.7 5.5 9v10a3 3 0 0 1-3 3h-14a3 3 0 0 1-3-3v-10c0-4.3 1.8-7.2 5.5-9z" fill="#3b8fe0" />
    <path d="M15.5 28h20v8.5h-20z" fill="#fff" />
    <path d="M25.5 28.8c2 2.3 2.8 3.5 2.8 4.7a2.8 2.8 0 0 1-5.6 0c0-1.2.8-2.4 2.8-4.7z" fill="#3b8fe0" />
    <g fill="#7db8ee"><circle cx="11" cy="9" r="1.7" /><circle cx="7" cy="13" r="1.4" /><circle cx="11" cy="15.5" r="1.3" /></g>
  </> },
  personal: { tint: '#8b6bd1', art: <>
    <path d="M21.5 6H33a2.3 2.3 0 0 1 2.3 2.3V10h-8.6v4h-5.2z" fill="#7a5bc4" />
    <rect x="19" y="13" width="10" height="4.5" rx="1.2" fill="#5f43a6" />
    <path d="M13 20.5a3.3 3.3 0 0 1 3.3-3.3h15.4a3.3 3.3 0 0 1 3.3 3.3v17.7a3.3 3.3 0 0 1-3.3 3.3H16.3a3.3 3.3 0 0 1-3.3-3.3z" fill="#ae92ec" />
    <path d="M13 25h22v10.5H13z" fill="#fff" />
    <path d="M24 26.7c2.4 2.5 2.4 4.7 0 7-2.4-2.3-2.4-4.5 0-7z" fill="#7a5bc4" />
    <path d="M18.7 29.5c2.2-.1 3.9 1.2 5.3 4.2-3.2.3-5-1.2-5.3-4.2zM29.3 29.5c-2.2-.1-3.9 1.2-5.3 4.2 3.2.3 5-1.2 5.3-4.2z" fill="#b9a0f2" />
  </> },
  baby: { tint: '#e5799f', art: <>
    <path d="M20 9.5c0-3 1.7-5 4-5s4 2 4 5l1.2 3.5H18.8z" fill="#f4b26a" />
    <rect x="14" y="12" width="20" height="5.6" rx="2.3" fill="#ec6f97" />
    <path d="M15.5 17.6h17V37a4.5 4.5 0 0 1-4.5 4.5h-8a4.5 4.5 0 0 1-4.5-4.5z" fill="#fff" />
    <path d="M15.5 25.5c2.8-1.5 5.7-1.5 8.5 0s5.7 1.5 8.5 0V37a4.5 4.5 0 0 1-4.5 4.5h-8a4.5 4.5 0 0 1-4.5-4.5z" fill="#fbdca9" />
    <path d="M28 22h4.5M29.5 28h3M28 34h4.5" {...line} stroke="#ec6f97" strokeWidth="2" />
  </> },
  pets: { tint: '#a5713f', art: <g fill="#a5713f">
    <ellipse cx="11.5" cy="23" rx="4.3" ry="5.7" transform="rotate(-24 11.5 23)" />
    <ellipse cx="19" cy="13.5" rx="4.4" ry="6.1" transform="rotate(-8 19 13.5)" />
    <ellipse cx="29" cy="13.5" rx="4.4" ry="6.1" transform="rotate(8 29 13.5)" />
    <ellipse cx="36.5" cy="23" rx="4.3" ry="5.7" transform="rotate(24 36.5 23)" />
    <path d="M24 22c5.8 0 11.8 6.8 11.8 12.3 0 3.9-3 5.7-6.2 5.2-2.2-.3-3.7-1-5.6-1s-3.4.7-5.6 1c-3.2.5-6.2-1.3-6.2-5.2C12.2 28.8 18.2 22 24 22z" />
  </g> },
  home: { tint: '#d9a41f', art: <>
    <path d="M24 5c8 0 14 5.8 14 13.3 0 5-2.5 8.2-4.9 11-1.4 1.7-2.3 3.3-2.5 5.2H17.4c-.2-1.9-1.1-3.5-2.5-5.2-2.4-2.8-4.9-6-4.9-11C10 10.8 16 5 24 5z" fill="#ffd257" />
    <path d="M21 34v-9l-3-4.5 3.5 1.8 2.5-2.5 2.5 2.5 3.5-1.8-3 4.5v9" {...line} stroke="#d1901a" strokeWidth="2" />
    <path d="M18.5 37.5h11M20 41.5h8" {...line} stroke="#8593a3" strokeWidth="3.3" />
    <path d="M15.3 18c.3-3.5 2.2-6 5-7.3" {...shine} strokeOpacity="0.85" />
  </> },
  other: { tint: '#9b8468', art: <>
    <path d="M11 16h26l2.2 23.2a2.6 2.6 0 0 1-2.6 2.8H11.4a2.6 2.6 0 0 1-2.6-2.8z" fill="#dcae72" />
    <path d="M11 16h26l.6 6.3H10.4z" fill="#c4935a" />
    <path d="M17.5 21v-6.5a6.5 6.5 0 0 1 13 0V21" {...line} stroke="#8b5e34" strokeWidth="2.6" />
  </> },
};

/** The drawing of an aisle on its own soft colour. The name is always written next to it. */
export function AisleIcon({ id, size = 2, bare = false }: { id: CategoryId; size?: number; bare?: boolean }) {
  const { tint, art } = AISLES[id] ?? AISLES.other;
  const svg = <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">{art}</svg>;
  const box = { width: size + 'rem', height: size + 'rem' };
  if (bare) return <span className="aisle-art" style={box}>{svg}</span>;
  return <span className="aisle-icon" style={{ ...box, '--tint': tint } as CSSProperties}>{svg}</span>;
}

/** Tonight's dinner on the stove, in the blue speckled enamel every kitchen has one of. */
export function Pot() {
  return (
    <span className="aisle-icon pot" style={{ '--tint': '#3f7cc0' } as CSSProperties}>
      <svg viewBox="0 0 48 48" width="100%" height="100%" aria-hidden="true">
        <path className="steam" d="M17 11.5c-2.2-2.4 2.2-4.2 0-7M24 10c-2.2-2.4 2.2-4.2 0-7M31 11.5c-2.2-2.4 2.2-4.2 0-7" {...line} stroke="currentColor" strokeWidth="2" />
        <path d="M8.5 24H5.8a2.3 2.3 0 0 0 0 6h2.7M39.5 24h2.7a2.3 2.3 0 0 1 0 6h-2.7" {...line} stroke="var(--rim)" strokeWidth="2.6" />
        <path d="M8 21h32v13.5a8 8 0 0 1-8 8H16a8 8 0 0 1-8-8z" fill="#3a78bf" />
        <path d="M8 21h32v4.6H8z" fill="#2c61a0" />
        <path d="M9.5 20.5c0-3.4 6.3-5.5 14.5-5.5s14.5 2.1 14.5 5.5z" fill="#5593d6" />
        <rect x="5.8" y="19.4" width="36.4" height="3.2" rx="1.6" fill="var(--rim)" />
        <circle cx="24" cy="14" r="2.1" fill="var(--rim)" />
        <g fill="#fff" fillOpacity="0.85">
          <circle cx="14" cy="30" r="0.9" /><circle cx="19.5" cy="35.5" r="1.1" /><circle cx="25" cy="29.5" r="0.8" /><circle cx="30" cy="34.5" r="1" />
          <circle cx="35" cy="29.5" r="0.9" /><circle cx="24.5" cy="39.2" r="0.8" /><circle cx="13.5" cy="36.5" r="0.7" /><circle cx="34.3" cy="37" r="0.8" /><circle cx="19.5" cy="28" r="0.7" />
        </g>
      </svg>
    </span>
  );
}

/** A basket full of the week's things, for a list with nothing on it. */
export function Basket() {
  const inside: [CategoryId, number, number, number, number][] = [
    ['bakery', 22, 26, 62, -14], ['drinks', 74, 4, 66, 8], ['dairy', 112, 20, 62, 4], ['produce', 48, 36, 60, -4], ['snacks', 100, 44, 50, 10],
  ];
  return (
    <svg className="basket" viewBox="0 0 200 160" aria-hidden="true">
      <ellipse cx="100" cy="150" rx="72" ry="7" fill="currentColor" opacity="0.1" />
      <path d="M34 78C34 30 64 10 100 10s66 20 66 68" {...line} stroke="#a8713a" strokeWidth="7" />
      {inside.map(([id, x, y, size, turn]) => (
        <g key={id} transform={`rotate(${turn} ${x + size / 2} ${y + size / 2})`}>
          <svg x={x} y={y} width={size} height={size} viewBox="0 0 48 48">{AISLES[id].art}</svg>
        </g>
      ))}
      <path d="M26 82h148l-14 58a10 10 0 0 1-10 8H50a10 10 0 0 1-10-8z" fill="#d79a55" />
      <path d="M31 103h138M36.5 124h127" stroke="#b97a3a" strokeWidth="3.5" />
      <path d="M58 90l6 56M86 90l2.5 56M114 90l-2.5 56M142 90l-6 56" stroke="#b97a3a" strokeWidth="3.5" />
      <rect x="19" y="74" width="162" height="16" rx="8" fill="#bb7c3c" />
    </svg>
  );
}
