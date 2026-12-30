# 星の見通し　恋愛・対人の4つの波

V3 基点 `3a8ae55`。採点元は V1 `e3642dc`。会員用の年間グラフと月間グラフから「恋愛・対人」を1回選ぶと、出会い、ときめき、関係の進展、絆の深まり、恋愛総合を表示する。線の表示は各チェックで1操作、根拠の切替は各点数で1操作。ピークの日・月を押すとその波と時期をまとめて選ぶ。同点は全件表示。匿名は既存の公開見本のまま。

## 対象とデータの流れ

- 稼働中の V3 保存プロフィール版（`V3_MONEY_OUTLOOK=money-outlook-2`）の会員向け年・月APIに `love_version=love-e3642dc-1` を指定。対象年は従来の1900〜2027。金運だけの提供年、独立した日別画面、旧クライアントの通信契約には拡張しない。
- `backend/v3/money_routes.py` は既存の資格・契約検査の後、保存情報を1回読み、改訂番号、出生地座標、日時、時差・地域を照合する。不一致は409。既存の会員別メモリキャッシュはリクエスト全体を鍵に含むので新旧を分離。プロフィールと権限はヒット前に再検査。ブラウザでは予報の版・改訂番号・通信の世代を確認し、履歴には日・月・表示選択だけを残す。会員予報の永続保存は追加しない。
- `backend/v3/love_outlook.py` は選択期間と前後2日の日本正午の天体位置を Swiss Ephemeris の MOSEPH で生成。運行の公開位置だけを日付単位で再利用する。出生時刻ありは登録した現地の確定時刻を用い、日本時間6時間刻みの4標本を返す。氏名・出生日時・座標を恋愛用応答に追加しない。座標は照合済みリクエスト側の値を使用。時刻不明・仮時刻・欠落は現地日の両端を含む6時間以内の区切りで範囲を囲む。夏時間による日長の差も対象。
- `frontend/v3/love-core/` は V1 の `v1-houses.mjs`、`v1-solar/{direct,love-rules}.mjs`、`v1-love/` の②③の純粋な計算モジュールを製品内に切り出したもの。天体データを会員応答から読む calendar、補間・最大誤差の model、名称だけの weights、marriage の寄与台帳に由来する entries、初期例の時刻幅を除いた timed を含む。V1画面、入力例、検算用個人データ、CSV、別アプリへの参照は含めない。V1側変更時には切り出し元と差分比較し、版を更新して再照合する。
- `frontend/v3/love-outlook.mjs` は確定時刻なら③のプラシーダス＋ソーラー、時刻不明なら②。②は出生月・ネイタル室・DSCを仮定しない。日内に太陽星座が変わり得る場合やカスプ不成立時は欠測。V1個人版の特定の例にだけある時刻幅を登録会員に適用しない。V1の暦表が始まる1952年以前は同じ天体計算の式を適用するが、当該年のV1画面との比較はできない。
- 日別は4波の最終点、月別は日を等重みで平均。恋愛総合は未丸めの4波の平均。比較用は総合を小数1桁に丸めて2倍し100を引く。全体総合は全般・仕事・比較用恋愛・比較用金運の平均を偶数丸めし、欠測があれば欠測。金運の時刻不足による欠測時も恋愛の4波は表示可能。旧恋愛点と旧総合を新契約の応答で無効化し、グラフ、範囲、表、ピーク、集計、年の傾向に共通の投影結果を使う。年の取得後に月や日の詳細が届いても採点を上書きしない。
- 運行同士、滞在、出生点への作用、注意を上限反映後の純寄与で合算。各日の50点を基準に、月は暦日数、総合は4で割る。実際に寄与した日だけをまとめ絶対値順。既存の分野別アスペクト一覧は読み物の選定基準を維持。寄与の解釈は年・月の対象配置に運行天体、出生天体、角度、出生室、実際の対象日が一致した場合のみ既存の Love_Text_Description を表示する。該当文なし、他室、運行同士、時刻不明などは配置の事実のみ。旧月間ピークの対人文は元の対象期間・根拠とともに「対人関係の読み物」に分離。旧点や活性度で新ピークを決めない。
- `frontend/v3/{paid-forecast.jsx,money-detail.jsx,love-detail.jsx,love-detail.css,money-navigation.mjs,forecast-position.mjs}` が画面と選択復帰を担当。月間は既存の共通グラフを再利用。年間・月間の往復では各期間の選択を保持。従来の上部の読み物の分野選択はグラフから独立。

## 隔離した再現手順

作業ツリー直下で実行。Pythonの既存依存とChrome、Nodeから解決可能なPlaywrightを使用。外部API・認証情報・実アカウント・DBは不要。公開用の環境変数は設定しない。

