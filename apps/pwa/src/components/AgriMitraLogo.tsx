export function AgriMitraLogo({ size = 28 }: { size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      aria-label="AgriMitra logo"
      className="shrink-0"
    >
      <circle cx="18" cy="11.5" r="6.5" stroke="#EDDA5E" strokeWidth="1.5" />
      <circle cx="18" cy="11.5" r="4.5" fill="#F4BE38" />
      <path d="M17.5 30C10.5 28 7 21.5 8.5 14.5C13.5 15.5 16.5 20.5 17.5 30Z" fill="#71951E" />
      <path
        d="M16.5 27.5C13.2 23.5 11.5 19.5 10.5 16.5"
        stroke="#EDDA5E"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
      <path d="M18.5 30C25.5 28 29 21.5 27.5 14.5C22.5 15.5 19.5 20.5 18.5 30Z" fill="#EDDA5E" />
      <path
        d="M19.5 27.5C22.8 23.5 24.5 19.5 25.5 16.5"
        stroke="#F4BE38"
        strokeWidth="1.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
