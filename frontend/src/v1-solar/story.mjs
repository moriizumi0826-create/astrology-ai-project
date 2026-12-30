import {loveCandidates,withMovement} from "./love-story.mjs"
import {goals,signs} from "./model.mjs"

// Each pair describes the positive and negative sides of one contributing axis.
const scenes={
  恋愛:{
    0:["初めて顔を合わせる人とも、いつもの趣味をきっかけに話が弾みそうです","新しい縁には、初対面の緊張が解けるまで少し時間がかかりそうです"],
    1:["何げない言葉が後からよみがえり、恋心に気づきやすい時期です","恋の高揚感が控えめで、好意と親しさの区別がつきにくい頃です"],
    2:["また会いたいという気持ちが、次の約束へとつながりやすい頃です","恋を先へ進めたい気持ちと、ふたりの予定がかみ合いにくい頃です"],
    3:["飾らない会話の中で、ふたりの間に安心感が育ちやすい時期です","親しい間柄ほど、言葉にしなかった気持ちが小さなすれ違いにつながりやすい頃です"]
  },
  結婚:{
    2:["ふたりの将来の話が、いつから一緒に暮らすかという具体的な話に進みやすい頃です","将来を思い描く気持ちと、具体的な時期を決める歩調にずれが出やすい頃です"],
    3:["暮らしの小さな好みを分かち合う時間が、家族になる安心感につながりそうです","親しいふたりでも、家族との距離感や暮らし方の違いが気になりやすい時期です"]
  },
  独立:{
    4:["磨いてきた技術に、自分の看板で扱える仕事の種が見えそうです","独り立ちに必要な知識が広く感じられ、専門を絞りにくい頃です"],
    5:["自分の名前で仕事を受けたい気持ちが強まりそうです","裁量が増える楽しみより、ひとりで決める重みが気になりやすい頃です"],
    6:["これまで一緒に働いた人との縁が、独立後の仕事につながりやすい頃です","独立後も続く付き合いの中で、頼れる範囲が見えにくい時期です"],
    7:["自分のペースで回せる仕事の形が見えてきそうです","仕事の波が日々の暮らしに響き、一定のペースを保ちにくい頃です"]
  },
  学業に専念:{
    4:["別々に覚えた知識がつながり、難しかった内容にも理解が広がりそうです","知りたいことが次々に増え、ひとつの課題に集中しにくい頃です"],
    5:["難しそうに見えた分野にも、興味が湧きやすい時期です","新しい課題を前に、どこから手をつけるか迷いやすい頃です"],
    6:["仲間との議論から、ひとりでは気づかなかった見方が生まれそうです","周りの進み具合が気になり、自分の理解を急ぎやすい時期です"],
    7:["勉強に集中できる時間が、暮らしの中に根づきやすい頃です","日々の用事が重なると、まとまった学習時間が取りにくくなりそうです"]
  },
  共同事業:{
    4:["互いの専門を知るほど、事業の新しい切り口が見えてきそうです","同じ言葉でも、専門の違いから受け取り方が分かれやすい頃です"],
    5:["ふたり以上で取り組むからこそ試せる企画に、勢いが出そうです","新しい企画を始める時期をめぐって、足並みが乱れやすい頃です"],
    6:["それぞれの得意な仕事がかみ合い、自然な分担が生まれやすい頃です","役割が重なるところで、誰が決めるかが曖昧になりやすい時期です"],
    7:["共同の仕事を無理なく続けられる段取りが見えそうです","作業の引き継ぎに手間がかかり、予定にずれが出やすい時期です"]
  },
  仕事復帰:{
    5:["久しぶりの仕事にも、新しい役割を引き受けたい気持ちが湧きそうです","仕事に戻る場面を思うと、新しい役割への緊張が先に立ちやすい頃です"],
    7:["働く時間と自分の時間がなじみ、復帰後の一日を思い描きやすい時期です","復帰後の暮らしを考えるほど、仕事と日々の用事が重なる時間帯に負担を感じやすい頃です"]
  },
  転職:{
    4:["これまでの経験を違う職種で生かす道が見えてきそうです","求人の条件を比べるうちに、自分の強みをどこで生かせるか迷いやすい頃です"],
    5:["気になっていた分野へ、職場を移してみたい気持ちが強まりそうです","新しい環境への期待に、慣れた職場を離れるためらいが重なりやすい頃です"]
  },
  事業拡大:{
    5:["今の事業から、新しい客層に届けたい商品やサービスの構想が広がりそうです","事業を広げるほど選択肢が増え、次の展開を絞りにくい時期です"],
    6:["外部の人とのつながりが、今まで届かなかった場所への足がかりになりそうです","仕事の幅が広がるにつれ、担当の境目に負担が集まりやすい時期です"]
  },
  資格取得:{
    4:["試験範囲の知識が実例と結びつき、理解が深まりやすい時期です","似た用語や細かな条件の違いに戸惑いやすい頃です"],
    7:["短い復習の積み重ねが、覚えたことの定着につながりそうです","試験に向けた勉強の間隔が開きやすく、前に覚えたことが曖昧に感じられそうです"]
  },
  留学:{
    4:["現地でしか触れられない授業や研究に、関心が深まりそうです","学びたい内容と現地の授業の違いが気になりやすい時期です"],
    5:["知らない土地で学ぶことに、胸が弾みやすい頃です","海外生活の変化が大きく感じられ、出発に迷いが生じやすい頃です"]
  },
  引っ越し:{
    6:["身近な人との会話が、ひとりでは見落としていた住まいの魅力に光を当てそうです","住まいを選ぶ基準が周囲と食い違いやすい頃です"],
    7:["新居での一日の過ごし方が、間取りや街並みから自然に浮かんできそうです","引っ越しの前後に用事が重なり、生活のリズムが乱れやすい時期です"]
  },
  移住:{
    5:["暮らす場所を変えることで、今までできなかったことにも手が届きそうに感じる頃です","遠くで暮らす楽しみより、今の土地を離れる心細さを感じやすい時期です"],
    7:["旅先として好きだった街に、日々の暮らしの場としての魅力を感じやすい頃です","憧れの土地でも、買い物や移動にかかる時間が気になりやすい頃です"]
  }
}
// Shorter scenes for a quieter lead or a second wave within the period.
// A shorter reading of the same sign and axis, for a secondary influence
// or a particularly pronounced peak. Keys match the existing scoring axes.
const details={
  恋愛:{
    0:["知り合いの輪が広がり、意外な人と話す機会に恵まれそうです","新しい縁より、なじみの顔ぶれに心が向きそうです"],
    1:["ふとした仕草に胸が弾む瞬間がありそうです","恋心が芽生えるまでに少し時間がかかりそうです"],
    2:["ふたりで会う話が具体的になりそうです","次の約束がなかなか決まらず、もどかしさを感じそうです"],
    3:["弱いところも見せられるような親しさが育ちそうです","慣れた仲でも、何げないひと言が引っかかりそうです"]
  },
  結婚:{
    2:["結婚に向けた話が日取りにまで及びそうです","結婚の話が出ても、時期を決めるには間が空きそうです"],
    3:["一緒に暮らす相手としての信頼が深まりそうです","家族との付き合い方に温度差を感じるかもしれません"]
  },
  独立:{
    4:["学んできたことの中に仕事の強みを見いだせそうです","専門外の知識も必要に思え、迷いが広がりそうです"],
    5:["自分の裁量で働くことに心が傾きそうです","一人で仕事を引き受ける責任が重く感じられそうです"],
    6:["独立の話を通して協力者の顔が浮かびそうです","人に任せる仕事の範囲に迷いが出そうです"],
    7:["自分に合う仕事量の目安がつかめそうです","依頼の波に暮らしのペースを崩しやすい頃です"]
  },
  学業に専念:{
    4:["苦手だった単元にも理解の糸口が見つかりそうです","覚える量に気を取られ、考えがまとまりにくい頃です"],
    5:["一段難しい課題にも意欲が湧きそうです","初めての課題に取りかかるまでが長く感じられそうです"],
    6:["友人のひと言で疑問がほどけそうです","仲間と勉強のペースが合いにくい頃です"],
    7:["机に向かう時間が習慣になりそうです","勉強の合間に別の用事が入りやすい頃です"]
  },
  共同事業:{
    4:["異なる専門知識が企画に奥行きを与えそうです","仕事の前提を共有するのに時間がかかりそうです"],
    5:["新しい試みに仲間と踏み出す勢いが出そうです","事業の方向を変えることにためらいが生まれそうです"],
    6:["互いの得意分野を生かした分担が見えてきそうです","担当が曖昧な部分に仕事がたまりやすい頃です"],
    7:["共同作業の手順がなじんできそうです","進め方が一定せず、引き継ぎが滞りやすい頃です"]
  },
  仕事復帰:{
    5:["復帰を機に違う仕事にも関心が広がりそうです","仕事の変化を思うと、復帰を急ぐ気持ちが和らぎそうです"],
    7:["仕事のある一日に生活のリズムがなじみそうです","通勤や家の用事が重なる時間に余裕を欠きやすい頃です"]
  },
  転職:{
    4:["今の技能を別の職場で使う姿が浮かびそうです","募集要項を読み比べるうちに判断に迷いが出そうです"],
    5:["異業種への関心が具体的な転職の動機になりそうです","今の職場を離れることに迷いが出そうです"]
  },
  事業拡大:{
    5:["新しい市場に目が向き、次の構想が膨らみそうです","新しい分野に踏み込むことに慎重になりそうです"],
    6:["取引先との会話に新たな展開のヒントがありそうです","事業の広がりに役割分担が追いつきにくい頃です"]
  },
  資格取得:{
    4:["初めて見る問題にも、覚えた知識を応用できそうです","問題文の細かな言い回しで答えに迷う場面がありそうです"],
    7:["何度か解いた問題の手順が自然と身につきそうです","復習に時間を取りにくく、記憶があやふやになりそうです"]
  },
  留学:{
    4:["海外の授業に学びたいテーマが見つかりそうです","現地のカリキュラムと関心のずれが気になりそうです"],
    5:["異国での暮らしへの期待が膨らみそうです","知らない土地へ出発する不安が先に立ちそうです"]
  },
  引っ越し:{
    6:["人づてに好みに合う物件の話が舞い込みそうです","家賃や立地をめぐって意見が分かれやすい頃です"],
    7:["新しい街での日課が自然と頭に浮かびそうです","荷造りや手続きに追われ、普段の暮らしにしわ寄せが出そうです"]
  },
  移住:{
    5:["新天地で試したいことが次々に浮かびそうです","住み慣れた場所を離れる寂しさが強まりそうです"],
    7:["移住先で無理なく暮らせる一日の流れが見えてきそうです","通勤や買い物の不便さが気になりそうです"]
  }
}

