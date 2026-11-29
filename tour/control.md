---
title: 制御とエラー
permalink: /tour/control/
chapter: control
lead: 分岐と繰り返し、回復できるエラー（Result）と、回復しないエラー（panic）を紹介します。
---

## if と match は式

`if` と `match` は値を持つ式です。

```onsa
pub enum Wave {
  Sine,
  Saw,
  Pulse(F32),
}

/// 波形ごとの明るさ（倍音の多さ）のおおよその目安
pub fn brightness(w: Wave) -> F32 {
  match w {
    Wave.Sine => 0.0,
    Wave.Saw => 1.0,
    Wave.Pulse(width) => 1.0 - width,
  }
}

/// デューティ比 0.5 のパルス（矩形波）を数える
pub fn count_squares(ws: [Wave; 4]) -> U32 {
  var n: U32 = 0
  for w in ws {
    match w {
      Wave.Pulse(width) if width == 0.5 => { n = n + 1 },
      _ => {},
    }
  }
  n
}

pub fn sign(x: F32) -> F32 {
  if x < 0.0 { -1.0 } else { 1.0 }
}

test "match and if are expressions" {
  assert brightness(Wave.Pulse(0.25)) == 0.75
  assert count_squares([Wave.Pulse(0.5), Wave.Saw, Wave.Pulse(0.25), Wave.Pulse(0.5)]) == 2
  assert sign(-3.0) == -1.0
}
```

- `match` の腕は `パターン => 式` と書き、`,` で区切ります。列挙子は `Wave.Saw` のように型の名前と `.` で書きます。
- 腕の後ろに `if 条件` を付けると、ガードになります。
- パターンには、列挙子、整数や文字のリテラル、タプル、struct、`_`、選択 `p | q` などを書けます。どれも Rust と同じ意味のものだけです。
- 浮動小数のリテラルはパターンに書けません。IEEE の等値で比べるときは、上の `width == 0.5` のようにガードで書きます。

`match` は網羅的でなければなりません。覆っていない列挙子があると誤りになります。

```text
wave_id.onsa:8:3: error[E0501]: `match` is not exhaustive; `Wave.Saw` is not covered (§7)
    match w {
    ^^^^^^^^^
```
{: .output}

> Rust/C++ との比較
>
> - Rust の `match` とほぼ同じですが、列挙子は `Wave::Saw` ではなく `Wave.Saw` と書きます。
> - C++ の `switch` と違い、次の腕へ流れ落ちることはありません。全ての場合を覆わないと検査を通りません。
> - Rust の `if let` や、失敗しうるパターンを書いた `let` はありません。値の取り出しは `match` で書きます。`let` で分解できるのは、タプルや struct のように必ず合うパターンだけです（`let (a, b) = pair`）。
{: .compare}

## 繰り返し

```onsa
pub fn sum_to(n: U32) -> U32 {
  var s: U32 = 0
  for i in 0 ..= n {
    s = s + i
  }
  s
}

pub fn peak(xs: [F32; 8]) -> F32 {
  var m: F32 = 0.0
  for x in xs {
    if x > m { m = x }
  }
  m
}

/// 最初の 0 の位置。無ければ None
pub fn first_zero(xs: [I32; 8]) -> Option[U32] {
  var i: U32 = 0
  while i < 8 {
    if xs[i] == 0 {
      return Some(i)
    }
    i = i + 1
  }
  None
}

test "loops" {
  assert sum_to(4) == 10
  assert peak([0.1, 0.5, 0.2, 0.0, 0.3, 0.9, 0.4, 0.6]) == 0.9
  assert first_zero([3, 1, 0, 2, 0, 5, 6, 7]) == Some(2)
}
```

- 範囲は 2 種類です。`a ..< b` は `b` を含まず、`a ..= b` は `b` を含みます。範囲は `for` の見出しに書きます。
- `for x in xs` は、`xs` を借用して要素を読みます。`xs` は変わりません。要素の所有権を受け取りながら反復するときは、`for x in move xs` と書きます。
- `while 条件 { ... }` は条件が真の間だけ繰り返します。`loop` はなく、終わらないループは `while true` と書きます。
- `break`、`continue`、`return` は文です。`match` の腕に書くときは `None => { return 0 },` のようにブロックで囲みます。

範囲を `..` で書くと、終わりを含むか含まないかで二つの修正候補が出ます。

```text
range.onsa:3:13: error[E0020]: a range is written `a..<b` (without its end) or `a..=b` (with it)
    for i in 0..n {
              ^^
  fix: exclude the end with `..<`
    range.onsa:3:13: replace `..` with `..<`
  fix: include the end with `..=`
    range.onsa:3:13: replace `..` with `..=`
  note: a range `a..<b` excludes `b` and `a..=b` includes it; `..` and `...` include the end in some languages and not in others (§7)
```
{: .output}

> Rust/C++ との比較
>
> Rust の `0..n` は `n` を含みませんが、Kotlin の `0..n` や Swift の `0...n` は `n` を含みます。読み方が言語で分かれるので、Onsa では `..<` と `..=` のどちらかを書きます。
{: .compare}

## 回復できるエラー: Result と ?

