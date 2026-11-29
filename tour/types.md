---
title: 型
permalink: /tour/types/
chapter: types
lead: Onsa の組込みの型と、struct・enum・ジェネリクスの書き方、そして型を三つに分ける「種」を紹介します。
---

この章の例は、一つのモジュールに置いたものです。

## 組込みの型

| 分類 | 型 |
|---|---|
| 整数 | `I8` `I16` `I32` `I64` `U8` `U16` `U32` `U64` |
| 浮動小数 | `F32` `F64`（IEEE 754） |
| その他 | `Bool`、`Char`（Unicode のスカラ値）、`()` |
| 固定長配列 | `[T; N]`（`N` はコンパイル時の定数） |
| タプル | `(A, B)`（2 要素以上） |
| 標準の enum | `Option[T]`、`Result[T, E]` |
| 文字列・バイト列 | `Str`（UTF-8）、`Bytes` |
| 列・集合 | `Array[T]`、`Map[K, V]`、`Set[T]` |
| バッファ | `Buf[T]`（長さは作るときに決まる） |
| ビュー | `Span[T]`（引数にだけ書ける） |
| 関数 | `fn(A) -> R`、`rt fn(A) -> R` など |

添字・長さ・大きさの型は、全て `U32` です。ターゲットによって幅が変わる整数型はありません。幅が変わると、オーバーフローする点がターゲットごとに変わり、どの変換先でも同じ結果を出すという目標が崩れるからです。

> Rust/C++ との比較
>
> Rust の `usize` や C++ の `size_t` に当たる型はありません。`xs.len()` も `U32` を返し、添字も `U32` で書きます。
{: .compare}

## リテラルと型推論

関数の引数と返り値の型は全て書くので、型の推論は関数の本体の中で閉じます。推論は文の順に上から進み、後の文で型が決まることもあります。

```onsa
fn total(xs: [F32; 4]) -> F32 {
  var acc = 0.0
  for x in xs {
    acc = acc + x // ここで acc の型が F32 に決まる
  }
  acc
}
```

リテラルの型は、使われ方から決まります。最後まで決まらない整数のリテラルは `I32` になります。浮動小数のリテラルには既定の型が無く、決まらなければ誤りです。次の例では、`let a = 1.5` の `a` が `a > 1.0` と比べられるだけで、型が決まりません。

```text
float_lit.onsa:2:11: error[E0405]: the type of this float literal cannot be determined; annotate it (§2.4)
    let a = 1.5
            ^^^
  note: a literal takes no annotation of its own: give it its type in a binding (`let x: F32 = 1.5`)
```
{: .output}

型の範囲に収まらないリテラルも誤りです。

```text
lit.onsa:2:15: error[E0408]: literal `300` is out of range for `U8`
    let n: U8 = 300
                ^^^
```
{: .output}

数の型どうしの暗黙の変換もありません。変換の書き方は「[演算子]({{ '/tour/operators/' | relative_url }})」の章で扱います。

> Rust/C++ との比較
>
> Rust では型の決まらない浮動小数のリテラルが `f64` になりますが、Onsa では誤りです。DSP のコードで `F32` と `F64` が気づかないうちに混ざらないように、精度は書き手が決めます。
{: .compare}

## struct と enum

```onsa
pub struct Point {
  x: F32,
  y: F32,
}

pub enum Shape {
  Circle(F32),
  Rect(F32, F32),
}

type Sample = F32 // 型の別名（新しい型は作らない）

pub fn area(s: Shape) -> Sample {
  match s {
    Shape.Circle(r) => F32.PI * r * r,
    Shape.Rect(w, h) => w * h,
  }
}
```

- struct のリテラルは `Point { x: 1.0, y: 2.0 }` と書き、全てのフィールドを書きます。フィールドの名前と変数の名前が同じときの省略形（Rust の `Point { x, y }`）はありません。
- enum の列挙子は、要素を持つ形（`Circle(F32)`）と、要素の無い形の 2 種類だけです。列挙子は `Shape.Circle` のように型の名前を付けて書きます。
- `type` は型の別名です。`type Sample = F32` のように、標本の精度を一か所で切り替えるのに使えます。

