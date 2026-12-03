export type TypoKind = 'swap' | 'drop' | 'double' | 'adjacent' | 'merge'
export const TYPO_KINDS: TypoKind[] = ['swap', 'drop', 'double', 'adjacent', 'merge']

export interface Variant { typo: string; kind: TypoKind; count: number }
export interface TypoProfile {
  rate: number
  kinds: Record<TypoKind, number>
  perWord: Record<string, number>
  misspellings: Record<string, Variant[]>
}
export interface TypoTally {
  eligible: number
  typos: number
  kinds: Record<TypoKind, number>
  totals: Record<string, number>
  wrong: Record<string, number>
  misspellings: Record<string, Variant[]>
}

const zeroKinds = (): Record<TypoKind, number> => ({ swap: 0, drop: 0, double: 0, adjacent: 0, merge: 0 })
export const emptyTally = (): TypoTally => ({ eligible: 0, typos: 0, kinds: zeroKinds(), totals: {}, wrong: {}, misspellings: {} })
export const emptyProfile = (): TypoProfile => ({ rate: 0, kinds: zeroKinds(), perWord: {}, misspellings: {} })

const addVariant = (list: Variant[], v: Variant): void => {
  const hit = list.find((x) => x.typo === v.typo && x.kind === v.kind)
  if (hit) hit.count += v.count
  else list.push({ ...v })
}

export function mergeTally(a: TypoTally, b: TypoTally): TypoTally {
  const out = emptyTally()
  out.eligible = a.eligible + b.eligible
  out.typos = a.typos + b.typos
  for (const k of TYPO_KINDS) out.kinds[k] = a.kinds[k] + b.kinds[k]
  for (const src of [a, b]) {
    for (const [w, n] of Object.entries(src.totals)) out.totals[w] = (out.totals[w] ?? 0) + n
    for (const [w, n] of Object.entries(src.wrong)) out.wrong[w] = (out.wrong[w] ?? 0) + n
    for (const [c, vs] of Object.entries(src.misspellings)) for (const v of vs) addVariant((out.misspellings[c] ??= []), v)
  }
  return out
}

export function toProfile(t: TypoTally): TypoProfile {
  const p = emptyProfile()
  p.rate = t.eligible ? t.typos / t.eligible : 0
  p.kinds = { ...t.kinds }
  for (const [w, n] of Object.entries(t.wrong)) {
    const total = t.totals[w] ?? n
    if (total) p.perWord[w] = n / total
  }
  for (const [c, vs] of Object.entries(t.misspellings)) p.misspellings[c] = vs.map((v) => ({ ...v }))
  return p
}

const ADJACENT: Record<string, string> = {
  q: 'wa', w: 'qes', e: 'wrd', r: 'etf', t: 'ryg', y: 'tuh', u: 'yij', i: 'uok', o: 'ipl', p: 'ol',
  a: 'qsz', s: 'awdz', d: 'sefc', f: 'drgv', g: 'fthb', h: 'gyjn', j: 'hukm', k: 'jil', l: 'kop',
  z: 'asx', x: 'zdc', c: 'xfv', v: 'cgb', b: 'vhn', n: 'bjm', m: 'nk',
}

const KNOWN = new Set(
  (
    'the a an and or but so if then than that this these those with without within for from into onto of off on in out up down over under again once here there when where while because about above below between each few more most other some such only own same too very can will just should could would i you he she it we they me him her us them my your his its our their mine yours what which who whom whose how why not no yes do does did done doing have has had having be is am are was were been being get got gets getting go goes going gone went make makes made making take takes took taken taking come comes came coming see sees saw seen look looks looked use uses used using work works worked working need needs needed want wants wanted add adds added create creates created trigger triggers triggered triggering approve approves approved approval extension extensions focus focused expand expands expanded watch watches watched accumulate accumulated obsidian merge merged branch branches commit commits push pushed pull request review fix fixed update updated change changed file files folder code test tests run running build built deploy release ticket issue comment draft message slack channel thread error errors log logs check checked ready done time today should please thanks cheers'
  ).split(' '),
)

