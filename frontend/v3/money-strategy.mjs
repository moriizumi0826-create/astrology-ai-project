import { profileFor } from "./money-profile.mjs";

// One small task. Each row connects a way of working to a use of existing resources.
const tasks = {
  発想力: {
    single: "いつもの作業を楽にする案を二つ書き出してみましょう。",
    発掘力: "使っていない道具を一つ選び、別の使い道を二つ考えてみましょう。",
    目利き力: "作業を楽にする案を二つ出し、長く役立ちそうな方を理由と一緒に選んでみましょう。",
    配分力: "作業を楽にする案を二つ書き、試せる時間をそれぞれに振り分けてみましょう。",
    タイミング力: "作業を楽にする案を一つ考え、手が空く時間に試す予定を入れてみましょう。",
    軌道修正力: "前回の感想を一つ選び、違うやり方で応える案を考えてみましょう。",
    再投資力: "前回短縮できた時間で、次の作業をもっと楽にする案を一つ描いてみましょう。",
  },
  実行力: {
    single: "後回しにしている仕事の最初の一工程だけ、今日中に終えてみましょう。",
    発掘力: "眠っている道具で、作りかけのものを一つ仕上げてみましょう。",
    目利き力: "よく使う機能を一つに絞り、実際に動くところまで仕上げてみましょう。",
    配分力: "使える時間を準備と仕上げに分け、小さな試作品を一つ完成させてみましょう。",
    タイミング力: "次に使う日から逆算し、今日のうちに最初の工程を終えてみましょう。",
    軌道修正力: "前回やりにくかった手順を一つ変えて、もう一度最後まで試してみましょう。",
    再投資力: "前回作ったものをひな型にして、次の一件を仕上げてみましょう。",
  },
  解決力: {
    single: "繰り返す手間を一つ選び、どの手順で生じるか確かめてみましょう。",
    発掘力: "手間のかかる工程を一つ選び、手元の別の道具で省けるか試してみましょう。",
    目利き力: "同じミスを防ぐ方法を二つ比べ、原因に直接効く方を選んでみましょう。",
    配分力: "よく手が止まる工程を見つけ、そこに確認の時間を多めに割いてみましょう。",
    タイミング力: "ミスが起きる直前の手順を探し、その時点に確認を一つ入れてみましょう。",
    軌道修正力: "前回つまずいた原因を一つに絞り、そこだけ手順を変えて試してみましょう。",
    再投資力: "一度解決した問題を選び、次回も使える確認表にまとめてみましょう。",
  },
  共感力: {
    single: "使う人に不便だった場面を一つ聞き、自分の理解が合っているか確かめてみましょう。",
    発掘力: "使う人に困った場面を聞き、手元の道具で助けになりそうなものを探してみましょう。",
    目利き力: "使う人に譲れない条件を一つ聞き、二つの案をその条件で比べてみましょう。",
    配分力: "相手がいちばん不安に感じる作業を聞き、そこに説明の時間を多めに取ってみましょう。",
    タイミング力: "相手に「いつ一番困る？」と聞き、その直前に手助けできる時間を決めてみましょう。",
    軌道修正力: "使う人が戸惑ったところを聞き、その一か所だけ手順を変えてみましょう。",
    再投資力: "道具を使った人に不便な点を一つ聞き、次に向けてそこだけ手直ししましょう。",
  },
  提案力: {
    single: "相手の希望を一つ確かめ、その条件に合う二案を見せてみましょう。",
    発掘力: "相手の希望に合わせて、手元にあるものの意外な使い方を一つ提案してみましょう。",
    目利き力: "二つの候補を比べ、相手の目的に合う理由を一行添えて勧めてみましょう。",
    配分力: "同じ依頼に対し、準備と実作業の時間配分を変えた二案を示してみましょう。",
    タイミング力: "相手の希望日を聞き、今すぐできる案と準備後にできる案を示してみましょう。",
    軌道修正力: "前の案で迷った点を相手に聞き、そこだけ変えた案を見せてみましょう。",
    再投資力: "前回好評だった工夫を、次の依頼にも使える形に整えて提案してみましょう。",
  },
  説明力: {
    single: "初めての人が試せるように、慣れた作業を三つの手順にまとめてみましょう。",
    発掘力: "身近な道具の新しい使い方を、初めての人向けに三行で説明してみましょう。",
    目利き力: "二つの道具を比べ、どんな場面でそれぞれが役立つか一行ずつ書いてみましょう。",
    配分力: "作業の流れを三つに分け、各手順に必要な時間を添えてみましょう。",
    タイミング力: "初めての人が迷いそうな手順の直前に、短い説明を添えてみましょう。",
    軌道修正力: "前回聞き返されたところを一つ選び、別の言葉で説明してみましょう。",
    再投資力: "前回の質問への答えを、次も使える短い手順書にまとめてみましょう。",
  },
  影響力: {
    single: "工夫する前と後の違いを一人に見せ、試したい点を聞いてみましょう。",
    発掘力: "身近な道具の意外な使い方を実演し、試してみたい人を募ってみましょう。",
    目利き力: "二つの工夫を見せ、どちらを試したいか一人に理由を聞いてみましょう。",
    配分力: "短い実演の時間を、見せる時間と相手に試してもらう時間に分けてみましょう。",
    タイミング力: "相手が次の作業を始める直前に、役立つコツを一つ実演してみましょう。",
    軌道修正力: "前回反応のあった部分から実演を始め、試したい人がいるか聞いてみましょう。",
    再投資力: "一度好評だった実演を短い見本にまとめ、次に興味を持った人に見せてみましょう。",
  },
  統率力: {
    single: "一つの作業を分け、誰がどこまで受け持つか仲間と決めてみましょう。",
    発掘力: "チームで使っていない道具を一つ選び、活用を試す担当を決めてみましょう。",
    目利き力: "二つの進め方を比べ、仲間の得意分野を生かせる方で役割を決めてみましょう。",
    配分力: "一つの仕事を工程ごとに分け、各自の時間に合わせて担当を割り振ってみましょう。",
    タイミング力: "全員の予定を確かめ、作業を引き継ぐ時刻と担当を決めてみましょう。",
    軌道修正力: "前回負担が集中した作業を一つ選び、分担を変えて試してみましょう。",
    再投資力: "前回のチームの工夫を残すため、次も使える手順書を作る担当を決めてみましょう。",
  },
};

