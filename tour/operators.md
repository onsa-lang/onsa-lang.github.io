---
title: 演算子
permalink: /tour/operators/
chapter: operators
lead: 演算子の強さは、数学と主要な言語で読み方が一致する組み合わせにだけ決めてあります。読み方が分かれる式には括弧を求めます。
---

## 演算子の群と強さ

二項演算子は **群** に分かれます。群どうしの強さ（結合の優先順位）は、数学と主要な言語で読み方が一致する組み合わせにだけ決めてあり、全体は一列に並ばない **部分順序** です。

| 群 | 演算子 | 同じ群の中の連鎖 |
|---|---|---|
| 乗法 | `*` `/`、ラップ `*%`、飽和 `*|` | 左結合で書ける |
| 剰余 | `%` | 左結合で書ける |
| 加法 | `+` `-`、ラップ `+%` `-%`、飽和 `+|` `-|` | 左結合で書ける |
| 比較 | `==` `!=` `<` `<=` `>` `>=` | 書けない（`a < b < c` は誤り） |
| 論理積 | `&&` | 書ける |
| 論理和 | `||` | 書ける |
| ビット | `&` `|` `^` `<<` `>>` | 同じ演算子だけ左結合で書ける（`a | b | c`） |

強さが決まっているのは次の組み合わせだけです。強いほうの式は、括弧なしで弱いほうの被演算子になれます。

- 乗法 > 加法 > 比較 > 論理積・論理和
- 剰余 > 比較

```onsa
const N: U32 = 8

fn groups(x: I32, y: I32, z: I32, w: U32, lo: I32, hi: I32, p: Bool, q: Bool, r: Bool, m: U32) -> Bool {
  let a = x + y - z         // 加法の連鎖
  let b = x + y * z         // x + (y * z)。乗法は加法より強い
  let c = (w + 1) % N       // 剰余と加法は混在できない（w + 1 % N は誤り）
  let d = lo <= x && x < hi // 比較は論理積より強い
  let e = (p && q) || r     // 論理積と論理和は混在できない
  let f = (m & 1) == 0      // ビットは他の群と混在できない
  a < b && c < N && d && e && f
}
```

この章の例のうち `use` の無いものは、その前の例と同じモジュールに置いたものです。

強さの決まっていない群を括弧なしで混ぜると誤り（E0010）になり、二通りの読み方がそれぞれ修正候補として示されます。

```text
logic.onsa:2:3: error[E0010]: `&&` and `||` have no strength between them: `p && q || r` reads as `(p && q) || r` or as `p && (q || r)` (§3.1)
    p && q || r
    ^^^^^^^^^^^
  fix: read it as `(p && q) || r`
    logic.onsa:2:3: insert `(`
    logic.onsa:2:9: insert `)`
  fix: read it as `p && (q || r)`
    logic.onsa:2:8: insert `(`
    logic.onsa:2:14: insert `)`
```
{: .output}

括弧を求めるのは、言語によって読み方が分かれるか、読み間違えやすい組み合わせです。

- `&&` と `||` の強さは読み間違えやすい。
- ビット演算の強さは言語で違う（C の `x & 1 == 0` は `x & (1 == 0)`、Go の `<<` は乗法と同じ強さ）。
- 剰余は、C 系の言語では乗法と同じ強さですが、数学の mod には決まった強さがありません。リングバッファの添字で `w + 1 % N` と書くと、C では `w + (1 % N)` になります。

> Rust/C++ との比較
>
> Rust や C++ では、`&&` は `||` より強く、`%` は `*` と同じ強さです。Onsa ではどちらも括弧が要ります。そのかわり、Onsa で検査を通った式は、括弧の付け方まで含めて Rust や C++ でも同じ意味に読めます。
{: .compare}

前置の演算子（`-`、`!`）は二項演算子より強く、後置（呼び出し、フィールド、添字、`?`）はさらに強く結合します。前置の `+` はありません。前置の演算子を重ねるときは `-(-x)` のように括弧で囲みます。

## 整数の演算

