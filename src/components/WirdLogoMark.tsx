import React from 'react';

export const WirdLogoMark: React.FC<{ size?: 'sm' | 'md' | 'lg' }> = ({ size = 'md' }) => {
  const dim =
    size === 'sm' ? 'h-8 w-8 rounded-xl' : size === 'lg' ? 'h-14 w-14 rounded-2xl' : 'h-11 w-11 rounded-2xl';
  const svgDim = size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-8 w-8' : 'h-6 w-6';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center bg-wird-emerald text-white shadow-calm ${dim}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 36 36" fill="none" className={svgDim}>
        <path
          d="M7 11.5C11.2 11.5 15 12.9 18 15.4C21 12.9 24.8 11.5 29 11.5V27C24.8 27 21 28.2 18 30.5C15 28.2 11.2 27 7 27V11.5Z"
          stroke="#FAF8F3"
          strokeWidth="2.1"
          strokeLinejoin="round"
        />
        <path d="M18 15.4V30.5" stroke="#D4AE5E" strokeWidth="2" strokeLinecap="round" />
        <circle cx="18" cy="7.5" r="2" fill="#D4AE5E" />
      </svg>
    </span>
  );
};
