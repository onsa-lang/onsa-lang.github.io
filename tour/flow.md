---
title: flow（信号処理）
permalink: /tour/flow/
chapter: flow
lead: flow は、サンプルごとに値が流れる信号処理のノードです。フィルタやオシレータを、名前の付いた式の並びとして書きます。
---

## 考え方

flow は **同期データフロー**（Lustre や SCADE の系統）のノードです。FAUST と同じく、次の性質を持ちます。

- 状態は遅延にだけ現れる
- 結線の誤りはコンパイル時に落ちる
- タイトなループに変換される
- 状態の大きさがコンパイル時に決まる

ただし FAUST と違って point-free ではなく、**全ての信号に名前があります**。

flow の本体は、1 サンプルごとに評価される関数の本体と同じ形で書きます。fn の本体と違うのは次の 3 点だけです。

1. 遅延（`prev~` など）で、信号の **過去の値** を参照できる
2. 値が **レート**（どのクロックで変わるか）を持つ
3. flow の呼び出し `f~(...)` が、**状態を持つインスタンス** を作る

## 最初の flow

一次のローパスフィルタです。

```onsa
pub flow one_pole(x: F32 at sample, p: F32 at block) -> F32 at sample {
  let y = (1.0 - p) * x + p * prev~(^y)
  y
}
```

- 入力は `名前: 型 at クロック` と書きます。`x` はサンプルごとに変わる入力、`p` はブロック（`process` の呼び出し）ごとに変わる入力です。
- 出力は `-> 型 at クロック` です。
- 本体は `let` の並びと、最後の式（出力）です。`var` や代入、`for` は書けません。
- `prev~(^y)` は、`y` の 1 サンプル前の値です。最初のサンプルでは 0 になります。

この章の例のうち `use` の無いものは、その前の例と同じモジュールに置いたものです。

## 遅延と帰還

### 名前は上から順に定義する

flow の本体では、名前は上から順に定義します。まだ定義していない名前（自分自身を含む）を読むには、遅延の最初の引数の中で `^名前` と書きます。これを **帰還の参照** と呼びます。

`^` の印があるので、信号の閉路（発振や不安定が起きうる場所）を読み手が見落としません。また、遅延を通らない閉路（瞬時のループ）は書けないので、因果性の検査は名前の順序の検査になります。

`^` を書き忘れると、`^` を足す修正候補の付いた誤りになります。

```text
one_pole.onsa:2:37: error[E0801]: `y` is defined below; names are defined from the top, and a later `let` is read as `^y` in the first argument of `prev~` / `delay~` / `vdelay~` (§11.2)
    let y = (1.0 - p) * x + p * prev~(y)
                                      ^
  fix: read the past value with `^`
    one_pole.onsa:2:37: insert `^`
  note: one_pole.onsa:2:3: defined here
```
{: .output}

### 組込みの遅延

| 書き方 | 意味 |
|---|---|
| `prev~(e)`、`prev~(e, init)` | 1 サンプルの遅延。最初のサンプルは `init`（省くと型の既定値で、数値なら 0） |
| `delay~(e, N)` | N サンプルの遅延。`N` はコンパイル時の定数で 2 以上 |
| `vdelay~(e, d, MAX)` | 長さ `d` が変わる遅延（線形補間）。`MAX` は最大の長さで、コンパイル時の定数 |

遅延の長さはサンプルの数で数えます。時間で決まる長さは、組込みの `sample_rate()` から計算します。

```onsa
use std.dsp.test.impulse

const MAX_ECHO: U32 = 96000 // 48 kHz で 2 秒

pub flow echo(x: F32 at sample, time: F32 at block, feedback: F32 at block) -> F32 at sample {
  let d = time * sample_rate() // block（サンプル数）
  let line = vdelay~(^y, d, MAX_ECHO)
  let y = x + feedback * line
  y
}

test "echo repeats the impulse" {
  let o = echo.render(echo.Params { time: 0.01, feedback: 0.5 }, impulse(1000), 48000.0)
  assert o.out[0] == 1.0
  assert o.out[480] == 0.5
}
```

遅延線の長さ `MAX_ECHO` はコンパイル時の定数なので、`echo` の状態の大きさ（この例では約 384 KB）もコンパイル時に決まります。ヒープは使いません。

