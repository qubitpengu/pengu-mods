export type Ctx = { tokens: number; max: number; rows: { id: string; name: string; tokens: number; color: string }[] }
export type Meta = { model: string; effort: string; limits: { kind: string; pct: number; at: string }[] }
export type Scan = { paths: string[]; ghosts: { p: string; at: number }[] }
export type FileStat = { path: string; add: number; del: number; isNew: boolean; at: number; gone?: boolean; goneAt?: number }

declare module 'claude-code' {
  interface PluginState {
    'side-panel': { ctx: Shaped<Ctx>; files: Shaped<FileStat[]>; compacted: Shaped<number>; meta: Shaped<Meta>; scan: Shaped<Scan>; open: Shaped<string[]> }
  }
}
