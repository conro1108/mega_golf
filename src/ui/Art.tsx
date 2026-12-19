// Letterforms are authored at sprite resolution so the logo keeps its stepped
// corners at every size, independent of font loading.
const glyphs: Record<string, string[]> = {
  M: ["1100011", "1110111", "1111111", "1101011", "1101011", "1100011", "1100011", "1100011"],
  E: ["111111", "111111", "110000", "111110", "111110", "110000", "111111", "111111"],
  G: ["0111110", "1111111", "1100000", "1101111", "1100011", "1100011", "1111111", "0111110"],
  A: ["0111110", "1111111", "1100011", "1100011", "1111111", "1111111", "1100011", "1100011"],
  O: ["0111110", "1111111", "1100011", "1100011", "1100011", "1100011", "1111111", "0111110"],
  L: ["110000", "110000", "110000", "110000", "110000", "110000", "111111", "111111"],
  F: ["111111", "111111", "110000", "111110", "111110", "110000", "110000", "110000"],
};

function lettering(word: string) {
  let x = 0;
  let d = "";
  for (const letter of word) {
    const rows = glyphs[letter];
    rows.forEach((row, y) => {
      for (const run of row.matchAll(/1+/g)) {
        d += "M" + (x + run.index) + " " + y + "h" + run[0].length + "v1h-" + run[0].length + "z";
      }
    });
    x += rows[0].length + 1;
  }
  return d;
}

const mega = lettering("MEGA"),
  golf = lettering("GOLF");
export function Logo() {
  return (
    <svg className="logo" viewBox="0 0 69 13" role="img" aria-label="Mega Golf">
      <defs>
        <linearGradient id="white" x2="0" y2="1">
          <stop offset=".7" stopColor="#fffdf0" />
          <stop offset=".7" stopColor="#c1e5ff" />
        </linearGradient>
        <linearGradient id="gold" x2="0" y2="1">
          <stop offset=".7" stopColor="#ffdc32" />
          <stop offset=".7" stopColor="#ff9f1d" />
        </linearGradient>
      </defs>
      <g transform="translate(4 1.5) skewX(-11)">
        {[1.45, 0].map((y) => (
          <g key={y} transform={`translate(0 ${y})`} stroke="#0b203c" strokeWidth="2.2">
            <path d={mega} />
            <path d={golf} transform="translate(34)" />
          </g>
        ))}
        <path d={mega} fill="url(#white)" />
        <path d={golf} transform="translate(34)" fill="url(#gold)" />
      </g>
    </svg>
  );
}

const paths = {
  sound:
    "M1 6H4V5H5V4H6V3H8V13H6V12H5V11H4V10H1Z M10 5H11V6H12V10H11V11H10Z M12 2H13V3H14V5H15V11H14V13H13V14H12V12H13V4H12Z",
  mute: "M1 6H4V5H5V4H6V3H8V13H6V12H5V11H4V10H1Z M10 5H11V6H12V7H13V6H14V5H15V7H14V9H15V11H14V10H13V9H12V10H11V11H10V9H11V7H10Z",
  menu: "M2 3H14V5H2Z M2 7H14V9H2Z M2 11H14V13H2Z",
  restart:
    "M2 2H4V4H5V3H7V2H11V3H13V5H14V7H15V10H14V12H12V13H10V14H6V13H4V12H3V10H5V11H7V12H10V11H12V9H13V7H12V5H10V4H7V5H6V6H8V8H2Z",
  close: "M3 2H5V4H7V6H9V4H11V2H13V5H11V7H10V9H11V11H13V14H11V12H9V10H7V12H5V14H3V11H5V9H6V7H5V5H3Z",
  flag: "M3 1H5V2H9V3H12V4H15V6H12V7H9V8H5V15H3Z",
  drag: "M5 1H10V2H12V4H13V12H12V14H10V15H5V14H3V12H2V4H3V2H5ZM5 3V4H4V7H7V3ZM9 3V7H11V4H10V3ZM4 9V12H5V13H10V12H11V9Z",
};
export function Icon({ name }: { name: keyof typeof paths }) {
  return (
    <svg
      viewBox="0 0 16 16"
      aria-hidden="true"
      fill="currentColor"
      fillRule="evenodd"
      shapeRendering="crispEdges"
    >
      <path d={paths[name]} />
    </svg>
  );
}
