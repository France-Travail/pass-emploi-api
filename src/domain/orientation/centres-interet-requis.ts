export const CodesCentresInteretRequisToken = 'CodesCentresInteretRequisToken'

export function trouverCentresInteretManquants(
  requis: readonly string[],
  importes: Set<string>
): string[] {
  return requis.filter(code => !importes.has(code))
}
