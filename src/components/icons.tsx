import type { SVGProps } from 'react';

/** Small inline icons (currentColor) so buttons look the same on every phone and desktop instead of depending on emoji fonts. */
const base = (p: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> => ({
  width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round',
  'aria-hidden': true, focusable: false, className: 'icon', ...p,
});

export const PhoneIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><rect x="7" y="2" width="10" height="20" rx="2" /><line x1="11" y1="18" x2="13" y2="18" /></svg>
);

export const QrIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}>
    <rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" />
    <rect x="5.5" y="5.5" width="2" height="2" fill="currentColor" stroke="none" /><rect x="16.5" y="5.5" width="2" height="2" fill="currentColor" stroke="none" /><rect x="5.5" y="16.5" width="2" height="2" fill="currentColor" stroke="none" />
    <path d="M14 14h3v3h-3zM19 14h2M14 19h2M19 19h2v2" />
  </svg>
);

export const BackIcon = (p: SVGProps<SVGSVGElement>) => (
  <svg {...base(p)}><path d="M19 12H5" /><path d="M12 19l-7-7 7-7" /></svg>
);
