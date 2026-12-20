# 星の見通し ｜ 月間グラフ5タブの校閲と切戻し

基準は `8a91765d4d4b15dba9dd3c034e3ee3aa282761bb`。ブランチは `codex/monthly-five-tabs`。実装前に承認した画面見本の SHA-256 先頭は `824c6b8a`、実装仕様は `6dbd4678`。ローカル確認専用。配信・本番承認は別途。

## 確認する差分

- `frontend/v3/paid-forecast.jsx` が通常月間と直行の共通コンテナ。旧版 `5396209` の順に上部解説、開閉式の星の配置、グラフ、日別表、月間ピーク詳細を置く。上部7項目は月全体の解説。未提供の総評は選択不可とし、テーマを初期表示する。上部の「お金」は月の総合金運、グラフの「金運」は4軸、凡例の「お金」は比較線の強調。
- 日別表は現行の総合運を含む5行。金運の旧式メーターと主要期間は非対応。現行の総合金運の山と理由を4行目に置き、代表日で同じ枠を選ぶ。個別3タブの点数は比較グラフと同じ配信値。解説は現行の分野別配置と期間を使う。天体イベントの分類は変更しない。
- `money-detail.jsx` と `monthly-model.mjs` は同じ月の表示状態を共有する。日付は前後ボタン、線、表、配置図、矢印キー、Home／End で選ぶ。端数月は希望日を保持する。金運の自動選択は有効な最大値、同率は凡例順。凡例、線、ピークの明示選択だけを金運内の月替わりで保持。欠測は線と塗りを途切れさせる。本人のAPI、資格、登録情報の判定、課金、計算式に変更なし。
- 未ログイン時の公開例は既存 `money-preview.json` と全365日の4軸・総合が一致する架空例Aだけ。追加の `monthly-public.json` は同じ公開例の理由、比較用の架空点と索引。2027年の同じ月日であることを明記し、異なる年からの希望日も維持する。例にない2/29は欠測。会員固有の配置図、月の本文、認証が必要なAPIを公開例に使用しない。
- `money-navigation.mjs` は無料診断から日付だけを受け取る。認証の復帰先は検証した日付とタブ、全分野なら強調線を同じタブの sessionStorage に最長30分、1回だけ保存。旧日付形式も金運へ。表示用履歴に個人値は入れない。タブ・日付は履歴を増やさず更新。戻る・進むでは popstate と hashchange の重複を除く。日別対象期間は端末の当日±6日。対象外なら通知し、日付を勝手に変えない。

## オフライン試験

リポジトリ直下で既存依存を使う。標準のV3設定を読み、既存ビルド出力を消さずにローカル用の配信物を生成する。APIの外部URL、認証情報、本番データは使わない。

```powershell
python -B -m pytest -q -p no:cacheprovider backend/tests/test_money_outlook.py backend/tests/test_v3_money.py --tb=short
Push-Location frontend
node --test --test-isolation=none tests/monthly-tabs.test.mjs tests/money*.test.mjs tests/birth*.test.mjs tests/v3-birth-separation.test.mjs tests/v3-forecast-preview.test.mjs tests/v3-session-refresh.test.mjs tests/reading-storage.test.mjs tests/v3-calendar-map-navigation.test.mjs
node --input-type=module -e "import {build} from 'vite'; await build({configFile:'vite.v3.config.mjs',build:{emptyOutDir:false}})"
Pop-Location
python -B -m backend.tests.outlook_fixture --browser
```

サーバーは 127.0.0.1 の15193番だけを使う。別のPowerShellでプロジェクト直下から実行。Chromeはテストごとに隔離し、同一ローカル配信元以外の通信は遮断する。依存の追加は不要。

```powershell
$env:NODE_PATH="$HOME/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
node --test frontend/tests/money-outlook-browser.cjs
```

試験後は起動したサーバーを Ctrl+C で終了。任意で `OUTLOOK_SCREENS=1` を指定するとローカルの `frontend/dist/check/screens` に確認画像が出る。計算待ちと送信回数制限があるため、大量の再実行は避ける。

## ユイの独立確認用の手順

隔離Chromeで上記のサーバーを使う。1280・390・320pxで横はみ出し、タブ、日付、凡例、根拠、表とヘッダーの重なりを確認する。

