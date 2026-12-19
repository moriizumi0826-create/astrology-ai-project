# 星の見通し「お金」のローカル校閲手順

基準は `15fb822`、作業ブランチは `codex/money-integrated`。この資料とテスト用サーバーはローカル確認専用。実アカウント、メール送信、外部の認証や課金、DB、配信先は使用しない。

## 変更箇所

- 無料結果のスライダーは日本時間の選択日だけを `/index.html#money-forecast?date=YYYY-MM-DD` に渡す。日付なしの旧リンクも利用可能。共通ヘッダーと星空を持つ `PaidForecast` の `UnifiedForecastView` 内で日別、月間、年間を切り替える。
- 未ログインでは公開例Aのみを使う。ログインと新規登録の復帰先は同じタブに30分間だけ保存し、成功時に一度消費する。登録用の入力に無料診断の情報を使わない。
- `backend/v3/money_routes.py` で金運予報、通常年次、年次詳細に共通の本人照合を適用。認証、利用資格、`money-outlook-2`、`saved-v1`、登録版を検査する。年次系は出生条件も照合する。旧契約は409。確認フラグは送らない。第2版の計算、資格・課金条件、回数制限は維持。
- プロフィールの既存JSONに任意の `birth_time_source` を追加。実時刻は actual、不明は unknown、仮入力は temporary。不明と仮入力は旧画面でも使われないよう時刻を空にして不明フラグを維持する。区分のない有効な旧時刻を正午だけで除外しない。過去の申告されていない仮入力は判別できないため、本人がアカウント画面で修正できるよう案内する。

## 隔離したChromeでの確認

作業ツリー直下から実行。既存の依存と `frontend/dist/v3` のローカル確認用出力を使用できる。標準ビルドを再現する場合は、ローカル環境でAPIの外部URLを指定せず、先に frontend で `node node_modules/vite/bin/vite.js build --config vite.v3.config.mjs` を実行する。依存の追加、更新は不要。

```powershell
python -B -m backend.tests.outlook_fixture --browser
```

127.0.0.1 の15193番だけで待ち受ける。架空プロフィールと役割はテスト専用Cookieで切り替わる。外部通信を遮断した新規の一時ブラウザで次のURLを開く。幅1280、390、320pxで横はみ出し、共通ヘッダーとの重なり、日付・数値の欠け、グラフ、凡例、根拠、編集先を確認する。終了は Ctrl+C。

1. http://127.0.0.1:15193/demo/anonymous/example を開く。2027年1月23日の「プレビュー・架空例」は稼ぎ力57.7、総合金運53.9。会員向け予報やプロフィールを要求しない。別のピークを選んでからログインする。ID・パスワードには両方とも `demo` を使う。再びこのURLから新規登録ボタンでも試す。両ボタンともローカルのテストログインを経て、診断の希望日1月23日に戻る。メール、Google、初期登録自体はこの試験の対象外。
2. http://127.0.0.1:15193/demo/invite/example は架空会員B。時刻の再質問、回答変更、勧誘、見本を挟まず「あなたの予報」。同日の4軸は54.9、54.9、62.2、52.1、総合金運56.0。通常グラフのお金は+12.0。恵まれ度は1月6日が山。凡例、矢印キー、Home、End、数値表、日別4本、年間12点と代表日を確認する。
3. 同じブラウザで `/money.html` に架空の1990年6月15日12時を入力。スライダーを動かしてから遷移し、その日付以外をURLに載せない。戻ると無料結果が消える。 `/index.html#forecast` からも［お金］に移動し、［全分野に戻る］で元の期間に戻る。API要求に `time_confirmed` がないことを確認する。
4. 先頭のサーバーURLに下表のパスを続ける。別タブで役割・登録版を切り替えた後、元のタブに戻って再取得と前の数値の消去を確認する。手動操作で429が出たら1分以上待って再試行する。

| パス | 期待する結果 |
|---|---|
| /demo/owner/noon | 区分のない正午でも本人予報 |
| /demo/invite/unknown、/demo/invite/temporary | 不明と仮入力を区別。意味と編集先を表示 |
| /demo/invite/missing、/demo/invite/unset | 出生情報未登録と時刻未登録を区別 |
| /demo/invite/updated | 登録版2で再取得。変更前の選択日・軸を維持 |
| /demo/none/example、/demo/expired/example | 資格なしと失効を区別し利用状況へ案内 |
| /demo/unavailable/example | 判定不能、値を隠して再試行 |