> FAUST との比較
>
> FAUST の `~` は、暗黙に 1 サンプルの遅延を入れる帰還の演算子です。Onsa の `~` も「状態を持つものを作り、進める」印で、意味の向きは同じです。ただし遅延は、閉路を切る位置に書き手が `prev~` で置きます。
{: .compare}

## レート

値には、どのクロックで変わるかという **レート** があります。レートは型ではなく、入出力の宣言と式に `at` で付けます。

| クロック | 意味 | 評価の時期 |
|---|---|---|
| （定数） | `const` とリテラル | コンパイル時 |
| `init` | 初期化のときに決まる値 | 初期化のときに 1 回 |
| `block` | ブロックごとの値 | `process` の呼び出しごとに 1 回 |
| `sample` | サンプルごとの値 | サンプルごと |

このほかに、イベントごとのクロック（`event`）と `sample` の N 刻みに 1 回のクロック（`sample / N`）、および `sample` の 1 刻みに N 回のクロック（`sample * N`）があります。

式のレートは、使う値のうち最も速いクロックで決まり、**式はそのクロックでだけ評価されます**。次の二極レゾネータでは、`r`、`w`、`b1`、`b2` が `block` の入力と `sample_rate()` だけから計算されるので、ブロックごとに 1 回だけ計算されます。係数をいつ計算し直すかを、書き手が管理する必要はありません。

```onsa
use std.math.{exp, cos}
use std.dsp.test.{impulse, energy}

/// 二極レゾネータ。極は r·e^{±jw} にあり、bw > 0 なら |r| < 1 で安定。
/// 入力に (1 - r) を掛けて、ピークのゲインをおおよそ正規化する。
pub flow resonator(x: F32 at sample, fc: F32 at block, bw: F32 at block) -> F32 at sample {
  let r = exp(-(F32.PI * bw) / sample_rate()) // block
  let w = (2.0 * F32.PI * fc) / sample_rate() // block
  let b1 = 2.0 * r * cos(w)                   // block
  let b2 = r * r                              // block
  let y1 = prev~(^y)                          // sample: ^y は下で定義される y（帰還）
  let y2 = prev~(y1)                          // sample
  let y = (1.0 - r) * x + b1 * y1 - b2 * y2   // sample: y[n] = g·x + b1·y[n-1] − r²·y[n-2]
  y
}

test "resonator decays" {
  let o = resonator.render(resonator.Params { fc: 500.0, bw: 100.0 },
                           impulse(48000), 48000.0)
  assert energy(o.out, 47000, 48000) < 1.0e-12
}
```

同じように、`init` の入力だけから計算する値は、初期化のときに 1 回だけ計算されます。

```onsa
/// block の値を、時定数 time 秒の一次遅れでサンプルごとに滑らかにする
pub flow smooth(x: F32 at block, time: F32 at init) -> F32 at sample {
  let a = exp(-1.0 / (time * sample_rate())) // init: init で 1 回
  let y = x + a * (prev~(^y) - x)
  y
}
```

- 遅いクロックの値は、速いクロックの式でそのまま読めます（次に変わるまで同じ値が続きます）。定数は、どのクロックにも昇格します。
- 速いクロックの値を遅いクロックで使うには、変換の flow が要ります（ダウンサンプリングなど。この章では扱いません）。
- `e at sample` のように書くと、式のクロックを明示的に速いほうへ昇格できます。

> C++ との比較
>
> C++ で同じフィルタを書くと、係数の計算をブロックの頭に置くか、サンプルのループの中に置くかを、手で書き分けることになります。パラメータが変わったときの再計算の漏れも起きがちです。Onsa ではレートから評価の時期が決まり、どの値がどの時期に計算されるかはコメントではなく規則で決まります。
{: .compare}

## インスタンス

### `~` の付く呼び出し

flow の中で別の flow を呼ぶには、`saw~(f0)` のように `~` を付けます。呼び出しの位置ごとに、独立した状態を持つインスタンスが作られます。

