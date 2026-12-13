import React from 'react';
import { motion } from 'motion/react';

/**
 * Animated cel-shaded anime-style vector illustration:
 * A young mage girl at an arcane desk playing floating glowing magic cards.
 */
export const WelcomeHeroArt: React.FC = () => {
  return (
    <div className="relative w-full aspect-[16/9] rounded-2xl overflow-hidden border border-white/15 bg-[#0a0f1f] select-none">
      <svg
        viewBox="0 0 640 360"
        xmlns="http://www.w3.org/2000/svg"
        className="w-full h-full block"
      >
        <defs>
          {/* Midnight arcane sky gradient */}
          <linearGradient id="wh-sky" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#090d1e" />
            <stop offset="48%" stopColor="#121833" />
            <stop offset="100%" stopColor="#1b1230" />
          </linearGradient>

          {/* Arcane table glow */}
          <radialGradient id="wh-glow" cx="50%" cy="62%" r="48%">
            <stop offset="0%" stopColor="var(--cf-accent-1)" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#a855f7" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#090d1e" stopOpacity="0" />
          </radialGradient>

          {/* Hair gradient */}
          <linearGradient id="wh-hair" x1="0" y1="0" x2="0.4" y2="1">
            <stop offset="0%" stopColor="#3b2f63" />
            <stop offset="55%" stopColor="#261f47" />
            <stop offset="100%" stopColor="#171230" />
          </linearGradient>

          {/* Cloak gradient */}
          <linearGradient id="wh-cloak" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#1f294d" />
            <stop offset="100%" stopColor="#11162b" />
          </linearGradient>

          {/* Hat gradient */}
          <linearGradient id="wh-hat" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#2b2452" />
            <stop offset="100%" stopColor="#141129" />
          </linearGradient>

          {/* Card front glow */}
          <linearGradient id="wh-card-a" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#6366f1" />
          </linearGradient>
          <linearGradient id="wh-card-b" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#f472b6" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
          <linearGradient id="wh-card-c" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#fbbf24" />
            <stop offset="100%" stopColor="#f43f5e" />
          </linearGradient>

          {/* Desk surface */}
          <linearGradient id="wh-desk" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#171b30" />
            <stop offset="100%" stopColor="#0b0e1a" />
          </linearGradient>

          <filter id="wh-soft-blur" x="-30%" y="-30%" width="160%" height="160%">
            <feGaussianBlur stdDeviation="5" />
          </filter>
        </defs>

        {/* Backdrop */}
        <rect width="640" height="360" fill="url(#wh-sky)" />
        <rect width="640" height="360" fill="url(#wh-glow)" />

        {/* Arcane window & crescent moon behind */}
        <g opacity="0.28">
          <circle cx="520" cy="82" r="46" fill="none" stroke="#93c5fd" strokeWidth="1" strokeDasharray="3 5" />
          <path
            d="M 526 52 A 28 28 0 1 0 546 98 A 22 22 0 1 1 526 52 Z"
            fill="#e0f2fe"
          />
          <circle cx="110" cy="74" r="32" fill="none" stroke="#c084fc" strokeWidth="1" strokeDasharray="2 6" />
        </g>

        {/* Ambient Starfield */}
        {[
          [78, 56, 2],
          [148, 38, 1.5],
          [214, 72, 1.8],
          [432, 46, 2.2],
          [490, 124, 1.5],
          [568, 52, 2],
          [590, 148, 1.6],
          [64, 152, 1.5],
          [180, 134, 1.4],
          [458, 96, 1.4],
        ].map(([cx, cy, r], i) => (
          <circle
            key={i}
            cx={cx}
            cy={cy}
            r={r}
            fill={i % 2 === 0 ? '#bae6fd' : '#f5d0fe'}
            opacity={0.75}
          />
        ))}

        {/* Luminous Magic Circle behind girl */}
        <g opacity="0.26" transform="translate(320 170)">
          <circle r="118" fill="none" stroke="var(--cf-accent-1)" strokeWidth="1.2" />
          <circle r="106" fill="none" stroke="#c084fc" strokeWidth="0.9" strokeDasharray="6 6" />
          <polygon
            points="0,-106 92,53 -92,53"
            fill="none"
            stroke="var(--cf-accent-1)"
            strokeWidth="0.9"
          />
          <polygon
            points="0,106 92,-53 -92,-53"
            fill="none"
            stroke="#f472b6"
            strokeWidth="0.9"
          />
        </g>

        {/* Anime Mage Girl (Centered) */}
        <g transform="translate(320 182)">
          {/* Back flowing long hair */}
          <path
            d="M -52 -24 C -74 8, -76 62, -62 110 L 62 110 C 76 62, 74 8, 52 -24 Z"
            fill="url(#wh-hair)"
          />
          {/* Subtle hair rim highlight */}
          <path
            d="M -50 -18 C -66 10, -68 54, -56 96"
            fill="none"
            stroke="#818cf8"
            strokeWidth="2"
            opacity="0.45"
          />
          <path
            d="M 50 -18 C 66 10, 68 54, 56 96"
            fill="none"
            stroke="#f472b6"
            strokeWidth="2"
            opacity="0.4"
          />

          {/* Shoulders & Arcane Cloak */}
          <path
            d="M -64 114 C -58 58, -36 38, 0 38 C 36 38, 58 58, 64 114 Z"
            fill="url(#wh-cloak)"
            stroke="#60a5fa"
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />
          {/* White collar & gold clasp */}
          <path
            d="M -24 44 L 0 64 L 24 44 L 14 38 L 0 48 L -14 38 Z"
            fill="#e2e8f0"
            opacity="0.92"
          />
          <circle cx="0" cy="56" r="5" fill="#fbbf24" />
          <circle cx="0" cy="56" r="2.2" fill="#fffbeb" />

          {/* Neck */}
          <rect x="-8" y="24" width="16" height="20" rx="6" fill="#fde6d8" />

          {/* Face */}
          <path
            d="M -32 -22 C -32 10, -18 32, 0 34 C 18 32, 32 10, 32 -22 C 32 -44, 18 -54, 0 -54 C -18 -54, -32 -44, -32 -22 Z"
            fill="#ffefe5"
          />
          {/* Soft blush */}
          <ellipse cx="-18" cy="6" rx="6.5" ry="3.2" fill="#fda4af" opacity="0.45" />
          <ellipse cx="18" cy="6" rx="6.5" ry="3.2" fill="#fda4af" opacity="0.45" />

          {/* Expressive Anime Eyes */}
          <g>
            {/* Left eye */}
            <ellipse cx="-14" cy="-2" rx="6.2" ry="7.4" fill="#1e1b4b" />
            <ellipse cx="-14" cy="0" rx="4.6" ry="5.2" fill="#38bdf8" />
            <ellipse cx="-14" cy="1.2" rx="2.6" ry="3" fill="#1e1b4b" />
            <circle cx="-16" cy="-4.5" r="2.1" fill="#ffffff" />
            <circle cx="-11.5" cy="2.5" r="1.1" fill="#e0f2fe" />
            <path d="M -21 -7 Q -14 -12 -7 -7" fill="none" stroke="#1e1b4b" strokeWidth="2.2" strokeLinecap="round" />

            {/* Right eye */}
            <ellipse cx="14" cy="-2" rx="6.2" ry="7.4" fill="#1e1b4b" />
            <ellipse cx="14" cy="0" rx="4.6" ry="5.2" fill="#38bdf8" />
            <ellipse cx="14" cy="1.2" rx="2.6" ry="3" fill="#1e1b4b" />
            <circle cx="12" cy="-4.5" r="2.1" fill="#ffffff" />
            <circle cx="16.5" cy="2.5" r="1.1" fill="#e0f2fe" />
            <path d="M 7 -7 Q 14 -12 21 -7" fill="none" stroke="#1e1b4b" strokeWidth="2.2" strokeLinecap="round" />
          </g>

          {/* Warm smile */}
          <path
            d="M -6 15 Q 0 21 6 15"
            fill="none"
            stroke="#c08497"
            strokeWidth="2"
            strokeLinecap="round"
          />

          {/* Anime Front Bangs */}
          <path
            d="M -36 -28 C -36 -54, -14 -62, 0 -62 C 14 -62, 36 -54, 36 -28 C 30 -38, 22 -30, 18 -14 C 15 -26, 8 -34, 4 -12 C 0 -28, -8 -30, -14 -12 C -18 -26, -26 -34, -36 -28 Z"
            fill="url(#wh-hair)"
          />
          {/* Side hair locks */}
          <path d="M -36 -26 C -42 0, -38 28, -28 48 C -26 24, -28 4, -30 -18 Z" fill="url(#wh-hair)" />
          <path d="M 36 -26 C 42 0, 38 28, 28 48 C 26 24, 28 4, 30 -18 Z" fill="url(#wh-hair)" />

          {/* Pointed Witch / Mage Hat */}
          <g transform="translate(0 -48) rotate(-7)">
            {/* Brim */}
            <ellipse
              cx="0"
              cy="4"
              rx="66"
              ry="16"
              fill="url(#wh-hat)"
              stroke="#60a5fa"
              strokeOpacity="0.4"
              strokeWidth="1.4"
            />
            {/* Cone */}
            <path
              d="M -34 2 C -26 -34, -6 -62, 18 -76 C 12 -52, 26 -24, 34 2 Z"
              fill="url(#wh-hat)"
            />
            {/* Glowing hat band + star pin */}
            <path
              d="M -31 -2 Q 0 8 31 -2"
              fill="none"
              stroke="#f472b6"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <polygon
              points="16,-6 18.5,-1 24,-1 19.5,2.5 21,8 16,4.8 11,8 12.5,2.5 8,-1 13.5,-1"
              fill="#fbbf24"
            />
          </g>

          {/* Raised hand casting card magic */}
          <g transform="translate(56 54)">
            <circle cx="0" cy="0" r="14" fill="#38bdf8" opacity="0.22" filter="url(#wh-soft-blur)" />
            <ellipse cx="0" cy="4" rx="9" ry="7" fill="#ffefe5" />
          </g>
          <g transform="translate(-56 62)">
            <ellipse cx="0" cy="4" rx="9" ry="7" fill="#ffefe5" />
          </g>
        </g>

        {/* Arcane Desk Foreground */}
        <path
          d="M 0 282 L 640 282 L 640 360 L 0 360 Z"
          fill="url(#wh-desk)"
        />
        <line
          x1="0"
          y1="282"
          x2="640"
          y2="282"
          stroke="var(--cf-accent-1)"
          strokeOpacity="0.45"
          strokeWidth="1.5"
        />

        {/* Glowing Magic Rune Ring on Desk */}
        <ellipse
          cx="320"
          cy="318"
          rx="168"
          ry="24"
          fill="none"
          stroke="var(--cf-accent-1)"
          strokeOpacity="0.42"
          strokeWidth="1.4"
          strokeDasharray="6 5"
        />
        <ellipse
          cx="320"
          cy="318"
          rx="116"
          ry="15"
          fill="var(--cf-accent-1)"
          fillOpacity="0.09"
          stroke="#f472b6"
          strokeOpacity="0.35"
          strokeWidth="1"
        />

        {/* Floating Magic Cards (Animated with Framer Motion!) */}
        {/* Left Card */}
        <motion.g
          animate={{ y: [0, -8, 0], rotate: [-14, -11, -14] }}
          transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
          style={{ transformOrigin: '166px 228px' }}
        >
          <rect
            x="136"
            y="186"
            width="60"
            height="84"
            rx="9"
            fill="#111827"
            stroke="url(#wh-card-a)"
            strokeWidth="2.4"
          />
          <rect x="142" y="192" width="48" height="36" rx="5" fill="url(#wh-card-a)" fillOpacity="0.28" />
          <circle cx="166" cy="210" r="9" fill="#38bdf8" opacity="0.9" />
          <line x1="146" y1="242" x2="186" y2="242" stroke="#94a3b8" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="150" y1="252" x2="182" y2="252" stroke="#64748b" strokeWidth="2" strokeLinecap="round" />
        </motion.g>

        {/* Right Card (Hero glowing card being played) */}
        <motion.g
          animate={{ y: [0, -11, 0], rotate: [12, 15, 12] }}
          transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
          style={{ transformOrigin: '474px 218px' }}
        >
          <rect
            x="442"
            y="172"
            width="64"
            height="90"
            rx="10"
            fill="#131126"
            stroke="url(#wh-card-b)"
            strokeWidth="2.6"
          />
          <rect x="449" y="179" width="50" height="40" rx="6" fill="url(#wh-card-b)" fillOpacity="0.3" />
          <polygon
            points="474,187 478,197 488,199 480,205 482,215 474,210 466,215 468,205 460,199 470,197"
            fill="#f9a8d4"
          />
          <line x1="452" y1="234" x2="496" y2="234" stroke="#f5d0fe" strokeWidth="2.5" strokeLinecap="round" />
          <line x1="456" y1="245" x2="490" y2="245" stroke="#c084fc" strokeWidth="2" strokeLinecap="round" />
        </motion.g>

        {/* Center-Front Floating Golden Relic Card */}
        <motion.g
          animate={{ y: [0, -7, 0] }}
          transition={{ duration: 3.1, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}
        >
          <rect
            x="291"
            y="236"
            width="58"
            height="80"
            rx="9"
            fill="#161426"
            stroke="url(#wh-card-c)"
            strokeWidth="2.4"
          />
          <rect x="297" y="242" width="46" height="34" rx="5" fill="url(#wh-card-c)" fillOpacity="0.28" />
          <polygon points="320,249 329,259 320,269 311,259" fill="#fde68a" />
          <line x1="302" y1="290" x2="338" y2="290" stroke="#fde68a" strokeOpacity="0.8" strokeWidth="2.4" strokeLinecap="round" />
          <line x1="306" y1="300" x2="334" y2="300" stroke="#fbbf24" strokeOpacity="0.5" strokeWidth="2" strokeLinecap="round" />
        </motion.g>

        {/* Floating Magic Sparkles */}
        {[
          [232, 232, '#38bdf8'],
          [408, 224, '#f472b6'],
          [260, 146, '#fde68a'],
          [388, 138, '#a5f3fc'],
          [214, 276, '#c084fc'],
          [426, 274, '#38bdf8'],
        ].map(([x, y, fill], i) => (
          <motion.circle
            key={`sp-${i}`}
            cx={x as number}
            cy={y as number}
            r="2.4"
            fill={fill as string}
            animate={{ opacity: [0.25, 1, 0.25], scale: [0.8, 1.35, 0.8] }}
            transition={{ duration: 2.2 + i * 0.35, repeat: Infinity, ease: 'easeInOut' }}
          />
        ))}
      </svg>
    </div>
  );
};
