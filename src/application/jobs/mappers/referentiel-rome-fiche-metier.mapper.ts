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
    definition: decoderLesRetoursALaLigneLitteraux(dto.definition),
    accesEmploi: decoderLesRetoursALaLigneLitteraux(dto.accesEmploi),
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
  const parCode = new Map<string, LienFicheMetierCentreInteretARecopier>()
  for (const lien of dto.centresInteretsLies ?? []) {
    const code = lien.centreInteret.code
    parCode.set(code, {
      codeRome: dto.code,
      codeCentreInteret: code,
      principal: lien.principal || (parCode.get(code)?.principal ?? false)
    })
  }
  return [...parCode.values()]
}

function decoderLesRetoursALaLigneLitteraux(
  texte: string | undefined
): string | null {
  return texte === undefined ? null : texte.replaceAll(String.raw`\n`, '\n')
}