// If both parts of a two-axis wish stand out in the same month,
// describe their interaction in one scene. Order is ++, +−, −+, −−.
const together={
  結婚:[
    "ふたりの暮らしに安心感が増し、結婚の時期を話題にしやすい頃です",
    "結婚の話が具体的になるほど、家族との距離感の違いが気になりそうです",
    "日取りの話はゆっくりでも、家族になる実感は育ちやすい頃です",
    "暮らし方の小さな違いが気になり、将来の話を切り出しにくくなりそうです"
  ],
  仕事復帰:[
    "仕事のある一日が思い描けるようになり、新しい役割にも意欲が湧きそうです",
    "仕事への意欲が先に立ち、復帰後の時間のやりくりに窮屈さを感じそうです",
    "新しい役割には緊張しても、働くリズムは取り戻しやすい頃です",
    "毎日の時間にゆとりがなく、職場に戻ることが大きな変化に感じられそうです"
  ],
  転職:[
    "これまでの経験が別の業界でも役立つと気づき、転職への関心が高まりそうです",
    "新しい職種に生かせる経験が見えても、今の職場には心が残りそうです",
    "環境を変えたい気持ちに比べ、自分に向く仕事の見極めには時間がかかりそうです",
    "自分の強みが見えにくく、職場を変えることにためらいが生まれそうです"
  ],
  事業拡大:[
    "取引先との会話から、新しい客層に向けた企画が広がりそうです",
    "新しい企画が膨らむ一方、誰が何を担うかで足並みが乱れやすい頃です",
    "事業を広げることに慎重な中でも、一緒に取り組める相手が見えてきそうです",
    "関係者の思惑が分かれ、新しい展開に踏み出す勢いが弱まりそうです"
  ],
  資格取得:[
    "繰り返し解いた問題が糸口になり、初めての設問にも知識を応用できそうです",
    "解説を読めばすぐに納得できても、時間がたつと手順がぼやけやすい頃です",
    "初見の設問には迷っても、何度か解いた問題は手順がすんなり浮かびそうです",
    "似た用語が記憶の中で混ざり、選択肢を絞るのに時間がかかりそうです"
  ],
  留学:[
    "学びたい授業が見えてくるにつれ、現地での挑戦に心が弾みそうです",
    "授業への興味が深まる一方、慣れない国での暮らしには緊張を覚えそうです",
    "海外で学ぶ意欲は高くても、現地での専攻を絞るには時間がかかりそうです",
    "授業についていけるかという不安から、渡航への気持ちが揺れやすい頃です"
  ],
  引っ越し:[
    "街に詳しい人との会話から、新居での買い物や通勤の様子が浮かんできそうです",
    "人づてに物件の話は集まっても、今の生活に合う間取りは絞りにくい頃です",
    "理想の一日がはっきりするほど、周囲が勧める物件との違いを感じそうです",
    "引っ越しの準備に日常の用事が重なり、手伝う人との日程も合いにくい頃です"
  ],
  移住:[
    "新しい土地での日課が具体的に浮かび、そこで挑戦したいことも増えそうです",
    "新天地への期待が膨らむ一方、日々の買い物や移動には不便を感じそうです",
    "住み慣れた場所を離れる寂しさの中にも、移住先で落ち着いて暮らす姿が見えてきそうです",
    "知らない土地での日常を想像しにくく、今の住まいを離れることに迷いが出そうです"
  ]
}

