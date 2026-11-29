import test from 'node:test';
import assert from 'node:assert/strict';
import { contactName, profileContact, isValidPhone, missingContact } from '../utils/customerContact.ts';

test('poslo_name ima prednost nad Google imenom', () => {
  assert.equal(contactName({ poslo_name: 'Harun', full_name: 'Haris Google', name: 'X' }), 'Harun');
});
test('bez poslo_name koristi full_name pa name', () => {
  assert.equal(contactName({ full_name: 'Haris G' }), 'Haris G');
  assert.equal(contactName({ name: 'Samo Name' }), 'Samo Name');
  assert.equal(contactName({ poslo_name: '  ', full_name: 'Rezerva' }), 'Rezerva');
});
test('kontakt iz profila: e-mail iz prijave, telefon iz profila', () => {
  assert.deepEqual(profileContact({ email: 'a@b.ba', user_metadata: { poslo_name: 'A', phone: ' 061 123 456 ' } }), { name: 'A', phone: '061 123 456', email: 'a@b.ba' });
  assert.deepEqual(profileContact(null), { name: '', phone: '', email: '' });
});
test('provjera telefona', () => {
  assert.equal(isValidPhone('061 123 456'), true);
  assert.equal(isValidPhone('+387 61 123-456'), true);
  assert.equal(isValidPhone('12345'), false);
  assert.equal(isValidPhone('abc123456'), false);
  assert.equal(isValidPhone(''), false);
});
test('šta nedostaje u profilu', () => {
  assert.deepEqual(missingContact({ email: 'a@b.ba', user_metadata: { full_name: 'Ana' } }), ['phone']);
  assert.deepEqual(missingContact({ email: 'a@b.ba', user_metadata: {} }), ['name', 'phone']);
  assert.deepEqual(missingContact({ email: 'a@b.ba', user_metadata: { poslo_name: 'Ana', phone: '061123456' } }), []);
});