// A circumstance may be absent. Never assume a gift, income, or a recommendation.
const opportunities = {
  家庭の基盤: ["家族と作業時間を相談して、", "集中できる時間を家族と相談しておくと安心です。"],
  援助: ["手を貸してくれる人と一緒に、", "難しい所だけ人の手を借りてみてください。"],
  引き立て: ["推薦を頼める人に成果を見せるつもりで、", "成果は推薦を頼めそうな人にも見せてみてください。"],
  財産の引き継ぎ: ["譲り受けた道具や資料があれば活用し、", "引き継いだ資料や道具があれば活用できます。"],
  棚ぼた運: ["思いがけず時間に余裕ができたら、", "ふと空いた時間が試す機会になります。"],
  良縁運: ["同じ分野に関心を持つ人と、", "一緒に試すなら、同じ関心を持つ人と。"],
};

// When the selected skill is about using resources, the work skill supplies the viewpoint.
const workCue = {
  発想力:"定番にとらわれず、", 実行力:"今日できる範囲で、",
  解決力:"困っている点に絞り、", 共感力:"使った人の声をもとに、",
  提案力:"相手の希望に合わせて、", 説明力:"初めての人にも伝わるように、",
  影響力:"人に試してもらうつもりで、", 統率力:"担当を分けて、",
};

const uses = {
  発掘力: "身近な道具を一つ選び、いつもとは別の用途で試してみましょう。",
  目利き力: "よく使う道具を二つ比べ、長く使いたい方に理由を一つ添えてみましょう。",
  配分力: "次の作業に使える時間を、準備と仕上げに分けてみましょう。",
  タイミング力: "準備が整う日と必要になる日を照らし合わせ、一度試す日を決めてみましょう。",
  軌道修正力: "前回時間のかかった手順を一つだけ変え、どれほど楽になるか試してみましょう。",
  再投資力: "前回の工夫を次も使えるひな型にまとめてみましょう。",
};

