import { expect } from 'chai'
import { Jeune } from '../../src/domain/jeune'
import { maintenant, unJeune } from '../fixtures'

describe('Jeune', () => {
  it('enregistre le token push et sa date de mise à jour', () => {
    const jeune = Jeune.mettreAJourPushToken(unJeune(), 'token-fcm', maintenant)

    expect(jeune.pushNotificationToken).to.equal('token-fcm')
    expect(jeune.dateDerniereActualisationToken).to.equal(maintenant)
  })

  it('oublie le token push', () => {
    const jeune = Jeune.supprimerPushToken(
      unJeune({
        pushNotificationToken: 'token-fcm',
        dateDerniereActualisationToken: maintenant
      })
    )

    expect(jeune).to.deep.equal({
      ...unJeune(),
      pushNotificationToken: undefined,
      dateDerniereActualisationToken: undefined
    })
  })
})
