import { readFileSync } from 'node:fs'

const [scenario, ...args] = process.argv.slice(2)
const value = flag => args[args.indexOf(flag) + 1]
if (process.env.HEPHAESTUS_API_DEMO_KEY || process.env.ANTHROPIC_AUTH_TOKEN !== 'sample-token' ||
    value('--permission-mode') !== 'dontAsk' || value('--model') !== 'demo' ||
    value('--effort') !== 'high' || !args.includes('--strict-mcp-config')) process.exit(2)
const prompt = readFileSync(0, 'utf8')
if (prompt !== (args.includes('--resume') ? 'resume' : '--task') ||
    (args.includes('--resume') && value('--resume') !== 'session_1')) process.exit(3)
const emit = data => console.log(JSON.stringify(data))
emit({ type: 'system', subtype: 'init', model: 'demo', effort: scenario === 'reduced' ? 'low' : undefined })
if (scenario === 'bad') console.log('PRIVATE')
if (scenario === 'quota') emit({ type: 'result', is_error: true, result: '429 PRIVATE' })
const stream = event => emit({ type: 'stream_event', event })
stream({ type: 'message_start', message: { model: scenario === 'reroute' ? 'other' : 'demo' } })
stream({ type: 'content_block_delta', delta: { type: 'thinking_delta', thinking: 'PRIVATE' } })
stream({ type: 'content_block_delta', delta: { type: 'text_delta', text: 'answer' } })
stream({ type: 'message_delta', delta: { stop_reason: 'end_turn' } })
if (scenario === 'hang') setInterval(() => {}, 1000)
else emit({ type: 'result', subtype: 'success', result: 'answer', session_id: 'session_1',
  permission_denials: scenario === 'denied' ? [{}] : [] })