```onsa
use std.math.floor

/// 素朴なのこぎり波（エイリアシングあり。例示用）
pub flow saw(f0: F32 at block) -> F32 at sample {
  let phase = wrap01(prev~(^phase) + f0 / sample_rate())
  2.0 * phase - 1.0
}

pub rt fn wrap01(x: F32) -> F32 {
  x - floor(x)
}

@export
pub flow voice(
  @param(min: 20.0, max: 2000.0, default: 110.0, unit: "Hz", scale: "log")
  f0: F32 at block,
  @param(min: 200.0, max: 1200.0, default: 700.0, unit: "Hz")
  vowel_f1: F32 at block,
  @param(min: 600.0, max: 3000.0, default: 1220.0, unit: "Hz")
  vowel_f2: F32 at block,
  @param(min: 0.0, max: 1.0, default: 0.5)
  gain: F32 at block,
) -> F32 at sample {
  let src = saw~(f0)
  let f1 = resonator~(src, vowel_f1, 80.0) // 80.0: 定数から block へ昇格
  let f2 = resonator~(src, vowel_f2, 120.0)
  (f1 + f2) * smooth~(gain, 0.01)
}
```

`voice` の中で、`~` の付いた `saw`、`resonator`、`smooth` は状態を持つインスタンスで、`resonator` の二つの呼び出しはそれぞれ別の状態を持ちます。`wrap01`、`exp`、`floor` は状態を持たない関数で、点ごとに適用されます。呼び出しの形だけで区別できます。

flow を `~` 無しで呼ぶと、`~` を足す修正候補の付いた誤りになります。

```text
two_saws.onsa:7:3: error[E0811]: `saw` is a flow; calling it creates a stateful instance and needs `~` (§2.6)
    saw(f0) + saw~(f0 * 2.0)
    ^^^^^^^
  fix: add `~`
    two_saws.onsa:7:6: insert `~`
```
{: .output}

flow の本体から呼べる関数は、エフェクトを持たない関数だけです。エフェクトを持たない `rt fn` はどのクロックでも呼べます。`rt` でない関数は、引数が `init` 以下のクロック（初期化のときに 1 回だけ評価される）のときだけ呼べます。

### 分岐: `if` と `if~`

普通の `if` は、取られた枝だけを評価します。そのため、枝の中にインスタンスを置くと、取られなかったサンプルで状態が進まず、意味が曖昧になります。Onsa ではこれを誤りにします。

```text
bypass.onsa:7:15: error[E0811]: a flow instance, a delay or a `par~` cannot be in a branch of `if` / `match`, evaluated on the samples that take it only (§11.5)
    if use_lp { one_pole~(x, p) } else { x }
                ^^^^^^^^^^^^^^^
  fix: write `if~`, which evaluates every branch
    bypass.onsa:7:5: insert `~`
  fix: compute it on every sample in a new `let one_pole_0` before this statement
    bypass.onsa:7:3: insert `let one_pole_0 = one_pole~(x, p)␊  `
    bypass.onsa:7:15: replace `one_pole~(x, p)` with `one_pole_0`
```
{: .output}

`if~` は、全ての枝を評価して全ての状態を進めてから、一つを選びます（FAUST の `select2` と同じ）。

```onsa
pub flow bypass(x: F32 at sample, use_lp: Bool at block, p: F32 at block) -> F32 at sample {
  if~ use_lp { one_pole~(x, p) } else { x }
}
```

### 複製: `par~`

`par~ i in a ..< b { e }` は、`e` を並べて配列を作ります。中の flow の呼び出しは、複製ごとに別のインスタンスになります。

```onsa
use std.math.sum

const UNISON: U32 = 4

pub flow unison(f0: F32 at block, detune: F32 at block) -> F32 at sample {
  let saws = par~ i in 0 ..< UNISON {
    saw~(f0 * (1.0 + detune * spread(i, UNISON)))
  }
  sum(saws) * 0.25
}

/// 0 ..< n を [-0.5, 0.5] に等間隔に並べる
pub rt fn spread(i: U32, n: U32) -> F32 {
  F32.round_from(i) / F32.round_from(n - 1) - 0.5
}
```

`par~ i in 0 ..< N` は FAUST の `par(i, N, e)` と同じ意味です。状態を持つものを含まない複製は、`~` の無い `par` で書きます（`if` と `if~` と同じ書き分けです）。