const xmur3 = (s: string): number => {
  let h = 1779033703 ^ s.length
  for (let i = 0; i < s.length; i++) {
    h = Math.imul(h ^ s.charCodeAt(i), 3432918353)
    h = (h << 13) | (h >>> 19)
  }
  h = Math.imul(h ^ (h >>> 16), 2246822507)
  return (h ^= h >>> 13) >>> 0
}

const mulberry32 = (seed: number): (() => number) => {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const words = (t: string): string[] => (t.toLowerCase().match(/[a-z]+/g) ?? [])

const transposition = (w: string, known: ReadonlySet<string>): string | null => {
  for (let i = 0; i + 1 < w.length; i++) {
    const c = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)
    if (c !== w && known.has(c)) return c
  }
  return null
}

const deletion = (w: string, known: ReadonlySet<string>): string | null => {
  for (let i = 0; i < w.length; i++) {
    const c = w.slice(0, i) + w.slice(i + 1)
    if (known.has(c)) return c
  }
  return null
}

const insertion = (w: string, known: ReadonlySet<string>): { correct: string; kind: TypoKind } | null => {
  for (let i = 0; i <= w.length; i++) {
    for (let o = 97; o <= 122; o++) {
      const c = w.slice(0, i) + String.fromCharCode(o) + w.slice(i)
      if (known.has(c)) return { correct: c, kind: 'drop' }
    }
  }
  return null
}

const substitution = (w: string, known: ReadonlySet<string>): { correct: string; kind: TypoKind } | null => {
  for (let i = 0; i < w.length; i++) {
    for (let o = 97; o <= 122; o++) {
      const ch = String.fromCharCode(o)
      if (ch === w[i]) continue
      const c = w.slice(0, i) + ch + w.slice(i + 1)
      if (known.has(c)) return { correct: c, kind: (ADJACENT[w[i]] ?? '').includes(ch) ? 'adjacent' : 'double' }
    }
  }
  return null
}

const split = (w: string, known: ReadonlySet<string>): string | null => {
  for (let i = 2; i < w.length - 1; i++) {
    if (known.has(w.slice(0, i)) && known.has(w.slice(i))) return `${w.slice(0, i)} ${w.slice(i)}`
  }
  return null
}

const splitTransposed = (w: string, known: ReadonlySet<string>): string | null => {
  for (let i = 0; i + 1 < w.length; i++) {
    const swapped = w.slice(0, i) + w[i + 1] + w[i] + w.slice(i + 2)
    const s = swapped !== w ? split(swapped, known) : null
    if (s) return s
  }
  return null
}

function correct(w: string, known: ReadonlySet<string>): { correct: string; kind: TypoKind } | null {
  const t = transposition(w, known)
  if (t) return { correct: t, kind: 'swap' }
  const d = deletion(w, known)
  if (d) return { correct: d, kind: /(.)\1/.test(w) ? 'double' : 'drop' }
  const i = insertion(w, known)
  if (i) return i
  const s = substitution(w, known)
  if (s) return s
  const m = split(w, known) ?? splitTransposed(w, known)
  if (m) return { correct: m, kind: 'merge' }
  return null
}

export function tallyTypos(texts: readonly string[], extraKnown: Iterable<string> = []): TypoTally {
  const freq = new Map<string, number>()
  for (const t of texts) for (const w of words(t)) freq.set(w, (freq.get(w) ?? 0) + 1)
  const known = new Set<string>(KNOWN)
  for (const e of extraKnown) known.add(e)
  for (const [w, n] of freq) if (n >= 3 && w.length >= 3) known.add(w)

  const t = emptyTally()
  for (const text of texts) {
    for (const w of words(text)) {
      if (w.length < 4) continue
      t.eligible++
      if (known.has(w)) {
        t.totals[w] = (t.totals[w] ?? 0) + 1
        continue
      }
      const fix = correct(w, known)
      if (!fix) continue
      t.typos++
      t.kinds[fix.kind]++
      t.wrong[fix.correct] = (t.wrong[fix.correct] ?? 0) + 1
      t.totals[fix.correct] = (t.totals[fix.correct] ?? 0) + 1
      addVariant((t.misspellings[fix.correct] ??= []), { typo: w, kind: fix.kind, count: 1 })
    }
  }
  return t
}

