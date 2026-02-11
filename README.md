
# web-Go
Webブラウザで遊べる囲碁ゲーム。

こちらからプレイできます。
https://ryu-shi.github.io/web-Go/


![Game Screen](Image/Screenshot_menu.png)
![Game Screen](Image/Screenshot_match.png)


## 特徴
- CPU対戦がきる。(とても弱い)
- 棋譜の読み込み、保存、再生が可能


## ローカル環境で遊ぶ
1. リポジトリをクローンする。
```bash
git clone https://github.com/ryu-shi/web-Go.git
cd web-Go
```
2. httpサーバーを起動する。
```bash
python -m http.server 8000
```
3. Webブラウザで http://localhost:8000 にアクセスするとゲームが起動します。

python がインストールされている必要があります。




## 今後の予定
- [ ] CPUの思考エンジンの強化
- [ ] UIのレスポンシブ対応（スマホ対応）
- [ ] 終局時の地計算機能の自動化
- [ ] 手筋、格言集の追加
- [ ] 定跡集の追加

## ライセンス
[MIT](LICENSE)

