// An explicit, stateless ACP attachment. No host-selected files, secrets or vault.
import { McpServer } from '@modelcontextprotocol/server'
import { StdioServerTransport } from '@modelcontextprotocol/server/stdio'
import { z } from 'zod'
import { wordCount } from '../providers/text-tools.ts'
import { version } from '../version.ts'

const server = new McpServer({ name: 'hephaestus-text', version })
server.registerTool(
  'word_count',
  {
    description: 'Count whitespace-separated words in supplied text.',
    inputSchema: z.strictObject({ text: z.string().max(4096) }),
    annotations: { readOnlyHint: true, destructiveHint: false, openWorldHint: false },
  },
  ({ text }) => ({ content: [{ type: 'text', text: String(wordCount(text)) }] }),
)
await server.connect(new StdioServerTransport())
