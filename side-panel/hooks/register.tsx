import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'
import type { Ctx, FileStat, Meta, Scan } from '../types'

const PANE = 'side-panel'
const ctx = atom({ plugin: 'side-panel', key: 'ctx' } as const, { tokens: 0, max: 0, rows: [] } as Ctx, { shape: 'ctx-1' })
const meta = atom({ plugin: 'side-panel', key: 'meta' } as const, { model: '', effort: '', limits: [] } as Meta, { shape: 'meta-2' })
const files = atom({ plugin: 'side-panel', key: 'files' } as const, [] as FileStat[], { shape: 'files-4' })

const limName = (kind: string) => (kind === 'five_hour' ? '5 horas' : kind === 'seven_day' ? 'Semanal' : kind)
const resetAt = (iso: string) => {
  const d = new Date(iso)
  if (isNaN(d.getTime())) return '—'
  const hm = d.toLocaleTimeString('es', { hour: '2-digit', minute: '2-digit', hour12: false })
  return d.toDateString() === new Date().toDateString() ? hm : d.toLocaleDateString('es', { weekday: 'short' }) + ' ' + hm
}
const lim = (u: any) => ((u?.rateLimits ?? []) as any[]).filter(x => x.kind === 'five_hour' || x.kind === 'seven_day').map(x => ({ kind: String(x.kind), pct: Number(x.percentUsed) || 0, at: String(x.resetsAt ?? '') })).sort((a, b) => (a.kind === 'five_hour' ? -1 : 1) - (b.kind === 'five_hour' ? -1 : 1))
const shortModel = (m: string) => {
  const t = m.replace(/\[.*\]$/, '').replace(/^claude-/, '').split(/[-_]/).filter(x => x && !/^\d{8}$/.test(x))
  const nums = t.filter(x => /^\d+(\.\d+)?$/.test(x)).join('.')
  const words = t.filter(x => !/^\d+(\.\d+)?$/.test(x)).map(x => x[0]!.toUpperCase() + x.slice(1))
  return [...words, nums].filter(Boolean).join(' ')
}
const k = (n: number) => (n >= 1e6 ? (n / 1e6).toFixed(1) + 'M' : n >= 1000 ? Math.round(n / 100) / 10 + 'k' : String(n))
const lines = (s: unknown) => (typeof s === 'string' && s.length ? s.split('\n').length : 0)
const bar = (pct: number, w: number) => {
  const n = Math.max(0, Math.min(w, Math.round((pct / 100) * w)))
  return { on: '█'.repeat(n), off: '░'.repeat(w - n) }
}
const heat = (p: number) => (p >= 85 ? 'red' : p >= 60 ? 'yellow' : 'green')
const COLORS: Record<string, string> = { messages: 'blue', mcp_tools: 'magenta', system_tools: 'cyan', system_prompt: 'yellow', skills: 'white', mcp_instructions: 'gray', memory_files: 'red', custom_agents: 'green', free_space: 'gray', autocompact_buffer: 'gray', compact_buffer: 'gray' }
const SHORT: Record<string, string> = { messages: 'Mensajes', mcp_tools: 'MCP', system_tools: 'Sistema', system_prompt: 'Prompt', skills: 'Skills', mcp_instructions: 'Instr.', memory_files: 'Memoria', free_space: 'Libre', autocompact_buffer: 'Búfer', compact_buffer: 'Búfer', custom_agents: 'Agentes' }

function icon(name: string, isDir: boolean) {
  if (isDir) return ' '
  const ext = name.split('.').pop()?.toLowerCase() ?? ''
  const m: Record<string, string> = { ts: '', tsx: '', js: '', jsx: '', json: '', md: '', py: '', html: '', css: '', sh: '', yml: '', yaml: '', png: '', jpg: '', svg: '', lock: '', toml: '', txt: '' }
  return (m[ext] ?? '') + ' '
}

