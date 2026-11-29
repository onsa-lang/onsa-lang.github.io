---
title: 関数・メソッド・trait
permalink: /tour/functions/
chapter: functions
lead: 関数のシグネチャは全て注釈します。呼び出しの書き方は、呼ぶものの種類ごとに一つに決まっています。
---

## 関数

```onsa
use std.math.sum

pub fn mean[const N: U32](xs: [F64; N]) -> Option[F64] {
  if xs.len() == 0 {
    return None
  }
  Some(sum(xs) / (xs.len() as F64))
}

test "mean" {
  assert mean([1.0, 2.0, 3.0]) == Some(2.0)
}
```

- 引数・返り値・エフェクトは全て注釈します。返り値が `()` のときだけ `->` を省きます（省くのが唯一の書き方です）。
- ブロックの値は最後の式です。`return` は途中で抜けるときにだけ書きます。
- 多重定義、既定の引数、可変長の引数、名前付きの引数はありません。
- `[const N: U32]` は、配列の長さをコンパイル時の定数のパラメータとして受ける書き方です（「[型]({{ '/tour/types/' | relative_url }})」の章）。

> Rust/C++ との比較
>
> 見た目は Rust の関数とほぼ同じです。C++ の多重定義や既定の引数に当たるものはなく、一つの名前は一つの関数を指します。
{: .compare}

## 関数値と無名関数

関数は値として扱えます。関数の型は `fn(F32) -> F32` と書きます。**関数値は `.(` で呼びます。** `fn` で宣言した関数そのものは、普通に `f(x)` と呼びます。

