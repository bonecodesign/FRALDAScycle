import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

const script = (await readFile(new URL('../apps/app/negotiation.js', import.meta.url), 'utf8'))
  .replace(/^import .*;\s*$/gm, '')
  .replace('void setupProtectedChat();', 'const ready = setupProtectedChat();');

async function openChat(access, {transaction = 'test-operation', fail = '', eligible = false} = {}) {
  const calls = [], changes = [];
  const element = () => ({disabled: true, textContent: '', handlers: {},
    addEventListener(type, handler) { this.handlers[type] = handler; }, replaceChildren() {}});
  const panel = {hidden: true};
  const send = element(), save = element(), alert = element();
  const fields = {emailAllowed: element(), phoneAllowed: element(), confirmed: element()};
  const ids = {
    'chat-form': {...element(), querySelector: () => send},
    'chat-payment-gate': element(), 'chat-error': element(), msg: element(),
    'message-list': element(), 'contact-panel': panel, 'transaction-contact': element(),
    'transaction-contact-result': element(),
    'contact-authorization': {...element(), elements: fields,
      querySelector: selector => selector.includes('alert') ? alert : save},
  };
  const context = {
    notify() {}, document: {getElementById: id => ids[id] ?? null},
    sessionStorage: {getItem: () => transaction},
    async apiRequest(path, options) {
      const endpoint = path.split('/').at(-1);
      calls.push(endpoint);
      if (options?.method === 'PUT') {
        changes.push({...options.body});
        return {authorization: {version: 1, revoked: true}};
      }
      if (endpoint === fail) throw new Error('Falha de teste');
      if (endpoint === 'contact-authorization' && !eligible) {
        throw Object.assign(new Error('Indisponível'), {code: 'contact_authorization_not_available'});
      }
      return {'chat-access': access, session: {user: {id: 'synthetic'}}, messages: {items: []},
        'contact-authorization': {authorization: {version: 0, emailAllowed: false, phoneAllowed: false}}}[endpoint];
    },
  };
  await vm.runInNewContext(script + '\nready;', context);
  return {calls, gate: ids['chat-payment-gate'].textContent, send, input: ids.msg, panel,
    contact: ids['transaction-contact'], save, fields, changes,
    submitChoice: () => ids['contact-authorization'].handlers.submit({preventDefault() {}})};
}

test('institutional pickup opens the chat without claiming payment or offering paid contact', async () => {
  const result = await openChat({allowed: true, reason: 'institutional_pickup_confirmed'});
  assert.match(result.gate, /retirada institucional/i);
  assert.doesNotMatch(result.gate, /pagamento confirmado/i);
  assert.deepEqual(result.calls, ['chat-access', 'session', 'messages']);
  assert.equal(result.input.disabled || result.send.disabled, false);
  assert.equal(result.panel.hidden && result.contact.disabled && result.save.disabled, true);
});

test('pending institutional acceptance and closed operations explain the block without offering contact', async () => {
  for (const [reason, message] of [['institutional_acceptance_pending', /instituição/i], ['transaction_closed', /encerrada/i]]) {
    const result = await openChat({allowed: false, reason});
    assert.match(result.gate, message);
    assert.deepEqual(result.calls, ['chat-access']);
    assert.ok(result.input.disabled && result.send.disabled && result.contact.disabled && result.panel.hidden);
  }
});

test('unpaid, missing and unverified operations keep the chat and contact controls unavailable', async () => {
  for (const options of [{}, {transaction: null}, {fail: 'chat-access'}]) {
    const result = await openChat({allowed: false, reason: 'payment_not_confirmed'}, options);
    assert.match(result.gate, /Chat bloqueado/);
    assert.ok(result.input.disabled && result.send.disabled && result.contact.disabled && result.panel.hidden);
    assert.ok(!result.calls.includes('messages') && !result.calls.includes('contact'));
    if (options.transaction === null) assert.deepEqual(result.calls, []);
  }
});

test('payment alone never exposes controls without separate eligibility or reads contacts', async () => {
  const paid = {allowed: true, reason: 'payment_confirmed'};
  for (const eligible of [false, true]) {
    const result = await openChat(paid, {eligible});
    assert.match(result.gate, /Pagamento confirmado/);
    assert.equal(result.input.disabled || result.send.disabled, false);
    assert.equal(result.panel.hidden, !eligible);
    assert.equal(result.save.disabled, !eligible);
    assert.equal(result.contact.disabled, !eligible);
    assert.ok(!result.calls.includes('contact'));
    if (eligible) assert.equal(result.fields.emailAllowed.checked || result.fields.phoneAllowed.checked, false);
  }
});

test('separate consent eligibility preserves revocation when chat is unavailable', async () => {
  const result = await openChat({allowed: false, reason: 'payment_not_confirmed'}, {eligible: true});
  assert.ok(result.input.disabled && result.send.disabled);
  assert.equal(result.panel.hidden, false);
  assert.equal(result.fields.confirmed.checked, false);
  assert.deepEqual(result.changes, []);
  result.fields.confirmed.checked = true;
  await result.submitChoice();
  assert.deepEqual(result.changes, [{emailAllowed:false, phoneAllowed:false, confirmed:true, expectedVersion:0}]);
  assert.equal(result.fields.confirmed.checked, false);
  assert.ok(!result.calls.includes('contact') && !result.calls.includes('messages'));
});

test('a failed session or message load does not announce usable chat', async () => {
  for (const fail of ['session', 'messages']) {
    const result = await openChat({allowed: true, reason: 'payment_confirmed'}, {fail});
    assert.match(result.gate, /indisponível/i);
    assert.ok(result.input.disabled && result.send.disabled);
  }
});
