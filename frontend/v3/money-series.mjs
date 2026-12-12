// Editorial data from part2-sun-sign-score-table.png, never used as a score input.
export const provisional = [
  ["牡羊座",7,6,5,2,5,3,7,7],
  ["牡牛座",3,8,5,5,6,4,5,4],
  ["双子座",8,4,5,4,7,9,6,4],
  ["蟹座",4,6,5,9,6,4,5,6],
  ["獅子座",8,7,4,4,5,6,9,9],
  ["乙女座",4,7,9,4,7,8,3,4],
  ["天秤座",6,4,5,6,9,7,7,7],
  ["蠍座",5,8,8,8,5,3,7,5],
  ["射手座",9,5,5,4,7,8,8,6],
  ["山羊座",4,9,7,3,6,5,6,8],
  ["水瓶座",9,5,8,3,7,7,7,6],
  ["魚座",8,4,5,9,6,5,5,4],
];

const chapters = ["全体像", "太陽星座", "出生図", "恵みと活用", "攻略法"];
const examples = [
  ["A 自分の腕で稼ぐ型",9,3,3,4],
  ["B 人や環境に恵まれる型",4,9,4,6],
  ["C 育てて守る型",5,4,8,9],
];
const work = [
  ["企画に悩む店主", "雨の日にも訪れたくなる限定企画を考える"],
  ["商品化を目指す作り手", "試作品を仕上げ、販売まで伴走する"],
  ["注文ミスに困る店", "原因を調べて受付手順を整える"],
  ["買い物に迷う人", "失敗したくない気持ちを聞き取り、希望を整理する"],
  ["選択肢に迷う人", "予算と用途に合う候補を提案する"],
  ["カメラ初心者", "操作を実演し、自分で撮れるまで教える"],
  ["参加者を集めたい主催者", "実演で魅力を伝えて参加を促す"],
  ["講座を開くチーム", "役割を決め、全員が撮影を終えられるよう進行する"],
];
const actions = [
  [],
  ["家族と相談して準備に使える時間を確保する", "必要な手助けを具体的に伝える",
   "推薦を受けられるよう活動例をまとめる", "譲り受けたものの使い道を考える",
   "思いがけず得た道具を次の企画に役立てる", "勉強会で協力者を探す"],
  ["空き部屋を撮影に使えるか仲間に聞く", "光の入り方や広さが撮影に合うか確かめる",
   "設備費と維持費を分ける", "需要と準備がそろった日に一枠だけ貸してみる",
   "利用者の声から時間枠を見直す", "収益の一部で次に必要な背景布を整える"],
  ["入金と費用を書き出し、手元に残る額を確認する", "新しい機材を買う前に必要性を振り返る",
   "次の撮影旅行のために積み立てる", "契約前に費用と解約条件を確かめる",
   "急な修理や休業に備えて予備費を分ける", "片づけのたびに収支を記録する"],
];

