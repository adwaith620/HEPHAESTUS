// Offline stdio peer. Fail closed if a private environment variable crosses over.
import { createInterface } from 'node:readline'
import { appendFileSync } from 'node:fs'

const [scenario, log] = process.argv.slice(2)
if (process.env.HEPHAESTUS_TEST_PRIVATE || process.env.ANTHROPIC_AUTH_TOKEN || process.env.HEPHAESTUS_API_DEMO_KEY) process.exit(2)
let effort = 'high'
let mode = scenario === 'leave-plan' ? 'plan' : 'build'
const options = () => [
  ...(scenario === 'plan' || scenario === 'leave-plan' ? [{ id: 'mode', type: 'select', name: 'Mode', category: 'mode',
    currentValue: mode, options: ['plan', 'build'].map(value => ({ name: value, value })) }] : []),
  { id: 'model', type: 'select', name: 'Model', category: 'model', currentValue: 'demo',
    options: [{ value: 'demo', name: 'Demo' }] },
  { id: 'thinking', type: 'select', name: 'Thinking', category: 'thought_level',
    currentValue: effort, options: ['low', 'high'].map(value => ({ name: value, value })) },
]
const send = packet => console.log(JSON.stringify({ jsonrpc: '2.0', ...packet }))
const notice = (method, params) => send({ method, params })
const sessionId = 'sample'
const turn = { id: 'turn', status: 'inProgress' }
const ids = { threadId: sessionId, turnId: turn.id }
const update = (text, id = sessionId) => notice('session/update', {
  sessionId: id, update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text } },
})

for await (const line of createInterface({ input: process.stdin })) {
  const { method, id, params } = JSON.parse(line)
  appendFileSync(log, (method ?? 'reply') + '\n')
  const reply = result => send({ id, result })
  if (scenario === 'exit') process.exit(7)
  if (scenario === 'bad-json') { console.log('PRIVATE invalid'); break }
  if (method === 'initialize') {
    if (scenario === 'quota') send({ id, error: { code: 429, message: 'quota PRIVATE' } })
    else reply({ protocolVersion: scenario === 'protocol' ? 99 : 1,
      agentInfo: { name: scenario === 'impostor' ? 'other' : 'peer', version: '1.0.0' }, agentCapabilities: { loadSession: true, sessionCapabilities: {close:{}} } })
  } else if (method === 'model/list') {
    reply({ data: [{ model: params.cursor ? 'demo' : 'other',
      supportedReasoningEfforts: [{ reasoningEffort: 'low' }] }], nextCursor: params.cursor ? null : 'more' })
  } else if (method === 'thread/start' || method === 'thread/resume') {
    if (params.sandbox !== 'read-only' || params.approvalPolicy !== 'on-request') process.exit(4)
    reply({ thread: { id: sessionId }, modelProvider: 'openai', model: params.model,
      reasoningEffort: scenario === 'mismatch' ? 'high' : params.config.model_reasoning_effort,
      sandbox: { type: 'readOnly' } })
  } else if (method === 'turn/start') {
    if (params.effort !== 'low' || params.model !== 'demo') process.exit(5)
    reply({ turn })
    if (scenario === 'denied') {
      send({ method: 'item/commandExecution/requestApproval', id: 77, params: ids })
      continue
    }
    if (scenario === 'reroute') notice('model/rerouted', { ...ids, toModel: 'other' })
    notice('item/agentMessage/delta', { ...ids, turnId: 'other', delta: 'unrelated' })
    notice('item/agentMessage/delta', { ...ids, delta: 'hello' })
    if (scenario !== 'cancel') notice('turn/completed', {
      threadId: sessionId, turn: { ...turn, status: scenario === 'failed' ? 'failed' : 'completed' },
    })
  } else if (method === 'session/close') {
    reply({})
  } else if (method === 'session/new' || method === 'session/load') {
    if (method === 'session/load') update('history')
    if (params.mcpServers?.length) {
      const [tool] = params.mcpServers
      if (tool.name !== 'hephaestus-text' || tool.command !== process.execPath || tool.env.length ||
          tool.args.length !== 1 || !tool.args[0].endsWith('text-mcp.ts')) process.exit(9)
      appendFileSync(log,'text-mcp\n')
    }
    reply({ sessionId, configOptions: options() })
  } else if (method === 'session/set_config_option') {
    if (params.configId === 'mode' && scenario === 'plan') {
      mode = params.value
      reply({ configOptions: options() })
      continue
    }
    if (params.configId !== 'thinking') process.exit(8)
    if (scenario !== 'mismatch') effort = params.value
    reply({ configOptions: options() })
  } else if (method === 'session/prompt') {
    if (scenario === 'denied') {
      send({ method: 'session/request_permission', id: 88,
        params: { sessionId, toolCall: { toolCallId: 'one' }, options: [] } })
      continue
    }
    if (scenario === 'plan' && mode !== 'plan') process.exit(6)
    if (scenario === 'leave-plan') notice('session/update', {
      sessionId, update: { sessionUpdate: 'current_mode_update', currentModeId: 'default' },
    })
    if (scenario === 'escalate') notice('session/update', {
      sessionId, update: { sessionUpdate: 'current_mode_update', currentModeId: 'auto' },
    })
    if (scenario === 'tool') notice('session/update',{sessionId,update:{
      sessionUpdate:'tool_call',toolCallId:'one',title:'PRIVATE',status:'pending'}})
    if (scenario === 'consult') {
      const question = params.prompt[0].text
      const resumed = question.includes('Continue your original task')
      if (resumed ? !question.includes('use cobalt') || question.includes('quartz reference')
                  : !question.includes('quartz reference') || !question.includes('check hue')) process.exit(10)
      update(JSON.stringify(resumed ? {type:'report',output:'cobalt'} :
        {type:'consult',question:'which hue',findings:'blue',attempted:'read reference'}))
      reply({stopReason:'end_turn'})
      continue
    }
    update('unrelated', 'someone-else')
    update('hello')
    if (scenario !== 'cancel') reply({ stopReason: scenario === 'failed' ? 'max_tokens' : 'end_turn' })
  }
}