`+`、`-`、`*` の結果が型に収まらないと、ビルドの種類によらず **panic** します。符号なしの引き算が 0 を下回る場合も同じです。

```onsa
fn next_note(note: U8, step: U8) -> U8 {
  note + step
}

test "next note" {
  assert next_note(250, 12) == 6
}
```

```text
$ onsa test overflow.onsa
test overflow "next note" failed at overflow.onsa:2: integer overflow in `250 + 12` (U8)
0 passed, 1 failed
```
{: .output}

桁あふれを意図するときは、演算子で書き分けます。

| 書き方 | 意味 |
|---|---|
| `a +% b`、`a -% b`、`a *% b` | ラップ（2 の補数で回り込む）。panic しない |
| `a +| b`、`a -| b`、`a *| b` | 飽和（型の最小値と最大値に張り付く）。panic しない |
| `a.checked_add(b)` など | 溢れたら `None` を返す |

除算と剰余は次のとおりです。

- `a / b` は、ゼロの方向に切り捨てます。`a % b` の符号は `a` と同じです。`b` が 0 なら panic します。
- 床除算（負の数でも余りが 0 以上）は `div_euclid` と `rem_euclid` のメソッドで書きます。
- シフト `a << n` と `a >> n` の `n` は `U32` で、ビット幅以上なら panic します。`>>` は、符号付きでは算術シフト、符号なしでは論理シフトです。

```onsa
/// 位相の累積。U32 の 1 周を波形の 1 周期とする
pub rt fn advance(phase: U32, inc: U32) -> U32 {
  phase +% inc
}

/// 16 ビットの標本を足す。溢れたら上限か下限に張り付く
pub rt fn mix_i16(a: I16, b: I16) -> I16 {
  a +| b
}

test "wrapping and saturating" {
  assert advance(U32.MAX, 2) == 1
  assert mix_i16(30000, 10000) == I16.MAX
  assert mix_i16(-30000, -10000) == I16.MIN
}

test "division" {
  let a: I32 = -7
  assert a / 2 == -3
  assert a % 2 == -1
  assert a.div_euclid(2) == -4
  assert a.rem_euclid(2) == 1
}

test "checked" {
  let a: U8 = 250
  assert a.checked_add(10) == None
  assert a.checked_add(5) == Some(255)
}
```

> Rust/C++ との比較
>
> - C++ の符号付き整数の溢れは未定義動作で、Rust はリリースビルドで黙って回り込みます。Onsa は常に panic し、回り込みの意図は `+%` で書きます（Zig と同じ書き方です）。Rust の `wrapping_add` や `saturating_add` に当たるメソッドはなく、演算子が唯一の書き方です。
> - `I32.MIN % -1` は、Rust では panic しますが、Onsa では 0 になります（結果が型に収まるため）。
> - `abs`、`min`、`max`、`sqrt` などはメソッドではなく、`std.math` の関数として呼びます（`abs(x)`）。
{: .compare}

## 浮動小数の演算

`F32` と `F64` は IEEE 754 の binary32 と binary64 です。

- 四則演算と `sqrt` は、最近接偶数への丸めで正しく丸めます。
- 縮約（FMA）や再結合はしません。式は書いた順と形のまま、1 演算ずつ丸めます。そのため、浮動小数のプロファイル `strict`（既定）では、全ての変換先で結果がビット単位で一致します。
- `%` は C の `fmod` と同じで、符号は被除数と同じです。
- 比較は IEEE 754 のとおりです。NaN はどの値とも等しくなく、`-0.0 == 0.0` は真です。

## 変換

**暗黙の変換はありません。** 型の違う数どうしの演算は誤りになります。

`as` は、**情報を失わない拡大の変換** にだけ使えます（`I32 as I64`、`F32 as F64`、`U8 as F32` など）。それ以外の変換は、変換先の型の関連関数で書きます。

