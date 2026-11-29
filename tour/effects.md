---
title: エフェクトと handler
permalink: /tour/effects/
chapter: effects
lead: ファイル、時刻、乱数、ヒープの確保のような外の世界への接触を、エフェクトとしてシグネチャに書きます。handler で差し替えれば、そのままテストになります。
---

## エフェクトとは

関数が外の世界に触れるとき、その種類を **エフェクト** として、シグネチャの `uses {...}` に書きます（仕様の原文では「効果」と呼んでいます）。

- `uses` の無い関数は純粋な関数です。外の世界には触れません。
- 関数の本体で使うエフェクトは、全て `uses` に含まれていなければなりません。エフェクトを持つ関数を呼ぶ側も、そのエフェクトを `uses` に書きます。
- シグネチャを見るだけで、その関数がファイルを読むか、ブロックするか、ヒープを確保するかが分かります。

## ヒープの確保もエフェクト: Alloc

ヒープの確保と解放は、`Alloc` というエフェクトです。`Buf`（長さが実行時に決まるバッファ）を作る関数は、`uses {Alloc}` と書きます。

```onsa
/// 長さ n の作業用バッファを作る（ヒープを使う）
pub fn make_scratch(n: U32) -> Buf[F32] uses {Alloc} {
  Buf.zeroed(n)
}

/// 受け取ったバッファを読むだけなら Alloc は要らない
pub fn peak(buf: Span[F32]) -> F32 {
  var m: F32 = 0.0
  for x in buf {
    if x > m { m = x }
  }
  m
}

test "scratch buffer" {
  let b = make_scratch(16)
  assert b.len() == 16
  assert peak(b) == 0.0
}
```

`uses {Alloc}` を書き忘れると、それを足す修正候補の付いた誤りになります。

```text
scratch.onsa:2:3: error[E0601]: this calls `zeroed`: that needs `Alloc`, which is not in the effect row of `make_scratch` (§8.1)
    Buf.zeroed(n)
    ^^^^^^^^^^^^^
  fix: add `uses {Alloc}`
    scratch.onsa:1:40: insert ` uses {Alloc}`
```
{: .output}

`Alloc` が要るかどうかは、ヒープを確保・解放するかで決まります。

| 操作 | `Alloc` |
|---|---|
| `Str`・`Array`・`Map`・`Set` などの Shared の値と `Buf` を作る。補間を含む文字列を作る | 要る |
| 所有している Shared の値や `Buf` を破棄する | 要る |
| Shared の値や `Buf` を借用して読む | 要らない |
| Copy の値と flow の状態を作る・破棄する | 要らない |

返り値が固定長の値でも、途中で作った `Buf` を破棄するなら `Alloc` が要ります。

```onsa
/// 一時的なバッファを使うが、返すのは固定長の値
pub fn ramp() -> [F32; 4] uses {Alloc} {
  var tmp: Buf[F32] = Buf.zeroed(4)
  for i in 0 ..< 4 {
    tmp[i] = F32.round_from(i) * 0.25
  }
  [tmp[0], tmp[1], tmp[2], tmp[3]]
}

test "ramp" {
  assert ramp() == [0.0, 0.25, 0.5, 0.75]
}
```

ヒープの無いターゲット（ヒープの無いマイコンなど）では、`Alloc` を使うコードがシグネチャの検査だけで落ちます。

> Rust/C++ との比較
>
> Rust や C++ では、関数がヒープを確保するかどうかはシグネチャに出ません（`Vec::new()` や `new` はどこにでも書けます）。Rust の `no_std` はクレート単位の区別ですが、Onsa の `Alloc` は関数単位で、呼び出しの連鎖をたどって検査されます。
{: .compare}

## エフェクトの宣言と使用

エフェクトは、操作の集まりとして宣言します。次は標準ライブラリのファイルの入出力のエフェクト `Fs` の形です。

```onsa
pub blocking effect Fs {
  fn read(path: Path) -> Result[Str, IoError]
  fn write(path: Path, data: Str) -> Result[(), IoError]
}

pub fn load(path: Path) -> Result[Str, IoError] uses {Fs} {
  Fs.read(path)
}
```
{: .unchecked}

- 操作は `Fs.read(path)` のように、エフェクトの名前と `.` で呼びます。
- `uses {...}` はエフェクトの集合で、書く順序は意味を持ちません。
- `blocking` は、ブロックしうる操作（システムコール、ロック、待機）を持つエフェクトの印です。関数がブロックしうるのは、`uses` に `blocking` のエフェクトを含むときだけです。

標準ライブラリのエフェクトは、次の表で全てです。

| エフェクト | 内容 | ブロックする | `rt` で使える |
|---|---|---|---|
| `Fs` | ファイルの入出力 | ○ | × |
| `Stdout`、`Stdin` | 標準の入出力 | ○ | × |
| `Clock` | 現在時刻の取得 | × | ○ |
| `Random` | 乱数 | × | ○ |
| `Log` | ログ | × | ○ |
| `Alloc` | ヒープの確保と解放 | × | × |
| `Block` | C の関数がブロックすることの主張（FFI 用） | ○ | × |

「`rt` で使える」は、[リアルタイム（rt）]({{ '/tour/rt/' | relative_url }})の関数の `uses` に書けるかどうかです。ブロックするかどうかがシグネチャで分かるので、ブロックできない環境（ブラウザのメインスレッド、AudioWorklet など）へ持ち込める関数を、シグネチャだけで判断できます。