フィールドの宣言には既定値を書けます。リテラルの最後に `...` と書くと、書かなかったフィールドが既定値で埋まります。

```onsa
pub struct VoiceSettings {
  gain: F32 = 0.5,
  pan: F32 = 0.0,
  note: U8,
}

test "field defaults" {
  let v = VoiceSettings { note: 60, ... }
  assert v.gain == 0.5 && v.note == 60
}
```

Rust にある形のうち、次のものはありません。書くと誤りになります。

- タプル形の struct（newtype）。名前付きのフィールドが一つの struct で書きます。
- 名前付きのフィールドを持つ列挙子（`Rect { w: F32, h: F32 }`）。struct を包んで `Rect(RectSize)` と書きます。
- 自分自身を値として含む型（`enum List { Cons(I32, List), Nil }`）。値の大きさは常に固定で、Rust の `Box` に当たるものが無いからです。

```text
tuple_struct.onsa:1:14: error[E0020]: there are no tuple structs; write a struct with a named field
  pub struct Hz(F32)
               ^^^^^
  fix: write a struct with the field `value`
    tuple_struct.onsa:1:14: replace `(` with ` {␊  priv value: `
    tuple_struct.onsa:1:18: replace `)` with `,␊}`
  note: there are no tuple structs (newtypes); a struct has named fields, and a value told apart by its type is a struct with one field, made by a function (`Q.new(x)`, §4.4)
```
{: .output}

> Rust/C++ との比較
>
> 名前付きのフィールドを持つものを struct の一種類にまとめ、同じものを書く方法を一つにしています。列挙子や関連関数は、Rust の `::` ではなく `.` で引きます（`Shape.Circle`、`Point.new`）。
{: .compare}

## Option・Result・タプル・配列

```onsa
pub fn first_positive(xs: [I32; 4]) -> Option[U32] {
  for i in 0 ..< xs.len() {
    if xs[i] > 0 {
      return Some(i)
    }
  }
  None
}

pub fn min_max(a: F32, b: F32) -> (F32, F32) {
  if a < b { (a, b) } else { (b, a) }
}

test "options, tuples and arrays" {
  assert first_positive([-1, 0, 5, 2]) == Some(2)
  let m = min_max(3.0, 1.0)
  assert m.0 == 1.0 && m.1 == 3.0
}
```

- `Option` と `Result` は標準ライブラリの enum です。他の enum と違い、列挙子を `Some(x)`、`None`、`Ok(x)`、`Err(e)` と名前だけで書きます。
- タプルの要素は `t.0`、`t.1` で読みます。
- 固定長配列は `[1, 2, 3]` か、同じ値を並べる `[0.0; 4]` で作ります。範囲外の添字は panic します（範囲外を許すときは `xs.get(i)` で `Option` を受け取ります）。

## ジェネリクス

型パラメータは、宣言と型の位置では `[...]` で書きます。

```onsa
pub fn clamp[T: PartialOrd](x: T, lo: T, hi: T) -> T {
  if x < lo { lo } else if x > hi { hi } else { x }
}

pub struct Ring[T, const N: U32] {
  data: [T; N],
  head: U32,
}

impl[T: Copy, const N: U32] Ring[T, N] {
  pub fn new(fill: T) -> Ring[T, N] {
    Ring { data: [fill; N], head: 0 }
  }

  pub fn push(inout self, v: T) {
    self.data[self.head] = v
    self.head = (self.head + 1) % N
  }
}

pub fn zero[T: Default]() -> T {
  T.default()
}

test "generics" {
  assert clamp(5, 0, 3) == 3
  assert clamp::[F32](0.25, 0.0, 1.0) == 0.25
  var r = Ring::[F32, 4].new(0.0)
  r.push!(1.0)
  assert r.data[0] == 1.0 && r.head == 1
  assert zero::[U8]() == 0
}
```