type Node = { gone?: boolean; ghost?: boolean; name: string; dir: boolean; kids: Map<string, Node>; f?: FileStat; add: number; del: number }
const IGNORE = new Set(['.git', 'node_modules', '__pycache__', '.cache', 'dist', '.next', '.venv'])
type Ent = { path: string; dir: boolean; mtime: number; size: number }
async function scanTree(list: (p: string) => Promise<{ name: string; kind: string; size?: number; mtimeMs?: number }[]>, root: string) {
  const out: Ent[] = []
  const walk = async (rel: string, depth: number) => {
    if (depth > 4 || out.length > 500) return
    const es = await list(rel ? root + '/' + rel : root).catch(() => [])
    for (const e of es) {
      if (IGNORE.has(e.name)) continue
      const r = rel ? rel + '/' + e.name : e.name
      const dir = e.kind === 'dir'
      out.push({ path: dir ? r + '/' : r, dir, mtime: e.mtimeMs ?? 0, size: e.size ?? 0 })
      if (dir) await walk(r, depth + 1)
    }
  }
  await walk('', 0)
  return out
}

type Delta = { path: string; add: number; del: number; isNew?: boolean; gone?: boolean }
const snap = new Map<string, { m: number; s: number; text: string }>()
let seeded = false
let busy: Promise<unknown> = Promise.resolve()
const nlines = (t: string) => (t === '' ? 0 : t.split('\n').length - (t.endsWith('\n') ? 1 : 0))
const diffLines = (a: string, b: string) => {
  const m = new Map<string, number>()
  for (const l of a.split('\n')) m.set(l, (m.get(l) ?? 0) + 1)
  let add = 0
  for (const l of b.split('\n')) {
    const c = m.get(l) ?? 0
    if (c > 0) m.set(l, c - 1)
    else add++
  }
  let del = 0
  for (const v of m.values()) del += v
  return { add, del }
}
const skipStats = (p: string) => p.includes('.claude-plugin/types/') || /\.(png|jpe?g|gif|ico|woff2?|ttf|zip|gz|pdf)$/i.test(p)

function rescan(list: (p: string) => Promise<any[]>, read: (p: string) => Promise<string>, root: string) {
  const run = busy.then(async () => {
    const ents = await scanTree(list, root)
    const deltas: Delta[] = []
    const seen = new Set<string>()
    for (const en of ents) {
      if (en.dir || skipStats(en.path) || en.size > 100000) continue
      seen.add(en.path)
      const prev = snap.get(en.path)
      if (prev && prev.m === en.mtime && prev.s === en.size) continue
      const text = await read(root + '/' + en.path).catch(() => undefined)
      if (text === undefined) continue
      if (!prev) {
        snap.set(en.path, { m: en.mtime, s: en.size, text })
        if (seeded) deltas.push({ path: en.path, add: nlines(text), del: 0, isNew: true })
      } else {
        const df = diffLines(prev.text, text)
        snap.set(en.path, { m: en.mtime, s: en.size, text })
        if (df.add || df.del) deltas.push({ path: en.path, add: df.add, del: df.del })
      }
    }
    if (seeded) {
      for (const [k, v] of [...snap]) {
        if (!seen.has(k)) { deltas.push({ path: k, add: 0, del: nlines(v.text), gone: true }); snap.delete(k) }
      }
    }
    seeded = true
    return { paths: ents.map(x => x.path), deltas }
  })
  busy = run.catch(() => {})
  return run
}

const applyDeltas = (list: FileStat[], deltas: Delta[], root: string): FileStat[] => {
  if (!deltas.length) return list
  const out = [...list]
  for (const dl of deltas) {
    const full = root + '/' + dl.path
    const i = out.findIndex(x => x.path === full)
    const cur = i >= 0 ? out[i] : undefined
    const next: FileStat = {
      path: full,
      add: (cur?.add ?? 0) + dl.add,
      del: (cur?.del ?? 0) + dl.del,
      isNew: cur ? cur.isNew : !!dl.isNew,
      at: Date.now(),
      gone: !!dl.gone,
      goneAt: dl.gone ? Date.now() : undefined,
    }
    if (i >= 0) out[i] = next
    else out.push(next)
  }
  return out.slice(-300)
}

