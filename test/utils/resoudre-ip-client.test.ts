import {
  RequeteAvecIp,
  resoudreIpClient
} from '../../src/utils/resoudre-ip-client'
import { expect } from '../utils'

function uneRequete(headers: Record<string, string>): RequeteAvecIp {
  return {
    headers,
    socket: { remoteAddress: '127.0.0.1' }
  }
}

describe('resoudreIpClient', () => {
  describe('variable absente (depuisForwarded = false)', () => {
    it('renvoie x-real-ip quand Forwarded est présent', () => {
      // Given
      const req = uneRequete({
        forwarded: 'for=6.6.6.6',
        'x-real-ip': '86.195.150.131'
      })

      // When
      const ip = resoudreIpClient(req, false)

      // Then
      expect(ip).to.equal('86.195.150.131')
    })

    it("renvoie l'adresse de la socket sans x-real-ip", () => {
      // Given
      const req = uneRequete({})

      // When
      const ip = resoudreIpClient(req, false)

      // Then
      expect(ip).to.equal('127.0.0.1')
    })
  })

  describe('variable vraie (depuisForwarded = true)', () => {
    it("renvoie l'IP du paramètre for de Forwarded", () => {
      // Given
      const req = uneRequete({
        forwarded: 'for=86.195.150.131',
        'x-real-ip': '95.111.137.7'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('86.195.150.131')
    })

    it("renvoie l'IP avec d'autres paramètres dans Forwarded", () => {
      // Given
      const req = uneRequete({
        forwarded: 'For=86.195.150.131;proto=https'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('86.195.150.131')
    })

    it("renvoie l'IP de la première entrée quand plusieurs", () => {
      // Given
      const req = uneRequete({
        forwarded: 'for=1.1.1.1, for=2.2.2.2'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('1.1.1.1')
    })

    it("renvoie l'IPv6 entre crochets sans port", () => {
      // Given
      const req = uneRequete({
        forwarded: 'for="[2001:db8::1]"'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('2001:db8::1')
    })

    it("renvoie l'IPv6 entre crochets avec port", () => {
      // Given
      const req = uneRequete({
        forwarded: 'for="[2001:db8::1]:4711"'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('2001:db8::1')
    })

    it("renvoie l'IPv4 avec port", () => {
      // Given
      const req = uneRequete({
        forwarded: 'for="1.2.3.4:80"'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('1.2.3.4')
    })

    it('se replie sur x-real-ip si Forwarded absent', () => {
      // Given
      const req = uneRequete({
        'x-real-ip': '95.111.137.7'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('95.111.137.7')
    })

    it('se replie sur x-real-ip si for=unknown', () => {
      // Given
      const req = uneRequete({
        forwarded: 'for=unknown',
        'x-real-ip': '95.111.137.7'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('95.111.137.7')
    })

    it('se replie sur x-real-ip si for=_cache', () => {
      // Given
      const req = uneRequete({
        forwarded: 'for=_cache',
        'x-real-ip': '95.111.137.7'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('95.111.137.7')
    })

    it('se replie sur x-real-ip si Forwarded vide', () => {
      // Given
      const req = uneRequete({
        forwarded: '',
        'x-real-ip': '95.111.137.7'
      })

      // When
      const ip = resoudreIpClient(req, true)

      // Then
      expect(ip).to.equal('95.111.137.7')
    })
  })
})
