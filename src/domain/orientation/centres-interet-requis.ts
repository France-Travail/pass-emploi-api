export const CodesCentresInteretRequisToken = 'CodesCentresInteretRequisToken'

export function trouverCentresInteretManquants(
  requis: string[],
  importes: Set<string>
): string[] {
  return requis.filter(code => !importes.has(code))
}
