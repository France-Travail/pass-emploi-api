import { FicheMetierRomeDto } from '../../../infrastructure/clients/dto/pole-emploi.dto'
import { ContexteTravailRome } from '../../../infrastructure/sequelize/models/referentiel-rome-fiche-metier.sql-model'

export type FicheMetierRomeARecopier = {
  codeRome: string
  libelle: string
  definition: string | null
  accesEmploi: string | null
  riasecMajeur: string | null
  contextesTravail: ContexteTravailRome[]
  obsolete: boolean
  active: boolean
  dateMaj: Date
}

export type CentreInteretRomeARecopier = {
  code: string
  libelle: string
  dateMaj: Date
}

export type LienFicheMetierCentreInteretARecopier = {
  codeRome: string
  codeCentreInteret: string
  principal: boolean
}

export function versFicheMetier(
  dto: FicheMetierRomeDto,
  maintenant: Date
): FicheMetierRomeARecopier {
  return {
    codeRome: dto.code,
    libelle: dto.libelle,
    definition: versTexte(dto.definition),
    accesEmploi: versTexte(dto.accesEmploi),
    riasecMajeur: dto.riasecMajeur ?? null,
    contextesTravail: dto.contextesTravail ?? [],
    obsolete: dto.obsolete,
    active: !dto.obsolete,
    dateMaj: maintenant
  }
}

export function versCentresInteret(
  dtos: FicheMetierRomeDto[],
  maintenant: Date
): CentreInteretRomeARecopier[] {
  const parCode = new Map<string, CentreInteretRomeARecopier>()
  for (const dto of dtos) {
    for (const lien of dto.centresInteretsLies ?? []) {
      parCode.set(lien.centreInteret.code, {
        code: lien.centreInteret.code,
        libelle: lien.centreInteret.libelle,
        dateMaj: maintenant
      })
    }
  }
  return [...parCode.values()]
}

export function versLiensCentresInteret(
  dto: FicheMetierRomeDto
): LienFicheMetierCentreInteretARecopier[] {
  return (dto.centresInteretsLies ?? []).map(lien => ({
    codeRome: dto.code,
    codeCentreInteret: lien.centreInteret.code,
    principal: lien.principal
  }))
}

// L'API renvoie les retours à la ligne sous forme de "\n" littéraux
function versTexte(texte: string | undefined): string | null {
  return texte === undefined ? null : texte.replaceAll('\\n', '\n')
}
