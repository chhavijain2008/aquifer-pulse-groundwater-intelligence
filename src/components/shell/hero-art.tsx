/** Original vector illustration: hills, a river, and the aquifer layers beneath them. */
export function HeroArt() {
  return (
    <svg viewBox="0 0 1200 260" preserveAspectRatio="xMaxYMid slice" aria-hidden="true">
      <defs>
        <linearGradient id="hero-sky" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#8fd3e0" />
          <stop offset="1" stopColor="#e2f5f3" />
        </linearGradient>
        <linearGradient id="hero-water" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0d6f93" />
          <stop offset="1" stopColor="#35c4cf" />
        </linearGradient>
      </defs>
      <rect width="1200" height="260" fill="url(#hero-sky)" />
      <path d="M300 130 470 45l90 55 110-70 130 80 120-60 130 65 150-75v220H300Z" fill="#6ea9ad" />
      <path d="M260 165c120-70 200-20 300-50s190-35 290 5 230-55 350-15v155H260Z" fill="#35807c" />
      <path d="M200 190c150-55 270 5 400-22s230 30 340 0 190-32 260-20v112H200Z" fill="#1c5f5b" />
      <path
        d="M760 118c-55 18 40 30-10 46s-190 14-150 36 210 8 300 28 30 24 20 32h170c40-25-30-42-130-50s-270-10-220-28 140-8 140-28-130-18-120-36Z"
        fill="url(#hero-water)"
      />
      <path d="M0 214c200-20 380 14 620 2s420-22 580-6v50H0Z" fill="#7a6a4d" opacity=".85" />
      <path d="M0 232c240-16 420 20 660 6s380-14 540-4v26H0Z" fill="#1b86a6" />
      <g fill="none" stroke="#d9fbff" strokeOpacity=".45">
        <path d="M0 240c240-16 420 20 660 6s380-14 540-4" strokeDasharray="10 8" />
        <path d="M430 196c120-22 230 24 350 4s240-30 420-8M520 160c100-18 190 14 290-6s230-22 390-6" />
      </g>
      <g stroke="#e8ffff" strokeWidth="3">
        <path d="M690 176v66M960 160v82M1110 182v58" />
      </g>
      <g fill="#2fd3d6" stroke="#fff" strokeWidth="2">
        <circle cx="690" cy="174" r="6" />
        <circle cx="960" cy="158" r="6" />
        <circle cx="1110" cy="180" r="6" />
      </g>
    </svg>
  );
}
