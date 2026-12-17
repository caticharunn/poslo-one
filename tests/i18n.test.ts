import test from 'node:test';
import assert from 'node:assert/strict';
import { convertText, convertDeep, langFromLocale } from '../mobile/src/i18n.ts';

test('jezik uređaja', () => {
  assert.equal(langFromLocale('hr-HR'), 'hr');
  assert.equal(langFromLocale('sr-Latn-RS'), 'sr');
  assert.equal(langFromLocale('bs-BA'), 'bs');
  assert.equal(langFromLocale('de-DE'), 'en');
});

test('hrvatski', () => {
  assert.equal(convertText('Rezervišite termin ove sedmice', 'hr'), 'Rezervirajte termin ovog tjedna');
  assert.equal(convertText('Sačuvaj promjene', 'hr'), 'Spremi promjene');
  assert.equal(convertText('Ko je uposlenik? Cjenovnik', 'hr'), 'Tko je zaposlenik? Cjenik');
});

test('srpski (ekavica)', () => {
  assert.equal(convertText('Sljedeći termin je u srijedu', 'sr'), 'Sledeći termin je u sredu');
  assert.equal(convertText('Uposlenici i cjenovnik', 'sr'), 'Radnici i cenovnik');
});

test('ne dira dijelove drugih riječi i funkcije vraćaju pretvoreno', () => {
  assert.equal(convertText('Kolač i kost', 'hr'), 'Kolač i kost');
  assert.equal(convertDeep({ f: (n: number) => `${n} uposlenika` }, 'hr').f(3), '3 zaposlenika');
});
