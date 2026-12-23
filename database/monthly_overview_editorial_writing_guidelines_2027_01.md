# 2027年1月 月間基本総評・個人用長期背景 執筆ガイド

共通仕様は [月間総評CSV 執筆ガイド](monthly_overview_editorial_writing_guidelines.md)。可変日付と複合配置の条件は [イベント段落](monthly_overview_event_paragraph_writing_guidelines_2027_01.md) と [複合配置](monthly_overview_aspect_cluster_writing_guidelines_2027_01.md) を参照する。

## 1月の暦と基調

`M_Transit_Calendar_2027.csv` の1月1日〜31日を確認した。個人のネイタルハウス移動日は出生データから別途求める。

| 時期 | 配置 | 執筆で扱う変化 |
| --- | --- | --- |
| 月初から | 太陽・水星は山羊座で順行、金星は蠍座、火星は乙女座で順行。木星（獅子座）・天王星（双子座）は逆行、土星・海王星（牡羊座）と冥王星（水瓶座）は順行 | 12月下旬から続く山羊座期の「引き受ける範囲を絞る・手順を整える」流れが土台。1〜2日の太陽・水星合と火星120度で言葉と実行が噛み合いやすい |
| 上旬 | 7日に金星が蠍座から射手座へ移動 | 深く絞っていた関心や関係性から、軽やかに外へ開き、新しい選択肢や楽しみ方を試す方向へ |
| 中旬 | 11日に乙女座火星が逆行開始。13日に水星が山羊座から水瓶座へ移動 | 火星逆行で細部のやり直しや労力配分の見直しが起きる一方、水星水瓶座入りで前例にとらわれない発想や別の切り口が開く |
| 下旬 | 20日に太陽が山羊座から水瓶座へ移動（22日獅子座満月、25日太陽・冥王星合） | 責任を背負い込む段階から、仕組みを共有し仲間や新しい視点を取り入れる段階へ移る。改善版では20日の太陽移動を下旬の起点とする |
| 通月 | 木星は獅子座で逆行、土星・海王星は牡羊座で順行、天王星は双子座で逆行、冥王星は水瓶座で順行 | 長期天体の星座は通月変わらない。火星の逆行開始を含む変化はイベント段落・長期背景で補う |

## 基本総評の執筆仕様

- 対象は `M_Monthly_Overview_Editorial.csv` の `2027_CAPRICORN`（144行：Solar 12 × Natal 12）。月初日の太陽が山羊座のため、1月全体でこのEditionを使い、20日の水瓶座入りは月内の転換として扱う。
- 編集列は `Title`（14〜28文字）、`Summary`（90〜150文字）、`Interpretation`（500〜900文字、3〜4段落）、`Action`（120〜220文字、2〜3文）。
- 改善版の根拠欄（「星の配置と読み方」）には `Title` が引用されるため、各行が単独で意味の通る自然な見出しにする。

## 個人用長期背景の執筆仕様

対象は `M_Personal_Long_Term_Background_2027_01.csv`（240行：`background` 60行 ＋ `resonance` 180行）。

- 12月分の品質改善方針を踏襲し、**3文目と4文目の同義反復**や**12ハウス共通の機械的コピペ文**を入れず、簡潔で自然な日本語で書く。
- 木星（獅子座逆行）・土星（牡羊座順行）・天王星（双子座逆行）・海王星（牡羊座順行）・冥王星（水瓶座順行）の通月の意味を、各Natalハウスの生活実感として描く。
- `resonance` の太陽区間は1日〜19日（山羊座）と20日〜31日（水瓶座）で切り替える。

## 作成予定数と検証コマンド

| 系統 | 予定行数 |
| --- | ---: |
| 基本総評（`2027_CAPRICORN`） | 144 |
| イベント段落（`2027_01`） | 540 |
| 複合配置（`2027_01`） | 432 |
| 個人用長期背景（`2027_01`） | 240 |

```powershell
python scripts/validate_monthly_overview_editorial.py database/M_Monthly_Overview_Editorial.csv 2027_CAPRICORN
python scripts/validate_personal_long_term_background.py database/M_Personal_Long_Term_Background_2027_01.csv
python scripts/validate_monthly_overview_event_templates.py database/M_Monthly_Overview_Event_Paragraphs_2027_01.csv --database-dir database
python scripts/validate_monthly_overview_aspect_clusters.py database/M_Monthly_Overview_Aspect_Clusters_2027_01.csv
```
