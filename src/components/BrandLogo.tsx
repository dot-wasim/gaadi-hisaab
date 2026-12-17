import React from 'react';

interface BrandLogoProps {
  size?: number;
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 40, className = '' }) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    viewBox="0 0 128 128"
    width={size}
    height={size}
    className={className}
    aria-hidden="true"
  >
    <rect width="128" height="128" rx="28" fill="#202a30" />
    <rect x="14" y="15" width="100" height="80" rx="18" fill="#f5c400" stroke="#111817" strokeWidth="4" />
    <path
      d="M31 65v-9c0-5 5-8 11-9l8-11c2-3 5-4 9-4h16c4 0 7 1 9 4l8 11c6 1 11 4 11 9v9c0 3-2 5-5 5H36c-3 0-5-2-5-5z"
      fill="#17211f"
    />
    <path d="M46 46l6-8h24l6 8H46z" fill="#f5c400" />
    <circle cx="42" cy="58" r="4.5" fill="#ffffff" />
    <circle cx="86" cy="58" r="4.5" fill="#ffffff" />
    <circle cx="64" cy="59" r="14.5" fill="#0f7a4f" stroke="#f5c400" strokeWidth="3" />
    <g
      transform="translate(56.5 51)"
      fill="none"
      stroke="#ffffff"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M1.5 2h11M1.5 5.8h11M4.2 2c5.2 0 5.6 6.8 0 6.8l6.8 6.8" />
    </g>
    <g fill="#f5c400">
      <rect x="20" y="105" width="11" height="8" rx="2" />
      <rect x="42" y="105" width="11" height="8" rx="2" />
      <rect x="64" y="105" width="11" height="8" rx="2" />
      <rect x="86" y="105" width="11" height="8" rx="2" />
    </g>
    <g fill="#ffffff" opacity="0.35">
      <rect x="31" y="105" width="11" height="8" rx="2" />
      <rect x="53" y="105" width="11" height="8" rx="2" />
      <rect x="75" y="105" width="11" height="8" rx="2" />
      <rect x="97" y="105" width="11" height="8" rx="2" />
    </g>
  </svg>
);
