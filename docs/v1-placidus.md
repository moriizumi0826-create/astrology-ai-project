# V1 ネイタル室の判定（c1c098a9 / 基点6305662）

## 設計

- 日本時間の既存の出生補間で得た地方恒星時・黄道傾斜・緯度から、仕事運で使用していたプラシーダスの反復法で12カスプを求める。カスプを含み次のカスプを含まない。室判定に表示用丸めを入れない。太陽星座を第1室とするソーラーは別に判定。時刻不明ならネイタル室・ASC・MC・室に依存する項目を使わず、太陽星座の変わる日はソーラーも除外。
- 生涯金運の基本・長周期は両方式それぞれの室の関連度を合計。同室滞在は方式別にグループを作り、同じ天体集合は一度だけ既存の予算で配分し、成立した各方式の関連度だけを加える。分母4や長周期の上限を変えない。
- 恋愛の月・四半期・人生プランの結婚4帯は同じ恋愛モデルを通る。人生プラン11種は基本点と滞在で同じ室判定を使用。主要因は選択期の非ゼロ寄与がある日の運行天体と出生天体のネイタル室を示す。滞在には対応する出生天体がない。順位と最大5件は維持する。
- 年間・月間は既存のSwiss Ephemeris Pとソーラーを使用。表示経度でアスペクトを計算する従来の精度は維持し、カスプ・太陽星座の境界は丸め前を使用。仕事運2年も同じ方針。時刻不明の仮の第1室と表示用の仮カスプは使わない。
- 各画面を開いて既存の内訳を1回展開する。目標・月・期間の操作、共通CSV、暦、係数と帯の閾値は変更しない。

## 対象と経路

この記録が 6305662 時点の v1-money / v1-love / v1-plan 各設計書のハウス方式・固定例に優先する。変更はローカルのみ。

- frontend/src/v1-houses.mjs がプラシーダスの12室とソーラーの共通処理。人生プランの半日刻みの恒星時と黄道傾斜は、隣接2点のうち恒星時の値が小さく Float32 の刻みが細かい側の時刻を基準に、同じ時刻の日次4点で補間する。1日1回転分を戻す。暦端で4点を確保できない場合は既存の半日線形補間。天体の補間・収録暦は維持。
- frontend/src/v1-money-birth.mjs → v1-money-score.mjs → v1-money.jsx。基本と長周期ペアに運行天体の各室を反映。滞在は片側成立ならその側の関連度だけ。同じ組の両側成立でも天体予算は1回。別の天体集合は別々に計算する。追加の追い風と逆風の合計上限はCSVの1日12点。
- frontend/src/v1-love/model.mjs → main.mjs と frontend/v1-love.html。運行天体の室はソーラー／ネイタルの順。v1-plan-marriage.mjs は同じ forecast を使い、2041年以後は従来の正午暦で連動。
- frontend/src/v1-plan-core.mjs → v1-plan-adjust.mjs → v1-plan-factors.mjs → v1-plan.jsx / v1-plan.css。基本、ペア、滞在を同一四半期で集計し、符号付き純寄与の絶対値順に最大5件。滞在は方式を明記し、出生天体を使う角度には出生室も表示。ペアは日±8、有効日平均。滞在は日±3、暦日平均の50%。最終0〜100。帯・仕事運の分岐条件は不変。
- backend/app/services/chart_calculator.py の Swiss P を継続。yearly_forecast_service.py の _build_natal_points からだけ精密カスプを要求し、出生室と太陽星座は表示丸め前の判定を引き継ぐ。通常の出生図出力と予報の角度判定用経度は従来の小数2桁。年テーマ、木星・土星の総評、入室、月テーマ、月間総評の基準日等は既存 get_house とソーラー。_build_day_forecast → monthly_peak_service の日別集計 → 月間ピーク。frontend/src/v1-plan-job.mjs の21時仕事運も同様に室を判定。
- 時刻不明の年間・月間と仕事運は N_House を要する出生天体別の判定とネイタル入室を除く。太陽星座確定時のソーラー、運行天体同士、逆行などは維持。両方式を必要とする既存総評は従来どおりカスプなしで生成しない。frontend/src/forecast-detail.jsx は natal_points の室を優先し、カスプ不足時や推定天体には室を表示しない。

