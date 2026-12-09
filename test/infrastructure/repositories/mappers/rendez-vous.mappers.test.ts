import { toRendezVousDto } from '../../../../src/infrastructure/repositories/mappers/rendez-vous.mappers'
import { unRendezVous } from '../../../fixtures/rendez-vous.fixture'
import { expect } from '../../../utils'

describe('toRendezVousDto', () => {
  it('enregistre une modalité, une adresse et un organisme vides comme null', () => {
    // Given
    const rendezVous = unRendezVous({
      modalite: '',
      adresse: '',
      organisme: ''
    })

    // When
    const dto = toRendezVousDto(rendezVous)

    // Then
    expect(dto.modalite).to.be.null()
    expect(dto.adresse).to.be.null()
    expect(dto.organisme).to.be.null()
  })
})
