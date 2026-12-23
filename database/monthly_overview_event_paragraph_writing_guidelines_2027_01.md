# 2027年1月 可変日付段落 執筆ガイド

対象は `M_Monthly_Overview_Event_Paragraphs_2027_01.csv`（540行）。月全体の基調は [1月の基本総評ガイド](monthly_overview_editorial_writing_guidelines_2027_01.md) を参照する。

## 星座移動の条件（432行）

`sign_ingress` は3件 × 144行（移動先Solar 12 × 移動時Natal 12）＝432行。

| 暦の日付（JST） | Planet | From → To | 段落の主題 |
| --- | --- | --- | --- |
| 1月7日 | `VENUS` | `SCORPIO → SAGITTARIUS` | 深く絞っていたこだわりや関係性から、軽やかに視野を広げ、新しい楽しみや交流へ開く |
| 1月13日 | `MERCURY` | `CAPRICORN → AQUARIUS` | 実務や前例に沿った整理から、枠を外したアイデア・別の伝え方・仲間との共有へ切り替える |
| 1月20日 | `SUN` | `CAPRICORN → AQUARIUS` | 自分で責任を背負う段階から、仕組みを共有し、少し距離を置いた視点で次を描く段階へ |

## ネイタルハウス移動の条件（108行）

- 順方向（7区間×12行＝84行）：太陽（山羊座・水瓶座）、水星（山羊座・水瓶座）、金星（蠍座・射手座）、火星（乙女座順行期）。
- 逆方向（2区間×12行＝24行）：火星（乙女座、1月11日逆行開始）、木星（獅子座、通月逆行）。
- 星座移動432行＋ネイタル移動108行＝**540行**。

## 執筆と検証

- 編集列は `Paragraph_Template`（90〜240文字、2〜3文）と `Active_Flag`。全行に `{event_date}` を入れ、固定日付や未知トークンは使わない。
- 検証コマンド：`python scripts/validate_monthly_overview_event_templates.py database/M_Monthly_Overview_Event_Paragraphs_2027_01.csv --database-dir database`