## 照合・検証

| 対象 | 測定結果 |
| --- | --- |
| Swiss Ephemeris P | 初期条件＋5日付×8時刻×3地点の121条件、3試作各12本。最大角度差は人生プラン0.00001123°未満、金運0.000000041°未満、恋愛0.00001331°未満。カスプの±0.0003°、一致、0度、同星座別室・別星座同室、太陽星座の切替日を確認 |
| 初期木星 | 273.146°付近。第10カスプ269.6088°、第11カスプ292.2569°、第1カスプ359.32371°。出生第10室、ソーラー第5室。2030年8月3日正午の土星は第3カスプ直前の第2室。半日線形補間で生じたこの差を日次補間と回帰試験で解消 |
| 金運 | 36例×40期×4力。Swiss P の出生図を使った日別集計と5,760点の表示差0、補間の最大絶対差0.00002719点未満。旧CSVも比較用の旧ハウス条件で誤差0.00000005未満 |
| 人生プラン | 11種×360期。旧条件の外部試算と照合後、Swiss P カスプを別途渡した場合と基本・ペア・滞在・最終点の最大差0。全3,960点が旧点から変化、ペア単独補正は同一。逆風は旧79期から76期、5年枠は53/198。全寄与の総和誤差は最大1.64×10⁻¹³点未満 |
| 主要因 | 独立40歳以降、2026年7〜9月は48.2点。海王星（運行第1室）と木星（出生第10室）の90°が−5.56点。2024年7〜9月の海王星同士の90°は運行第1・12室／出生第9室。時刻不明は室番号の混入なし |
| 結婚 | 旧見本を旧条件で再現し、Pで月別236値・3か月平均228値と両目標各21期を照合。初期30歳までの恋愛4帯は計8本から9本（1・1・4・3）。期間指定5,220件確認 |
| 仕事運 | 2028・2029・2034・2036・2037・2121年と逆行境界。19,998天体位置と逆行、初期・うるう日・時刻不明の3条件×2,222日で年次エンジンと点数・活性度・注意度の差0。収録外の比較用暦は既存生成処理をメモリ内利用 |
| 回帰 | frontend npm test 134件、backend 関連pytest 88件合格。npm run build 成功。共通CSVは原表・public・dist・ブラウザ取得とも D94B6F40289B29936DAE4E3DD2E2EFD00D1AE385FA99978FC52DF93FF8BFD801。公開用データの変更なし |

### 再確認手順と証跡

- ツリー直下で python -B -m pytest -q -p no:cacheprovider に backend/tests の test_forecast_placidus.py、test_yearly_forecast.py、test_yearly_overview.py、test_monthly_overview.py、test_monthly_overview_integration.py、test_yearly_forecast_concurrency.py、test_transit_ephemeris.py を指定。別に python -B frontend/tests/v1-plan-job-check.py。
- frontend で npm test、npm run build。tests/v1-placidus-check.mjs は tests/v1-swiss.mjs とローカルの pyswisseph を使用。v1-money-compare.mjs は従来の36例フォルダと原表、v1-plan-adjust-check.mjs は旧試算 reference.json、v1-plan-marriage-check.mjs は旧見本の検算.json を参照。旧条件は試験内だけに置き、Pの比較は Swiss の12カスプと既存の配点処理を組み合わせたもの。配点式を別実装して全数比較したものではない。
- frontend/dist をループバックで配信し、V1_PORT を合わせて Chrome で tests/v1-{profile,love,plan,plan-job,plan-marriage}-browser.cjs、独自サーバーの v1-money-browser.cjs を実行。1280pxはマウス、390・320pxはタッチ。試作一覧から1操作、各内訳は1操作。再計算・再読込、時刻不明、金運のスワイプと全体復帰、恋愛の月と軸、11種・3行・重複タップ・空白・月送り・2年の遅延と失敗を検証。人生プラン初期表示は3幅で約1.7〜3.3秒、再計算約0.35〜0.50秒。最終補間変更後は人生プラン本体・仕事運の3幅を再実行。結婚の月別照合は変更後に数値で再確認。
- 画像は frontend/dist/ の headwind-{幅}.png、factors-{幅}.png、marriage-{幅}-four.png、job-{幅}-unknown.png、love-P-{幅}.png、v1-money-{幅}.png 等。ローカルのみ。再ビルドで消え得る。確認用のdistは画像や中間ビルドを含むため配信に使わない。
- 試験変更は上記の照合・ブラウザ試験と tests/v1-{houses,love,money,plan,plan-adjust,plan-job,plan-marriage,plan-range}.test.mjs。帯や主因が変わった固定例は境界・重複が成立する実例で検証し、50未満と65未満の丸め検査も維持。

