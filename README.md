# onsa-lang.github.io

Onsa Programming Language Documents — プログラミング言語 [Onsa](https://github.com/centrevillage/onsalang) の公式サイト（https://onsa-lang.github.io/）。

## 構成

| 場所 | 中身 |
|---|---|
| `index.html` | トップページ |
| `about.md`・`goals.md` | 概要と特徴、目標 |
| `tour/` | 言語ツアー。章の並びと「準備中」の印は `_data/tour.yml` |
| `_data/ui.yml` | 画面の固定の文言（言語ごと） |
| `_layouts/`・`_includes/` | ページの枠 |
| `assets/css/main.css` | スタイル |
| `assets/js/highlight.js` | コードのハイライト（ブラウザ側の Shiki） |
| `assets/shiki/onsa.tmLanguage.json` | Onsa の TextMate 文法 |
| `onsa_logo.svg` | ロゴの元データ（Inkscape）。ビルドからは除外 |
| `assets/onsa-logo.svg`・`assets/favicon.svg` | 元データの表示されるレイヤーだけを取り出したロゴと、正方形にしたファビコン |

GitHub Pages の標準のビルド（Actions を使わない形）でそのまま公開できる。

## コードのハイライト

- `_config.yml` で Rouge を止めているので、kramdown は ```` ```onsa ```` を `<pre><code class="language-onsa">` のまま出す。
- `assets/js/highlight.js` が、ページにある言語の文法だけを読み込んで Shiki で色付けする。Shiki の本体と他の言語の文法は jsDelivr から、版を固定して読み込む。
- Onsa の文法は TextMate の形式なので、エディタの拡張（VS Code など）でも使える。

## ローカルでのプレビュー

```sh
bundle config set --local path vendor/bundle
bundle install
bundle exec jekyll serve
```

http://localhost:4000/ で確かめる。

## 英語を足すとき

日本語を既定（`lang: ja`）にしている。英語のページは `/en/` の下に置いて `lang: en` を与え、`_data/ui.yml` と `_data/tour.yml` に `en:` を足す。