// Themes in axis order: encounters, attraction, progress, trust.
const lovePairs={
  "01":[
    "初対面の人の笑い方や声に、思いがけず心をひかれそうです",
    "知り合う人は増えても、恋と呼べる気持ちにはゆっくり近づきそうです",
    "新しい出会いより、いつも顔を合わせる人の意外な一面に胸が弾みそうです",
    "新しい恋の高揚感より、気心の知れた人と過ごす心地よさが勝りそうです"
  ],
  "02":[
    "初めて交わす会話から、もう一度ふたりで会う約束が生まれそうです",
    "初対面で話が弾んでも、次の予定が合うまでには少し間が空きそうです",
    "顔ぶれはいつも通りでも、気になる人とふたりで出かける話が出そうです",
    "新しい人と知り合っても、次に会うきっかけはつかみにくい頃です"
  ],
  "03":[
    "出会って間もない相手にも、普段は胸にしまっている話を打ち明けやすい頃です",
    "新しい人との会話は弾んでも、本音を見せるには時間がかかりそうです",
    "新しい縁が少し落ち着く分、身近な人との何げない会話に信頼が育ちそうです",
    "新しい輪に入りにくく、親しい人にこそ本音を伝えそびれやすい頃です"
  ],
  "12":[
    "ふと心を奪われたひと言が、次に会う約束のきっかけになりそうです",
    "会いたい気持ちが募るほど、予定の合わなさがもどかしく感じられそうです",
    "恋心の輪郭がはっきりする前に、ふたりで会う話がまとまりそうです",
    "親しさと恋心の間で揺れ、次の約束まで少し時間がかかりそうです"
  ],
  "13":[
    "素顔を見せられる安心感の中に、新鮮なときめきが生まれそうです",
    "心が弾むひと言の裏に、どんな気持ちがあるのか気になりやすい頃です",
    "胸の高鳴りより、黙っていてもくつろげる心地よさが深まりそうです",
    "ときめきが静かな分、ふたりの間の小さな温度差が気になりそうです"
  ],
  "23":[
    "本音を交わせた安心感が、ふたりの先の話を後押ししそうです",
    "次の約束は決まりやすくても、本音を伝えるには少し勇気が要りそうです",
    "会う予定がなかなか決まらなくても、言葉のやり取りに安心感が宿りそうです",
    "約束が先延ばしになると、言えずにいた気持ちが膨らみやすい頃です"
  ]
}

