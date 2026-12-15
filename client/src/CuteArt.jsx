// Cute pink & white SVG bunnies and flowers (no emojis)

export function SakuraFlower({
  size = 28,
  className = '',
  petalColor = '#ff9ec7',
  centerColor = '#fff0a6',
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      {[0, 72, 144, 216, 288].map((deg) => (
        <ellipse
          key={deg}
          cx="32"
          cy="16"
          rx="9.5"
          ry="13.5"
          fill={petalColor}
          stroke="#e56b9c"
          strokeWidth="2"
          transform={`rotate(${deg} 32 32)`}
        />
      ))}
      <circle
        cx="32"
        cy="32"
        r="8.5"
        fill={centerColor}
        stroke="#e56b9c"
        strokeWidth="2"
      />
      <circle cx="29.5" cy="30" r="1.3" fill="#e56b9c" />
      <circle cx="34.5" cy="30" r="1.3" fill="#e56b9c" />
      <circle cx="32" cy="34.5" r="1.3" fill="#e56b9c" />
    </svg>
  );
}

export function DaisyFlower({ size = 26, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      aria-hidden="true"
    >
      {[0, 45, 90, 135, 180, 225, 270, 315].map((deg) => (
        <ellipse
          key={deg}
          cx="32"
          cy="14"
          rx="6.2"
          ry="12"
          fill="#ffffff"
          stroke="#f0a8c5"
          strokeWidth="2"
          transform={`rotate(${deg} 32 32)`}
        />
      ))}
      <circle
        cx="32"
        cy="32"
        r="9"
        fill="#ffe28a"
        stroke="#e585ab"
        strokeWidth="2"
      />
    </svg>
  );
}

export function PeekingBunny({ className = '' }) {
  return (
    <svg
      width="136"
      height="92"
      viewBox="0 0 136 92"
      className={`peeking-bunny ${className}`}
      aria-hidden="true"
    >
      {/* Left Ear */}
      <g className="bunny-ear-l">
        <ellipse
          cx="45"
          cy="30"
          rx="12"
          ry="26"
          transform="rotate(-10 45 30)"
          fill="#ffffff"
          stroke="#e578a5"
          strokeWidth="3"
        />
        <ellipse
          cx="45"
          cy="31"
          rx="6.2"
          ry="17"
          transform="rotate(-10 45 31)"
          fill="#ffc2dc"
        />
      </g>

      {/* Right Ear */}
      <g className="bunny-ear-r">
        <ellipse
          cx="91"
          cy="30"
          rx="12"
          ry="26"
          transform="rotate(10 91 30)"
          fill="#ffffff"
          stroke="#e578a5"
          strokeWidth="3"
        />
        <ellipse
          cx="91"
          cy="31"
          rx="6.2"
          ry="17"
          transform="rotate(10 91 31)"
          fill="#ffc2dc"
        />
      </g>

      {/* Head */}
      <ellipse
        cx="68"
        cy="60"
        rx="38"
        ry="28"
        fill="#ffffff"
        stroke="#e578a5"
        strokeWidth="3"
      />

      {/* Little Sakura Flower on Ear */}
      <g transform="translate(86, 26) scale(0.45)">
        {[0, 72, 144, 216, 288].map((deg) => (
          <ellipse
            key={deg}
            cx="32"
            cy="15"
            rx="10"
            ry="14"
            fill="#ff8ab9"
            stroke="#d94c88"
            strokeWidth="3"
            transform={`rotate(${deg} 32 32)`}
          />
        ))}
        <circle cx="32" cy="32" r="8" fill="#fff0a6" stroke="#d94c88" strokeWidth="3" />
      </g>

      {/* Rosy Blush Cheeks */}
      <ellipse cx="43" cy="64" rx="7" ry="4.2" fill="#ffb8d6" opacity="0.85" />
      <ellipse cx="93" cy="64" rx="7" ry="4.2" fill="#ffb8d6" opacity="0.85" />

      {/* Sparkling Eyes */}
      <circle cx="52" cy="56" r="4.3" fill="#5c213e" />
      <circle cx="50.7" cy="54.6" r="1.5" fill="#ffffff" />
      <circle cx="84" cy="56" r="4.3" fill="#5c213e" />
      <circle cx="82.7" cy="54.6" r="1.5" fill="#ffffff" />

      {/* Cute Pink Nose & Mouth */}
      <ellipse cx="68" cy="61" rx="3.4" ry="2.4" fill="#ff6ea8" />
      <path
        d="M63 65 Q65.5 68 68 64.5 Q70.5 68 73 65"
        fill="none"
        stroke="#5c213e"
        strokeWidth="2.2"
        strokeLinecap="round"
      />

      {/* Two Paws Resting on Card Edge */}
      <ellipse
        cx="38"
        cy="82"
        rx="11"
        ry="7.5"
        fill="#ffffff"
        stroke="#e578a5"
        strokeWidth="3"
      />
      <ellipse
        cx="98"
        cy="82"
        rx="11"
        ry="7.5"
        fill="#ffffff"
        stroke="#e578a5"
        strokeWidth="3"
      />
    </svg>
  );
}