```onsa
pub struct Shaper {
  gain: F32,
  curve: fn(F32) -> F32, // 関数型のフィールド
}

fn soft_clip(x: F32) -> F32 {
  x / (1.0 + x * x)
}

fn twice(f: fn(F32) -> F32, x: F32) -> F32 {
  f.(f.(x)) // 引数の関数値は `.(` で呼ぶ
}

fn shape(s: Shaper, x: F32) -> F32 {
  s.curve.(x) * s.gain // フィールドの関数値も `.(` で呼ぶ
}

fn demo(x: F32) -> F32 {
  let s = Shaper { gain: 0.5, curve: soft_clip } // 項目を値として置く
  shape(s, twice(soft_clip, soft_clip(x)))       // 項目そのものは `f(x)` で呼ぶ
}
```
{: .unchecked}

呼び先が静的に決まる直接の呼び出しと、関数値を通した間接の呼び出しを、見た目で分けるためです。間接の呼び出しは、呼び先を知るのに値の出どころを辿る必要があり、インライン展開などの最適化が止まる位置でもあります。

`s.f(x)` は常にメソッドの呼び出しです。関数型のフィールドを `s.f(x)` で呼ぶと誤りになり、`.(` を使う修正候補が出ます。

```text
fieldcall.onsa:7:3: error[E0020]: a field of a function type is called as `s.f.(x)`; `s.f(x)` calls a method
    s.curve(x) * s.gain
    ^^^^^^^
  fix: call the function value with `.(`
    fieldcall.onsa:7:10: insert `.`
  note: the value of a field of a function type is called with `.(` (`s.f.(x)`); `s.f(x)` is always the call of a method (§6.1, §6.2)
```
{: .output}

無名関数は `fn(x: F32) -> F32 { x * 2.0 }` と書きます。期待される型が分かる位置では、型の注釈を省けます。

```onsa
use std.array

/// i 番目の要素が i * step の配列を作る
pub fn ramp(step: F32) -> [F32; 4] {
  array.from_fn(fn(i) { F32.round_from(i) * step }) // step を捕捉する
}

test "ramp" {
  assert ramp(0.5) == [0.0, 0.5, 1.0, 1.5]
}
```

周りの変数を捕捉する無名関数は、引数の位置にだけ置ける **第二級の値** です。返り値やフィールドにはできないので、ヒープを使わず、ライフタイムも要りません（「[値と引数モード]({{ '/tour/values/' | relative_url }})」の章）。

> Rust/C++ との比較
>
> Rust の `|i| i * step` は、Onsa では `fn(i) { i * step }` と書きます。Rust のクロージャは返り値にもでき（`impl Fn`、`Box<dyn Fn>`）、C++ のラムダも自由に保存できますが、Onsa で保存できる関数値は、何も捕捉しない関数だけです。
{: .compare}

## メソッド

型のメソッドは `impl` の中に書きます。

```onsa
use std.math.sqrt

pub struct Point: PartialEq {
  x: F32,
  y: F32,
}

impl Point {
  pub fn new(x: F32, y: F32) -> Point { Point { x: x, y: y } } // 関連関数: Point.new(...)
  pub rt fn norm(self) -> F32 { sqrt(self.x * self.x + self.y * self.y) }
  pub rt fn scale(inout self, k: F32) {
    self.x = self.x * k
    self.y = self.y * k
  }
}

test "methods" {
  var p = Point.new(3.0, 4.0)
  assert p.norm() == 5.0
  p.scale!(2.0) // inout self のメソッドは `!` を付けて呼ぶ
  assert p == Point.new(6.0, 8.0)
}
```

この章の例のうち `use` の無いものは、その前の例と同じモジュールに置いたものです。

受け手の書き方は 3 つです。

| 受け手 | 意味 | 呼び出し |
|---|---|---|
| `self` | 借用して読むだけ | `p.norm()` |
| `inout self` | 受け手を書き換える | `p.scale!(2.0)` |
| `move self` | 受け手の所有権を受け取る（呼んだ後は使えない） | `r.finish()` |

- `self` の無い関数は関連関数で、`Point.new(3.0, 4.0)` と型の名前から呼びます。
- `impl` の中の関数はドットの形でだけ呼び、自由関数は前置の形でだけ呼びます。同じ関数に二つの呼び方はありません。
- 受け手を書き換えるメソッドは、`!` を付けて呼びます。付け忘れると、`!` を足す修正候補の付いた誤りになります。

```text
nobang.onsa:14:3: error[E0713]: this method takes `inout self`: write `!` after its name (§5.2)
    p.scale(2.0)
    ^^^^^^^^^^^^
  fix: add `!`
    nobang.onsa:14:10: insert `!`
```
{: .output}

`move self` のメソッドは、受け手を消費します。次の `Recorder` は `Buf`（ヒープ上のバッファ）を持つので、`finish` が `self` を破棄するときにヒープを解放します。そのため `uses {Alloc}` が要ります。

```onsa
/// 録音用のバッファ。Buf を持つので Affine（複製できず、移動だけできる）
pub struct Recorder {
  buf: Buf[F32],
  pos: U32,
}

impl Recorder {
  pub fn new(frames: U32) -> Recorder uses {Alloc} {
    Recorder { buf: Buf.zeroed(frames), pos: 0 }
  }

  pub rt fn push(inout self, x: F32) {
    if self.pos < self.buf.len() {
      self.buf[self.pos] = x
      self.pos = self.pos + 1
    }
  }

  /// 録音を終えて、録れたフレームの数を返す。self は消費され、バッファは解放される
  pub fn finish(move self) -> U32 uses {Alloc} {
    self.pos
  }
}

test "recorder" {
  var r = Recorder.new(2)
  r.push!(0.5)
  r.push!(0.25)
  r.push!(0.125) // 2 フレームを超えた分は捨てる
  assert r.finish() == 2
}
```

`uses {Alloc}` を書き忘れると、破棄の位置を示す誤りになります（エフェクトは「[エフェクトと handler]({{ '/tour/effects/' | relative_url }})」の章で扱います）。

```text
no_alloc.onsa:7:22: error[E0601]: `self`, which owns a `Recorder`, is dropped: that needs `Alloc`, which is not in the effect row of `finish` (§8.1)
    pub fn finish(move self) -> U32 {
                       ^^^^
  fix: add `uses {Alloc}`
    no_alloc.onsa:7:34: insert ` uses {Alloc}`
  note: no_alloc.onsa:9:4: dropped here
```
{: .output}

> Rust/C++ との比較
>
> - `self`、`inout self`、`move self` は、Rust の `&self`、`&mut self`、`self` に当たります。Onsa では、書き換えるメソッドの呼び出しに `!` が付くので、呼び出しの行を読むだけで受け手が変わることが分かります。
> - Rust の `Point::norm(&p)` のように、メソッドを関数の形で呼ぶことはできません。
> - `s.f(x)` を、Rust はメソッドの呼び出しと読み、Swift や JavaScript はフィールドの関数の呼び出しと読みます。Onsa では常にメソッドの呼び出しで、フィールドの関数値は `s.f.(x)` と書きます。
{: .compare}

## trait

trait は、型が持つべきメソッドの集まりです。

```onsa
pub trait Describe {
  fn describe(self) -> Str uses {Alloc}
}

impl Describe for Point {
  fn describe(self) -> Str uses {Alloc} { "({self.x}, {self.y})" }
}
```
{: .unchecked}

- **一貫性**: `impl Tr for Ty` は、`Tr` か `Ty` を定義したモジュールにしか書けません（孤児規則）。同じ型への同じ trait の実装は一つだけで、特殊化もありません。
- 既定のメソッドは書けます。
- **トレイトオブジェクト（動的ディスパッチ）はありません。** 総称の関数は型ごとに具体化され、全ての呼び出し先はコンパイル時に決まります。

trait は、総称の関数の型パラメータの **境界** に使います。次の `lerp` は、組込みの数の trait `Num` を境界にしています。

```onsa
/// どの数の型でも使える線形補間。T は Num（負の数を持つ数）を満たす型
pub rt fn lerp[T: Num](a: T, b: T, t: T) -> T {
  a + (b - a) * t
}

test "lerp" {
  let x: F32 = lerp(0.0, 10.0, 0.25)
  assert x == 2.5
  assert lerp(10, 0, 1) == 0
}
```

数の trait は次の 5 つです。

| trait | 表すもの |
|---|---|
| `AnyNum` | 符号なしを含む全ての数（`+ - * / %` と比較、`ZERO`） |
| `Num` | 負の数を持つ数（`AnyNum` と単項の `-`）。数を受ける総称の関数では、まずこれを境界にする |
| `Float` | 浮動小数（`F32`、`F64`）。`PI`、`EPSILON`、`round_from` など |
| `Int` | 全ての整数。ビット演算、ラップと飽和の演算、`MIN`・`MAX`、`narrow_from` など |
| `Unsigned` | 符号なし整数 |

組込みの型が実装する主な trait は次のとおりです。

| 型 | 主な trait |
|---|---|
| 整数 | `PartialEq` `Eq` `PartialOrd` `Ord` `Hash` `Show` `Default` と数の trait |
| 浮動小数 | `PartialEq` `PartialOrd`（IEEE の比較） `Show` `Default` と数の trait |
| `Bool`、`Char`、`Str` | `PartialEq` `Eq` `Hash` `Show` など |
| タプル、`[T; N]`、`Option`、`Result` | 要素の型が実装するとき、`PartialEq` `Eq` `Hash` `Show` など |

浮動小数は NaN があるので `Eq`、`Ord`、`Hash` を実装しません。ソートや `Map` の鍵には使えません。

> Rust/C++ との比較
>
> trait は Rust の trait とほぼ同じですが、`dyn Trait` はありません。C++ の仮想関数に当たる仕組みもありません。どの言語へも素直に変換できるよう、総称の関数は単相化して普通の関数にします。
{: .compare}

## derive

型の宣言の頭に `: PartialEq + Eq` のように trait を並べると、構造からその実装を自動で作ります（derive）。境界の `[T: Eq]` と同じく、「左の型が右の trait を満たす」と読みます。

```onsa
/// MIDI のノートとベロシティ
pub struct Note: PartialEq + Eq + Hash + Default {
  key: U8,
  velocity: U8,
}

pub enum Mode: PartialEq + Ordinal {
  Off,
  Mono,
  Poly,
}

test "derive" {
  let a = Note { key: 60, velocity: 100 }
  assert a != Note { key: 60, velocity: 80 }
  assert Note.default() == Note { key: 0, velocity: 0 }
  assert Mode.Poly.ordinal() == 2
  assert Mode.from_ordinal(1) == Some(Mode.Mono)
}
```

- 並べられるのは `PartialEq` `Eq` `PartialOrd` `Ord` `Hash` `Show` `Default` `Ordinal` だけです。
- `Ordinal` は、中身の無い列挙子だけの enum に付けられ、列挙子と宣言順の番号を相互に変換します（`ordinal()`、`from_ordinal(n)`）。
- `Copy` は derive しません。値を複製できるか（種）は、型の構造から決まります。

```text
copy_derive.onsa:1:18: error[E0020]: the kind of a type follows from its structure; `Copy` and `Dup` are not derived
  pub struct Gain: Copy {
                   ^^^^
  fix: remove `Copy`
    copy_derive.onsa:1:16: remove `: Copy`
  note: the kind (Copy, Shared, Affine) of a type follows from its structure: `Copy` and `Dup` are written in bounds only, not at the head of a declaration (§4.6)
```
{: .output}

> Rust/C++ との比較
>
> Rust の `#[derive(PartialEq, Eq)]` は属性ですが、Onsa では型の宣言の一部として書きます。derive は、どのプログラムが受理されるかを変える、型の定義の一部だからです。Rust の `#[derive(Clone, Copy)]` に当たるものは要りません。
{: .compare}

## 属性

属性は、型や計算の結果を変えない付加情報です。次の閉じた一覧だけがあり、利用者が属性を定義することはできません。

| 属性 | 付ける場所 | 意味 |
|---|---|---|
| `@repr(c)` | struct | C と同じ配置にする |
| `@fp(relaxed)` | fn、flow | 浮動小数の縮約と再結合を許す |
| `@param(...)` | flow の入力 | パラメータのメタデータ |
| `@host(...)` | flow の入力 | ホストの情報（テンポ、拍の位置、拍子）を受け取る |
| `@latency(...)` | flow | 入力から出力までの遅れを、ホストに伝える |
| `@mem(bulk)` | `let`（遅延） | 大きな遅延線を外部メモリなどに置く |
| `@export` | トップレベルの fn、flow | C の ABI に出す |

属性の値を読むのは、ターゲットのコード生成と道具（`onsa interface`、IDE など）です。Onsa のコードから属性の値は読めません。

## コンパイル時定数

`const` の初期化式は、コンパイル時に評価されます。初期化式から呼べるのは、エフェクトを持たない関数（と `Alloc` だけを持つ関数）です。

```onsa
use std.math.sin

const TABLE_SIZE: U32 = 64

/// 1 周期分の正弦波の表。コンパイル時に計算して、読み取り専用の領域に置く
const SINE: [F32; TABLE_SIZE] = make_sine()

fn make_sine() -> [F32; TABLE_SIZE] {
  var t: [F32; TABLE_SIZE] = [0.0; TABLE_SIZE]
  for i in 0 ..< TABLE_SIZE {
    t[i] = sin(2.0 * F32.PI * F32.round_from(i) / F32.round_from(TABLE_SIZE))
  }
  t
}

pub rt fn lookup(i: U32) -> F32 {
  SINE[i % TABLE_SIZE]
}

test "table" {
  assert lookup(0) == 0.0
  assert lookup(16) > 0.99
}
```

- 結果は読み取り専用の静的な領域（組込み機器ではフラッシュ）に置かれます。
- 初期化式の中の `sin` や `exp` は、Onsa で書かれた `std.math` の実装で計算します。ビルドする機械の libm に依らないので、同じソースからは同じ値の表ができます。
- コンパイル時の評価が panic すると（溢れ、ゼロ除算、添字の範囲外など）、その式の位置で誤り（E0419）になります。
- 型の中にも定数を置けます（関連定数）。`F32.PI`、`I16.MAX`、総称の関数の中の `T.ZERO` のように、`型.定数` の形で読みます。

> Rust/C++ との比較
>
> C++ の `constexpr` や Rust の `const fn` のような印はありません。エフェクトを持たない関数なら、どれでも初期化式から呼べます。
{: .compare}