失敗しうる処理は `Result[T, E]` を返します。後置の `?` は、`Err` ならその場で関数から返り、`Ok` なら中身を取り出します。

```onsa
pub enum LenError: PartialEq + Eq {
  Empty,
  TooLong,
}

pub fn check_len(n: U32) -> Result[U32, LenError] {
  if n == 0 {
    return Err(LenError.Empty)
  }
  if n > 1024 {
    return Err(LenError.TooLong)
  }
  Ok(n)
}

pub fn frames_for(n: U32) -> Result[U32, LenError] {
  let m = check_len(n)? // Err ならそのまま返る
  Ok(m * 2)
}

test "errors propagate with ?" {
  assert frames_for(4) == Ok(8)
  assert frames_for(0) == Err(LenError.Empty)
}

pub enum LoadError: PartialEq + Eq {
  Len(LenError),
  NotReady,
}

pub fn load(n: U32) -> Result[U32, LoadError] {
  let m = match check_len(n) {
    Ok(m) => m,
    Err(e) => { return Err(LoadError.Len(e)) },
  }
  Ok(m)
}

test "match converts the error" {
  assert load(2000) == Err(LoadError.Len(LenError.TooLong))
}
```

`?` は、関数の返り値と **同じ型** のエラーにしか使えません。エラーの型を暗黙に変換する仕組みはなく、型が違うと誤りになります。

```text
load.onsa:27:11: error[E0414]: `?` needs the same error type as the function (`LoadError`); found `LenError`; convert it with `map_err` (§9.1)
    let m = check_len(n)?
            ^^^^^^^^^^^^^
```
{: .output}

変換は `map_err` か `match` で明示します。上の `load` は `match` で書いています（`map_err` は `rt` でないので、`rt` の関数の中では `match` で書きます）。

- `Option[T]` を返す関数の中では、`Option` にも `?` を使えます（`None` ならその場で返ります）。`Result` と `Option` を混ぜることはできません。
- `unwrap()` は中身を取り出し、`Err` や `None` なら panic します。

> Rust/C++ との比較
>
> Rust の `?` は `From` でエラーの型を自動で変換しますが、Onsa は変換しません。どこでエラーの型が変わるかを、読み手が呼び出しの行で確かめられるようにするためです。C++ の例外に当たるものはなく、`std::expected` に近い使い方です。
{: .compare}

## 回復しないエラー: panic

プログラムの誤り（バグ）は panic になります。panic するのは次のような場合です。

- 整数の演算のオーバーフロー、ゼロ除算、ビット幅以上のシフト
- 範囲外の添字（`xs[i]`）
- `unwrap` の失敗、`assert` の失敗、`panic(msg)` の呼び出し
- `Alloc` の handler の領域が尽きたとき（「[エフェクトと handler]({{ '/tour/effects/' | relative_url }})」の章）

テストの中で panic すると、そのテストが失敗します。

```onsa
pub fn next(x: U8) -> U8 {
  x + 1
}

test "next of 255" {
  assert next(255) == 0
}
```

```text
$ onsa test counter.onsa
test counter "next of 255" failed at counter.onsa:2: integer overflow in `255 + 1` (U8)
0 passed, 1 failed
```
{: .output}

折り返しや飽和が欲しいときは、演算子で明示します。範囲外を許す取り出しは `get` で、`Option` が返ります。

```onsa
pub fn next_wrapping(x: U8) -> U8 {
  x +% 1
}

pub fn next_saturating(x: U8) -> U8 {
  x +| 1
}

pub fn at_or_zero(xs: [F32; 4], i: U32) -> F32 {
  match xs.get(i) {
    Some(v) => v,
    None => 0.0,
  }
}

test "no panic" {
  assert next_wrapping(255) == 0
  assert next_saturating(255) == 255
  assert at_or_zero([1.0, 2.0, 3.0, 4.0], 9) == 0.0
}
```

panic したときの動きは、どこで起きたかで決まります。

| 文脈 | panic したとき |
|---|---|
| 通常の実行 | メッセージと位置を出して、プロセスを終了する |
| テスト | そのテストを失敗にする |
| export した flow の `process` | その呼び出しの出力を全て 0 で埋め、インスタンスを **poisoned** にする。以後は `reset` まで無音を出す |
| export した関数（C から呼ぶ） | panic は C の側へ越えない。呼び出しを中断して、状態の値 1 を返す |
| OS の無い組込み機器 | ターゲットの `panic` の設定に従う（機器のリセット、トラップ、停止など） |

- 巻き戻し（unwinding）はありません。panic で抜けるときには、生きている値の破棄（`Drop`）も行われません。
- panic はエフェクトとしてシグネチャには現れず、`rt` の関数の中でも起こりえます。

> Rust/C++ との比較
>
> - Rust の整数のオーバーフローは、デバッグビルドでは panic、リリースビルドでは折り返しです。Onsa はビルドによらず常に panic します。折り返しは `+%`、飽和は `+|` と書き分けます。
> - C++ の符号付き整数のオーバーフローは未定義動作ですが、Onsa では未定義動作になりません。
> - export した flow の処理の中で panic しても、ホストのプロセスは落ちず、その flow のインスタンスが無音になります（poisoned。ホスト環境の既定の設定のとき）。
{: .compare}