// A sustained tendency, a change of direction and a simultaneous second
// influence are different readings. No sign-specific overrides or random text.
const light=[
  "将来の予定は、普段の会話の中で少しずつ輪郭を帯びそうです。",
  "将来の予定を具体的にするには、少し間が空きやすい頃です。",
  "いつもの暮らしの中に、ふたりでいる心強さを感じやすい頃です。",
  "何げないやり取りに、小さな気持ちのずれが表れやすい頃です。"
]
function readings({effects,swings},topic,when){
  const axes=effects.map((_,a)=>a).sort((a,b)=>Math.abs(effects[b])-Math.abs(effects[a]))
  const main=axes[0],net=effects[main]
  const wave=swings.map(row=>row[main])
  const high=Math.max(...wave),low=Math.min(...wave)
  const peak=net<0?low:high
  const first=high-low>=1&&wave.indexOf(peak)===wave.lastIndexOf(peak)?wave.indexOf(peak):null
  const persistent=wave.every(v=>v*net>0&&Math.abs(v)>=1)
  const phrase=(dict,axis,value)=>dict[topic][axis][Number(value<0)]
  const lead=Math.abs(net)>=.5?phrase(Math.abs(net)>=5?details:scenes,main,net):null
  const building=wave.slice(1).every((v,i)=>(v-wave[i])*Math.sign(net)>=1)
  const shoulder=first===null?-1:wave.findIndex((v,i)=>Math.abs(i-first)===1&&Math.abs(peak-v)<1)
  const spanStart=persistent&&building?0:persistent&&shoulder>=0?Math.min(first,shoulder):first
  const spanEnd=persistent&&shoulder>=0?Math.max(first,shoulder):first
  function primary(){
    if(first===null)return lead
    const at=when(first)
    if(spanStart!==spanEnd)return when(spanStart)+"から"+when(spanEnd)+"にかけて、"+lead
    if(persistent){
      if(/(時期|頃)です$/.test(lead))return lead.replace(/(時期|頃)です$/,"のは"+at+"です")
      return "特に"+at+"は、"+lead
    }
    return at+"は、"+lead
  }
  const turns=swings.flatMap((row,index)=>axes.map(axis=>({index,axis,value:row[axis]})))
    .filter(x=>Math.abs(x.value)>=1)
    .sort((a,b)=>Math.abs(b.value)-Math.abs(a.value))
  // When the period is close to neutral, describe the strongest slice only.
  if(topic==="結婚"&&Math.abs(net)<.5){
    const quiet="結婚をめぐる気持ちは、いつものペースで落ち着きやすい時期です。"
    const slight=swings.flatMap((row,i)=>[2,3].map(a=>({i,a,v:row[a]})))
      .filter(x=>Math.abs(x.v)>.05).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v))
    const options=slight.map(({i,a,v})=>when(i)+"は、"+light[(a-2)*2+Number(v<0)])
    return [...new Set([...options,quiet])]
  }
  if(Math.abs(net)<.5){
    return turns.length?turns.map(x=>when(x.index)+"は、"+phrase(scenes,x.axis,x.value)+"。")
      :[topic+"をめぐる気持ちは、いつものペースで落ち着きやすい時期です。"]
  }
  const changes=turns.filter(x=>x.axis!==main||(first!==null&&x.value*peak<0))
  const lines=changes.map(({index,axis,value})=>{
    const other=phrase(Math.abs(value)>=5?scenes:details,axis,value)
    const contrast=net*value<0
    const follow=other.replace(/い(時期|頃)です$/,"いようです")
    if(index===first&&spanStart===spanEnd){
      if(topic==="恋愛"&&Math.min(Math.abs(peak),Math.abs(value))>=2){
        const i=Math.min(main,axis),j=Math.max(main,axis)
        const choice=(swings[index][i]<0?2:0)+(swings[index][j]<0?1:0)
        return when(index)+"は、"+lovePairs[""+i+j][choice]+"。"
      }
      return primary()+"。"+(contrast?"その一方で、":"")+other+"。"
    }
    if(spanStart!==null&&index<spanStart)return when(index)+"は、"+other+"。"+primary()+"。"
    if(spanEnd!==null&&index<=spanEnd)return primary()+"。"+when(index)+"には、"+follow+"。"
    return primary()+"。"+when(index)+(contrast?"になると、":"には、")+follow+"。"
  })
  // A secondary signal below two is only used to distinguish similar readings.
  const solo=primary()+"。"
  if(!changes.length||Math.abs(changes[0].value)<2)lines.unshift(solo)
  if(first!==null&&Math.abs(peak)>=5){
    // A clear local crest can stand alone when the secondary evidence is shared.
    lines.push(when(first)+"は、"+phrase(Math.abs(net)>=5?scenes:details,main,peak)+"。")
  }
  if(first!==null&&together[topic]){
    const pair=swings[first].filter(x=>Math.abs(x)>=2)
    if(pair.length===2){
      const choice=(pair[0]<0?2:0)+(pair[1]<0?1:0)
      lines.unshift(when(first)+"は、"+together[topic][choice]+"。")
    }
  }
  // Direct love scores often put both marriage themes above 50. Keep
  // alternatives tied to the actual two peaks, including their order.
  if(topic==="結婚"){
    const at=first??wave.indexOf(peak)
    const alt=light[(main-2)*2+Number(net<0)]
    lines.push(when(at)+"は、"+alt)
    const secondary=main===2?3:2
    const second=swings.map((row,i)=>({i,v:row[secondary]})).sort((a,b)=>Math.abs(b.v)-Math.abs(a.v))[0]
    if(Math.abs(second.v)>=.1){
      const other=second.i===at?"同じ月に":when(second.i)+"には"
      const right=other+"、"+light[(secondary-2)*2+Number(second.v<0)]
      for(const left of [when(at)+"は、"+lead+"。",when(at)+"は、"+alt])
        lines.push(second.i<at?right+left:left+right)
    }
  }
  return [...new Set(lines)]
}

