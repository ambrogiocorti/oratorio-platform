import { describe, expect, it } from 'vitest'
import { applicaColori, contrasto, hexValido, testoBiancoLeggibile } from '../lib/colori'

describe('colori', () => {
  it('valida gli esadecimali', () => {
    expect(hexValido('#1E3A8A')).toBe(true)
    expect(hexValido('1E3A8A')).toBe(false)
    expect(hexValido('#1E3A8')).toBe(false)
  })
  it('calcola il contrasto WCAG', () => {
    expect(contrasto('#000000', '#ffffff')).toBeCloseTo(21, 0)
    expect(contrasto('#ffffff', '#ffffff')).toBeCloseTo(1, 5)
  })
  it('i colori del logo vanno bene con testo bianco, l’azzurro no', () => {
    expect(testoBiancoLeggibile('#1E3A8A')).toBe(true)
    expect(testoBiancoLeggibile('#B3141C')).toBe(true)
    expect(testoBiancoLeggibile('#A8D8EA')).toBe(false)
  })
  it('scrive le variabili CSS e ignora valori non validi', () => {
    const el = document.createElement('div')
    applicaColori({ primario: '#112233', accento: 'rosso', secondario: '#ABCDEF' }, el)
    expect(el.style.getPropertyValue('--brand')).toBe('#112233')
    expect(el.style.getPropertyValue('--accent')).toBe('')
    expect(el.style.getPropertyValue('--soft')).toBe('#ABCDEF')
  })
})