### 限界・切戻し

- 当ツリーの forecast-detail.html は移転案内で予報画面の実行入口がない。年・月はサービス試験と既存 forecast-detail.jsx の経路、esbuild構文変換、表示関数6項目（不足・丸め境界・推定等）で確認。移転先、本番、実会員、実機、全出生分の一致は未確認。補間や収録経度の精度以内で境界差は残り得る。
- 反映前の未コミット差分。戻す場合は対象を上記変更ファイルに限定し、後続差分を分離のうえ基点6305662の対応ファイルに戻し、今回新設の共通モジュール・専用試験・設計書を対象から外す。再ビルド・同じ試験を行う。データ移行はない。

## 追加確認 1d14f571　無料星図の共通API（基点 917cb2e）

V2の参照先となるmainの `POST /api/readings?defer_widgets=true` をローカルで検証。V2 bc4b116 から星図向けの処理だけを移植した。対象は backend/app/services/ の chart_calculator.py と reading_service.py、backend/tests/test_forecast_placidus.py、本節の4ファイル。

- 出生時刻ありでは出生ユリウス日を共通化し、dashboard_data.natal_house_cusps に Swiss Ephemeris P の未丸め値を渡す。鑑定CSV用の丸めは維持。
- 時刻不明ではカスプを空配列にし、星図に渡す天体だけを複製して house を null にする。元の天体データとキャッシュは書き換えない。
- FastAPI TestClient で架空例（2000-02-29、北緯35.85694、東経139.64889、Asia/Tokyo、対象日2026-12-22）を変更前後に送信。双方ともHTTP 200、遅延読込フラグはtrue。12:30ではASCが97.77°から97.77459524725309°になり、12本ともUTC 03:30のSwiss P基準と絶対誤差1e-9°以内で一致。14点の室番号は不変。時刻不明ではカスプ0本のまま、ASC・MCなし、12点すべて第1室からnullに変わった。
- 2条件とも上記カスプと各点のhouseを除くJSON、およびchart_data全体のSHA-256が変更前後で一致。CSV、配点、ソーラー、キャッシュ処理、フロントは変更なし。
- 関連回帰は18件合格、対象外80件を除外（17.78秒）。再現コマンドは次のとおり。

```powershell
python -B -m pytest -p no:cacheprovider --tb=short -q backend/tests/test_forecast_placidus.py backend/tests/test_api.py -k "forecast_placidus or natal_data_request_cache or generate_readings_limits_transit_motion_cache or dashboard_core_mode or defer or unknown_birth_time or birth_time_if_not_unknown or house_level or basic_interpretation_loads_sun_sign_house"
```

今回の確認範囲はローカルAPI。公開環境・PCとスマホの実画面は再確認していない。切り戻す場合は上記4ファイルの今回の差分だけを917cb2eと照合して戻し、同じ2入力で再確認する。先行の予報修正は保持する。
