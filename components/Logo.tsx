import { useId } from "react";

/** Italic serif X with a cyan dot, as in ".xeno", on a navy tile. Same art as public/icon.svg. */
const X_PATH = "M15.68 48.5Q15.27 48.5 15.13 48.34Q15 48.18 15 48Q15 47.49 15.82 47.35L16.55 47.22Q18.11 46.94 19.12 46.32Q20.13 45.7 21 44.33L28.1 33.42Q28.47 32.87 28.65 32.34Q28.84 31.82 28.65 30.95L26 18.57Q25.81 17.52 25.35 17.15Q24.9 16.78 24.3 16.69L23.48 16.55Q22.74 16.42 22.88 15.96Q22.97 15.5 23.75 15.5H31.68Q32.5 15.5 32.41 15.96Q32.28 16.42 31.5 16.55L30.58 16.69Q29.75 16.83 29.39 17.24Q29.02 17.65 29.2 18.57L31.4 28.56Q31.45 28.75 31.61 28.79Q31.77 28.84 31.95 28.61L38.23 19.03Q38.88 18.02 38.9 17.54Q38.92 17.06 38.1 16.88L36.9 16.6Q36.13 16.42 36.26 15.96Q36.35 15.5 37.18 15.5H44.28Q45.15 15.5 44.97 16.05Q44.88 16.51 44.15 16.65L43.41 16.78Q42.22 17.01 41.28 17.65Q40.34 18.3 39.43 19.67L32.73 29.85Q32.32 30.44 32.18 31.06Q32.05 31.68 32.28 32.73L35.03 45.43Q35.25 46.53 35.74 46.85Q36.22 47.17 36.72 47.26L37.59 47.4Q38.19 47.45 38.19 47.95Q38.19 48.5 37.27 48.5H29.25Q28.56 48.5 28.56 48Q28.56 47.54 29.43 47.4L30.35 47.26Q31.18 47.12 31.59 46.71Q32 46.3 31.82 45.43L29.48 34.7Q29.43 34.43 29.25 34.41Q29.07 34.38 28.88 34.61L22.24 44.97Q21.6 45.98 21.57 46.46Q21.55 46.94 22.38 47.12L23.61 47.4Q24.21 47.54 24.21 47.95Q24.21 48.5 23.34 48.5Z";

export function LogoMark({ size = 30 }: { size?: number }) {
  const id = useId();
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#0e3a45" />
          <stop offset="1" stopColor="#04181c" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="17" fill={`url(#${id})`} />
      <rect x=".75" y=".75" width="62.5" height="62.5" rx="16.25" fill="none" stroke="#6fcde8" strokeOpacity=".35" strokeWidth="1.5" />
      <path d={X_PATH} fill="#fff" />
      <circle cx="48.20" cy="44.25" r="4.25" fill="#34b7dd" />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="flex items-center gap-2">
      <LogoMark />
      <span className="display text-[23px] leading-none">
        XENO<span className="display-i">ID</span>
      </span>
    </span>
  );
}