export function BunnyWaitingArt() {
  return (
    <div className="bunny-waiting-wrap" aria-hidden="true">
      <SakuraFlower size={24} className="wait-flower-l" petalColor="#ffb8d6" />
      <svg width="78" height="74" viewBox="0 0 96 90">
        <ellipse
          cx="33"
          cy="24"
          rx="9"
          ry="20"
          transform="rotate(-8 33 24)"
          fill="#ffffff"
          stroke="#e578a5"
          strokeWidth="2.8"
        />
        <ellipse cx="33" cy="25" rx="4.5" ry="13" transform="rotate(-8 33 25)" fill="#ffc2dc" />
        <ellipse
          cx="63"
          cy="24"
          rx="9"
          ry="20"
          transform="rotate(8 63 24)"
          fill="#ffffff"
          stroke="#e578a5"
          strokeWidth="2.8"
        />
        <ellipse cx="63" cy="25" rx="4.5" ry="13" transform="rotate(8 63 25)" fill="#ffc2dc" />
        <ellipse cx="48" cy="54" rx="28" ry="23" fill="#ffffff" stroke="#e578a5" strokeWidth="2.8" />
        <ellipse cx="30" cy="57" rx="5.5" ry="3.4" fill="#ffb8d6" />
        <ellipse cx="66" cy="57" rx="5.5" ry="3.4" fill="#ffb8d6" />
        <circle cx="37" cy="51" r="3.4" fill="#5c213e" />
        <circle cx="36" cy="49.8" r="1.2" fill="#ffffff" />
        <circle cx="59" cy="51" r="3.4" fill="#5c213e" />
        <circle cx="58" cy="49.8" r="1.2" fill="#ffffff" />
        <ellipse cx="48" cy="55" rx="2.8" ry="2" fill="#ff6ea8" />
        <path
          d="M44 58.5 Q46 61 48 58 Q50 61 52 58.5"
          fill="none"
          stroke="#5c213e"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <DaisyFlower size={22} className="wait-flower-r" />
    </div>
  );
}

const BLOSSOM_SPOTS = [
  { id: 1, kind: 'sakura', top: '8%', left: '4%', size: 34, delay: '0s' },
  { id: 2, kind: 'daisy', top: '16%', right: '6%', size: 30, delay: '-1.5s' },
  { id: 3, kind: 'sakura', top: '44%', left: '3%', size: 26, delay: '-3s' },
  { id: 4, kind: 'sakura', top: '54%', right: '4%', size: 36, delay: '-2.2s' },
  { id: 5, kind: 'daisy', top: '80%', left: '7%', size: 32, delay: '-4s' },
  { id: 6, kind: 'sakura', top: '84%', right: '8%', size: 28, delay: '-0.8s' },
  { id: 7, kind: 'daisy', top: '28%', left: '9%', size: 22, delay: '-2.7s' },
  { id: 8, kind: 'sakura', top: '26%', right: '11%', size: 22, delay: '-5s' },
];

export function FloatingBlossoms() {
  return (
    <div className="floating-blossoms" aria-hidden="true">
      {BLOSSOM_SPOTS.map((b) => (
        <div
          key={b.id}
          className="blossom-item"
          style={{
            top: b.top,
            left: b.left,
            right: b.right,
            animationDelay: b.delay,
          }}
        >
          {b.kind === 'sakura' ? (
            <SakuraFlower size={b.size} petalColor="#ffb8d6" />
          ) : (
            <DaisyFlower size={b.size} />
          )}
        </div>
      ))}
    </div>
  );
}
