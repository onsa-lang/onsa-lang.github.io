---
title: リアルタイム（rt）
permalink: /tour/rt/
chapter: rt
lead: オーディオのコールバックのように、決まった時間の中で終わらなければならない処理は、rt の関数として書きます。リアルタイムに呼んでよいことは、コンパイル時に検査されます。
---

## rt の関数

関数に `rt` を付けると、リアルタイムの文脈から呼んでよい関数であることが検査されます。

```onsa
use std.math.abs

pub rt fn soft_clip(x: F32) -> F32 {
  x / (1.0 + abs(x))
}

/// バッファの各サンプルを、ゲインを掛けてから soft_clip で歪ませる
pub rt fn drive(inout buf: Span[F32], gain: F32) {
  for i in 0 ..< buf.len() {
    buf[i] = soft_clip(buf[i] * gain)
  }
}

test "drive keeps samples in (-1, 1)" {
  var b: Buf[F32] = Buf.zeroed(3)
  b[0] = 1.0
  b[1] = -1.0
  drive(inout b, 100.0)
  assert b[0] < 1.0 && b[1] > -1.0 && b[2] == 0.0
  assert soft_clip(1.0) == 0.5
}
```

`rt fn` は次の規則で検査されます。

1. ヒープを確保・解放しない（`uses` に `Alloc` を書けない）
2. ブロックしない（`uses` に `blocking` のエフェクトを書けない）
3. `uses` に書けるのは、全ての操作が `rt` のエフェクト（標準のものでは `Clock`、`Random`、`Log`）だけ
4. `rt` でない関数を呼ばない（値の破棄で暗黙に呼ばれる `Drop` も含む）
5. 再帰しない（直接の再帰も、相互の再帰も）

1〜3 はシグネチャだけで決まり、4 と 5 は本体で検査されます。ループの回数の上限は検査しません（止まるかどうかは対象外です）。

再帰が無いので、`rt` の関数が使うスタックの上限は計算できます。flow から生成される `process` も `rt` の関数です。

## 規則に反したとき

`rt` の関数に `Alloc` を書くと、誤りになります。

```text
alloc_in_rt.onsa:1:44: error[E0902]: `rt fn` cannot have `Alloc` in its effect row (§10)
  pub rt fn scratch(n: U32) -> Buf[F32] uses {Alloc} {
                                             ^^^^^^^
```
{: .output}

`rt` でない関数を呼ぶと、呼んだ位置と、呼ばれた関数の宣言が示されます。

```text
on_audio.onsa:9:13: error[E0901]: this calls `decay`, which is not `rt`; an `rt` function calls only `rt` ones (§10 rule 4)
    out.fill!(decay(t))
              ^^^^^^^^
  note: on_audio.onsa:4:8: declared here without `rt`
```
{: .output}

再帰すると、呼び出しの循環が示されます。

```text
recursive.onsa:2:30: error[E0903]: `fact` calls itself: `rt` functions cannot recurse (§10); cycle: fact -> fact
    if n == 0 { 1 } else { n * fact(n - 1) }
                               ^^^^^^^^^^^
  note: recursive.onsa:1:11: recursion target declared here
```
{: .output}

## rt と関数の型

`rt` は関数の型の一部です（`rt fn(F32) -> F32`）。引数の型が `rt fn(...)` の位置には、`rt` の関数しか渡せません。逆に、`rt` の関数は `rt` でない関数の型の位置にも渡せます。高階関数を通しても、リアルタイムに呼べるかどうかは失われません。

- 標準ライブラリの数の関数（`std.math` の `exp`、`sin` など）と、数のメソッド（変換、検査付きの演算など）は、全て `rt` です。
- C の関数を呼ぶ `extern` の宣言に付けた `rt` は、コンパイラが確かめられない主張です。`onsa audit` が一覧にするので、人間が監査します。

> Rust/C++ との比較
>
> C++ でオーディオの処理を書くときは、「オーディオのスレッドでは確保もロックもしない」という決まりを、レビューで守ることが多いはずです。Clang の `[[clang::nonblocking]]` や `[[clang::nonallocating]]` は同じ種類の検査ですが、Onsa はそれを言語の型に組み込んでいます。Rust には同じ検査が言語に無く、実行時に確保を検出するライブラリなどで補います。
{: .compare}

## 実行の文脈とスレッド

Onsa は **スレッドを作りません**。プログラムが走る文脈（オーディオのコールバック、メインループ、割り込み、AudioWorklet、プラグインの GUI のスレッド）はターゲットが与え、Onsa はそれぞれの文脈で呼ばれる関数を書きます。

文脈の登録は、状態を `move` で、文脈の間で受け渡す値を `inout` で、各文脈で呼ばれる関数を引数で渡す呼び出しです。この呼び出しは、プログラムが終わるまで戻りません。次の例は、[flow の章]({{ '/tour/flow/' | relative_url }})の `voice` を、オーディオの装置で鳴らします（`next_params` は、イベントから次のパラメータを作る関数で、ここでは省いています）。

```onsa
use std.audio.device
use std.sync.Swap

pub fn main() -> Result[(), device.Error] {
  let st = voice.init(48000.0)
  let p0 = voice.Params { f0: 110.0, vowel_f1: 700.0, vowel_f2: 1220.0, gain: 0.5 }
  var params = Swap.new(p0) // 固定サイズの値。main のフレームに置かれる
  device.run(move st, inout params, on_audio, on_control)
}

rt fn on_audio(inout st: voice.State, params: Swap[voice.Params], inout out: Span[F32]) {
  voice.process(inout st, params.latest(), inout out)
}

fn on_control(inout params: Swap[voice.Params], ev: device.Event) {
  params.publish!(next_params(ev))
}
```
{: .unchecked}

`on_audio` はオーディオの文脈で呼ばれるので `rt` で、`on_control` は操作のイベントの文脈で呼ばれる普通の関数です。二つの文脈の間では、`Swap` で最新のパラメータを受け渡します。

文脈の間で値を受け渡す型は、`std.sync` にある次の三つです。どれも固定サイズの値で、作るのに `Alloc` は要りません。

| 型 | 内容 | `rt` の関数で使える操作 |
|---|---|---|
| `Spsc[T, N]` | 生産者と消費者が一つずつの、容量の決まったロックフリーのキュー | `push!`、`pop!` |
| `Atomic[T]` | ターゲットがロックフリーで扱える幅の値 | `load`、`store!`、`swap!` |
| `Swap[T]` | 三つのバッファで最新の値を受け渡す | `latest`（受け取る側）。送る側の `publish!` は `rt` でも `rt` でなくてもよい |

ブロックする同期の型（`Mutex` やチャネル）はありません。

> Rust/C++ との比較
>
> Rust や C++ では、スレッドを作り、`Mutex` や atomic で値を共有するのが普通です。Onsa が動く環境（プラグイン、マイコン、AudioWorklet）では、スレッドはホストやターゲットが用意するものなので、言語はスレッドを作らず、ロックフリーの受け渡しだけを持ちます。
{: .compare}

> この版のコンパイラについて
>
> 文脈の登録（`std.audio.device`）と同期の型（`std.sync`）は、まだ標準ライブラリにありません。点線の枠の例は仕様 §16 の例をもとにしたもので、まだコンパイラで検査していません。
{: .note}