| 変換 | 書き方 |
|---|---|
| 情報を失わない拡大 | `x as I64` |
| 整数の縮小、符号の違う整数への変換 | `I8.narrow_from(x)`。範囲外なら `None` を返す |
| 浮動小数から整数 | `I32.trunc_from(x)`（ゼロの方向に切り捨て。範囲外と NaN は panic）、`I32.trunc_sat_from(x)`（範囲外は飽和、NaN は 0） |
| 浮動小数への丸めを伴う変換（`F64` → `F32`、`I32` → `F32` など） | `F32.round_from(x)`（最近接偶数への丸め） |
| ビット表現 | `x.to_bits()`、`F32.from_bits(u)` |

```onsa
test "conversions" {
  let i: I32 = 300
  let x: F64 = 0.1
  let y: F32 = -2.7
  let big: F32 = 1.0e20
  assert (i as I64) == 300             // 情報を失わない拡大は as
  assert I8.narrow_from(i) == None     // 整数の縮小は Option を返す
  assert U16.narrow_from(i) == Some(300)
  assert F32.round_from(x) == 0.1      // F64 -> F32、最近接偶数丸め
  assert I32.trunc_from(y) == -2       // 浮動小数 -> 整数、ゼロ方向に切り捨て
  assert I32.trunc_sat_from(big) == I32.MAX // 範囲外は最大値に張り付く
}
```

`as` の式を二項演算子の被演算子にするときは、`acc + (x as F64)` のように括弧で囲みます。

`as` で書けない変換を `as` で書くと誤りになり、変換の関数を使う修正候補が出ます。浮動小数から整数への変換は、既存の言語で意味が分かれるので、候補が二つ並びます。

```text
to_index.onsa:2:3: error[E0411]: `as` only widens without losing information; `F32` to `I32` needs a conversion function (§3.3)
    pos as I32
    ^^^^^^^^^^
  fix: call `I32.trunc_sat_from`
    to_index.onsa:2:3: insert `I32.trunc_sat_from(`
    to_index.onsa:2:6: replace ` as I32` with `)`
  fix: call `I32.trunc_from`
    to_index.onsa:2:3: insert `I32.trunc_from(`
    to_index.onsa:2:6: replace ` as I32` with `)`
```
{: .output}

> Rust/C++ との比較
>
> Rust の `as` は、桁を落とす変換や丸めを伴う変換も書けます。Onsa の `as` で書けるのはその一部（情報を失わないもの）だけで、検査を通る `as` は Rust の `as` と同じ結果になります。C++ の暗黙の整数昇格や算術変換に当たるものはありません。
{: .compare}

## 演算子は trait に脱糖する

演算子は trait のメソッドの呼び出しとして定義されています。`+` は `Add.add`、`+%` は `WrappingAdd.wrapping_add`、`+|` は `SaturatingAdd.saturating_add`、単項の `-` は `Neg.neg`、`<` は `PartialOrd.lt` です。演算子の多重定義はこの経路だけで、一つの型に一つの実装です。

総称の関数では、型パラメータの境界にその演算子の trait が無いと、演算子を使えません。修正候補は、演算子 trait そのものではなく、その演算子を含む数の trait に境界を絞る形で出ます。

```text
neg_bound.onsa:2:3: error[E0401]: `-` is not defined for `T` (it needs `Neg`; §3.2)
    -x
    ^^
  fix: narrow the bound of `T` to `Num`
    neg_bound.onsa:1:19: replace `AnyNum` with `Num`
```
{: .output}

`AnyNum` は符号なしを含む全ての数、`Num` は負の数を持つ数です。数の trait は「[関数・メソッド・trait]({{ '/tour/functions/' | relative_url }})」の章で扱います。

## 評価の順序

式は **左から右** に評価します（Rust と同じ）。

- 二項演算子は左の被演算子から評価します。呼び出しは、呼び先、受け手、引数の順です。
- 代入は右辺を先に評価し、その後で代入先（添字の式など）を評価します。
- `&&` と `||` の右辺は、左辺で結果が決まらないときだけ評価します。
- 範囲 `a ..< b` の両端は、最初の反復の前に一度だけ評価します。

> Rust/C++ との比較
>
> C や C++ では、関数の引数の評価順は決まっていません。Onsa は順序を固定し、C に変換するときも、その順序のとおりに評価するコードを出力します。
{: .compare}