既存のPlaywrightとChromeを利用できる場合は、サーバー起動中に別のPowerShellで次を実行する。Playwrightを外部の既存ランタイムから読む場合は、その node_modules を NODE_PATH に指定する。画像は `frontend/dist/check/screens` に出力される。テスト用アカウントはケースごとに独立している。

```powershell
Set-Location frontend
$env:OUTLOOK_SCREENS = "1"
node --test --test-isolation=none tests/money-outlook-browser.cjs
```

## 校閲修正1回目の回帰確認

前回提出 `8146f0a` との差分。会員APIと計算は変更していない。上記のサーバーと隔離したブラウザで、1280、390、320pxごとに次の2経路を確認する。

1. 架空会員で［お金］の［日別］を開き、端末の今日から7日以上離れた日を選ぶ。［仕事］を押しても選択日、4軸、履歴はそのままで、他分野の日別予報の対象期間が表示される。前後6日目を選び直すと案内が消え、同じ日付で移動できる。日付を保って月間に切り替えることもできる。日をまたいで対象外になった履歴では［今日の予報を見る］を選ぶまで今日に切り替えない。
2. 通常の［星の見通し］の［月間］で［仕事］を選択し、上部の［お金 · 4つの力を見る］から移動する。グラフで選択を変えて［全分野に戻る］を押すと元の年・月・［仕事］に戻る。［年間］でも同じ操作で元の年・［仕事］に戻る。

今回の2経路だけを自動確認する場合は、上記のブラウザ試験と同じ条件で frontend から実行する。

```powershell
node --test --test-isolation=none --test-name-pattern="daily money retains|via top money button" tests/money-outlook-browser.cjs
```

制作担当が今回確認した範囲は、フロント72件、会員API関連9件、React部品のクリック処理と模擬履歴、代替ビルド。前後6日・7日、年境界、閏日、仕事・恋愛・対人・全般の履歴を試験した。ブラウザ試験は構文確認まで。標準ビルドは今回も `spawn EPERM` で起動できず、Chromeでの実寸と実操作は未確認。

## 初回提出時の試験

ツリー直下から実行した対象を示す。

```powershell
python -B -m pytest -q -p no:cacheprovider backend/tests/test_money_outlook.py backend/tests/test_v3_money.py backend/tests/test_v3_supabase.py backend/tests/test_v3_access.py --tb=short
Set-Location frontend
node --check tests/money-outlook-browser.cjs
node --test --test-isolation=none tests/money*.test.mjs tests/birth*.test.mjs tests/v3-birth-separation.test.mjs tests/v3-forecast-preview.test.mjs tests/v3-session-refresh.test.mjs tests/reading-storage.test.mjs tests/v3-calendar-map-navigation.test.mjs
```

- フロント70件通過。公開例365日と12か月、平均、同率・欠測、復帰期限、時刻区分、保存時の版、古い要求と会員交代を含む。
- バックエンド88件通過、2件失敗。プレビュー・本番構成のヘルスチェックはローカルに所定のDBがなく503。DBを操作せず `backend.v3.app.database_ready` の戻り値だけを True にした分離試験ではアクセス関連10件が通過した。実環境の稼働確認は含まない。
- 通常のVite起動は子プロセスの通信制限で EPERM。既存のVite設定とesbuildの実行ファイルを使い、JSXをファイル経由で変換し、ローカル向けに圧縮を省いた代替ビルドが成功。TestClientで静的ファイル、模擬ログイン、権限、登録状態、日月年の応答を確認。Reactの静的描画で公開例と会員の計6画面、初期状態4種を確認した。
- 残確認は通常ビルド、Chromeでの実寸・操作。実認証、会員登録、実際の編集保存、DB接続は実施していない。ローカルの編集リンクでは遷移先まで確認できる。サーバーの保存競合と旧入力はモック試験で確認する。

## 切り戻し方法

ローカルの作業ツリーがクリーンであることと対象コミットを確認し、今回の往復修正のみを戻す場合は `git revert <修正コミットID>` を使う。統合全体を戻す場合は修正コミット、初回提出 `8146f0a` の順で取り消し、画面、API、テストを同じ版にそろえる。旧版と新版を混在させず、同じ組で再ビルドして年次概要・詳細と無料診断を再試験する。DB移行や既存プロフィールの書き換えは不要。旧版に戻すと以前の確認画面も復帰するため、切り戻しの判断と本番作業は別途行う。
