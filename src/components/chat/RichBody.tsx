import { useState } from 'react'
import { Link } from 'react-router-dom'
import { getProblem, problemTitle } from '../../lib/problems'
import { highlight, splitBlocks, splitInline, type TokenKind } from '../../lib/chat'

const isProblem = (id: string) => !!getProblem(id)
const TOKEN: Record<TokenKind, string> = {
  kw: 'text-[#ff8fb1]', str: 'text-[#b5e8a0]', num: 'text-[#ffcf7a]', com: 'text-zinc-500 italic', fn: 'text-[#8fd3ff]', plain: 'text-zinc-100',
}

/** ||hidden|| until you tap it (riddle answers). */
function Spoiler({ text }: { text: string }) {
  const [open, setOpen] = useState(false)
  return open ? (
    <span className="rounded bg-amber-300/15 px-1 text-amber-100">{text}</span>
  ) : (
    <button type="button" onClick={() => setOpen(true)} className="rounded bg-zinc-600 px-1.5 font-ui text-xs font-bold text-zinc-200 hover:bg-zinc-500" aria-label="Reveal the answer">👀 tap to reveal</button>
  )
}

/** @mentions, `code`, **bold**, problem links and plain links in one line of text. */
export function RichText({ text, me }: { text: string; me?: string | null }) {
  return (
    <>
      {splitInline(text, isProblem).map((p, i) => {
        switch (p.kind) {
          case 'mention':
            return <span key={i} className={`font-bold ${p.name === me ? 'bg-amber-400/25 text-amber-200' : 'text-billabong-300'}`}>@{p.name}</span>
          case 'code':
            return <code key={i} className="rounded bg-zinc-950/70 px-1 py-px font-mono text-[0.88em] text-amber-100">{p.text}</code>
          case 'bold':
            return <b key={i} className="font-extrabold text-zinc-50">{p.text}</b>
          case 'problem':
            return <Link key={i} to={`/problem/${p.id}`} className="font-bold text-amber-300 underline decoration-amber-300/40 hover:decoration-amber-300">🧩 {problemTitle(p.id)}</Link>
          case 'link':
            return <a key={i} href={p.href} target="_blank" rel="noopener noreferrer nofollow" className="break-all text-billabong-300 underline">{p.href}</a>
          case 'spoiler':
            return <Spoiler key={i} text={p.text} />
          default:
            return <span key={i}>{p.text}</span>
        }
      })}
    </>
  )
}

/** A chat message body: text with inline formatting, plus ```fenced``` code blocks with light highlighting. */
export function RichBody({ body, me }: { body: string; me?: string | null }) {
  const blocks = splitBlocks(body)
  return (
    <>
      {blocks.map((b, i) =>
        b.kind === 'code' ? (
          <pre key={i} className="my-1 max-h-72 overflow-auto rounded-lg border border-zinc-700 bg-[#0b120e] p-2 font-mono text-[12.5px] leading-snug" aria-label={`${b.lang} code`}>
            <code>{highlight(b.code, b.lang).map((t, j) => <span key={j} className={TOKEN[t.k]}>{t.s}</span>)}</code>
          </pre>
        ) : (
          <p key={i} className="break-words whitespace-pre-wrap"><RichText text={b.text} me={me} /></p>
        ),
      )}
    </>
  )
}
