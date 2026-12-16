export const STICKER_CATEGORIES = [
  { id: 'hats', label: 'Hats' },
  { id: 'bubbles', label: 'Bubbles' },
  { id: 'hearts', label: 'Hearts' },
  { id: 'cute', label: 'Cute' },
  { id: 'custom', label: 'Custom' },
];

export const STICKER_ASSETS = [
  // ---- Hats ----
  {
    id: 'bunny-ears',
    name: 'Bunny Ears',
    category: 'hats',
    width: 220,
    height: 160,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="160" viewBox="0 0 220 160">
      <path d="M52 132 Q110 92 168 132" fill="none" stroke="#ff9ec7" stroke-width="14" stroke-linecap="round"/>
      <path d="M52 132 Q110 92 168 132" fill="none" stroke="#6b1d45" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="76" cy="64" rx="22" ry="52" transform="rotate(-14 76 64)" fill="#ffffff" stroke="#6b1d45" stroke-width="5"/>
      <ellipse cx="76" cy="66" rx="11" ry="34" transform="rotate(-14 76 66)" fill="#ffb8d6"/>
      <ellipse cx="144" cy="64" rx="22" ry="52" transform="rotate(14 144 64)" fill="#ffffff" stroke="#6b1d45" stroke-width="5"/>
      <ellipse cx="144" cy="66" rx="11" ry="34" transform="rotate(14 144 66)" fill="#ffb8d6"/>
      <g transform="translate(154 96)">
        <circle cx="0" cy="-10" r="8" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="10" cy="-3" r="8" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="6" cy="8" r="8" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-6" cy="8" r="8" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-10" cy="-3" r="8" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="0" cy="0" r="6" fill="#ffe28a" stroke="#6b1d45" stroke-width="2.5"/>
      </g>
    </svg>`,
  },
  {
    id: 'pink-crown',
    name: 'Tiara',
    category: 'hats',
    width: 200,
    height: 140,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140" viewBox="0 0 200 140">
      <path d="M26 112 L18 46 L64 78 L100 28 L136 78 L182 46 L174 112 Z" fill="#ffe28a" stroke="#6b1d45" stroke-width="5.5" stroke-linejoin="round"/>
      <rect x="24" y="106" width="152" height="18" rx="9" fill="#ffd166" stroke="#6b1d45" stroke-width="5"/>
      <circle cx="18" cy="40" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
      <circle cx="100" cy="22" r="10" fill="#ff7eb3" stroke="#6b1d45" stroke-width="4.5"/>
      <circle cx="182" cy="40" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
      <path d="M100 94 C100 94 84 83 84 73 C84 67 89 63 94 63 C97 63 99 65 100 68 C101 65 103 63 106 63 C111 63 116 67 116 73 C116 83 100 94 100 94 Z" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3.5"/>
      <circle cx="58" cy="115" r="4.5" fill="#ffffff"/>
      <circle cx="100" cy="115" r="4.5" fill="#ff7eb3"/>
      <circle cx="142" cy="115" r="4.5" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'flower-crown',
    name: 'Flower Halo',
    category: 'hats',
    width: 220,
    height: 120,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="120" viewBox="0 0 220 120">
      <path d="M24 88 Q110 38 196 88" fill="none" stroke="#a5dec0" stroke-width="10" stroke-linecap="round"/>
      <path d="M24 88 Q110 38 196 88" fill="none" stroke="#6b1d45" stroke-width="4" stroke-linecap="round"/>
      <ellipse cx="44" cy="70" rx="12" ry="6" transform="rotate(-25 44 70)" fill="#a5dec0" stroke="#6b1d45" stroke-width="3"/>
      <ellipse cx="176" cy="70" rx="12" ry="6" transform="rotate(25 176 70)" fill="#a5dec0" stroke="#6b1d45" stroke-width="3"/>
      <g transform="translate(46 76)">
        <circle cx="0" cy="-12" r="9" fill="#ffb8d6" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="11" cy="-3" r="9" fill="#ffb8d6" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="7" cy="9" r="9" fill="#ffb8d6" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-7" cy="9" r="9" fill="#ffb8d6" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-11" cy="-3" r="9" fill="#ffb8d6" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="0" cy="0" r="6.5" fill="#ffe28a" stroke="#6b1d45" stroke-width="2.5"/>
      </g>
      <g transform="translate(88 54)">
        <circle cx="0" cy="-12" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="11" cy="-3" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="7" cy="9" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-7" cy="9" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-11" cy="-3" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="0" cy="0" r="6.5" fill="#ffe28a" stroke="#6b1d45" stroke-width="2.5"/>
      </g>
      <g transform="translate(132 54)">
        <circle cx="0" cy="-12" r="9" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="11" cy="-3" r="9" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="7" cy="9" r="9" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-7" cy="9" r="9" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-11" cy="-3" r="9" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="0" cy="0" r="6.5" fill="#ffe28a" stroke="#6b1d45" stroke-width="2.5"/>
      </g>
      <g transform="translate(174 76)">
        <circle cx="0" cy="-12" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="11" cy="-3" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="7" cy="9" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-7" cy="9" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="-11" cy="-3" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
        <circle cx="0" cy="0" r="6.5" fill="#ffe28a" stroke="#6b1d45" stroke-width="2.5"/>
      </g>
    </svg>`,
  },
  {
    id: 'berry-beret',
    name: 'Pink Beret',
    category: 'hats',
    width: 220,
    height: 140,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="140" viewBox="0 0 220 140">
      <path d="M108 32 Q114 14 126 16" fill="none" stroke="#6b1d45" stroke-width="6" stroke-linecap="round"/>
      <path d="M24 88 C20 42 74 28 116 30 C166 32 204 54 196 92 C192 108 168 114 110 114 C54 114 28 106 24 88 Z" fill="#ff9ec7" stroke="#6b1d45" stroke-width="5.5"/>
      <path d="M44 102 Q110 118 176 102" fill="none" stroke="#6b1d45" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M56 54 Q94 38 140 46" fill="none" stroke="#ffd9ea" stroke-width="7" stroke-linecap="round"/>
      <path d="M150 78 C150 78 139 70 139 63 C139 59 143 56 146 56 C148 56 150 58 150 60 C151 58 153 56 155 56 C158 56 162 59 162 63 C162 70 150 78 150 78 Z" fill="#ffffff" stroke="#6b1d45" stroke-width="3"/>
    </svg>`,
  },
  {
    id: 'coquette-bow',
    name: 'Ribbon Bow',
    category: 'hats',
    width: 200,
    height: 140,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="140" viewBox="0 0 200 140">
      <path d="M84 74 L48 122 L76 116 L96 80 Z" fill="#ff9ec7" stroke="#6b1d45" stroke-width="5" stroke-linejoin="round"/>
      <path d="M116 74 L152 122 L124 116 L104 80 Z" fill="#ff9ec7" stroke="#6b1d45" stroke-width="5" stroke-linejoin="round"/>
      <path d="M92 64 C58 24 18 34 22 68 C26 98 64 96 92 72 Z" fill="#ffb8d6" stroke="#6b1d45" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M108 64 C142 24 182 34 178 68 C174 98 136 96 108 72 Z" fill="#ffb8d6" stroke="#6b1d45" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M40 54 Q58 46 74 58" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>
      <path d="M160 54 Q142 46 126 58" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round"/>
      <rect x="84" y="50" width="32" height="34" rx="14" fill="#ff7eb3" stroke="#6b1d45" stroke-width="5"/>
    </svg>`,
  },

  // ---- Chat Bubbles ----
  {
    id: 'bubble-besties',
    name: 'Besties!',
    category: 'bubbles',
    width: 220,
    height: 130,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="130" viewBox="0 0 220 130">
      <path d="M34 18 H186 A22 22 0 0 1 208 40 V74 A22 22 0 0 1 186 96 H82 L54 118 L60 96 H34 A22 22 0 0 1 12 74 V40 A22 22 0 0 1 34 18 Z" fill="#ffffff" stroke="#ff7eb3" stroke-width="6" stroke-linejoin="round"/>
      <path d="M34 18 H186 A22 22 0 0 1 208 40 V74 A22 22 0 0 1 186 96 H82 L54 118 L60 96 H34 A22 22 0 0 1 12 74 V40 A22 22 0 0 1 34 18 Z" fill="none" stroke="#6b1d45" stroke-width="2.5" stroke-linejoin="round"/>
      <text x="110" y="67" text-anchor="middle" fill="#6b1d45" font-family="Fredoka, Quicksand, Arial Rounded MT Bold, sans-serif" font-size="31" font-weight="700">Besties!</text>
    </svg>`,
  },
  {
    id: 'bubble-cute',
    name: 'So Cute!',
    category: 'bubbles',
    width: 220,
    height: 130,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="130" viewBox="0 0 220 130">
      <path d="M34 18 H186 A22 22 0 0 1 208 40 V74 A22 22 0 0 1 186 96 H158 L166 118 L134 96 H34 A22 22 0 0 1 12 74 V40 A22 22 0 0 1 34 18 Z" fill="#ffd9ea" stroke="#6b1d45" stroke-width="5" stroke-linejoin="round"/>
      <text x="104" y="67" text-anchor="middle" fill="#6b1d45" font-family="Fredoka, Quicksand, Arial Rounded MT Bold, sans-serif" font-size="30" font-weight="700">So Cute!</text>
      <path d="M180 34 L183 41 L190 44 L183 47 L180 54 L177 47 L170 44 L177 41 Z" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'bubble-hi',
    name: 'Hi!!',
    category: 'bubbles',
    width: 200,
    height: 130,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="130" viewBox="0 0 200 130">
      <path d="M34 18 H166 A22 22 0 0 1 188 40 V74 A22 22 0 0 1 166 96 H74 L48 118 L54 96 H34 A22 22 0 0 1 12 74 V40 A22 22 0 0 1 34 18 Z" fill="#ffffff" stroke="#6b1d45" stroke-width="5" stroke-linejoin="round"/>
      <text x="86" y="68" text-anchor="middle" fill="#ff5c9f" font-family="Fredoka, Quicksand, Arial Rounded MT Bold, sans-serif" font-size="34" font-weight="700">Hi!!</text>
      <path d="M144 69 C144 69 130 59 130 50 C130 45 134 41 139 41 C141.5 41 143 43 144 45 C145 43 146.5 41 149 41 C154 41 158 45 158 50 C158 59 144 69 144 69 Z" fill="#ff7eb3"/>
    </svg>`,
  },
  {
    id: 'bubble-love',
    name: 'Heart Cloud',
    category: 'bubbles',
    width: 220,
    height: 140,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="140" viewBox="0 0 220 140">
      <path d="M56 96 C32 96 20 80 24 62 C26 48 40 40 52 44 C58 24 84 16 106 26 C122 14 152 18 164 38 C184 38 198 54 196 72 C194 88 180 96 160 96 Z" fill="#ffffff" stroke="#6b1d45" stroke-width="5" stroke-linejoin="round"/>
      <circle cx="52" cy="112" r="9" fill="#ffffff" stroke="#6b1d45" stroke-width="4"/>
      <circle cx="34" cy="126" r="5.5" fill="#ffffff" stroke="#6b1d45" stroke-width="3.5"/>
      <path d="M74 74 C74 74 61 64 61 55 C61 50 65 46 69 46 C71.5 46 73 48 74 50 C75 48 76.5 46 79 46 C83 46 87 50 87 55 C87 64 74 74 74 74 Z" fill="#ffb8d6"/>
      <path d="M110 78 C110 78 93 65 93 53 C93 47 98 42 103 42 C106.5 42 108.5 44 110 47 C111.5 44 113.5 42 117 42 C122 42 127 47 127 53 C127 65 110 78 110 78 Z" fill="#ff7eb3"/>
      <path d="M146 74 C146 74 133 64 133 55 C133 50 137 46 141 46 C143.5 46 145 48 146 50 C147 48 148.5 46 151 46 C155 46 159 50 159 55 C159 64 146 74 146 74 Z" fill="#ffb8d6"/>
    </svg>`,
  },

  // ---- Hearts ----
  {
    id: 'glossy-heart',
    name: 'Pink Heart',
    category: 'hearts',
    width: 160,
    height: 160,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <path d="M80 138 C80 138 18 98 18 54 C18 32 35 18 54 18 C67 18 75 25 80 34 C85 25 93 18 106 18 C125 18 142 32 142 54 C142 98 80 138 80 138 Z" fill="#ff7eb3" stroke="#6b1d45" stroke-width="5.5" stroke-linejoin="round"/>
      <path d="M36 52 C36 38 46 31 56 32" fill="none" stroke="#ffffff" stroke-width="6.5" stroke-linecap="round"/>
      <circle cx="64" cy="40" r="3.5" fill="#ffffff"/>
    </svg>`,
  },
  {
    id: 'double-hearts',
    name: 'Twin Hearts',
    category: 'hearts',
    width: 180,
    height: 160,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="160" viewBox="0 0 180 160">
      <g transform="rotate(-12 62 76)">
        <path d="M62 118 C62 118 22 92 22 62 C22 48 33 38 46 38 C54 38 59 42 62 48 C65 42 70 38 78 38 C91 38 102 48 102 62 C102 92 62 118 62 118 Z" fill="#ff7eb3" stroke="#6b1d45" stroke-width="5"/>
      </g>
      <g transform="rotate(14 120 88)">
        <path d="M120 128 C120 128 84 104 84 78 C84 65 94 56 105 56 C112 56 117 60 120 65 C123 60 128 56 135 56 C146 56 156 65 156 78 C156 104 120 128 120 128 Z" fill="#ffd9ea" stroke="#6b1d45" stroke-width="5"/>
      </g>
    </svg>`,
  },
  {
    id: 'sparkles',
    name: 'Sparkles',
    category: 'hearts',
    width: 180,
    height: 180,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="180" viewBox="0 0 180 180">
      <path d="M78 24 L89 65 L130 76 L89 87 L78 128 L67 87 L26 76 L67 65 Z" fill="#ffe28a" stroke="#6b1d45" stroke-width="5" stroke-linejoin="round"/>
      <path d="M136 96 L142 116 L162 122 L142 128 L136 148 L130 128 L110 122 L130 116 Z" fill="#ff9ec7" stroke="#6b1d45" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M40 120 L44 132 L56 136 L44 140 L40 152 L36 140 L24 136 L36 132 Z" fill="#ffffff" stroke="#6b1d45" stroke-width="4" stroke-linejoin="round"/>
    </svg>`,
  },
  {
    id: 'blush-cheeks',
    name: 'Kawaii Blush',
    category: 'hearts',
    width: 220,
    height: 90,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="220" height="90" viewBox="0 0 220 90">
      <ellipse cx="48" cy="46" rx="36" ry="22" fill="#ff9ec7" fill-opacity="0.72"/>
      <line x1="34" y1="54" x2="44" y2="38" stroke="#ff5c9f" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="48" y1="54" x2="58" y2="38" stroke="#ff5c9f" stroke-width="4.5" stroke-linecap="round"/>
      <ellipse cx="172" cy="46" rx="36" ry="22" fill="#ff9ec7" fill-opacity="0.72"/>
      <line x1="158" y1="54" x2="168" y2="38" stroke="#ff5c9f" stroke-width="4.5" stroke-linecap="round"/>
      <line x1="172" y1="54" x2="182" y2="38" stroke="#ff5c9f" stroke-width="4.5" stroke-linecap="round"/>
    </svg>`,
  },

  // ---- Cute ----
  {
    id: 'mini-bunny',
    name: 'Mini Bunny',
    category: 'cute',
    width: 180,
    height: 190,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="190" viewBox="0 0 180 190">
      <ellipse cx="64" cy="54" rx="18" ry="42" transform="rotate(-10 64 54)" fill="#ffffff" stroke="#6b1d45" stroke-width="5"/>
      <ellipse cx="64" cy="56" rx="9" ry="27" transform="rotate(-10 64 56)" fill="#ffb8d6"/>
      <ellipse cx="116" cy="54" rx="18" ry="42" transform="rotate(10 116 54)" fill="#ffffff" stroke="#6b1d45" stroke-width="5"/>
      <ellipse cx="116" cy="56" rx="9" ry="27" transform="rotate(10 116 56)" fill="#ffb8d6"/>
      <ellipse cx="90" cy="126" rx="58" ry="46" fill="#ffffff" stroke="#6b1d45" stroke-width="5.5"/>
      <circle cx="68" cy="122" r="5.5" fill="#6b1d45"/>
      <circle cx="112" cy="122" r="5.5" fill="#6b1d45"/>
      <ellipse cx="52" cy="134" rx="9.5" ry="6" fill="#ffb8d6"/>
      <ellipse cx="128" cy="134" rx="9.5" ry="6" fill="#ffb8d6"/>
      <path d="M84 130 Q90 137 96 130" fill="none" stroke="#6b1d45" stroke-width="4" stroke-linecap="round"/>
      <circle cx="90" cy="127" r="3.5" fill="#ff7eb3"/>
      <g transform="translate(128 74)">
        <circle cx="0" cy="-7" r="6" fill="#ff7eb3" stroke="#6b1d45" stroke-width="2.5"/>
        <circle cx="7" cy="-2" r="6" fill="#ff7eb3" stroke="#6b1d45" stroke-width="2.5"/>
        <circle cx="4" cy="6" r="6" fill="#ff7eb3" stroke="#6b1d45" stroke-width="2.5"/>
        <circle cx="-4" cy="6" r="6" fill="#ff7eb3" stroke="#6b1d45" stroke-width="2.5"/>
        <circle cx="-7" cy="-2" r="6" fill="#ff7eb3" stroke="#6b1d45" stroke-width="2.5"/>
        <circle cx="0" cy="0" r="4.5" fill="#ffe28a" stroke="#6b1d45" stroke-width="2"/>
      </g>
    </svg>`,
  },
  {
    id: 'sakura-bloom',
    name: 'Sakura',
    category: 'cute',
    width: 160,
    height: 160,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <g transform="translate(80 80)">
        <ellipse cx="0" cy="-34" rx="22" ry="30" fill="#ffb8d6" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-34" rx="22" ry="30" transform="rotate(72)" fill="#ffb8d6" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-34" rx="22" ry="30" transform="rotate(144)" fill="#ffb8d6" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-34" rx="22" ry="30" transform="rotate(216)" fill="#ffb8d6" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-34" rx="22" ry="30" transform="rotate(288)" fill="#ffb8d6" stroke="#6b1d45" stroke-width="4.5"/>
        <circle cx="0" cy="0" r="18" fill="#ffe28a" stroke="#6b1d45" stroke-width="4.5"/>
        <circle cx="-6" cy="-5" r="2.5" fill="#6b1d45"/>
        <circle cx="6" cy="-5" r="2.5" fill="#6b1d45"/>
        <circle cx="0" cy="6" r="2.5" fill="#6b1d45"/>
      </g>
    </svg>`,
  },
  {
    id: 'white-daisy',
    name: 'Daisy',
    category: 'cute',
    width: 160,
    height: 160,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="160" viewBox="0 0 160 160">
      <g transform="translate(80 80)">
        <ellipse cx="0" cy="-36" rx="16" ry="28" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-36" rx="16" ry="28" transform="rotate(60)" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-36" rx="16" ry="28" transform="rotate(120)" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-36" rx="16" ry="28" transform="rotate(180)" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-36" rx="16" ry="28" transform="rotate(240)" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
        <ellipse cx="0" cy="-36" rx="16" ry="28" transform="rotate(300)" fill="#ffffff" stroke="#6b1d45" stroke-width="4.5"/>
        <circle cx="0" cy="0" r="20" fill="#ffe28a" stroke="#6b1d45" stroke-width="4.5"/>
      </g>
    </svg>`,
  },
  {
    id: 'cute-strawberry',
    name: 'Berry',
    category: 'cute',
    width: 160,
    height: 180,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="180" viewBox="0 0 160 180">
      <path d="M80 156 C44 156 26 118 28 84 C30 56 54 46 80 46 C106 46 130 56 132 84 C134 118 116 156 80 156 Z" fill="#ff7eb3" stroke="#6b1d45" stroke-width="5.5"/>
      <path d="M46 54 Q62 34 80 46 Q98 34 114 54 Q96 64 80 56 Q64 64 46 54 Z" fill="#a5dec0" stroke="#6b1d45" stroke-width="4.5" stroke-linejoin="round"/>
      <path d="M80 42 L80 22" fill="none" stroke="#6b1d45" stroke-width="5" stroke-linecap="round"/>
      <circle cx="62" cy="96" r="4.5" fill="#6b1d45"/>
      <circle cx="98" cy="96" r="4.5" fill="#6b1d45"/>
      <path d="M74 104 Q80 111 86 104" fill="none" stroke="#6b1d45" stroke-width="4" stroke-linecap="round"/>
      <circle cx="52" cy="122" r="3" fill="#ffe28a"/>
      <circle cx="80" cy="134" r="3" fill="#ffe28a"/>
      <circle cx="108" cy="122" r="3" fill="#ffe28a"/>
    </svg>`,
  },
  {
    id: 'star-ribbon',
    name: 'Star Bow',
    category: 'cute',
    width: 180,
    height: 160,
    svg: `<svg xmlns="http://www.w3.org/2000/svg" width="180" height="160" viewBox="0 0 180 160">
      <path d="M90 16 L109 55 L152 61 L121 91 L128 134 L90 114 L52 134 L59 91 L28 61 L71 55 Z" fill="#ffe28a" stroke="#6b1d45" stroke-width="5" stroke-linejoin="round"/>
      <circle cx="76" cy="78" r="4" fill="#6b1d45"/>
      <circle cx="104" cy="78" r="4" fill="#6b1d45"/>
      <path d="M85 86 Q90 91 95 86" fill="none" stroke="#6b1d45" stroke-width="3.5" stroke-linecap="round"/>
      <path d="M90 122 C74 106 60 112 62 126 C64 138 78 136 90 126 Z" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3.5"/>
      <path d="M90 122 C106 106 120 112 118 126 C116 138 102 136 90 126 Z" fill="#ff7eb3" stroke="#6b1d45" stroke-width="3.5"/>
      <circle cx="90" cy="124" r="6" fill="#ffb8d6" stroke="#6b1d45" stroke-width="3.5"/>
    </svg>`,
  },
];

export function stickerToDataUri(svg) {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export function getStickerById(id) {
  return STICKER_ASSETS.find((s) => s.id === id) || STICKER_ASSETS[0];
}