function build(list: FileStat[], root: string, scanned: string[], ghosts: string[]) {
  const top: Node = { name: '', dir: true, kids: new Map(), add: 0, del: 0 }
  const ghostSet = new Set(ghosts)
  for (const sp of [...scanned, ...ghosts]) {
    const isDir = sp.endsWith('/')
    const parts = sp.replace(/\/$/, '').split('/')
    let cur = top
    parts.forEach((p, i) => {
      if (!cur.kids.has(p)) cur.kids.set(p, { name: p, dir: i < parts.length - 1 || isDir, kids: new Map(), add: 0, del: 0, ghost: ghostSet.has(sp) && i === parts.length - 1 })
      cur = cur.kids.get(p)!
    })
  }
  for (const f of list) {
    const rel = f.path.startsWith(root) ? f.path.slice(root.length).replace(/^\//, '') : f.path
    const parts = rel.split('/')
    let cur = top
    parts.forEach((p, i) => {
      cur.add += f.add; cur.del += f.del
      if (!cur.kids.has(p)) cur.kids.set(p, { name: p, dir: i < parts.length - 1, kids: new Map(), add: 0, del: 0 })
      cur = cur.kids.get(p)!
    })
    cur.f = f; cur.add += f.add; cur.del += f.del
  }
  return top
}
const markGone = (n: Node): boolean => {
  n.gone = n.f ? !!n.f.gone : n.ghost ? (void [...n.kids.values()].map(markGone), true) : n.kids.size > 0 && [...n.kids.values()].map(markGone).every(Boolean)
  if (n.f) return n.gone
  return n.gone
}
const mark = (list: FileStat[], alive: boolean[]) => {
  const now = Date.now()
  return list
    .map((f, i) => ({ ...f, gone: !alive[i], goneAt: alive[i] ? undefined : f.goneAt ?? now }))
    .filter(f => !(f.gone && now - (f.goneAt ?? now) > GONE_MS))
}

function flat(n: Node, prefix: string, out: { n: Node; p: string; r: string }[], rel: string, open: Set<string>) {
  const ks = [...n.kids.values()].sort((a, b) => Number(b.dir) - Number(a.dir) || a.name.localeCompare(b.name))
  ks.forEach((c, i) => {
    const last = i === ks.length - 1
    const r = rel ? rel + '/' + c.name : c.name
    out.push({ n: c, p: prefix + (last ? '└\u00a0' : '├\u00a0'), r })
    if (c.dir && open.has(r)) flat(c, prefix + (last ? '\u00a0\u00a0\u00a0\u00a0' : '│\u00a0\u00a0\u00a0'), out, r, open)
  })
  return out
}

const scan = atom({ plugin: 'side-panel', key: 'scan' } as const, { paths: [], ghosts: [] } as Scan, { shape: 'scan-2' })
const openDirs = atom({ plugin: 'side-panel', key: 'open' } as const, [] as string[], { shape: 'open-1' })
const GONE_MS = 30000
const nextScan = (prev: Scan, paths: string[]): Scan => {
  const now = Date.now()
  const have = new Set(paths)
  const known = new Set(prev.ghosts.map(g => g.p))
  const fresh = prev.paths.filter(x => !have.has(x) && !known.has(x)).map(p => ({ p, at: now }))
  return { paths, ghosts: [...prev.ghosts.filter(g => now - g.at < GONE_MS && !have.has(g.p)), ...fresh] }
}
const compacted = atom({ plugin: 'side-panel', key: 'compacted' } as const, 0, { shape: 'compacted-1' })
const ago = (t: number) => {
  if (!t) return 'Sin compactar en esta sesión'
  const m = Math.floor((Date.now() - t) / 60000)
  if (m < 1) return 'Compactado hace un momento'
  if (m < 60) return `Compactado hace ${m} min`
  const h = Math.floor(m / 60)
  if (h < 24) return `Compactado hace ${h} h`
  return `Compactado hace ${Math.floor(h / 24)} d`
}

let root = ''

export const register: Register = on => {
  const toCtx = (u: any): Ctx => {
    const b = u.context.breakdown
    return {
      tokens: b?.totalTokens ?? u.context.tokens ?? 0,
      max: b?.rawMaxTokens ?? u.context.window,
      rows: (b?.categories ?? []).map((c: any) => ({ id: c.id ?? c.name, name: c.name, tokens: c.tokens, color: c.kind })),
    }
  }

  on('session.start', async ($, e, next) => {
    root = (await $.session.root()) ?? ''
    void rescan(p => $.fs.list(p), p => $.fs.read(p), root).then(r => Promise.all([update($, scan, prev => nextScan(prev, r.paths)), update($, files, l => applyDeltas(l, r.deltas, root))])).catch(() => {})
    await $.command.register({ name: 'side-panel', description: 'Abrir barra lateral (contexto + archivos)' })
    $.clock.every(5000, () => {
      void rescan(p => $.fs.list(p), p => $.fs.read(p), root).then(r => Promise.all([update($, scan, prev => nextScan(prev, r.paths)), update($, files, l => applyDeltas(l, r.deltas, root))])).catch(() => {})
      void read($, files).then(cur => Promise.all(cur.map(f => $.fs.stat(f.path).then(() => true, () => false))).then(alive => update($, files, l => mark(l, l.map(x => { const i = cur.findIndex(y => y.path === x.path); return i < 0 ? true : alive[i] !== false }))))).catch(() => {})
      void $.session.usage({ breakdown: 'summary' }).then(u => Promise.all([update($, ctx, () => toCtx(u)), update($, meta, o => ({ ...o, limits: lim(u) }))])).catch(() => {})
      void $.session.model().then(m => update($, meta, o => (o.model === m ? o : { ...o, model: m }))).catch(() => {})
    })
    return next(e)
  })
  on('command.run', { command: 'side-panel' }, async $ => {
    await $.ui.open({ id: PANE, title: 'Panel', columns: 37, backgroundColor: 'transparent' })
    return { text: 'Panel abierto.' }
  })

  on('tool.call', async ($, e: any, next) => {
    const ran = await next(e)
    {
      const cur = await read($, files)
      const alive = await Promise.all(cur.map(f => $.fs.stat(f.path).then(() => true, () => false)))
      await update($, files, l => mark(l, l.map(x => { const i = cur.findIndex(y => y.path === x.path); return i < 0 ? true : alive[i] !== false })))
    }
    {
      const r2 = await rescan(p => $.fs.list(p), p => $.fs.read(p), root).catch(() => undefined)
      if (r2) {
        await update($, scan, prev => nextScan(prev, r2.paths))
        await update($, files, l => applyDeltas(l, r2.deltas, root))
      }
    }
    const u = await $.session.usage({ breakdown: 'summary' }).catch(() => undefined)
    if (u) await Promise.all([update($, ctx, () => toCtx(u)), update($, meta, o => ({ ...o, limits: lim(u) }))])
    const mo = await $.session.model().catch(() => '')
    if (mo) await update($, meta, o => (o.model === mo ? o : { ...o, model: mo }))
    return ran
  })

  on('turn.step', async function* ($, e: any, next) {
    if (!e.agentId && e.effort !== undefined) await update($, meta, o => (o.effort === String(e.effort) ? o : { ...o, effort: String(e.effort) }))
    return yield* next(e)
  })

  on('session.compact', async ($, e, next) => {
    const r = await next(e)
    if (e.trigger !== 'precompute' && !('skip' in r && r.skip)) await update($, compacted, () => Date.now())
    return r
  })

  on('turn.complete', async ($, e, next) => {
    {
      const cur = await read($, files)
      const alive = await Promise.all(cur.map(f => $.fs.stat(f.path).then(() => true, () => false)))
      await update($, files, l => mark(l, l.map(x => { const i = cur.findIndex(y => y.path === x.path); return i < 0 ? true : alive[i] !== false })))
    }
    {
      const r2 = await rescan(p => $.fs.list(p), p => $.fs.read(p), root).catch(() => undefined)
      if (r2) {
        await update($, scan, prev => nextScan(prev, r2.paths))
        await update($, files, l => applyDeltas(l, r2.deltas, root))
      }
    }
    const u = await $.session.usage({ breakdown: 'summary' }).catch(() => undefined)
    if (u) await Promise.all([update($, ctx, () => toCtx(u)), update($, meta, o => ({ ...o, limits: lim(u) }))])
    return next(e)
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const { Box, Text, Button } = $.ui.resolve(e)
    const c = await read($, ctx)
    const fl = await read($, files)
    const sc = await read($, scan)
    const rows = e.viewport?.rows ?? 30
    const half = Math.max(8, Math.floor(rows / 2) - 1)
    const pct = c.max ? Math.round((c.tokens / c.max) * 100) : 0
    const bw = 26
    const segs: { color: string; n: number }[] = []
    let left = c.max ? Math.min(bw, Math.round((c.tokens / c.max) * bw)) : 0
    for (const r of c.rows.filter(r => r.color === 'used' && r.tokens > 0)) {
      const n = Math.min(left, Math.max(1, Math.round((r.tokens / c.max) * bw)))
      if (n > 0) segs.push({ color: COLORS[r.id] ?? 'white', n })
      left -= n
    }
    const filled = segs.reduce((a, x) => a + x.n, 0)
    const usedRows = c.rows.filter(r => r.color === 'used' && r.tokens > 0).sort((a, b) => b.tokens - a.tokens)
    const extra = c.rows.filter(r => r.color === 'buffer' || r.color === 'free').sort((a, b) => Number(a.color === 'free') - Number(b.color === 'free'))
    const used = [...usedRows, ...extra]
    const lastC = await read($, compacted)
    const troot = build(fl, root, sc.paths, sc.ghosts.filter(g => Date.now() - g.at < GONE_MS).map(g => g.p))
    markGone(troot)
    const mt = await read($, meta)
    const od = await read($, openDirs)
    const tree = flat(troot, '', [], '', new Set(od))
    const room = Math.max(1, rows - used.length - 12)
    const rootName = root.split('/').filter(Boolean).pop() ?? '/'
    const tAdd = fl.reduce((a, x) => a + x.add, 0)
    const tDel = fl.reduce((a, x) => a + x.del, 0)
    return (
      <Box flexDirection="column">
        <Box flexDirection="column" paddingX={2}>
          <Box flexDirection="row">
            <Box flexGrow={1} flexShrink={0}><Text bold>Contexto</Text></Box>
            <Box flexShrink={1} overflow="hidden"><Text dimColor wrap="truncate-end">{shortModel(mt.model)}{mt.effort ? ' · ' + mt.effort : ''}</Text></Box>
          </Box>
          <Box flexDirection="row" height={1}>
            {usedRows.map((r, i) => (
              <Box key={'seg-' + i} flexGrow={Math.max(1, Math.round((r.tokens / (c.max || 1)) * 1000))} flexShrink={1} height={1} backgroundColor={COLORS[r.id] ?? 'white'} />
            ))}
            <Box flexGrow={Math.max(1, Math.round(((c.max - c.tokens) / (c.max || 1)) * 1000))} flexShrink={1} height={1} backgroundColor="#303030" />
          </Box>
          <Box flexDirection="row">
            <Box flexGrow={1} flexShrink={1} overflow="hidden">
              <Text dimColor wrap="truncate-end">{k(c.tokens)}/{k(c.max)} tokens</Text>
            </Box>
            <Box flexShrink={0}>
              <Text bold color={heat(pct)}>{pct}%</Text>
            </Box>
          </Box>
          <Text> </Text>
          {used.map((r, i) => {
            const key = (r.id as string) ?? ''
            const pc = c.max ? ((r.tokens / c.max) * 100).toFixed(1) : '0'
            return (
              <Box key={'cat-' + i} flexDirection="row">
                <Box flexGrow={1} flexShrink={1} overflow="hidden">
                  <Text wrap="truncate-end"><Text color={COLORS[key] ?? 'white'}>■ </Text>{SHORT[key] ?? r.name}</Text>
                </Box>
                <Box flexShrink={0}>
                  <Text dimColor>{k(r.tokens).padStart(7)}{(pc + '%').padStart(8)}</Text>
                </Box>
                <Box position="absolute" top={0} left={0} display="none" hover={{ display: 'flex', backgroundColor: '#101010' }} backgroundColor="#101010">
                  <Text wrap="truncate-end">
                    <Text color={COLORS[key] ?? 'white'}>■ </Text><Text bold>{r.name}</Text> <Text dimColor>{k(r.tokens)} · {pc}%</Text>
                  </Text>
                </Box>
              </Box>
            )
          })}
        </Box>
        <Text dimColor wrap="clip">{'─'.repeat(37)}</Text>
        <Box flexDirection="column" paddingX={2}>
          <Text bold>Límite de uso</Text>
          {(mt.limits.length ? mt.limits : []).map((l, i) => {
            const p = Math.max(0, Math.min(100, l.pct))
            return (
              <Box key={'lim-' + i} flexDirection="column">
                <Box flexDirection="row">
                  <Box flexGrow={1} flexShrink={1} overflow="hidden"><Text wrap="truncate-end">{limName(l.kind)}</Text></Box>
                  <Box flexShrink={0}><Text dimColor>{l.at ? resetAt(l.at) + ' ' : ''}</Text><Text bold color={heat(p)}>{String(l.pct).padStart(4)}%</Text></Box>
                </Box>
                <Text><Text color={heat(p)}>{'━'.repeat(Math.round((p / 100) * 33))}</Text><Text color="#404040">{'━'.repeat(33 - Math.round((p / 100) * 33))}</Text></Text>
              </Box>
            )
          })}
          {mt.limits.length === 0 ? <Text dimColor>Sin datos todavía</Text> : null}
        </Box>
        <Text dimColor wrap="clip">{'─'.repeat(37)}</Text>
        <Box flexDirection="column" paddingX={2}>
          <Text bold>Archivos <Text dimColor>({tree.length})</Text></Text>
          <Box flexDirection="row">
            <Box flexGrow={1} flexShrink={1} overflow="hidden">
              <Text bold color="suggestion" wrap="truncate-end"> {rootName}</Text>
            </Box>
            <Box flexShrink={0}>
              <Text color="success">{tAdd > 0 ? ('+' + tAdd).padStart(4) : '    '}</Text>
              <Text color="error">{tDel > 0 ? ('-' + tDel).padStart(4) : '    '}</Text>
            </Box>
          </Box>
          {tree.length === 0 && <Text dimColor>  Sin cambios aún.</Text>}
          {tree.slice(0, room).map(({ n, p, r }, i) => (
            <Box key={'row-' + r} flexDirection="row">
              <Box flexGrow={1} flexShrink={1} overflow="hidden">
                {n.dir ? (
                  <Box>
                    <Box flexShrink={0}><Text dimColor>{p}</Text></Box>
                    <Button key={'dir-' + r} plain onPress={() => update($, openDirs, l => (l.includes(r) ? l.filter(x => x !== r) : [...l, r]))}>
                      <Text color={n.gone ? 'error' : 'suggestion'} strikethrough={n.gone} wrap="truncate-end">{od.includes(r) ? '▾ ' : '▸ '}{od.includes(r) ? '' : ''} {n.name}</Text>
                    </Button>
                  </Box>
                ) : (
                  <Text wrap="truncate-end">
                    <Text dimColor>{p}</Text><Text>{'\u00a0\u00a0'}</Text><Text color={n.gone ? 'error' : undefined}>{icon(n.name, false)}</Text><Text color={n.gone ? 'error' : n.f ? (n.f.isNew ? 'success' : 'warning') : undefined} strikethrough={n.gone}>{n.name}</Text>
                  </Text>
                )}
              </Box>
              <Box flexShrink={0}>
                <Text color="success">{!n.gone && n.add > 0 ? ('+' + n.add).padStart(4) : '    '}</Text>
                <Text color="error">{(n.gone ? n.add + n.del : n.del) > 0 ? ('-' + (n.gone ? n.add + n.del : n.del)).padStart(4) : '    '}</Text>
              </Box>
              <Box position="absolute" top={0} left={0} display="none" hover={{ display: 'flex', backgroundColor: '#101010' }} backgroundColor="#101010">
                {n.dir ? (
                  <Box>
                    <Box flexShrink={0}><Text dimColor>{p}</Text></Box>
                    <Button key={'dirc-' + r} plain onPress={() => update($, openDirs, l => (l.includes(r) ? l.filter(x => x !== r) : [...l, r]))}>
                      <Text color={n.gone ? 'error' : 'suggestion'} strikethrough={n.gone}>{od.includes(r) ? '▾ ' : '▸ '}{od.includes(r) ? '' : ''} {n.name}</Text>
                    </Button>
                  </Box>
                ) : (
                  <Text><Text dimColor>{p}</Text><Text>{'\u00a0\u00a0'}</Text><Text color={n.gone ? 'error' : n.f ? (n.f.isNew ? 'success' : 'warning') : undefined} strikethrough={n.gone}>{icon(n.name, false)}{n.name}</Text></Text>
                )}
              </Box>
            </Box>
          ))}
        </Box>
      </Box>
    )
  })
}
