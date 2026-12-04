import { resoudreIpClient } from '../../src/utils/resoudre-ip-client'
import { expect } from '../utils'

const IP_DU_LB = '95.111.137.7'
const ADRESSE_SOCKET = '10.0.0.1'

describe('resoudreIpClient', () => {
  const cas: Array<{ forwarded: string; ipAttendue: string }> = [
    { forwarded: 'for=86.195.150.131', ipAttendue: '86.195.150.131' },
    { forwarded: 'For=86.195.150.131', ipAttendue: '86.195.150.131' },
    {
      forwarded: 'proto=https; for=86.195.150.131',
      ipAttendue: '86.195.150.131'
    },
    { forwarded: 'for=1.1.1.1, for=2.2.2.2', ipAttendue: '1.1.1.1' },
    { forwarded: 'for="1.2.3.4:80"', ipAttendue: '1.2.3.4' },
    { forwarded: 'for="[2001:db8::1]"', ipAttendue: '2001:db8::1' },
    { forwarded: 'for="[2001:db8::1]:4711"', ipAttendue: '2001:db8::1' },
    { forwarded: 'for=2a01:e0a::1f2:7', ipAttendue: '2a01:e0a::1f2:7' },
    { forwarded: 'for=::ffff:1.2.3.4', ipAttendue: '::ffff:1.2.3.4' },
    { forwarded: 'for=unknown', ipAttendue: IP_DU_LB },
    { forwarded: 'for=_cache', ipAttendue: IP_DU_LB },
    { forwarded: 'for=', ipAttendue: IP_DU_LB },
    { forwarded: 'for=pas-une-ip', ipAttendue: IP_DU_LB },
    { forwarded: 'xfor=1.2.3.4', ipAttendue: IP_DU_LB },
    { forwarded: 'proto=https, for=1.2.3.4', ipAttendue: IP_DU_LB },
    { forwarded: '', ipAttendue: IP_DU_LB }
  ]

  for (const { forwarded, ipAttendue } of cas) {
    it(`renvoie ${ipAttendue} pour Forwarded « ${forwarded} »`, () => {
      // When
      const ip = resoudreIpClient(
        { forwarded, 'x-real-ip': IP_DU_LB },
        ADRESSE_SOCKET
      )

      // Then
      expect(ip).to.equal(ipAttendue)
    })
  }

  it('renvoie x-real-ip sans Forwarded, comme en prod sans le LB', () => {
    // When
    const ip = resoudreIpClient(
      { 'x-real-ip': '86.195.150.131' },
      ADRESSE_SOCKET
    )

    // Then
    expect(ip).to.equal('86.195.150.131')
  })

  it("fait confiance à un Forwarded forgé : risque assumé tant que l'app est joignable sans le LB", () => {
    // When
    const ip = resoudreIpClient(
      { forwarded: 'for=6.6.6.6', 'x-real-ip': '86.195.150.131' },
      ADRESSE_SOCKET
    )

    // Then
    expect(ip).to.equal('6.6.6.6')
  })

  it("renvoie l'adresse de la socket sans Forwarded ni x-real-ip, ou avec un x-real-ip vide", () => {
    // When
    const sansEnTete = resoudreIpClient({}, ADRESSE_SOCKET)
    const avecXRealIpVide = resoudreIpClient(
      { 'x-real-ip': '' },
      ADRESSE_SOCKET
    )

    // Then
    expect(sansEnTete).to.equal(ADRESSE_SOCKET)
    expect(avecXRealIpVide).to.equal(ADRESSE_SOCKET)
  })

  it("ne renvoie rien sans aucune source d'IP", () => {
    // When
    const ip = resoudreIpClient({})

    // Then
    expect(ip).to.be.undefined()
  })
})
