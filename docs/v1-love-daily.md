# V1 恋愛の4つの波｜年間・日別

基点 cae1ae3。対象は恋愛の①太陽星座、②出生時刻不明、③出生時刻あり。最初は年間。月を選んで「日別」を1回、戻る時は「年間」を1回。日付はグラフを直接選ぶか前日・翌日、方向キー、Home・Endで変更する。年月の選択は両方で共通。日付は初回1日。短い月は月末に収め、元の長さの月で希望日を復元する。別の日を選んだときに希望日を更新する。

①は選択星座の direct の scores、②③は各波の days の score を使う。③は注意配置を適用した後の値。総合は未丸め4波の平均。欠測時は線を切り、欠測を含む総合も空欄。年や出生条件の変更は既存経路を使い、日選択・表示切替では再採点しない。月の解説・内訳・投稿文とコピーは月単位を保つ。個人画面と太陽星座画面の選択状態は別々にメモリ内で保持する。

## 実装箇所

- `frontend/src/v1-love/daily.mjs` で選択月の日点と日付を取り出す。`daily.jsx` と `daily.css` は3条件共通の切替、日付、グラフ、前日・翌日。日付目盛は1日・5日刻み・月末だけとし、全日を描画。切替直後の選択ずれを防ぐため、初回描画の前に幅を測り、以後は幅の変化を監視。
- `frontend/v1-love.html` と `frontend/src/v1-love/main.mjs` が個人画面、`legend.jsx` が凡例。日別の点数は小数2桁、従来の年表示は従来の精度。個人画面では項目名で月間の解説を選ぶ。日を動かしても月の内訳は閉じない。
- `frontend/src/v1-solar/screen.jsx` は恋愛でのみ日別の表示と選択保持を有効にする。日別でも星の配置と1星座・12星座の投稿は月間。人生プランでは切替を出さない。
- `frontend/tests/v1-love-daily.test.mjs` は日数・欠測・未丸め平均と指定日、`v1-love-daily-check.mjs` は参照値と全期間の検算、`v1-love-daily-browser.cjs` は3条件の画面操作。

## 検算

`frontend` で `node tests/v1-love-daily-check.mjs "<照合用JSON>"` を実行。照合用データは引数で読み、アプリにもリポジトリにも含めない。

- 2027年の365日×3条件×5本の5,475点は参照値と一致、最大絶対差0。2026〜2040年は①の全12星座と②③の初期条件について180か月×14条件×5本の12,600点を比較。日点からの平均と既存月点の最大差は7.11×10⁻¹⁴点以内。
- 2027年4月28日の実画面は次のとおり。③の10月11日は総合71.38点。

| 条件 | 出会い | ときめき | 関係の進展 | 絆の深まり | 総合運 |
| --- | ---: | ---: | ---: | ---: | ---: |
| ①乙女座 | 69.21 | 63.85 | 50.00 | 68.15 | 62.80 |
| ②時刻不明 | 75.01 | 73.20 | 50.00 | 68.15 | 66.59 |
| ③時刻幅あり | 80.09 | 98.15 | 50.23 | 67.85 | 74.08 |

## 操作検証

ローカルビルドを `node node_modules/vite/bin/vite.js preview --host 127.0.0.1 --port 5213` 相当の Vite preview で開く。Chrome・Playwright を使い、別プロセスから `node tests/v1-love-daily-browser.cjs`。プレビューのポートを変更するときは V1_PORT を合わせる。外向きの通信を遮断し、コピーはモックで検証。

- Chrome 1280pxクリック、390・320pxタッチ模擬で全9組合格。年間と日別を各1操作で往復、グラフの指定日・初日・末日を各1操作で選択。前後ボタン、矢印、Home・End、2040年末、2026年2月28日、2028・2040年2月29日、3月31日への復帰を確認。幅の超過なし。
- 月と選択波、線の表示、全オフからの復帰、星座の変更、個人と太陽画面、時刻あり・なしの往復を確認。日選択による月の本文の変化なし。コピー両種の対象月と内容が一致。
- `npm.cmd test` 183件合格、`npm.cmd run build` 成功。既存の `v1-love-browser.cjs`、`v1-love-total-browser.cjs`、`v1-solar-browser.cjs` は同じ3幅で合格。年表示で5本の全32通り、出生変更、時刻不明、投稿と拒否時の復帰、人生プランの太陽モードを確認。CSVと暦のビルド前後のSHA-256が一致。

| 2027年4月 | PC | スマホ | 狭幅 |
| --- | --- | --- | --- |
| ①太陽星座・年間 | [1280px](v1-love-daily/daily-solar-annual-1280.png) | [390px](v1-love-daily/daily-solar-annual-390.png) | [320px](v1-love-daily/daily-solar-annual-320.png) |
| ①太陽星座・日別 | [1280px](v1-love-daily/daily-solar-april-1280.png) | [390px](v1-love-daily/daily-solar-april-390.png) | [320px](v1-love-daily/daily-solar-april-320.png) |
| ②時刻不明・年間 | [1280px](v1-love-daily/daily-date-annual-1280.png) | [390px](v1-love-daily/daily-date-annual-390.png) | [320px](v1-love-daily/daily-date-annual-320.png) |
| ②時刻不明・日別 | [1280px](v1-love-daily/daily-date-april-1280.png) | [390px](v1-love-daily/daily-date-april-390.png) | [320px](v1-love-daily/daily-date-april-320.png) |
| ③時刻あり・年間 | [1280px](v1-love-daily/daily-timed-annual-1280.png) | [390px](v1-love-daily/daily-timed-annual-390.png) | [320px](v1-love-daily/daily-timed-annual-320.png) |
| ③時刻あり・日別 | [1280px](v1-love-daily/daily-timed-april-1280.png) | [390px](v1-love-daily/daily-timed-april-390.png) | [320px](v1-love-daily/daily-timed-april-320.png) |

## 切戻しと未確認

基点 cae1ae3 との差分のうち本件の v1-love.html、main.mjs、legend.jsx、screen.jsx の変更だけを戻し、本件の新規 daily 3ファイルと専用試験3本を対象から外して再ビルド。移行データなし。スマホ実機、Chrome以外、公開環境は未確認。独立校閲と公開判断は統括に引き継ぐ。