## handler

`handle { ... } with ハンドラ` は、ブロックの中で使うエフェクトの操作を、handler で処理します。次の例は、ファイルを読んで行数を数える関数を、本物のファイルを使わずにテストしています（仕様 §17.2 の例）。

```onsa
use std.fs.{Fs, Path, IoError}
use std.text.count_lines

pub enum ConfigError: PartialEq + Eq + Show {
  Io(IoError),
  Empty,
}

pub fn line_count(path: Path) -> Result[U64, ConfigError] uses {Fs, Alloc} {
  let text = Fs.read(path).map_err(ConfigError.Io)?
  if text.len() == 0 {
    return Err(ConfigError.Empty)
  }
  Ok(count_lines(text))
}

handler empty_fs: Fs {
  fn read(_: Path) -> Result[Str, IoError] { Ok("") }
  fn write(_: Path, _: Str) -> Result[(), IoError] { Ok(()) }
}

test "empty file is an error" {
  let r = handle { line_count(Path.new("x.txt")) } with empty_fs
  assert r == Err(ConfigError.Empty)
}
```
{: .unchecked}

- handler は、エフェクトの操作を全て実装したものです。`handle` の中で `Fs.read` を呼ぶと、`empty_fs` の `read` が呼ばれます。
- handler は **末尾再開のみ** です。各操作は値を返して呼び出し元に戻るだけで、継続の捕捉や、操作からの脱出はありません。そのため、handler は隠れた引数として渡す関数の表にでき、静的に決まる場合は余分なコストがかかりません。どの変換先の言語でも、関数ポインタかクロージャがあれば表せます。
- 時刻（`Clock`）や乱数（`Random`）もエフェクトなので、テストでは handler を差し替えるだけで結果が決定的になります。`test` の本体では、テストランナーが `Alloc` と、テストの名前から決めた種の `Random` を与えます。

> Rust/C++ との比較
>
> Rust や C++ で同じことをするには、ファイルシステムを表す trait やインタフェースを作り、引数で持ち回すことになります（依存性の注入）。Onsa ではエフェクトがその役を担い、どのエフェクトを使うかがシグネチャに出ます。Koka や OCaml 5 のエフェクト handler と違い、継続を捕まえることはできません。
{: .compare}

## エフェクト行の多相

関数を引数に取る関数は、渡された関数のエフェクトをそのまま引き継げます。`[...]` の中の小文字で始まる名前（`e`）は、エフェクトの集合を表す変数です。

```onsa
pub fn map[T, U, e](xs: Array[T], f: fn(T) -> U uses {e}) -> Array[U] uses {Alloc, e} { ... }
```
{: .unchecked}

`map` は、`f` が使うエフェクト `e` に加えて、結果の `Array` を作るための `Alloc` を使います。

## Alloc の handler: 作業領域の上で確保する

`Alloc` も handler で処理できます。標準ライブラリの `arena` は、呼び出し側が渡した作業領域の上でヒープの確保を行います。これを使うと、ヒープを使う関数を、ヒープの無いターゲットでも呼べます。

```onsa
use std.mem.arena

const N: U32 = 1024

/// 一時的な Buf を使って倍音テーブルを作る（ヒープを使う）
fn harmonics() -> [F32; N] uses {Alloc} {
  var tmp: Buf[F32] = Buf.zeroed(N)
  for i in 0 ..< N {
    tmp[i] = 1.0 / F32.round_from(i + 1)
  }
  var out: [F32; N] = [0.0; N]
  for i in 0 ..< N {
    out[i] = tmp[i]
  }
  out
}

/// 呼び出し側が渡した作業領域の上で harmonics を実行する。ヒープの無いターゲットでも呼べる
pub fn harmonics_in(inout scratch: Span[U8]) -> [F32; N] {
  handle { harmonics() } with arena(inout scratch)
}
```
{: .unchecked}

`harmonics_in` のシグネチャには `Alloc` がありません。`Alloc` を処理する `handle` には、作業領域の上の値を外へ持ち出せないようにする規則があります。

- 結果の型は Copy の値でなければならない
- 本体の中では、外側にあるヒープの値を読むことしかできない
- 本体は、処理される `Alloc` 以外のエフェクトを使えない

作業領域が尽きると panic します。

## main とターゲット

実行ファイルの入口 `main` も、使うエフェクトを `uses` に書きます。

```onsa
pub fn main() -> Result[(), AppError] uses {Fs, Stdout, Alloc} { ... }
```
{: .unchecked}

`main` のエフェクトは、ビルドのターゲットが与えなければなりません。ターゲットが与えるエフェクトは、マニフェスト `onsa.toml` の `provides` に書きます。

```toml
[targets.cli]
kind = "exe"
platform = "macos-arm64"
provides = ["Fs", "Stdout", "Clock", "Alloc"]
```

ターゲットが与えないエフェクトを `main` が使うと、ビルドの誤りになります。ヒープの無いターゲットは `Alloc` を与えないので、その `main` は `Alloc` を使えません（「[目標]({{ '/goals/' | relative_url }})」のページのマニフェストの例も参照してください）。

> この版のコンパイラについて
>
> 現在のコンパイラ（第 1 期）が扱えるエフェクトは `Alloc` だけです。エフェクトの宣言、`Alloc` 以外のエフェクト、handler、エフェクト行の変数は第 2 期で実装します。この章の点線の枠の例は、仕様の例をもとにしたもので、まだコンパイラで検査していません。
{: .note}
