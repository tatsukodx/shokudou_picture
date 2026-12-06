# 食堂きろく

学食の写真・値段・日付を記録して、カレンダーで見られる iPhone 用ウェブアプリ。

## ファイル
- `index.html` … アプリ本体（HTML/CSS/JS 全部入り）
- `manifest.json` … ホーム画面に追加したときの名前・アイコン設定
- `sw.js` … オフラインでも開けるようにするサービスワーカー
- `icon-*.png` … アイコン

## 公開のしかた（GitHub Pages の例）
iPhone のホーム画面アプリにするには HTTPS の URL が必要。
1. GitHub で新しいリポジトリ（例：`shokudou_picture`）を作り、このフォルダのファイルを全部アップロード
2. リポジトリの Settings → Pages → Branch を `main` / `(root)` にして Save
3. 数分後に `https://<ユーザー名>.github.io/shokudou_picture/` で開ける

## iPhone に入れる
1. Safari で上の URL を開く
2. 共有ボタン →「ホーム画面に追加」
3. 以後はホーム画面のアイコンから開く（Safari で開いたときとデータが別になるので注意）

## データについて
- 記録はすべて iPhone の中（IndexedDB）にだけ保存される。サーバーには送られない
- 写真は長辺 1600px の JPEG に縮小して保存
- ⚙️ →「書き出す」で JSON バックアップ（写真込み）を作れる。機種変更時は「読み込む」で復元
