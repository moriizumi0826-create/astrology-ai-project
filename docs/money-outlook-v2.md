# 金運予報 第2版の実装と確認

対象は `codex/moneyv2-1219`。親は `53962091f8a01d09eaff097e1e99a4b2ab1dd625`。
設計書の SHA-256 は `4D850DAC343BEC58CE834448765BA2448D9762F3F807E8E436289A20E310F177`。
ローカル検証まで完了。本番反映・本人承認は未実施。

## レビューする場所

- 作業ツリーは `C:/Users/morii/.codex/worktrees/moneyv2-1219/astrology-v3`。以下はそこからの相対パス。対象コミットをチェックアウトした状態で `git diff --stat 5396209 HEAD` と `git diff 5396209 HEAD -- backend frontend` で確認できる。
- [無料診断](http://127.0.0.1:15193/money.html)に架空の日付 1990-06-15、12:00、東京都を入力。固定診断の下で日付を選び、[星の見通しのお金](http://127.0.0.1:15193/index.html#money-forecast)へ。匿名のままなら架空の見本。匿名入力の転記はない。
- 会員状態は下記のテスト専用サーバーに限り、ブラウザ試験が `X-Fixture: invite` を付けて再現する。通常のアプリにこの仕組みはない。実ログイン、課金、DB、外部APIは使わない。登録値は同じ架空例。［はい］で会員の当月、［不明・仮入力］で見本。通常の星の見通しに戻ると再確認する。
- 画面は [PC月間](money-outlook/month-1280.jpg)・[スマホ無料](money-outlook/free-390.jpg)・[スマホ年間](money-outlook/annual-320.jpg)・[スマホ日別](money-outlook/day-390.jpg) など、`docs/money-outlook/{free,month,annual,day}-{1280,390,320}.jpg` に計12枚。年間・日別は系列を2本に絞った操作後の例。外部フォントを遮断したChromeで撮影。

## 変更と境界

| 場所 | 内容 |
|---|---|
| `backend/v3/money_forecast.py` | 日本時間正午の運行6天体、出生10天体とホールサイン、主副・支配星・滞在を1回だけ集計。日・月・年とピーク、根拠、既存グラフ用の点を生成。 |
| `backend/app/services/{reading_service,monthly_peak_service,yearly_forecast_service}.py` | 代表行の選択を共用。旧金運を除いた3分野を別のキャッシュキーで生成し、旧期間ピークも除外。年度の固定表記を修正。 |
| `backend/v3/{money,money_routes,routes,access}.py` | 無料の既存POSTに日付と総合金運だけの3暦月分を追加。会員の金運詳細と年次2経路は毎回資格、版、保存情報を検査。既存認証の本人の保存値だけを使う。 |
| `frontend/v3/money.mjs`、`money.css`、`money-outlook.mjs`、`money-detail.jsx` と同名CSS | 無料末尾の折れ線、選択値、会員向けの4系列・日付・表・代表日・行動例。非表示の系列も平均に含む。 |
| `frontend/v3/{app,forecast-preview,paid-forecast,dashboard-shared}.jsx`、`profile.mjs`、`reading-storage.js` | 直リンクを先読み前に分岐。登録時刻は実際の正午も含め明示確認。通常の金運・総合運と表、統計、根拠を同時更新。カレンダーはイベント分類と明示。 |
| `backend/tests/{outlook_fixture,test_money_outlook}.py`、`frontend/tests/money-{browser.cjs,outlook-browser.cjs,outlook.test.mjs}` | 隔離した架空の資格・プロフィール、計算検算、版混在の防止、実画面の自動試験。 |

無料は `/api/v3/money/score`、専用詳細は `/api/v3/money/forecast`。年次は画面の `/api/yearly-forecast` とその `/detail` を `api.mjs` が `/api/v3/yearly-forecast` とその `/detail` に変換する。すべてPOST。専用詳細は日・月が month、年が year の制限。無料は single。匿名は固定診断だけでも成立し、時刻不明の解説は無送信。

会員は未認証401、無資格403、判定不能503を版照合より優先。切替後、旧画面の版欠落・相違は409で再読込案内のみ。版一致後は profile_missing → time_unknown → confirmation_required → profile_mismatch の順。該当時は個人別金運を返さず、年次は他3分野を残す。プロフィール更新、本人交代、失効、画面の再表示で確認を破棄。年次の新金運は共有計算結果に書き込まず、再訪用メモリにも保存しない。新しい年次概要・詳細は計算版、評価表の内容識別子、既存マスター版、年、資格確認後の状態を照合。異なる応答が来たら概要から読み直し、409は自動再試行しない。

## 統括用の計算例

リポジトリ直下からPythonで実行。日時・地点は架空。都道府県は `frontend/v3/alignment-prefectures.mjs` の代表値を使う。旧夏時間の重複は `birth_time_fold` を明示し、存在しない時刻は除外する。

```python
from datetime import date
from backend.app.main import _yearly_birth_input
from backend.app.schemas import ReadingRequest
from backend.v3 import money_forecast as m

form = ReadingRequest(full_name="テスト", birth_date="1990-06-15", birth_time="12:00",
                      birthplace="東京都", latitude=35.68944, longitude=139.69167,
                      timezone_name="Asia/Tokyo")
chart = m.birth_chart(_yearly_birth_input(form))
tag, table = m.master()  # 同じ評価表を一括検算中に使い回す
row = m.daily(chart, date(2027, 1, 1), table)
print(tag, row["axes"], row["overall"], row["money"], row["reasons"])
rows = m.days(chart, date(2027, 1, 1), 365, table, reasons=False)
months = m.monthly(rows)
def highest(i):
    valid = [r for r in months if r["axes"][i] is not None]
    top = max((r["axes"][i] for r in valid), default=None)
    return [r["date"][:7] for r in valid if r["axes"][i] == top]
print(highest(0), highest(2))
```

- 上記コードをこの作業ツリーで実行し、2027-01-01 は4軸 [50.7, 47.9, 49.5, 55.4]、G=50.9、M=1.8。365日中の欠測0、稼ぎ力の最高は9月、運用力の最高は12月だった。
- 度数を直接照合する場合は `m.prepare_chart(natal, asc)`。出生黄経は太陽、月、水星、金星、火星、木星、土星、天王星、海王星、冥王星の順。運行黄経を差し替える `positions=` は太陽、水星、金星、火星、木星、土星の順で、速度は使わない。通常は省略する。
- 軸は稼ぎ力、恵まれ度、運用力、キープ力の順。正負差に離角による減衰を掛け天体ごとに±100に制限。主副6対4の項目平均を60%、兼任をまとめた支配星平均を40%、滞在を加えた値を±100に制限。0〜100に変換して小数1桁に四捨五入する。設計書の手計算は [50.7, 46.4, 51.7, 46.8]、G=48.9、M=−2.2、他3分野が20、−10、6なら総合運3。
- `overall` は表示4軸の平均G、`money` は既存分野用M=2G−100。総合運は他3分野とMの平均を偶数丸め。月は有効日の各軸から再集計し、月別の他3分野は従来の丸めを使う。欠測は null。根拠の配列は4軸の後にG。年間は月内の系列別最高日の最初を採用する。
- 12例では上の最高月リストの先頭一致と集合の共通部分の有無を旧案・新版で別々に数える。表示ピークの条件は適用しない。470例の2027年は欠測率、軸ごとの50.0率と両端率、異なる軸の通年完全一致を確認する。想定外欠測、完全一致、0と100の合計が有効日の5%以上なら原因を点検。分布と旧案比較は統括の独立検証分で、本提出の合格数には含めない。

## 隔離起動と試験

PowerShellで各ターミナルを作業ツリー直下から開始。既存ローカル依存だけを使用。テスト用サーバーを外部向けに起動しない。

```powershell
# 1. テスト専用API。起動プロセス内だけで第2版が有効
py -3.13 -B -m backend.tests.outlook_fixture

# 2. フロント
$env:V3_LOCAL_API_PROXY_TARGET = "http://127.0.0.1:18193"
$env:VITE_V3_ENVIRONMENT = "local"
$env:VITE_V3_API_BASE_URL = ""
Set-Location frontend
npm.cmd run dev:v3 -- --host 127.0.0.1 --port 15193 --strictPort

# 3. Python、Node、実ブラウザ
py -3.13 -B -X utf8 -m pytest -q -p no:cacheprovider backend/tests/test_yearly_forecast.py backend/tests/test_yearly_overview.py backend/tests/test_yearly_forecast_concurrency.py backend/tests/test_v3_money.py backend/tests/test_v3_access.py backend/tests/test_v3_features.py backend/tests/test_money_outlook.py -k "not public_preview and not production_requires" --tb=short
$env:NODE_PATH = "C:/Users/morii/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules"
node --test --test-reporter=spec (Get-ChildItem frontend/tests/money-*.test.mjs).FullName frontend/tests/v3-forecast-preview.test.mjs frontend/tests/reading-storage.test.mjs frontend/tests/yearly-overview-entry.test.mjs frontend/tests/monthly-overview.test.mjs frontend/tests/v3-features.test.mjs frontend/tests/v3-session-refresh.test.mjs frontend/tests/v3-boundary.test.mjs frontend/tests/v3-birth-separation.test.mjs frontend/tests/v3-integration.test.mjs
$env:MONEY_TEST_PORT = "15193"
node --test frontend/tests/money-browser.cjs
node --test frontend/tests/money-outlook-browser.cjs
# 画面を更新するときのみ、最後のコマンドの前に $env:OUTLOOK_SCREENS = "1" を指定
# 連続実行でレート制限に達したときは、制限時間の経過後に再試験する

# 4. 配信用の構成でも架空のAPIホストでビルドだけを確認
Set-Location frontend
$env:VITE_V3_ENVIRONMENT = "production"
$env:VITE_V3_API_BASE_URL = "https://api.example.test"
npm.cmd run build:v3
$env:VITE_V3_ENVIRONMENT = "local"
$env:VITE_V3_API_BASE_URL = ""
npm.cmd run build:v3
```

手動の会員レビューは上記のサーバー2つと NODE_PATH を使い、次のコマンドで架空の招待会員として起動できる。ローカル以外の通信は遮断し、ブラウザを閉じて終了する。

```powershell
@'
const { chromium } = require("playwright");
(async () => {
  const browser = await chromium.launch({channel:"chrome", headless:false,
    args:["--disable-background-networking","--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"]});
  const page = await browser.newPage();
  const url = "http://127.0.0.1:15193/";
  await page.route("**/*", r => r.request().url().startsWith(url)
    ? r.continue({headers:{...r.request().headers(), "x-fixture":"invite"}}) : r.abort());
  await page.goto(url+"index.html#money-forecast");
})();
'@ | node -
```

### 校閲修正2　強制再読込でも選択月を維持

`b3f8aaa` では、端末の時計が12月のときに2027年6月を選んで［はい］を押すと、月別詳細の要求が `month=12` に戻った。`frontend/v3/paid-forecast.jsx` で強制再取得の完了時に当月を選び直していた2か所の代入を削除した。初期表示と明示的な年変更時の月設定は維持。APIと計算の変更はない。

上記の架空会員用ブラウザで遷移先を [強制再読込の星の見通し](http://127.0.0.1:15193/index.html?refresh=1#forecast) に変更し、［月間］→［2027年］→［6月］→［はい］→［不明・仮入力］と操作する。再選択せずに、回答ごとに次の点を確かめる。

- 月間の見出しは「月間運勢グラフ 2027年6月」。年次概要は2027年、月別詳細は `year=2027`、`scope=month`、`month=6`。
- ［はい］で「お金」「総合運」の各30日分が年次応答の6月と一致し、［不明・仮入力］でどちらも全日「—」に戻る。

回帰試験では端末の時計を2026年12月に固定し、6月に実行しても当月への初期化を検出する。Chromeの[1280px](money-outlook/refresh-june-1280.jpg)・[390px](money-outlook/refresh-june-390.jpg)・[320px](money-outlook/refresh-june-320.jpg)ですべて成功。各画像は［はい］の後の表示。320pxでは既存の「今月のテーマ」が3行に折り返す。月は選択でき、ページ全体の横はみ出しはなかった。

修正後はChrome 8件（強制再読込3件と下記の通常表示など5件）、Python 28件、Node 21件が成功。ローカル用と架空ホスト指定の配信用ビルドが成功し、配信用にはテストログイン画面が含まれなかった。Browserslistとチャンクサイズの警告は継続。今回の差分と `5396209` からの全差分に対して `git apply --reverse --check --cached` で切戻しの可否を検査した。実際の切替・切戻しは行っていない。

```powershell
$env:OUTLOOK_SCREENS = "1"
node --test --test-name-pattern="refresh=1" frontend/tests/money-outlook-browser.cjs
```

### 校閲修正1　出生時刻の回答後も表示年と日別・月間・年間を維持

`ddff8b5` の通常予報では、2027年の年間表示で［はい］を押すと次の年次要求が `year=2026` に戻った。回答を画面の再生成キーから外し、表示年を予報データと分けて保持した。確認の有無が変わったときは概要と詳細を無効にし、同じ年で再取得する。前の回答で開始した応答を混ぜない。計算・API・権限の変更はない。

上の隔離環境で、架空の招待会員として通常の「星の見通し」→［年間］→［2027年］→［はい］を操作する。［年間］を再度押さずに年・表示単位と金運／総合運の12値を確認する。続いて［月間］→［6月］→［不明・仮入力］で同じ年月のまま金運と総合運の30値が空欄になる。

| 幅 | 2027年・年間の確認前 | 確認後 |
|---|---|---|
| 1280px | [確認前](money-outlook/2027-before-1280.jpg) | [確認後](money-outlook/2027-after-1280.jpg) |
| 390px | [確認前](money-outlook/2027-before-390.jpg) | [確認後](money-outlook/2027-after-390.jpg) |
| 320px | [確認前](money-outlook/2027-before-320.jpg) | [確認後](money-outlook/2027-after-320.jpg) |

今回の関連試験はPython 28件、Node 21件、Chrome 5件が成功。3幅の上記操作、日別での確認取消し後に遅れて届く応答、409での停止を確認した。年次API単体でも2027年の未確認→確認済み→取消しで各365日・12か月を維持。ローカル用と架空ホスト指定の配信用ビルドは成功。既存のBrowserslistとチャンクサイズの警告は継続。

```powershell
py -3.13 -B -X utf8 -m pytest -q -p no:cacheprovider backend/tests/test_money_outlook.py --tb=short
node --test frontend/tests/money-outlook.test.mjs frontend/tests/v3-forecast-preview.test.mjs frontend/tests/v3-session-refresh.test.mjs frontend/tests/yearly-overview-entry.test.mjs frontend/tests/monthly-overview.test.mjs frontend/tests/reading-storage.test.mjs
$env:OUTLOOK_SCREENS = "1"
node --test --test-name-pattern="2027 annual|daily answer|yearly 409" frontend/tests/money-outlook-browser.cjs
```

### 初回提出時の検証記録（ddff8b5）

- Pythonは123件成功。公開環境のヘルスチェックでDB確認を伴う2件は対象外。代表行3,600組（数値2,400、適用外1,200）、12上昇星座、離角境界、相殺・上限、欠測、旧夏時間、同率、年越し、無料と会員の同値、会員3経路の資格と版の順、2026年365日の既存3分野・金運換算、12月の他分野の期間ピーク・文章と年の概況、切戻しを確認した。別途、同じ架空図の全月の他3分野のピークを旧計算と照合した。
- Nodeの対象74件中71件成功。追加5件はすべて成功。3件は変更前の5396209でも同じ正規表現で失敗。対象は `v3-boundary.test.mjs` のプロキシ指定、`v3-features.test.mjs` の地図プレビュー、`v3-integration.test.mjs` の非表示divの属性。既存テストを緩めていない。
- Chromeは既存4件、新規7件成功。1280、390、320px、47都道府県、米国西海岸の端末時差、無送信、非保存、日付・軸・キーボード、再表示、仮正午・実正午、プロフィール更新・資格失効、通常の年間表の空欄と確認後12値、409時の停止を検証。登録・メール認証と権限は架空の状態で再現。実サービスには接続していない。
- 両ビルド成功。配信用にテストログイン画面が入らないことも確認。Browserslistデータの古さと500 kB超チャンクの警告あり。依存更新は対象外。

## 本番切替・切戻し手順（未実施）

1. 統括の独立検算、校閲、本人承認後に、本番最新と対象差分を照合。ほかの変更を維持し、実際の配信先設定で画面とAPIを一組で準備する。テスト用APIや架空ホストのビルドを配信しない。
2. `V3_MONEY_OUTLOOK` 未設定で旧表示のままAPIと画面を配置。会員セッションと匿名応答を確認後、API全インスタンスを `V3_MONEY_OUTLOOK=money-outlook-2` に揃えて再起動し一括切替。古いHTMLとJSのキャッシュを失効させ、画面は再読込。APIは no-store。旧画面の409、匿名と会員の同日G、通常グラフM、他3分野、資格・仮入力を照合。
3. 漏えい、値の相違、旧版混入があれば新機能を一括停止。変数を外して全APIを再起動し、画面キャッシュを失効。無料追加欄なし、旧金運と総合運、旧ピークと文章が一組で戻ることを確認。DB移行なし。コードの復元が必要な場合は対象コミットだけの逆差分を最新上で確認し、後続の変更を維持する。
4. 復元基準は `C:/dev/Atelier-backups/20261219-1958-before-money-forecast-5396209`。今回も `SHA256SUMS.txt` の5件一致、`git bundle verify` 成功、`git bundle list-heads` の `refs/remotes/origin/codex/v3-integration` が上記親コミットに一致することを確認した。復元時は同フォルダーの `復元手順.md` に沿い、空の別フォルダーで本番参照を展開して比較する。ローカルの同名ブランチは別の版。開発用差分は適用しない。
