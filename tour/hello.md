---
title: はじめに
permalink: /tour/hello/
chapter: hello
lead: Onsa のプログラムの見た目と、全ての章に共通する決まりごとを紹介します。
---

## 最初のプログラム

最大公約数を求める関数と、そのテストです。

```onsa
pub fn gcd(a: U64, b: U64) -> U64 {
  var x = a
  var y = b
  while y != 0 {
    let t = x % y
    x = y
    y = t
  }
  x
}

test "gcd" {
  assert gcd(12, 18) == 6
  assert gcd(7, 0) == 7
}
```

- `fn` で関数を宣言します。`pub` はパッケージの外に公開する印です。
- 引数と返り値の型は全て書きます。型の推論は、関数の本体の中でだけ行います。
- `let` は変更できない束縛、`var` は変更できる束縛です。
- ブロックの最後の式が、ブロックの値になります。ここでは最後の `x` が返り値です。`return` は途中で抜けるときにだけ書きます。
- `test "名前" { ... }` はテストです。`assert` で条件を確かめます。

テストは `onsa test` で実行します。

```text
$ onsa test gcd.onsa
test gcd "gcd" ok
1 passed, 0 failed
```
{: .output}

> Rust/C++ との比較
>
> - 見た目は Rust に近いですが、型の名前は `U64`、`F32` のように大文字で始めます。組込みの型も含め、型の名前は全て UpperCamel です。
> - Rust の `let mut` の代わりに `var` と書きます。
> - 文の終わりに `;` を書きません（次の節）。
> - C++ の `auto` のように、引数や返り値の型を省くことはできません。関数を読むときに、本体を見なくても型が分かるようにするためです。
{: .compare}

## 文と行

文は改行で終わります。`;` はありません。次の場合は、行が次の行に続きます。

- 行末が二項演算子、`=`、`->`、範囲の記号（`..<`、`..=`）のとき
- 次の行が `.` か `uses` で始まるとき
- 丸括弧・角括弧・波括弧の並びの中（改行は空白と同じに扱います）

```onsa
//! はじめの例

/// x を [lo, hi] に収める
pub fn clamp_f32(x: F32, lo: F32, hi: F32) -> F32 {
  if x < lo { lo } else if x > hi { hi } else { x }
}

const MAX_GAIN: F32 = 4.0

fn mix(a: F32, b: F32, gain: F32) -> F32 {
  let g = clamp_f32(gain, 0.0, MAX_GAIN)
  let sum = a * g +
    b * g // 行末の `+` で次の行に続く
  sum
}

test "mix clamps the gain" {
  assert mix(1.0, 1.0, 10.0) == 8.0
}
```

二項演算子は行末に置きます。行頭に置くと誤りになり、演算子を前の行の末尾へ移す修正候補が出ます。行頭の演算子で前の行に続ける流儀の言語もありますが、Onsa の行は行末で終わるので、そのままでは新しい文として読まれてしまうからです。

`if` は式で、値を持ちます。上の `clamp_f32` は、三項演算子の代わりに `if` を式として使っています。

## コメント

| 形 | 意味 |
|---|---|
| `// ...` | 行コメント |
| `/// ...` | ドキュメントコメント。直後の宣言に付く |
| `//! ...` | モジュールのドキュメント。ファイルの先頭にだけ書ける |

ブロックコメント `/* ... */` はありません。書くと誤りになり、`//` の行コメントに直す修正候補が出ます。

## 名前の規則

名前の形は、名前の種類で決まっています。規則に合わない名前は警告ではなく誤り（E0320）で、規則に揃えた名前が修正候補として出ます。

| 種類 | 形 | 例 |
|---|---|---|
| 値・関数・flow・handler・モジュール | `snake_case` | `wrap01`、`line_count`、`resonator` |
| 型・trait・エフェクト・列挙子・型パラメータ | `UpperCamel` | `Buf`、`Ord`、`Fs`、`Some`、`T` |
| 定数 | `UPPER_SNAKE` | `MAX_VOICES` |

