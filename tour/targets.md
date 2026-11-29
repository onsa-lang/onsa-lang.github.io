---
title: メモリ・ターゲット・export
permalink: /tour/targets/
chapter: targets
lead: Onsa のプログラムがメモリをどこに置くかと、同じソースを C のホスト、ヒープの無い組込み機器、プラグインへ組み込む仕組みを紹介します。
---

## 値の置き場所

Onsa の値は、次の三つのどこかに置かれます。

| 置き場所 | 置かれるもの | 大きさが決まる時期 |
|---|---|---|
| 静的（読み取り専用） | `const`、補間の無い文字列のリテラル | コンパイル時 |
| 値 | Copy の値、固定長の配列、struct、flow の状態 | コンパイル時 |
| ヒープ | `Str` や `Array` などの Shared の値、`Buf` | 実行時 |

「値」に置かれるものは、持ち主の場所（スタック、他の値の中、静的な領域）にそのまま入ります。ヒープを使うのは Shared の値と `Buf` だけで、それらを作ること・捨てることは、エフェクト `Alloc` として関数のシグネチャに出ます。

```onsa
/// ヒープに n 個の 0 を並べた作業用のバッファを作る
pub fn make_scratch(n: U32) -> Buf[F32] uses {Alloc} {
  Buf.zeroed(n)
}

/// 固定長の配列は値なので、ヒープを使わない
pub fn make_table() -> [F32; 4] {
  [0.0, 0.25, 0.5, 0.75]
}

test "scratch has n samples" {
  let b = make_scratch(256)
  assert b.len() == 256
  assert make_table()[2] == 0.5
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

借用して読むだけのときや、Copy の値と flow の状態を作って捨てるときは、`Alloc` は要りません。

> Rust/C++ との比較
>
> C++ の `new` や `std::vector`、Rust の `Box` や `Vec` は、どの関数がヒープを使うかを型に出しません。Onsa では、ヒープを使う関数はシグネチャの `uses {Alloc}` で分かり、呼び出し元にも伝わります。
{: .compare}

## ヒープの無いターゲット

ビルドの対象（ターゲット）は、与えるエフェクトを `provides` に並べます。`Alloc` を与えないターゲットでは、入口（export する関数や `main`）のシグネチャに `Alloc` があると、ビルドが誤りになります。この検査はシグネチャだけで済みます。

```text
table.onsa:2:8: error[E0610]: the exported function `table.table_size` uses `Alloc`, which the target does not provide (§14.2)
  pub fn table_size(n: U32) -> U32 uses {Alloc} {
         ^^^^^^^^^^
```
{: .output}

flow はもともとヒープを使わないので、ヒープの無いターゲットでもそのまま使えます。

## flow の状態の大きさと配置

flow の状態の大きさは、コンパイル時に決まります。「[flow]({{ '/tour/flow/' | relative_url }})」の章の `echo` は、2 秒分の遅延線を持つので約 384 KB です。

```text
  pub struct echo.State  // Affine; size 384024, bulk 0, align 4
    line.buf: 384004 bytes, align 4, fast  // offset 12
    line.w: 4 bytes, align 4, fast  // offset 384016
```
{: .output}

組込み機器では、速い内部 SRAM と、大きいが遅い外部 SDRAM を使い分けます。Onsa では状態を二つの領域に分けられます。

- **fast**: 既定の領域。スカラや短い遅延線を置きます。
- **bulk**: `@mem(bulk)` を付けた遅延線だけを置きます。外部 SDRAM などに置く想定です。

```onsa
const MAX_ECHO: U32 = 96000 // 48 kHz で 2 秒

@export
pub flow echo(
  x: F32 at sample,
  @param(min: 0.01, max: 1.0, default: 0.3, unit: "s")
  time: F32 at block,
  @param(min: 0.0, max: 0.95, default: 0.5)
  feedback: F32 at block,
) -> F32 at sample {
  let d = time * sample_rate() // block（サンプル数）
  @mem(bulk) let line = vdelay~(^y, d, MAX_ECHO)
  let y = x + feedback * line
  y
}
```
{: .unchecked}

二つの領域に分けるのは、ターゲットで `memory.bulk = true` としたときだけです。そうでないターゲット（ホストやプラグイン）では `@mem(bulk)` は無視され、全てが fast に入ります。どの遅延線を bulk に置くかは書き手が決め、大きさで自動に振り分けることはしません。各領域の大きさは C のヘッダの定数に出ます。

スタックについても、上限を計算できるようにしています。`rt` の関数は再帰しないので、export した flow の `process` が使うスタックの最大量はコンパイル時に求まります（報告する `onsa audit --stack` は予定）。

## パッケージとターゲット

`onsa.toml` のあるディレクトリが一つのパッケージで、その下の `.onsa` ファイルがそれぞれモジュールになります。ビルドの対象は、マニフェスト `onsa.toml` の `[targets.<名前>]` に並べます。次は、仕様に載っているマニフェストの例からの抜粋です。

```toml
[targets.cli]
kind = "exe"
platform = "macos-arm64"
fp = "strict"
provides = ["Fs", "Stdout", "Clock", "Alloc"]

[targets.plugin]
kind = "clap"
platform = "macos-arm64"
fp = "strict"
provides = ["Alloc"]

[targets.web]
kind = "source"
lang = "js"             # 移植可能な核だけを変換する

[targets.daisy]
kind = "staticlib"
platform = "thumbv7em-none-eabihf"
fp = "strict-ftz"
provides = []           # ヒープ無し
panic = "reset"         # 本番用。デバッグ時は "trap"

[targets.daisy.memory]
bulk = true             # @mem(bulk) の遅延線を bulk 領域へ
```

| キー | 意味 |
|---|---|
| `kind` | 作るものの種類。`exe`、プラグイン（`clap`・`vst3`・`au`）、`wasm-worklet`、`staticlib`、`source`（他の言語のソース） |
| `platform` | ターゲットのトリプル。`"host"` はコンパイラが動く機械 |
| `fp` | 浮動小数のプロファイル（下記） |
| `provides` | ターゲットが与えるエフェクト。ヒープ（`Alloc`）も含め、与えるものを全て書く |
| `panic` | panic したときの動き。`"poison"`（その呼び出しの出力を 0 にし、`reset` まで無音）、`"trap"`（デバッガで止める）、`"reset"`（機器をリセット）、`"halt"`（停止） |

この版のコンパイラが作れるのは、ホスト向けの `staticlib` と、C のソース（`kind = "source"`、`lang = "c"`）です。未対応の設定は、黙って無視せずに誤りにします。上の `daisy` の形のターゲットをビルドすると、次のようになります。

```text
onsa.toml:18:8: error[E0200]: this version does not support `kind = "staticlib"` for a platform other than the host (`thumbv7em-none-eabihf`)
  kind = "staticlib"
         ^^^^^^^^^^^
  note: `kind = "source"` with `lang = "c"` gives the C sources for any platform
  note: the host is `"host"`, or its triple written letter for letter: `aarch64-apple-darwin`
onsa.toml:20:6: error[E0200]: this version does not support `fp = "strict-ftz"` (only `strict`)
  fp = "strict-ftz"
       ^^^^^^^^^^^^
```
{: .output}

## `target` 宣言: `#if` の代わり

オーディオの入出力のように、ターゲットごとに実装が変わるものは、`target` 宣言で書きます。宣言は共通のソースに置き、実装はターゲットごとに別のモジュールで与えます。

```onsa
// audio/device.onsa
target type Device
target fn open(sample_rate: F32) -> Result[Device, DeviceError]
target rt fn read_input(inout d: Device, inout buf: Span[F32])
```
{: .unchecked}

どのモジュールが実装するかは、マニフェストの `bind` で割り当てます（仕様の例）。

```toml
[targets.daisy.bind]
"audio.device" = "daisy_hal.audio"
```

実装のモジュールは、同じ名前と同じシグネチャ（`rt` とエフェクト行を含む）の宣言を持たなければならず、これは検査されます。ソースの中に `#if` や `cfg` が無いので、**ソースの意味はターゲットによって変わりません**。この版では、std の外の `target` 宣言にはまだ対応していません。

> Rust/C++ との比較
>
> C/C++ の `#ifdef` や Rust の `#[cfg(...)]` は、ターゲットごとに違うソースをコンパイルします。どのターゲットでもソースの検査が同じになるように、Onsa は条件付きのコンパイルを持たず、OCaml/dune の virtual library と同じく「宣言と、ターゲットごとの実装」に分けます。
{: .compare}

## 浮動小数のプロファイル

| プロファイル | 内容 | 結果の一致 |
|---|---|---|
| `strict`（既定） | IEEE 754、最近接偶数への丸め、FMA への縮約なし、再結合なし、非正規化数あり | IEEE の演算は、全てのターゲットと変換先でビット単位で一致 |
| `strict-ftz` | `strict` に加えて、非正規化数を 0 として扱う | 同じアーキテクチャの間で一致 |
| `relaxed` | FMA への縮約と再結合を許す（ベクトル化のため） | 保証しない |

- `strict-ftz` は、帰還のある処理（フィルタ、リバーブ、遅延）のためのものです。入力が止まると信号が非正規化数の範囲まで減衰し、CPU によっては演算が大きく遅くなります。失うのは約 −760 dB より小さい値だけです。
- `relaxed` はターゲット全体には指定できず、関数や flow ごとに `@fp(relaxed)` を付けます。付けた箇所は `onsa audit` で一覧にできます（予定）。
- この版のコンパイラは `strict` だけに対応しています。

> Rust/C++ との比較
>
> C/C++ の `-ffast-math` はファイルやプログラム全体の精度を緩め、結果が変換先やコンパイラで変わります。Onsa の既定はビット一致を約束する `strict` で、緩める範囲は `@fp(relaxed)` を付けた関数と flow の呼び出しの中に限られます。
{: .compare}

## C から使う: `@export`

flow に `@export` を付けると、C の ABI に出されます。C の名前の頭は、マニフェストの `[export]` の `prefix` で決めます。次は、仕様の §17.5 の例をリポジトリの `examples/voice_host` でビルドしたものです。「[flow]({{ '/tour/flow/' | relative_url }})」の章の `voice` を、ホスト向けの静的ライブラリにして、C のプログラムから呼びます。

```toml
[package]
name = "voice"
edition = "2026"

[export]
prefix = "voice_"

[targets.host]
kind = "staticlib"
platform = "host"
fp = "strict"
provides = []
```

```sh
onsa build --target host
cc -std=c11 -O2 -ffp-contract=off -fno-fast-math host.c -Itarget/host -Ltarget/host -lonsa_voice -o voice_host -lm
```

`onsa build` は、C のソース、ヘッダ、静的ライブラリを `target/host/` に出します。生成されたヘッダ `voice_voice.h` の中心部分です。

```c
#define VOICE_VOICE_SIZE      92   /* bytes of the fast region (spec §12.4) */
#define VOICE_VOICE_BULK_SIZE 0   /* bytes of the bulk region */
#define VOICE_VOICE_ALIGN     4
#define VOICE_VOICE_PARAM_COUNT 4

typedef struct voice_voice voice_voice;   /* the state (fast region); opaque */
typedef struct voice_voice_params { float f0; float vowel_f1; float vowel_f2; float gain; } voice_voice_params;

int  voice_voice_init(voice_voice* s, void* bulk, float sample_rate);
void voice_voice_reset(voice_voice* s);   /* clears `_poisoned`; no effect on an uninitialized instance */
void voice_voice_params_default(voice_voice_params* p);
int  voice_voice_process(voice_voice* s, const voice_voice_params* p, float* out, uint32_t frames);
extern const onsa_param_info voice_voice_param_info[4];
```
{: .output}

C の側（`host.c` の抜粋）は、状態のメモリをヘッダの定数で確保して渡します。ヒープも、スタック上の大きな値も使いません。このプログラムは 1 秒分の音を WAV に書き出します。

```c
#include "voice_voice.h"

static _Alignas(VOICE_VOICE_ALIGN) uint8_t voice_mem[VOICE_VOICE_SIZE];
static voice_voice* voice;
static voice_voice_params params;

void setup(void) {
  voice = (voice_voice*)voice_mem;
  if (voice_voice_init(voice, NULL, 48000.0f) != 0) { /* BULK_SIZE が 0 なので NULL */
    return;                                             /* init が panic した。使い始めない */
  }
  voice_voice_params_default(&params);
}

void audio_callback(const float* const* in, float* const* out, size_t frames) {
  (void)in;
  voice_voice_process(voice, &params, out[0], (uint32_t)frames);
}
```

- 状態の型 `voice_voice` は中身を見せない型で、大きさと整列だけが定数で分かります。
- `@param` のメタデータは `voice_voice_param_info` の表に出ます。プラグインのラッパーやホストの UI はこれを読みます。
- `voice_voice_params_default` は、`@param` の `default` の値で `Params` を埋めます。

> Rust/C++ との比較
>
> C++ でライブラリを配るときは、クラスの大きさや配置を ABI として保ち続けるのが難しく、内部の変更が利用者の再コンパイルを強います。Onsa の export では、状態は中身を見せない型で、必要な大きさがヘッダの定数で渡ります。メモリの確保は呼び出す側が行うので、ヒープの無い機器でも静的な領域に置けます。
{: .compare}

## C の関数を呼ぶ: `extern "C"`

C のライブラリは `extern "C"` のブロックで宣言して呼びます。仕様の例です。

```onsa
extern "C" lib "fastconv" {
  type FcRaw // 不透明型
  fn fc_new(ir: Span[F32], block: U32) -> Ptr[FcRaw] uses {Alloc}
  rt fn fc_process(h: Ptr[FcRaw], input: Span[F32], inout output: Span[F32])
  fn fc_free(h: Ptr[FcRaw]) uses {Alloc}
}

pub struct Conv {
  priv h: Ptr[FcRaw],
}

impl Drop for Conv {
  fn drop(move self) uses {Alloc} {
    unsafe { fc_free(self.h) }
  }
}

impl Conv {
  pub fn new(ir: Span[F32], block: U32) -> Conv uses {Alloc} {
    Conv { h: unsafe { fc_new(ir, block) } }
  }

  pub rt fn process(inout self, input: Span[F32], inout output: Span[F32]) {
    unsafe { fc_process(self.h, input, inout output) }
  }
}
```
{: .unchecked}

- extern の関数に書いたエフェクト行と `rt` は、コンパイラが確かめられない **主張** です。C の側がヒープを使うなら `uses {Alloc}`、ブロックするなら `uses {Block}` と書きます。こうした主張は `onsa audit` で一覧にして、人間が監査します（予定）。
- `Ptr[T]` を受け渡す関数は、`unsafe { }` の中でしか呼べません。上の `Conv` のように、安全な型で包んで使います。`Conv` を捨てるときに `Drop` が C の解放の関数を呼びます。この破棄は `Alloc` を要するので、`rt` の関数の中では起きません。
- この版のコンパイラは、`extern` のブロックと `unsafe` にまだ対応していません。

## プラグイン

ターゲットの `kind` を `clap`・`vst3`・`au` にすると、export した flow の C の API を呼ぶラッパーを生成し、プラグインの束（`.clap` など）まで作ります。プラグインにする flow は、マニフェストの `[[plugin]]` に書きます。次は、仕様のキーの一覧に沿って書いた例です。

```toml
[[plugin]]
flow = "echo.echo"
id = "org.example.echo"
name = "Echo"
vendor = "Example"
version = "0.1.0"
category = "effect"
```

`category` は `instrument`・`effect`・`note-effect` のどれかで、プラグインとしての分類（音源か、音のエフェクトか）です。ホストに見せるパラメータは `@param` から作られ、プラグインの状態の保存もパラメータの値で行います。この版のコンパイラはプラグインの種類のターゲットにまだ対応しておらず（`kind = "clap"` は E0200）、CLAP から実装する計画です。
