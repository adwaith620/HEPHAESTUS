// Parsing is deliberately local. A recognized request produces a draft, never consent.
export function memoryIntent(input: string) {
  const text = input.trim()
  const put =
    /^(remember this preference|remember this project decision|save this conversation summary(?: to my AI brain)?|save this information to my AI brain|remember this for all future projects|update this memory) ([a-z][a-z0-9-]{0,63}): (.+)$/is.exec(
      text,
    )
  if (put) {
    const verb = put[1]!.toLowerCase()
    const category = verb.includes('preference')
      ? 'preference'
      : verb.includes('decision')
        ? 'decision'
        : verb.includes('summary')
          ? 'session'
          : 'knowledge'
    return {
      type: 'put',
      id: put[2]!.toLowerCase(),
      body: put[3]!,
      category,
      update: verb.startsWith('update'),
      scope:
        verb.includes('future projects') || category === 'preference'
          ? 'global'
          : category === 'knowledge'
            ? 'private'
            : 'project',
    } as const
  }
  const forget = /^forget (?:this information )?([a-z][a-z0-9-]{0,63})$/i.exec(text)
  if (forget) return { type: 'forget', id: forget[1]!.toLowerCase() } as const
  if (/^(recall my preferences|use my usual coding preferences)$/i.test(text))
    return { type: 'preferences' } as const
  if (/^what do you remember about this project\??$/i.test(text)) return { type: 'project' } as const
  if (/^(resume my previous project|show what the previous agent completed)$/i.test(text))
    return { type: 'progress' } as const
}
