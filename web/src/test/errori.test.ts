import { describe, expect, it } from 'vitest'
import { traduciErrore } from '../lib/errori'

describe('traduzione errori', () => {
  it('traduce i messaggi noti', () => {
    expect(traduciErrore('Invalid login credentials')).toBe('Email o password non corretti.')
    expect(traduciErrore('new row violates row-level security policy for table "ragazzi"')).toBe(
      'Non hai i permessi per questa operazione.',
    )
  })
  it('lascia invariati i messaggi sconosciuti', () => {
    expect(traduciErrore('boh')).toBe('boh')
  })
})