```text
mix_down.onsa:1:4: error[E0320]: function names are snake_case (§2.3)
  fn MixDown(a: F32) -> F32 {
     ^^^^^^^
  fix: rename by the naming rule
    mix_down.onsa:1:4: replace `MixDown` with `mix_down`
```
{: .output}

名前の種類が見た目で決まるので、読み手は定義を探さなくても、それが値か型か定数かが分かります。

> Rust/C++ との比較
>
> Rust では名前の形は lint（警告）ですが、Onsa では誤りです。また、Rust の組込みの型は `f32` のように小文字ですが、Onsa で `f32` と書くと、`F32` に直す修正候補の付いた誤りになります。
{: .compare}

```text
half.onsa:1:12: error[E0020]: built-in types are written in UpperCamel (`I32`, `F32`, `Bool`)
  fn half(x: f32) -> f32 {
             ^^^
  fix: write the built-in type name
    half.onsa:1:12: replace `f32` with `F32`
  note: type names are UpperCamel, the built-in ones too (`I32`, `F32`, `Bool`, `Char`, `Str`, §2.3)
```
{: .output}

このように、他の言語の書き方で書いても、検査で落ちて正しい書き方が示されます。

## モジュールと公開

- 1 つのファイルが 1 つのモジュールです（Rust における `mod` の宣言はありません）。モジュールの経路は、パッケージのルート（`onsa.toml` のあるディレクトリ）からのファイルの経路です（`dsp/filters.onsa` は `dsp.filters`）。
- 他のモジュールの項目は、`use` で取り込んで使います。

```onsa
use std.math.{exp, cos}
use std.array
```

公開の範囲は 3 段階です。

| 書き方 | 届く範囲 |
|---|---|
| `pub` | パッケージの外まで |
| （無指定） | パッケージの中 |
| `priv` | モジュールの中 |

無指定がパッケージの中なのは、パッケージの中で使い回すのがありふれた使い方だからです。注意が要るパッケージの外への公開にだけ、`pub` と書きます。

> Rust/C++ との比較
>
> Rust の既定はモジュールの中（private）で、`pub(crate)` と書いてクレートの中に広げます。Onsa では、Rust の `pub(crate)` に当たる範囲が既定です。
{: .compare}

## 呼び出しの形

Onsa では、呼び出しの形で、何が起きるかを書き分けます。詳しくは後の章で扱います。

| 形 | 呼ぶもの | 章 |
|---|---|---|
| `f(x)`、`p.norm()` | 関数、メソッド | [関数・メソッド・trait]({{ '/tour/functions/' | relative_url }}) |
| `f.(x)` | 関数値（引数やフィールドに入った関数） | [関数・メソッド・trait]({{ '/tour/functions/' | relative_url }}) |
| `buf.fill!(0.0)` | 受け手を書き換えるメソッド | [値と引数モード]({{ '/tour/values/' | relative_url }}) |
| `saw~(f0)` | flow。状態を持つインスタンスを作る | [flow]({{ '/tour/flow/' | relative_url }}) |

引数の渡し方も、呼び出す側に書きます。書き換えられる引数は `f(inout x)`、所有権を渡す引数は `f(move x)` です。呼び出しの行を読むだけで、どの値が変わりうるかが分かります。

## 書き方は一つ

一つの意図に、書き方は一つです。

- 意味を変えない余分な書き方（冗長な括弧、`-> ()`、空の `uses {}` など）は受け付け、`onsa fmt` が唯一の表記に揃えます。
- 書き手の誤解を示す書き方や、読み手に別の読み方を与える書き方は、検査で落とします。たとえば `f (x)` のように関数名と `(` の間に空白を空けると誤りです（引数の括弧を省ける言語では、`f` と `(x)` を別々に並べたと読めるため）。
