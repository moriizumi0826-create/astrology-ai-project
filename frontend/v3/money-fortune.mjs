// The lot gives the setting, the ruler's house the route. These are examples,
// not a second assessment of how likely the opportunity is.
const houses = [
  {area:"自分らしさ", via:"自己紹介をきっかけに",
    example:"特技を披露する場に誘われ、得意なことで依頼を受けることも。内容や謝礼は希望に合いそうですか？",
    practical:"手に合う道具を選ぶ機会をもらい、買い直しを防げることも。いつものやり方で使いやすいですか？"},
  {area:"持ち物", via:"なじみの店での会話から",
    example:"欲しかった道具を譲り受け、購入費を抑えられることも。送料を含めるといくら浮きますか？",
    practical:"道具を直せる人とつながり、買い替えずに済むことも。修理代に見合う期間、使えそうですか？"},
  {area:"身近な交流", via:"近所の人との立ち話で",
    example:"近場で材料を買えるとわかり、送料が浮くことも。取りに行く時間や交通費も比べてみましょう。",
    practical:"近くで同じ材料を使う人が見つかり、送料を分け合えることも。受け取りの日程は合いそうですか？"},
  {area:"住まい", via:"家族の紹介で",
    example:"家の修繕を頼める人とつながり、業者を探す手間が省けることも。出張費込みの金額を聞いてみましょう。",
    practical:"机を譲り受け、自宅の作業スペースを安く整えられることも。運搬費を含めても負担は軽くなりますか？"},
  {area:"趣味や創作", via:"趣味で知り合った人を通じて",
    example:"作品の展示に誘われ、買い手と直接話せることも。出展料や搬入の手間はどれくらいですか？",
    practical:"余った材料を分けてもらい、新作の試作費が浮くことも。作りたいものに合う量と質か確かめましょう。"},
  {area:"日々の作業", via:"普段一緒に作業する人を通じて",
    example:"書類のひな形をもらい、毎回の入力を減らせることも。手直しを含めて何分浮きそうですか？",
    practical:"道具を借りて、いつもの作業を短くできることも。準備や片付けも含めて時間を比べてみましょう。"},
  {area:"協力関係", via:"一対一の相談をきっかけに",
    example:"苦手な工程を任せられる相手と出会い、二人で仕事を受けられることも。担当と報酬の分け方を相談してみましょう。",
    practical:"得意な作業を交換できる相手が見つかり、外注費が浮くことも。お互いの作業量は釣り合いそうですか？"},
  {area:"支援や共有", via:"共同購入でできた縁から",
    example:"活動費の補助を知り、自己負担を減らせることも。どの費用が対象か確かめてみましょう。",
    practical:"共同で使える機材が見つかり、購入費を節約できることも。利用料と予約の取りやすさを確かめましょう。"},
  {area:"専門的な学び", via:"講座で知り合った人を通じて",
    example:"講習の割引枠を教わり、学びたかった技術を少ない費用で試せることも。対象条件と日程は合いますか？",
    practical:"専門書を借りられて、教材費を抑えられることも。返す日までに必要なところを学べそうですか？"},
  {area:"仕事や役割", via:"仕事ぶりを見た人の紹介で",
    example:"新しい役割を打診され、報酬のある仕事が広がることも。担当範囲と期限を聞いてみましょう。",
    practical:"仕事の一部を任され、次の依頼に示せる実績ができることも。成果をどこまで公開できそうですか？"},
  {area:"仲間との活動", via:"仲間の口コミで",
    example:"制作仲間の募集を知り、一人で用意していた機材を共同で使えることも。会費を含めて、いくら浮きそうですか？",
    practical:"活動仲間とつながり、作業場を融通してもらえることも。使える時間帯や費用を聞いてみましょう。"},
  {area:"休息や一人の時間", via:"裏方として知り合った人を通じて",
    example:"準備を手伝ってくれる人が見つかり、休む時間が取れることも。どこまで頼めるか聞いてみましょう。",
    practical:"静かな部屋を借りられて、作業場所の利用料が浮くことも。移動時間を引いてもゆっくり使えますか？"},
];

export function fortuneNote(pof) {
  if (!pof || typeof pof.daytime !== "boolean" ||
      !Number.isInteger(pof.house) || !Number.isInteger(pof.ruler_house) ||
      !/^[一-龠]{1,2}座$/.test(pof.sign) || !/^(太陽|月|[水金火木土]星)$/.test(pof.ruler)) return "";
  const scene = houses[pof.house - 1], route = houses[pof.ruler_house - 1];
  if (!scene || !route) return "";
  // Possessions, home, everyday work and shared resources lend themselves to material help.
  const example = [2,4,6,8].includes(pof.ruler_house) ? scene.practical : scene.example;
  return `<aside class="fortune-note" aria-label="恵まれ度の補足">
    <strong>チャンスが届くきっかけ</strong><span>採点外</span>
    <p>たとえば、${route.via}、${example}</p>
    <details><summary>星の配置を見る</summary>
      場面　パート・オブ・フォーチュン（POF）は第${pof.house}室（${scene.area}）の${pof.sign}。<br>
      経路　${pof.sign}の支配星・${pof.ruler}は第${pof.ruler_house}室（${route.area}）。<br>
      ${pof.daytime ? "昼の式　ASC＋月−太陽" : "夜の式　ASC＋太陽−月"}
    </details>
  </aside>`;
}