export function posts(period,kind,goal){
  const love=kind==="love",topic=love?"恋愛":goals[goal]
  const when=i=>love?["上旬","中旬","下旬"][i]:period.month+i+1+"月"
  const movements=love?period.rows.map(()=>[]):null
  const candidates=period.rows.map((row,i)=>love?loveCandidates(row.direct,movements[i]):readings(row,topic,when))
  // Resolve ties in favour of the sign with fewer supported alternatives.
  const chosen=[],used=new Set(),openings=new Set(),themes=new Set()
  const theme=body=>body.replace(/\d+月|[上中下]旬/g,'')
  for(const i of candidates.map((_,i)=>i).sort((a,b)=>candidates[a].length-candidates[b].length)){
    const available=candidates[i].filter(body=>!used.has(body))
    const opening=body=>body.split("。")[0]
    const distinct=available.filter(body=>!themes.has(theme(body)))
    chosen[i]=distinct.slice(0,3).find(body=>!openings.has(opening(body)))??distinct[0]??available[0]??candidates[i][0]
    themes.add(theme(chosen[i]))
    openings.add(opening(chosen[i]))
    used.add(chosen[i])
  }
  if(love)chosen.forEach((body,i)=>{
    const extended=withMovement(body,movements[i],period.rows[i].direct.length)
    if(!themes.has(theme(extended))){
      chosen[i]=extended
      themes.add(theme(extended))
    }
  })
  return chosen.map((body,sign)=>({body,text:period.label+"｜"+topic+"｜"+signs[sign]+"\n"+body}))
}
