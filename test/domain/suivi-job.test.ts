import { DateTime } from 'luxon'
import { Planificateur } from '../../src/domain/planificateur'
import { estNotifiable, SuiviJob } from '../../src/domain/suivi-job'
import { expect } from '../utils'

describe('SuiviJob', () => {
  describe('estNotifiable', () => {
    const unSuivi = (
      jobType: Planificateur.JobType,
      succes: boolean
    ): SuiviJob => ({
      jobType,
      dateExecution: DateTime.fromISO('2026-10-23T03:00:00Z'),
      succes,
      resultat: {},
      nbErreurs: succes ? 0 : 1,
      tempsExecution: 0
    })

    it("ne notifie un nettoyage d'archives qu'en échec", () => {
      // When - Then
      const jobType = Planificateur.JobType.NETTOYER_ARCHIVES_JEUNES
      expect(estNotifiable(unSuivi(jobType, true))).to.be.false()
      expect(estNotifiable(unSuivi(jobType, false))).to.be.true()
    })

    it("ne notifie le calcul des vues mensuelles qu'en échec : il tourne chaque nuit et ne calcule qu'une fois par mois", () => {
      // When - Then
      const jobType =
        Planificateur.JobType.CHARGER_LES_VUES_MENSUELLES_ANALYTICS
      expect(estNotifiable(unSuivi(jobType, true))).to.be.false()
      expect(estNotifiable(unSuivi(jobType, false))).to.be.true()
    })
  })
})
