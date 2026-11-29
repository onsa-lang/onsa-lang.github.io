---
title: 言語ツアー
permalink: /tour/
chapter: index
lead: C++ か Rust を書いたことがある人に向けて、Onsa の仕様をひと通り紹介します。
---

## このツアーについて

各章では、仕様の細部には踏み込まず、言語の形と考え方を順に紹介します。正確な規則は[仕様の原文]({{ site.onsa.spec }})を参照してください。

> Rust/C++ との比較
>
> この色の囲みでは、Rust や C++ と比べたときの違いを示します。特に、見た目は似ているのに意味が違うところに注意してください。
{: .compare}

> 仕様は策定中です
>
> このツアーは {{ site.onsa.draft }} に基づいています。仕様はまだ変わります。例は、開発中のコンパイラ（2026 年 11 月の dev ブランチ）で `onsa check` と `onsa test` を通したものです。
>
> ただし、この版のコンパイラがまだ扱えない機能（エフェクトの宣言と handler、`Str` などの Shared の型、`extern` など）を使う例は、検査できていません。そうした例は仕様の例をもとにし、点線の枠と「未検査」の印で区別しています。
{: .note}

## 章

<ol class="chapter-list">
{% for ch in site.data.tour[page.lang] %}<li>{% if ch.ready %}<a class="chapter-title" href="{{ '/tour/' | append: ch.slug | append: '/' | relative_url }}">{{ ch.title }}</a>{% else %}<span class="chapter-title is-pending">{{ ch.title }} <small>準備中</small></span>{% endif %}<p>{{ ch.summary }}</p></li>
{% endfor %}</ol>

## 例を動かすには

コンパイラはまだ配布していません。試すときは[リポジトリ]({{ site.onsa.repo }})の dev ブランチを取得して `cargo build` し、できた `target/debug/onsa` を使います。

```sh
onsa check gcd.onsa   # 型・エフェクト・rt・flow の検査
onsa test gcd.onsa    # test ブロックをインタプリタで実行
onsa fmt gcd.onsa     # 唯一の表記に揃える
```
