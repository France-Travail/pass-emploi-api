import { Decision, ProfilJeune, Verdict } from './scenario-orientation'

export interface ReponseSimulee {
  decision: Decision
  jugee: boolean
}

export function decider(
  profil: ProfilJeune,
  fichesDejaVues: string[],
  codeFiche: string
): ReponseSimulee {
  const fichesVues = [...fichesDejaVues, codeFiche]
  const verdictsDesReglesActives = profil.regles
    .filter(regle => fichesVues.includes(regle.conditionA_VU))
    .flatMap(regle => regle.verdicts)

  const decision =
    trancher(verdictsDesReglesActives, codeFiche) ??
    trancher(profil.verdicts, codeFiche)

  return decision
    ? { decision, jugee: true }
    : { decision: 'PAS_INTERESSE', jugee: false }
}

function trancher(
  verdicts: Verdict[],
  codeFiche: string
): Decision | undefined {
  const codeDomaine = codeFiche[0]
  const verdictDeLaFiche = verdicts.find(
    ({ cible }) => cible.portee === 'FICHE' && cible.codes.includes(codeFiche)
  )
  const verdictDuDomaine = verdicts.find(
    ({ cible }) =>
      cible.portee === 'DOMAINE' && cible.codes.includes(codeDomaine)
  )
  return (verdictDeLaFiche ?? verdictDuDomaine)?.decision
}

export class JeuneSimule {
  readonly fichesVues: string[] = []
  nombreDeCartesNonJugees = 0

  constructor(private readonly profil: ProfilJeune) {}

  repondre(codeFiche: string): Decision {
    const reponse = decider(this.profil, this.fichesVues, codeFiche)
    this.fichesVues.push(codeFiche)
    if (!reponse.jugee) this.nombreDeCartesNonJugees++
    return reponse.decision
  }
}
