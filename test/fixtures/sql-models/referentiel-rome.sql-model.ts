import { AsSql } from '../../../src/infrastructure/sequelize/types'
import { ReferentielRomeCentreInteretDto } from '../../../src/infrastructure/sequelize/models/referentiel-rome-centre-interet.sql-model'
import { ReferentielRomeFicheMetierDto } from '../../../src/infrastructure/sequelize/models/referentiel-rome-fiche-metier.sql-model'

export function uneFicheMetierRomeDto(
  args: Partial<AsSql<ReferentielRomeFicheMetierDto>> = {}
): AsSql<ReferentielRomeFicheMetierDto> {
  const defaults: AsSql<ReferentielRomeFicheMetierDto> = {
    id: args.codeRome ?? 'A1101',
    codeRome: 'A1101',
    libelle: "Conducteur / Conductrice d'engins agricoles",
    definition:
      'Réalise des travaux agricoles mécanisés.\nAménage et prépare les terrains.',
    accesEmploi: 'Cet emploi est accessible sans diplôme particulier.',
    riasecMajeur: 'R',
    contextesTravail: [
      { categorie: 'CONDITIONS_TRAVAIL', libelle: 'En environnement allergène' }
    ],
    obsolete: false,
    active: true,
    dateMaj: new Date('2026-12-20T03:30:00.000Z')
  }
  return { ...defaults, ...args }
}

export function unCentreInteretRomeDto(
  args: Partial<AsSql<ReferentielRomeCentreInteretDto>> = {}
): AsSql<ReferentielRomeCentreInteretDto> {
  const defaults: AsSql<ReferentielRomeCentreInteretDto> = {
    id: args.code ?? '9',
    code: '9',
    libelle: "J'aime être au contact de la nature",
    dateMaj: new Date('2026-12-20T03:30:00.000Z')
  }
  return { ...defaults, ...args }
}
