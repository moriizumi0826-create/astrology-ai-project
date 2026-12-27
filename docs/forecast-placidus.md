# V3 年間・月間予報の出生ハウス

基点 `e1e8524`。対象は既存の予報と星図への受け渡し。既存の年間・月間の入口、画面数、操作数に変更なし。配点、マスター、天体暦、生成済みデータ、認証、別の鑑定、金運固有の仕様は変更していない。

## 判定と経路

- `backend/app/services/chart_calculator.py` で既存の出生時刻からUTCのユリウス日を共通化。Swiss Ephemeris の P で12本を取得。各室はカスプを含み次のカスプ直前まで。0度をまたぐ既存判定を使用。出生天体の室は元から丸め前の判定なので維持。鑑定用CSVの既定の小数2桁は保持した。
- `backend/app/services/yearly_forecast_service.py` は予報用に丸め前の12本を要求する。日ごとの運行天体、年内の移動、月間の主題・ピークはこの値を使う。出生太陽は丸め前に決めた星座を用い、星座起点のソーラーを別に計算。時刻不明では出生カスプは空、室は null。出生室を必須とする解釈は対象外にし、第1室を補わない。太陽星座が現地日の両端で一致する場合だけソーラーの室イベントを残す。両方の室を必要とする主題は欠測扱い。
- `backend/app/services/reading_service.py` は星図向けの出力に限り丸め前のカスプを渡す。時刻不明ではキャッシュの元データを書き換えず、室を空にしたコピーを出す。
- `frontend/v3/paid-forecast.jsx` から `frontend/v3/horoscope-map.jsx`、旧画面は `frontend/src/forecast-detail.jsx`。カスプ表と配置解説にも同じ欠測扱いを適用。旧画面のBOMは先頭1個、既存行の改行形式は保持。
- 天体とノードはサーバーで丸め前に決定した室を優先。カスプが12本そろわなければ出生室の数値、区切り線、仮のASC・MCを出さない。現行天体側の表示は従来通り。

## 検証記録

- `backend/tests/test_forecast_placidus.py`。架空例で12境界の直前と一致点、太陽の星座移動日、出生時刻不明、2026年365日と12月詳細を検査。月間先行経路でも12月31日分の仕事の値と出生点・カスプを年次と照合。別の境界例を追加し、2026年8月4日の天王星65.119302°が第5カスプ65.116006385°を越え、表示用65.12°を用いたときの第4室から第5室に変わること、ソーラーの室が変わらないことを確認。
- 関連一式は下記のコマンド。115件合格。その後、天王星の境界例を含めて上記専用試験6件を再実行し全件合格。
- frontend で `npm test` 258件中241件合格。17件の失敗は基点から対象6ファイルの試験を隔離実行し失敗名が全件一致（開発環境、マップ補助のプレビュー、Googleコールバック、法定表記、ログイン、初期登録）。 `npm run build` と `npm run build:v3` 成功。バンドル容量の警告あり。
- Chrome 1280、390、320px。Playwrightを解決できる環境で frontend から `node tests/forecast-placidus-browser.cjs` と `node tests/forecast-placidus-browser.cjs --legacy`。テスト用ページに実際の星図コンポーネントと実際の位置表示部品を並べ、架空の予報用出生点で時刻あり→不明→ありと各1クリックまたは1タップ。14行→12行→14行、室番号の一致と欠測、キャンバス生成、検査行の横幅、ページ例外なしを確認。画像はローカルの `.pytest_cache/placidus-[legacy-]{幅}-{0または1}.png`（0は既知、1は不明）。検査用ボタンと照合表は製品には追加していない。

```sh
python -B -m pytest -p no:cacheprovider -q backend/tests/test_forecast_placidus.py backend/tests/test_yearly_forecast.py backend/tests/test_monthly_overview.py backend/tests/test_monthly_overview_integration.py backend/tests/test_transit_ephemeris.py backend/tests/test_yearly_overview.py backend/tests/test_yearly_forecast_concurrency.py backend/tests/test_monthly_peak_actions.py backend/tests/test_forecast_pass.py
```

## 限界と切戻し

会員ログインからの通し操作、実端末、外部CDNのスタイル、公開環境は未確認。ブラウザ検査は外部要求を遮断。既存生成物やキャッシュの遡及更新は行わない。切戻しはこの版の基点から上記の変更対象サービス3本と星図2本の今回の差分だけを逆適用し、追加の専用試験2本と本メモを対象から外す。再ビルドと同一条件の回帰照合を行う。コミット・配信は未実施。
