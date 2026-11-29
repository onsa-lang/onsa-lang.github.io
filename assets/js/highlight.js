// コードブロックをブラウザ側の Shiki でハイライトする。
//
// - kramdown は ``` の言語名を <pre><code class="language-xxx"> のまま出す（_config.yml で Rouge を止めている）。
// - Onsa の文法は ../shiki/onsa.tmLanguage.json（TextMate 文法。エディタの拡張でも使える形）。
// - 他の言語の文法は、そのページで使うものだけを CDN から読み込む。
// - 読み込みに失敗したときは、色の無いコードのまま表示する。

const SHIKI = '4.6.0'
const CDN = 'https://cdn.jsdelivr.net/npm'

// ``` の言語名 → @shikijs/langs のファイル名
const LANGS = {
  c: 'c',
  rust: 'rust',
  toml: 'toml',
  json: 'json',
  sh: 'shellscript',
  shell: 'shellscript',
  bash: 'shellscript',
}

// 「注意が要るものだけを目立たせる」（Onsa の原則 P10）に合わせ、
// 算術・比較などの普通の演算子は地の色で出し、~ ^ ! inout move などの印だけを色付けする。
const PLAIN_SCOPES = [
  'keyword.operator.arithmetic.onsa',
  'keyword.operator.comparison.onsa',
  'keyword.operator.logical.onsa',
  'keyword.operator.assignment.onsa',
  'keyword.operator.arrow.onsa',
  'keyword.operator.range.onsa',
  'keyword.operator.path.onsa',
]

function langOf(code) {
  const m = /(?:^|\s)language-([\w-]+)/.exec(code.className)
  return m ? m[1] : null
}

function tune(theme) {
  const fg = theme.fg || theme.colors?.['editor.foreground']
  return {
    ...theme,
    tokenColors: [...(theme.tokenColors || []), { scope: PLAIN_SCOPES, settings: { foreground: fg } }],
  }
}

async function main() {
  const blocks = [...document.querySelectorAll('pre > code[class*="language-"]')]
    .filter((code) => {
      const lang = langOf(code)
      return lang === 'onsa' || lang in LANGS
    })
  if (blocks.length === 0) return

  const wanted = new Set(blocks.map(langOf))
  const langLoads = [...wanted].map((lang) =>
    lang === 'onsa'
      ? fetch(new URL('../shiki/onsa.tmLanguage.json', import.meta.url)).then((r) => r.json())
      : import(`${CDN}/@shikijs/langs@${SHIKI}/dist/${LANGS[lang]}.mjs`).then((m) => m.default),
  )

  const [{ createHighlighterCore }, { createJavaScriptRegexEngine }, light, dark, ...langs] = await Promise.all([
    import(`${CDN}/@shikijs/core@${SHIKI}/+esm`),
    import(`${CDN}/@shikijs/engine-javascript@${SHIKI}/+esm`),
    import(`${CDN}/@shikijs/themes@${SHIKI}/dist/github-light.mjs`).then((m) => tune(m.default)),
    import(`${CDN}/@shikijs/themes@${SHIKI}/dist/github-dark.mjs`).then((m) => tune(m.default)),
    ...langLoads,
  ])

  const highlighter = await createHighlighterCore({
    themes: [light, dark],
    langs,
    engine: createJavaScriptRegexEngine({ forgiving: true }),
  })

  for (const code of blocks) {
    const pre = code.parentElement
    const html = highlighter.codeToHtml(code.textContent.replace(/\n$/, ''), {
      lang: langOf(code),
      themes: { light: light.name, dark: dark.name },
      defaultColor: false,
    })
    const tpl = document.createElement('template')
    tpl.innerHTML = html
    const out = tpl.content.firstElementChild
    // kramdown が <pre> に付けた class（{: .xxx}）を引き継ぐ
    for (const cls of pre.classList) out.classList.add(cls)
    pre.replaceWith(out)
  }
}

main().catch((err) => {
  console.warn('[onsa] syntax highlighting is unavailable:', err)
})
