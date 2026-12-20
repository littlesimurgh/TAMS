import React from 'react';

interface BmkgEmblemProps {
  className?: string;
  clipId?: string;
}

export const BmkgEmblem: React.FC<BmkgEmblemProps> = ({
  className = 'w-8 h-8',
  clipId = 'bmkgEmblemClip',
}) => (
  <svg
    className={className}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    aria-label="Logo BMKG"
  >
    <defs>
      <clipPath id={clipId}>
        <circle cx="32" cy="32" r="29" />
      </clipPath>
    </defs>
    <g clipPath={`url(#${clipId})`}>
      <circle cx="32" cy="32" r="29" fill="#FFFFFF" />
      <rect x="2" y="3" width="60" height="4.2" fill="#0038A8" />
      <rect x="2" y="10" width="60" height="4.2" fill="#0038A8" />
      <rect x="2" y="17" width="60" height="4.2" fill="#0038A8" />
      <rect x="2" y="24" width="60" height="4.2" fill="#0038A8" />
      <path
        d="M4 29.5H60V26.5C60 23.6 57.6 21.3 54.7 21.3C53.7 21.3 52.8 21.6 52 22C51.3 18.2 48 15.3 44 15.3C41.5 15.3 39.3 16.4 37.8 18.2C36.1 13.6 31.7 10.3 26.5 10.3C20.2 10.3 15.1 15 14.5 21.1C13.3 20.4 11.9 20 10.4 20C6.9 20 4 22.9 4 26.4V29.5Z"
        fill="#FFFFFF"
      />
      <rect x="2" y="31" width="60" height="2.4" fill="#52525B" />
      <g fill="#00843D">
        <path d="M2 36H22L24.5 39H2V36Z" />
        <path d="M2 41.5H26.5L39 54H2V51H31.5L26.5 46H2V41.5Z" />
        <path d="M2 56.5H41.5L44.5 59.5H2V56.5Z" />
        <path d="M25.5 38.5H62V41H28L25.5 38.5Z" />
        <path d="M30 43.5H62V46H32.5L30 43.5Z" />
        <path d="M35 48.5H62V51.2H37.5L35 48.5Z" />
        <path d="M40 53.8H62V56.5H42.5L40 53.8Z" />
      </g>
    </g>
    <circle cx="32" cy="32" r="29" stroke="#CBD5E1" strokeWidth="1.2" />
  </svg>
);