// A safeguard shapes one trial, not a second unrelated assignment.
const safeguards = {
  管理力: ["先に、かかりそうな時間と費用をメモに。", "時間と費用も一行で記録しておきましょう。"],
  節制力: ["買い足す前に、今ある道具でまかなえるか確認を。", "まずは買い足さずにできる範囲で。"],
  貯蓄力: ["目標のために残す分は先に取り分けて。", "目標に向けて残す分は別にしておきましょう。"],
  防衛力: ["費用がかかるなら、追加料金を先に確認。", "費用が生じるなら条件も確認しましょう。"],
  備蓄力: ["まず、急な出費に備える分は別枠に。", "急な出費に備える分は別に残しておきましょう。"],
  継続力: ["いつもの作業の終わりに時間を取って。", "日課と組み合わせると続けやすくなります。"],
};

const giftTasks = {
  家庭の基盤: "家で作業に集中できる時間を、身近な人と決めてみましょう。",
  援助: "今抱えている作業を一つ選び、手を借りたい部分を一人に伝えてみましょう。",
  引き立て: "仕事を紹介してくれそうな人に、最近仕上げたものを一つ見せてみましょう。",
  財産の引き継ぎ: "譲り受けた道具や資料があれば、今の仕事に使えるものを一つ選んでみましょう。",
  棚ぼた運: "思いがけず手に入ったものがあれば、今の作業で使えるか試してみましょう。",
  良縁運: "同じ分野に関心を持つ人に、一緒に試したい工夫を一つ話してみましょう。",
};

function action(items, choice) {
  const names = items.map(item => item.name);
  const work = names.find(name => tasks[name]);
  const gift = names.find(name => opportunities[name]);
  const use = names.find(name => uses[name]);
  const keep = names.filter(name => safeguards[name]);
  const task = work ? tasks[work][use ?? "single"] : uses[use];
  const step = task ? (opportunities[gift]?.[0] ?? "") + task : giftTasks[gift];
  if (choice) {
    // Lead with the selected action. The other two skills shape how to try it.
    if (keep.includes(choice)) {
      const other = keep.find(name => name !== choice);
      return safeguards[choice][0] + step + (other ? safeguards[other][1] : "");
    }
    const checks = keep.map(name => safeguards[name][1]).join("");
    if (choice === gift) return step + checks;
    const main = choice === use ? (workCue[work] ?? "") + uses[use] : task;
    return main + (opportunities[gift]?.[1] ?? "") + checks;
  }
  if (!keep.length) return step;
  // A reserve or other limit comes before a trial. Records and routines follow it.
  const last = keep.find(name => name === "管理力" || name === "継続力");
  const first = keep.find(name => name !== last);
  const after = keep.find(name => name !== first);
  return (first ? safeguards[first][0] : "") + step + (after ? safeguards[after][1] : "");
}

export function strategyFor(axes, choice = "") {
  const profile = profileFor(axes);
  if (!profile) return null;
  const { candidates } = profile;
  const focus = choice
    ? candidates.flatMap(group => group.items).find(item => item.name === choice)
    : profile.strengths[0];
  if (!focus) return null;
  // Give the type's axes priority even if the user chooses an item on another axis.
  const others = candidates.filter(group => group.axis !== focus.axis);
  const partner = choice ? others[0].items[0] : profile.strengths[1] ?? profile.support;
  let support = others[1].items[0];

  // Allow two distinct safeguards when both are prominent. Do not displace
  // a third axis of the type or use a selected low score as evidence of strength.
  const keep = candidates.find(group => group.name === "キープ力");
  const selectedKeep = [focus,partner].find(item => item.axis === keep.axis);
  if (selectedKeep && !profile.axes.includes(others[1].name)) {
    const extra = keep.items.find(item => item.index !== selectedKeep.index);
    if (extra && Math.min(selectedKeep.score,extra.score) > support.score) support = extra;
  }
  const items = [focus,partner,support];
  return {focus, partner, support, chosen:!!choice, action:action(items, choice)};
}