function table(head, rows, selected = -1) {
  return `<table><thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join("")}</tr></thead>
    <tbody>${rows.map(([title,...cells],i) => `<tr class="${i === selected ? "match" : ""}"><th scope="row">${title}</th>
    ${cells.map(v => `<td>${v}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
}

export function series(root, data, value, links, showAxis) {
  const {axes,sun} = data;
  const items = axes[0].items;
  const row = provisional[sun?.index];
  const noSign = sun?.boundary ? "太陽が星座の境界付近にあるため、太陽星座の比較は保留します。出生図の点も入力時刻での参考値です。" :
    "出生時刻または配置を確認できないため、太陽星座を特定せず、一般例を表示します。";
  const picked = axes.map(a => a.items.reduce((best,x,i) => x.score > a.items[best].score ? i : best, 0));
  const select = (i, label) => `<label>${label}<select data-pick="${i}">${axes[i].items.map((x,j) =>
    `<option value="${j}" ${picked[i] === j ? "selected" : ""}>${x.name}　${value(x.score)}</option>`).join("")}</select></label>`;
  const compare = personal => {
    const headers = ["稼ぎ力", row ? row[0] + "の仮点" : "仮点"];
    if (personal) headers.push("出生図全体");
    return `<p>${row ? "太陽星座は" + row[0] + "。第2回の仮点は持ち味を生かした場合の例です。" : noSign}</p>
      ${table(headers, items.map((x,i) => [x.name, row?.[i+1] ?? "保留", ...(personal ? [value(x.score)] : [])]))}
      <p class="notice">記事の仮点は10点満点の比較例で、個人採点に加えません。${personal ? "出生図全体も10点満点ですが、2つの値の差は補正の合計を表しません。" : "能力の上限を示すものではありません。第3回で出生図全体の結果と比べます。"}</p>`;
  };
  const actionList = i => `<section><h3>${axes[i].name}　${value(axes[i].score)}</h3>
    ${axes[i].items.map((x,j) => `<div class="action"><b>${x.name}　${value(x.score)}</b><span>${actions[i][j]}</span></div>`).join("")}
    <button data-detail="${i}">${axes[i].name}の採点根拠へ ↑</button></section>`;
  const pages = [
    () => `<h3>どの力を伸ばしたいですか？</h3>
      ${axes.map((a,i) => `<div class="action"><b>${a.name}　${value(a.score)}</b><span>${["得意なことを仕事にし、対価を受け取る","人や環境、偶然の機会から支えを得る","手元の資産を生かして増やす","得たものを守り、次に必要な分を残す"][i]}</span></div>`).join("")}
      <h3>第1回の3タイプを見比べる</h3><p>以下は比較用の架空例です。自分の腕で稼ぐA、人の支えが大きいB、増やして残すC。自分の経験と重なるところを探してみましょう。</p>
      ${table(["4分類", "A", "B", "C"],axes.map((a,i) => [a.name,...examples.map(e=>e[i+1])]))}
      <p>${examples.map(x=>x[0]).join("　／　")}</p>${links[0]}`,
    () => `<h3>太陽星座で見る、稼ぎ力の8項目</h3>${compare(false)}
      <details><summary>12星座の仮スコアを一覧で見る</summary><div class="all-signs">
      ${table(["星座",...items.map(x=>x.name)], provisional, sun?.index)}</div></details>
      <h3>働き方をつくる3つの組み合わせ</h3>
      <div class="combos">${[
        ["ものづくり型","考えを商品にする",0],["相談・提案型","相手に合う答えを探す",3],["発信・牽引型","人を巻き込んで進める",5]
      ].map(([name,example,start])=>`<div><b>${name}</b><p>${items.slice(start,start+3).map(x=>x.name).join(" × ")}</p>${example}</div>`).join("")}</div>
      <p>中心に使う力の例です。あなたなら、どの組み合わせを試しますか？</p>${links[1]}`,
    () => `<h3>太陽星座と出生図全体を見比べる</h3>${compare(true)}
      <p>出生図全体では、月や火星などの天体、ハウス、天体同士の角度も読みます。影響力は「やってみたい」と人を動かす力。統率力は役割を決め、全員をゴールまで導く力です。</p>
      <button data-detail="0">8項目の採点根拠へ ↑</button><h3>誰に何を提供する？</h3>
      ${select(0,"仕事で使いたい力")}<p class="plan"></p>`,
    () => `<h3>受け取った機会をどう生かす？</h3>
      <p>協力者との出会いは良縁運、講師の推薦は引き立て。空き部屋の価値を見極める目利き力と、貸し始める時期を考えるタイミング力も分けて見ましょう。</p>
      <div class="two">${actionList(1)}${actionList(2)}</div>`,
    () => `<h3>残したいものから守り方を選ぶ</h3><p>予定している旅行への貯蓄と、突然の修理に備える備蓄。分けておきたいのはどんなお金ですか？</p>
      ${actionList(3)}<h3>4つの力で自分の攻略法をつくる</h3>
      <p>${data.reason ? "未採点のため、各軸の先頭項目を使った一般例です。" : "各軸で点が高い項目を初期表示します。同点なら一覧の先頭を使います。"}第3回で選んだ力は引き継ぎます。経験に合わせて選び直してください。</p>
      <div class="two">${axes.map((a,i)=>select(i,a.name)).join("")}</div><p class="plan"></p>
      <p>第1回で考えた「伸ばしたい力」を、次の仕事でどう試しますか？</p>`,
  ];
  function plan() {
    const out = root.querySelector(".plan");
    if (!out) return;
    const [who,what] = work[picked[0]];
    const start = `例　${items[picked[0]].name}を使い、${who}に向けて、${what}。`;
    out.textContent = start + (root.querySelector("[data-pick='1']") ?
      " " + [1,2,3].map(i=>actions[i][picked[i]]+"。").join(" ") : "");
  }
  function open(index, focus=true) {
    root.innerHTML = `<small>第${index+1}回 ／ 全5回</small><h2>連載で読み解くあなたの結果</h2>
      <div class="steps">${chapters.map((v,i)=>`<button data-page="${i}" aria-current="${i===index?"step":"false"}">${i+1}<span>${v}</span></button>`).join("")}</div>
      ${pages[index]()}
      <div class="turn">${index ? `<button data-page="${index-1}">← 前へ</button>` : ""}
      <button data-page="${(index+1)%5}">${index===4?"第1回に戻る":"次へ　"+chapters[index+1]} →</button></div>`;
    root.querySelectorAll("[data-page]").forEach(b=>b.onclick=()=>open(Number(b.dataset.page)));
    root.querySelectorAll("[data-pick]").forEach(s=>s.onchange=()=>{picked[s.dataset.pick]=Number(s.value);plan();});
    root.querySelectorAll("[data-detail]").forEach(b=>b.onclick=()=>showAxis(Number(b.dataset.detail)));
    plan();
    if (focus) {
      root.focus({preventScroll:true});
      root.scrollIntoView();
    }
  }
  open(0,false);
  return open;
}