```powershell
Set-Location frontend
npm.cmd ci --offline --no-audit --no-fund
npm.cmd run build:v3
node --test tests/v3-love-outlook.test.mjs
node tests/v3-love-compare.mjs C:/dev/astrology_ai_project_worktrees/v1-love-plan-6dda52ab
npm.cmd test
Set-Location ..
python -m pytest -q backend/tests/test_v3_love_outlook.py backend/tests/test_money_outlook.py backend/tests/test_forecast_snapshots.py backend/tests/test_forecast_placidus.py backend/tests/test_yearly_forecast.py backend/tests/test_yearly_forecast_concurrency.py backend/tests/test_v3_integration.py backend/tests/test_v3_access.py backend/tests/test_v3_money.py --tb=short
python -m backend.tests.outlook_fixture --browser
```

別のPowerShellで同じツリーの frontend から実行。既定ポート15193を使う。別ポートの場合はローカルサーバーと OUTLOOK_FIXTURE_PORT を同じ値にする。

```powershell
$env:NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
node --test tests/v3-love-browser.cjs
node --test --test-name-pattern="(shared monthly graph|common monthly event rows|monthly C chart|month first and revisiting|annual first avoids|money aspects in annual|forecast recheck session switch)" tests/money-outlook-browser.cjs
```

手動確認は http://127.0.0.1:15193/demo/invite/noon または http://127.0.0.1:15193/demo/invite/unknown を開き、月間で「恋愛・対人」を選択。1月23日から翌日、前日、各波、ピーク、全分野、年間、月間を操作。匿名は /demo/anonymous/noon で確認。確認後はサーバーを終了する。

## 切り戻し

変更前の V3 フロントと API を対で戻す。段階切替では導入時 API → フロント、戻す時フロント → API の順。年度途中でもCSV・DB変換は不要。旧応答と新画面の組合せでは再読込案内で止める。V1・V2・金運計算・認証課金・他画面は切り戻し対象外。

## 実測・検証記録

- `frontend/tests/v3-love-compare.mjs` でV1原本の実ファイルと実暦を別に読み、架空プロフィールの2027年を比較。時刻ありと不明の2条件 ×（365日＋12か月）×5系列＝3,770点。最大絶対差0、50点と全寄与の合算による最大誤差5.69×10⁻¹⁴点未満。月内の5系列のピーク位置と同点を全月照合。1月の恋愛総合は固定時刻65.75915973895、不明60.28452655581。
- `backend/tests/test_v3_love_outlook.py` 5件合格。保存時刻あり・不明・未設定・仮、会員失効・匿名・別プロフィール・旧版拒否、独立した日別、旧契約とのキャッシュ分離、金運・仕事・全般の非変更を検査。関連pytest計161件中158件合格。基点の156件中153件合格と同じ失敗3件。test_v3_integration の既存出生図の精度比較1件と test_v3_access の環境設定による503応答2件。
- `frontend/tests/v3-love-outlook.test.mjs` 5件合格。0度跨ぎ、欠測、同点、丸め、改訂番号、他室や別角度・期間外への本文流用防止を検査。フロント全体は263件中246件合格。変更前258件中241件合格と同じ17件が失敗。V3開発用設定、公開マップ見本とログイン・登録・課金周辺で、失敗名を比較。V3ビルド合格。既存の大きなチャンクに対する警告あり。
- `frontend/tests/v3-love-browser.cjs` Chrome 1280/390/320px の3件合格。狭幅はタップ。会員正午の2027年1月23日は総合66.6、分野比較＋33.2。実際のアスペクト文の存在、前後・矢印、1月から2月の28日表と復帰、全消灯と再表示、ピーク選択、全分野・仕事からの復帰、年間2月から元の1月28日への復帰、時刻不明の室・DSC除外、匿名見本への切替、横幅を確認。表示数字の折り返しと年間から戻る月の取り違えを修正後に再試験した。
- `frontend/tests/money-outlook-browser.cjs` は恋愛の系列数・ピーク行・比較値の期待を更新。関連18件中9件合格。失敗した3種類×3幅は基点3a8ae55のフロントとAPIを専用ツリーの一時領域で別に起動し、旧試験で同じ9件を再現。1月23日の運用力64.1と期待62.2、金運の旧ピーク文、12月23日の金運5系列（実値50.2/51.3/51.1/53.6/51.6）の相違。これらで中断する後続の検査は合格数に含めない。金運に関するテスト期待・計算・原稿はそのまま。
- ローカル証跡は `frontend/dist/check/love/` の month・year・unknown 各3幅のPNG、同親フォルダの love-v1.txt、love-api-final.txt、love-base.txt、love-last.txt、love-final.txt、love-money.txt、love-money-base.txt。画像は固定ヘッダーが重ならないよう領域撮影したもの。配布物は dist/v3 のみで、検証資料はその外に置く。
- 実会員・本番通信・実機・全提供年全地域の実測はしていない。既存失敗は別件。Officeの進捗確認は担当・工程表・依頼IDの照合エラー。新規登録・再送なし。公開、コミットはしていない。