1. `http://127.0.0.1:15193/demo/invite/example` は架空会員。1/23の運用力62.2と総合金運56.0に直行。時刻の再質問、見本、登録勧誘、追加の戻る操作がない。2月を選ぶと2/23のキープ力52.4。1/23に運用力を明示選択してからなら2/23も運用力50.8。1/31→2/28→3/31も試す。
2. 同じブラウザで `/index.html#forecast` と `/index.html?refresh=1#forecast` から月間へ。全分野の凡例を押しても4線を維持。上部「仕事」の解説を展開し配置図も開く。グラフの5タブを直接往復して、日・開閉・スクロール・グラフ位置を比較。ピーク詳細で代表日を選び、月間グラフ内で読めることを確認する。年・日別のお金からの着地、ブラウザの戻る・進む、再読込も確認。
3. `/demo/anonymous/example` では1/23の総合金運53.9。別のピークやタブを選び、ログインまたは新規登録。テスト専用ログインでID・パスワードはいずれも `demo`。最終閲覧日とタブは同じで本人の値に更新される。メール、Google認証、実際の登録初期設定や決済は対象外。
4. `/demo/owner/noon` は正午でも本人予報。`/demo/invite/unknown`、`temporary`、`unset`、`missing` は各設定先を確認。権限・失効は `/demo/none/example` と `/demo/expired/example`。別タブで `/demo/invite/updated` に切替後、元のタブを再表示して登録版2の再取得と旧値の消去を確認する。実アカウントは使用しない。
5. 未ログインの新しいウィンドウで `/index.html#money-forecast?date=2099-08-31` と `?date=1899-12-31` を試す。日本時間の今月に補正した案内が出ること。対象期間は会員APIに合わせて1900年から、2027年と「日本の今日から3か月後の前日」が属する年のうち遅い方まで。金運の選択日は当月最初の稼ぎ力ピークを優先する。認証後は表示中の最終選択日で本人予報を取得する。自動試験は `node --test --test-name-pattern="guest range" frontend/tests/money-outlook-browser.cjs` で再現できる。

## ローカル検証記録

### 初回提出 add1d12

- フロント80件、バックエンド69件が合格。V3設定のローカルビルド成功。既存出力の消去を無効にした。Browserslist とチャンクサイズの警告あり。
- Chromeは隔離環境で幅1280・390・320pxを検証。無料診断、5タブ、上部解説・配置図の保持、月末と年変更、認証復帰、権限、欠測、登録変更、履歴など、分割実行・修正後の対象再試験を含む27ケースで合格を確認。実装と試験を調整しながら実行しており、最終版で全件を一括再実行した結果ではない。
- 位置確認はスクロール中を避けて測定。履歴確認は定期照会と区別し、直後のセッション確認と本人データ・年次予報の取得回数を検査。320pxで通常・強制再読込とも再試験合格。
- 隔離サーバーのログに Content-Length 不足の例外が残った。原因は未特定。ビルド完了後に同じ隔離サーバーの TestClient で主要HTML5点と出力ディレクトリのJS・CSS、計145点を再取得し、全件で応答サイズとファイル本体の一致を確認した。
- 画面幅の検査はデスクトップ版Chromeのエミュレーション。実端末、外部の認証やメール、実決済、実際のプロフィール更新・DB、本番配信は対象外。独立校閲はユイが別途実施。

### 校閲修正1回目　未ログインの対象年補正

- フロント82件合格。年の下限・上限、10月1日と2日で変わる翌年の扱い、旧履歴からの復帰を含む。V3ビルド成功。初回と同じBrowserslistとチャンクサイズの警告あり。
- 隔離Chromeで追加3件と既存のログイン復帰1件（390px）が合格。端末をロサンゼルス時間、日本時間を2027年1月1日0時10分に固定。1280・390pxの2099年、320pxの1899年とも、監視したグラフ見出しは2027年1月のみ。対象外の案内、URLと履歴の1月23日、認証前の本人予報取得なし、横はみ出しなしを確認。
- 模擬ログイン後は1月23日、390pxで月と日を変えて模擬登録した後は2月24日。復帰用保存値、本人予報の要求日、表示日が一致。変更のないバックエンドの全試験とChromeの残りのケースは今回再実行していない。

## 切戻し

5タブ実装（`add1d12`）と対象年補正の2件を確認し、新しい順に一組で取り消す。旧統合の3件は基準版に含まれ、取り消し対象外。DB移行やプロフィール編集は不要。以下は切戻しを別途承認した場合の手順であり、校閲では実行しない。

```powershell
git status --short
git log --first-parent --oneline 8a91765..HEAD
git show --stat <対象年補正のコミットID> add1d12
git revert --no-commit <対象年補正のコミットID> add1d12
git diff --cached --check
git diff --cached --stat 8a91765
```

開始前に未コミットの変更がないことを確認する。競合時は止めて確認。無関係な後続変更を維持し、対象ファイルが基準版に戻ったことを確かめ、基準版の手順で再ビルド・再検証してから取り消しを1件のローカルコミットにまとめる。
