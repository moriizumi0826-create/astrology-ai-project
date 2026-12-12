const grid = [2,4,6,8,10];
const xy = (index, n) => [[200,168-10*n],[200+10*n,168],[200,168+10*n],[200-10*n,168]][index];
const shape = values => values.map((n,i)=>xy(i,n).join(",")).join(" ");
const labels = [[200,32],[350,168],[200,304],[50,168]];

export function radar(axes) {
  if (axes.some(a=>a.score == null)) return "";
  const values = axes.map(a=>a.score/10);
  return `<svg class="money-chart personal-chart" viewBox="0 0 400 336" role="group"
    aria-label="あなたの4軸。各10点満点。軸を選ぶと根拠を表示">
    <g stroke="#becdca" fill="none" aria-hidden="true">
      ${grid.map(n=>`<polygon points="${shape([n,n,n,n])}"/>`).join("")}
      <path d="M100 168H300M200 68V268"/>
    </g>
    <polygon class="profile" points="${shape(values)}"/>
    ${values.map((n,i)=>{
      const [cx,cy] = xy(i,n);
      const [x,y] = labels[i];
      const label = axes[i].name;
      const shown = n.toFixed(1);
      return `<g class="ray" role="button" tabindex="0" data-radar="${i}"
        aria-controls="axis" aria-label="${label} ${shown}点の根拠">
        <line x1="200" y1="168" x2="${xy(i,10)[0]}" y2="${xy(i,10)[1]}"/>
        <circle cx="${cx}" cy="${cy}" r="5"/>
        <rect x="${x-46}" y="${y-28}" width="92" height="56" rx="9"/>
        <text x="${x}" y="${y-5}" text-anchor="middle">${label}<tspan x="${x}" dy="24">${shown}</tspan></text>
      </g>`;
    }).join("")}
    <g class="scale" aria-hidden="true">${grid.map(n=>
      `<text x="187" y="${173-n*10}" text-anchor="end">${n}</text>`).join("")}</g>
  </svg>`;
}
