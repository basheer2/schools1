import React, { useState } from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md';
  logoUrl?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({ size = 'md', logoUrl }) => {
  const [imgError, setImgError] = useState(false);
  const boxClass = size === 'sm' ? 'w-9 h-9' : 'w-10 h-10';
  const iconSize = size === 'sm' ? 20 : 24;

  const trimmedLogo = typeof logoUrl === 'string' ? logoUrl.trim() : '';
  const showCustomLogo = Boolean(trimmedLogo && !imgError);

  return (
    <div
      className={`${boxClass} rounded-lg bg-light-primary flex items-center justify-center text-light-on-primary shadow-sm shrink-0 overflow-hidden`}
      aria-hidden="true"
    >
      {showCustomLogo ? (
        <img
          src={trimmedLogo}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
          className="w-full h-full object-cover"
        />
      ) : (
        <svg width={iconSize} height={iconSize} viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
          <path d="M12 3L2 8.5L12 14L22 8.5L12 3Z" fill="currentColor" />
          <path d="M5 11.5V16.5C5 18.7 8.13 20.5 12 20.5C15.87 20.5 19 18.7 19 16.5V11.5L12 15.3L5 11.5Z" fill="#5EEAD4" />
        </svg>
      )}
    </div>
  );
};
