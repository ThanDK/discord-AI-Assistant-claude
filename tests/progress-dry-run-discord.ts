// A stand-in for the Discord plugin in tests/progress-dry-run.ts: a tiny MCP server over stdio with
// the two tools a round uses, so that a real Claude Code (and the subagent it hands a round to) calls
// tools of an MCP server as the bot does, and nothing reaches Discord. `fetch_messages` answers from
// test-chat/<room>.json, and `reply` writes test-out/reply-<n>.md; both folders are named on the
// command line. Hand-written on purpose: no package to vet for a file only a test starts.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [CHAT, OUT] = process.argv.slice(2)
const send = (m: unknown) => process.stdout.write(JSON.stringify(m) + '\n')
const TOOLS = [
  { name: 'fetch_messages', description: 'Fetch the most recent messages of a Discord channel (100 at most), oldest first.', inputSchema: { type: 'object', properties: { channel: { type: 'string', description: 'The channel id (chat_id).' }, limit: { type: 'number' } }, required: ['channel'] } },
  { name: 'reply', description: 'Send a message to a Discord channel.', inputSchema: { type: 'object', properties: { chat_id: { type: 'string' }, text: { type: 'string' }, reply_to: { type: 'string' } }, required: ['chat_id', 'text'] } },
]
function call(name: string, args: Record<string, unknown>): string {
  if (name === 'fetch_messages') {
    const file = join(CHAT, `${String(args.channel ?? args.chat_id ?? '').replace(/\D/g, '')}.json`)
    if (!existsSync(file)) throw new Error('channel is not open to the bot')
    const all = JSON.parse(readFileSync(file, 'utf8')) as unknown[]
    return JSON.stringify(all.slice(-100))
  }
  if (name === 'reply') {
    mkdirSync(OUT, { recursive: true })
    const n = readdirSync(OUT).filter(f => /^reply-\d+\.md$/.test(f)).length + 1
    writeFileSync(join(OUT, `reply-${n}.md`), String(args.text ?? ''))
    return `sent (id 3000000000000009${String(n).padStart(2, '0')})`
  }
  throw new Error(`unknown tool ${name}`)
}

let buffer = ''
process.stdin.setEncoding('utf8')
process.stdin.on('data', (chunk: string) => {
  buffer += chunk
  for (let i = buffer.indexOf('\n'); i >= 0; i = buffer.indexOf('\n')) {
    const line = buffer.slice(0, i).trim()
    buffer = buffer.slice(i + 1)
    if (!line) continue
    let m: any
    try { m = JSON.parse(line) } catch { continue }
    if (m.id === undefined) continue // a notification: nothing to answer
    if (m.method === 'initialize') send({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: m.params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: { name: 'discord', version: '0.0.0' } } })
    else if (m.method === 'ping') send({ jsonrpc: '2.0', id: m.id, result: {} })
    else if (m.method === 'tools/list') send({ jsonrpc: '2.0', id: m.id, result: { tools: TOOLS } })
    else if (m.method === 'tools/call') {
      try { send({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: call(String(m.params?.name), m.params?.arguments ?? {}) }] } }) }
      catch (e) { send({ jsonrpc: '2.0', id: m.id, result: { content: [{ type: 'text', text: (e as Error).message }], isError: true } }) }
    } else send({ jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'method not found' } })
  }
})
