// Hand-drawn 8x8 pixel icons (no icon library look)
const G = {
  Camera: ['........', '..###...', '########', '#..##..#', '#.#..#.#', '#.#..#.#', '#..##..#', '########'],
  Check: ['........', '.......#', '......##', '#....##.', '##..##..', '.####...', '..##....', '........'],
  Copy: ['#####...', '#...#...', '#..#####', '#..#...#', '####...#', '...#...#', '...#####', '........'],
  FlipHorizontal: ['...#....', '..##.#..', '.###.##.', '####.###', '.###.##.', '..##.#..', '...#....', '........'],
  Home: ['...##...', '..####..', '.######.', '########', '.#....#.', '.#.##.#.', '.#.##.#.', '.######.'],
  Info: ['..####..', '.#....#.', '#..##..#', '#......#', '#..##..#', '#..##..#', '.#....#.', '..####..'],
  Link2: ['....###.', '...#...#', '...#..#.', '..#.##..', '.##.#...', '#..#....', '#...#...', '.###....'],
  LogOut: ['####....', '#..#....', '#..#..#.', '#..#####', '#..#..#.', '#..#....', '####....', '........'],
  MessageSquare: ['########', '#......#', '#.##.#.#', '#......#', '########', '..##....', '..#.....', '........'],
  Mic: ['...##...', '..####..', '..####..', '#.####.#', '#..##..#', '.#....#.', '..####..', '...##...'],
  RotateCcw: ['#.####..', '##....#.', '###....#', '.......#', '.......#', '#......#', '.#....#.', '..####..'],
  Send: ['........', '....#...', '....##..', '#######.', '########', '#######.', '....##..', '....#...'],
  Sparkles: ['...#....', '...#....', '.#####..', '..###...', '.##.##..', '......#.', '.....###', '......#.'],
  Trash2: ['..####..', '########', '.#....#.', '.#.##.#.', '.#.##.#.', '.#.##.#.', '.#....#.', '..####..'],
  User: ['..####..', '..####..', '..####..', '...##...', '.######.', '########', '########', '........'],
  Users: ['.##..##.', '.##..##.', '........', '###..###', '###..###', '###..###', '........', '........'],
  Video: ['........', '#####...', '#...#..#', '#...#.##', '#...####', '#...#.##', '#####..#', '........'],
  Download: ['...##...', '...##...', '...##...', '.######.', '..####..', '...##...', '#......#', '########'],
};

const slash = (g) => g.map((row, y) => row.split('').map((c, x) => (x === y ? '#' : c)).join(''));
G.MicOff = slash(G.Mic);
G.VideoOff = slash(G.Video);

function make(name) {
  const grid = G[name];
  const Icon = ({ size = 16, className = '' }) => (
    <svg
      width={size}
      height={size}
      viewBox="0 0 8 8"
      shapeRendering="crispEdges"
      fill="currentColor"
      className={`px-icon ${className}`}
      aria-hidden="true"
    >
      {grid.flatMap((row, y) =>
        row.split('').map((c, x) => (c === '#' ? <rect key={`${x}-${y}`} x={x} y={y} width="1" height="1" /> : null))
      )}
    </svg>
  );
  Icon.displayName = name;
  return Icon;
}

export const Camera = make('Camera');
export const Check = make('Check');
export const Copy = make('Copy');
export const FlipHorizontal = make('FlipHorizontal');
export const Home = make('Home');
export const Info = make('Info');
export const Link2 = make('Link2');
export const LogOut = make('LogOut');
export const MessageSquare = make('MessageSquare');
export const Mic = make('Mic');
export const MicOff = make('MicOff');
export const RotateCcw = make('RotateCcw');
export const Send = make('Send');
export const Sparkles = make('Sparkles');
export const Trash2 = make('Trash2');
export const User = make('User');
export const Users = make('Users');
export const Video = make('Video');
export const VideoOff = make('VideoOff');
export const Download = make('Download');