- `T: PartialOrd` は境界です。本体は境界の trait にある操作だけを使って、宣言の時点で検査されます。境界が足りなければ、境界を足す修正候補の付いた誤りになります。
- `const N: U32` は定数のパラメータで、配列の長さなどに使います。
- 式の中で型引数を書くときは、名前の後に `::[...]` と書きます（`clamp::[F32](...)`、`Ring::[F32, 4].new(...)`）。式の中の `[...]` は常に添字か配列のリテラルなので、読み方が曖昧になりません。
- 総称の関数と型は、使う型引数の組ごとに具体化されます。トレイトオブジェクトのような動的な呼び出しはありません。

型パラメータは、既定では複製できる型（下の Copy か Shared）だけを受けます。Affine の型も受けるには `T: ?Dup` と書きます。

> Rust/C++ との比較
>
> Rust の `<T>` は `[T]` に、ターボフィッシュ `::<T>` は `::[T]` になります。C++ のテンプレートと違い、総称の本体は具体化の前に、境界だけを使って検査されます。
{: .compare}

## 種: Copy・Shared・Affine

全ての型は、構造から次の三つの **種** のどれかに分類されます。注釈は要りません。

| 種 | 当てはまる型 | 複製 | 破棄 |
|---|---|---|---|
| Copy | 数値などのスカラ、Copy の要素だけからなる配列・タプル・struct・enum | ビットのコピー | 何もしない |
| Shared | `Str`、`Bytes`、`Array`、`Map`、`Set` と、それらを含む型 | 参照カウントで共有し、書き込むときにコピー | 参照カウントを減らし、0 なら解放 |
| Affine | `Buf`、`Drop` を実装した型、flow の状態と、それらを含む型 | できない（移動だけ） | 中身を破棄する |

種は `onsa interface` で確かめられます。次の型を足して、この章のモジュールに `onsa interface` を実行した結果の抜粋です。

```onsa
pub struct Track {
  gain: F32,
  samples: Buf[F32],
}

pub enum Mode {
  Off,
  Gain(F32),
}
```

```text
pub struct Point  // Copy; size 8, align 4
  x: F32  // offset 0
  y: F32  // offset 4

pub struct Track  // Affine
  gain: F32
  samples: Buf[F32]

pub enum Mode  // Copy; size 8, align 4
  Off
  Gain(F32)
```
{: .output}

`Track` は `Buf` を含むので、全体も Affine です。Affine の値は複製できず、渡すときは `move` と書いて移します。値の渡し方は「[値と引数モード]({{ '/tour/values/' | relative_url }})」の章で扱います。

> Rust/C++ との比較
>
> Rust の `Copy` は derive で付ける trait ですが、Onsa の種は構造だけで決まり、宣言には書きません（`impl Copy for X` と書くと誤りです）。Shared の型は不変で、書き込むときにコピーされるので、Rust の `Rc` と違って共有していることを意識せずに値として扱えます。
{: .compare}

## 文字列とコレクション

`Str`・`Array`・`Map`・`Set` は Shared の型で、ヒープを使います。これらは第 2 期で実装する機能で、まだコンパイラでは使えません。仕様で決まっている要点は次のとおりです。

- `Str` は常に正しい UTF-8 のバイト列です。長さと位置はバイトで数えます。`s[i]` の添字はありません（何を返すかが一つに決まらないため）。空かどうかは `s.len() == 0` で書きます。
- 文字列の補間 `"{p.x}"` に書けるのは、名前とフィールドの経路だけです。呼び出しや演算は書けないので、文字列のリテラルの中に処理が隠れません。
- `Array` は不変の列です。`Map` と `Set` は **挿入した順** に反復します。ハッシュ関数によって順序が変わらないので、どのターゲットでも結果が同じになります。
- ヒープを使わずに文字列を組み立てるには、容量を固定した `FixedStr[N]` を使います（リアルタイムの処理や、ヒープの無い組込み機器向け）。

## この章で扱わなかったもの

- 数の変換（`as`、`F32.round_from` など）は「[演算子]({{ '/tour/operators/' | relative_url }})」の章で扱います。
- trait と derive、関数型は「[関数・メソッド・trait]({{ '/tour/functions/' | relative_url }})」の章で扱います。