## 生成される型と関数

`flow voice(...)` を宣言すると、コンパイラは名前空間 `voice` に型と関数を生成します。`onsa interface` で確かめられます（`voice` の部分の抜粋）。

```text
  pub struct voice.State  // Affine; size 92, bulk 0, align 4
    src: 16 bytes, align 4, fast  // offset 0
    f1: 28 bytes, align 4, fast  // offset 16
    f2: 28 bytes, align 4, fast  // offset 44
    _out.smooth_0: 16 bytes, align 4, fast  // offset 72
    _poisoned: 1 bytes, align 1, fast  // offset 88
    _initialized: 1 bytes, align 1, fast  // offset 89
  pub struct voice.Params  // Copy; size 16, align 4
    f0: F32  // offset 0
    vowel_f1: F32  // offset 4
    vowel_f2: F32  // offset 8
    gain: F32  // offset 12
  pub struct voice.Rendered  // Affine
    out: Buf[F32]
  pub fn voice.init(sample_rate: F32) -> voice.State
  pub rt fn voice.reset(inout s: voice.State)
  pub rt fn voice.process(inout s: voice.State, params: voice.Params, inout output: Span[F32])
  pub fn voice.render(params: voice.Params, frames: U32, sample_rate: F32) -> voice.Rendered uses {Alloc}
```
{: .output}

| 名前 | 内容 |
|---|---|
| `voice.State` | 状態。固定サイズで、ヒープを使わない。フィールドの名前は `let` の名前から付く |
| `voice.Params` | `block` の入力を並べた struct |
| `voice.init` | 状態を作る |
| `voice.reset` | 状態を初めに戻す |
| `voice.process` | 1 ブロック分を処理する。`rt` の関数 |
| `voice.render` | 決まった長さを一度に処理して、結果を `Buf` で返す。テストや書き出し用で、ヒープを使う（`uses {Alloc}`） |

fn の世界からは、この型と関数を通して flow を使います。`process` は `rt` の関数なので、オーディオコールバックから呼べます。

```onsa
/// オーディオコールバックから呼ぶ（rt の関数から process を呼べる）
pub rt fn on_audio(inout st: voice.State, p: voice.Params, inout out: Span[F32]) {
  voice.process(inout st, p, inout out)
}
```

テストでは `render` を使います。

```onsa
test "saw stays in [-1, 1)" {
  let o = saw.render(saw.Params { f0: 440.0 }, 4800, 48000.0)
  for v in o.out {
    assert -1.0 <= v && v < 1.0
  }
}
```

> C++ との比較
>
> C++ でプラグインを書くと、状態の struct、初期化、パラメータの受け渡し、処理のループを手で書き、それらを整合させ続ける必要があります。Onsa では flow の宣言からそれらが生成され、状態の大きさとフィールドの配置は `onsa interface` で監査できます。
{: .compare}

## パラメータのメタデータ: `@param`

`block` の入力に `@param` を付けると、範囲・既定値・単位などのメタデータになります。

```onsa
use std.dsp.db_to_amp

pub flow gain(
  x: F32 at sample,
  @param(min: -60.0, max: 12.0, default: 0.0, unit: "dB")
  level: F32 at block,
) -> F32 at sample {
  x * db_to_amp(level)
}
```

メタデータは、IDE での試聴の UI、プラグインのラッパー、C の API のパラメータ表に使われます。`@export` を付けた flow は C の ABI に出され、状態の大きさと整列がヘッダの定数になります（「メモリ・ターゲット・export」の章で扱います）。

## この章で扱わなかったもの

- **イベント**: ノートの発音などを `notes: midi.Message at event` のような入力で受ける（仕様 §11.11）
- **マルチレート**: オーバーサンプリングや FFT を `.down~(N)`・`.up~(N)` と変換の flow で書く（仕様 §11.9）
- **インスタンスの修飾子**: `seq~(tick).when~(running).reset_if~(start)` のように、インスタンスの停止・再開・初期化を連鎖で書く（仕様 §11.10）

詳しくは[仕様の第 11 章]({{ site.onsa.spec }}/11-flow.md)を参照してください。
