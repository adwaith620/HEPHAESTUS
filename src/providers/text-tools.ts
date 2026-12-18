export function wordCount(text: string) {
  return text.match(/\S+/gu)?.length ?? 0
}