export const learnTypos = (texts: readonly string[], extraKnown: Iterable<string> = []): TypoProfile => toProfile(tallyTypos(texts, extraKnown))

export function misspellWord(word: string, kind: TypoKind, roll: () => number): string {
  const lower = word.toLowerCase()
  const at = (span: number) => Math.min(span - 1, Math.max(1, Math.floor(roll() * (span - 1)) + 1))
  let out = lower
  if (kind === 'swap' && lower.length >= 3) {
    const i = Math.min(lower.length - 2, at(lower.length - 1))
    out = lower.slice(0, i) + lower[i + 1] + lower[i] + lower.slice(i + 2)
  } else if (kind === 'drop' && lower.length >= 4) {
    const i = at(lower.length)
    out = lower.slice(0, i) + lower.slice(i + 1)
  } else if (kind === 'double' && lower.length >= 3) {
    const i = at(lower.length)
    out = lower.slice(0, i) + lower[i] + lower.slice(i)
  } else if (kind === 'adjacent' && lower.length >= 3) {
    const i = at(lower.length)
    const near = ADJACENT[lower[i]]
    if (near) out = lower.slice(0, i) + near[Math.floor(roll() * near.length)] + lower.slice(i + 1)
  }
  return out === lower ? lower : matchCase(word, out)
}

const matchCase = (src: string, out: string): string => (src[0] >= 'A' && src[0] <= 'Z' ? out[0].toUpperCase() + out.slice(1) : out)

const UNSAFE = /[`@#:/\\_0-9<>~*]|https?:\/\//
const CORE = /^([^A-Za-z]*)([a-z][a-z]+)([^A-Za-z]*)$/

function coreOf(tok: string): { pre: string; core: string; post: string } | null {
  if (UNSAFE.test(tok)) return null
  const m = CORE.exec(tok)
  return m && m[2].length >= 4 ? { pre: m[1], core: m[2], post: m[3] } : null
}

function pickKind(profile: TypoProfile, roll: () => number): TypoKind | null {
  const entries = TYPO_KINDS.map((k) => [k, profile.kinds[k]] as const).filter(([, n]) => n > 0)
  const sum = entries.reduce((a, [, n]) => a + n, 0)
  if (!sum) return null
  let r = roll() * sum
  for (const [k, n] of entries) if ((r -= n) < 0) return k
  return entries[entries.length - 1][0]
}

export function injectTypos(text: string, profile: TypoProfile, opts: { rate?: number } = {}): string {
  const rate = opts.rate ?? profile.rate
  if (rate <= 0) return text
  const roll = mulberry32(xmur3(text))
  return text
    .split(/(```[\s\S]*?```|`[^`\n]+`)/)
    .map((seg, s) => {
      if (s % 2 === 1) return seg
      const tokens = seg.split(/(\s+)/)
      let firstWord = true
      const out: string[] = []
      for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i]
        const parts = /^\s*$/.test(tok) ? null : coreOf(tok)
        if (!parts || firstWord) {
          if (parts) firstWord = false
          out.push(tok)
          continue
        }
        const p = Math.max(rate, profile.perWord[parts.core] ?? 0)
        if (roll() >= p) {
          out.push(tok)
          continue
        }
        const known = (profile.misspellings[parts.core] ?? []).filter((x) => x.kind !== 'merge')
        if (known.length) {
          const pick = known.reduce((a, b) => (b.count > a.count ? b : a))
          out.push(parts.pre + matchCase(parts.core, pick.typo) + parts.post)
          continue
        }
        const kind = pickKind(profile, roll)
        if (kind === 'merge') {
          const j = i + 2
          const next = tokens[i + 1] && /^\s+$/.test(tokens[i + 1]) ? coreOf(tokens[j] ?? '') : null
          if (next) {
            out.push(parts.pre + parts.core + next.core + next.post)
            i = j
            continue
          }
        }
        out.push(kind && kind !== 'merge' ? parts.pre + misspellWord(parts.core, kind, roll) + parts.post : tok)
      }
      return out.join('')
    })
    .join('')
}
