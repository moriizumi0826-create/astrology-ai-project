# 2027年1月 複合配置 執筆ガイド

対象は `M_Monthly_Overview_Aspect_Clusters_2027_01.csv`（3配置 × 144行＝432行）。

## 計算根拠と採用配置（Swiss Ephemeris / JST）

| Cluster_ID | 有効期間と主ピーク（JST） | アンカーと構成 |
| --- | --- | --- |
| `2027_01_SUN_MERCURY_MARS_TRINE` | 1月1日〜3日。主ピークは2日02:07:30の太陽・水星合。補助ピークは1日08:30:01の水星・火星120度 | 水星（山羊座）がアンカー。太陽（山羊座）・火星（乙女座）と連動し、考えたことを現実の手順へ落としやすい年明けの節目 |
| `2027_01_FULL_MOON_URANUS_NEPTUNE_NETWORK` | 1月21日〜24日。主ピークは22日21:17:21の獅子座満月 | 太陽（水瓶座）がアンカー。月（獅子座）と180度、天王星（双子座）120度・海王星（牡羊座）60度が連動。個人の表現と周囲との調和を新しい視点で見直す満月（`Moon_Eligibility=lunation_plus_planet`） |
| `2027_01_MERCURY_VENUS_JUPITER_AXIS` | 1月27日〜30日。主ピークは28日01:37:14の水星・木星180度。補助ピークは29日11:13:14の金星・木星120度 | 水星（水瓶座）がアンカー。木星（獅子座逆行）・金星（射手座）と連動し、広げた発想や約束を現実的なサイズへ調整する月末の節目 |

## 執筆と検証

- 編集列は `Title`（14〜30文字）、`Paragraph_Template`（120〜260文字、2〜4文）、`Active_Flag`。全行に `{event_date}` を入れる。
- 3配置は有効期間が重ならないため独立した `Selection_Group` とする。
- 検証コマンド：`python scripts/validate_monthly_overview_aspect_clusters.py database/M_Monthly_Overview_Aspect_Clusters_2027_01.csv`
