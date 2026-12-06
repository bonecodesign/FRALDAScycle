import { openSync, closeSync, writeFileSync, fsyncSync, readFileSync, lstatSync } from 'node:fs';
import { join } from 'node:path';

const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const terminalStatuses = new Set(['CANCELED', 'COMPLETED']);
const exact = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj, k));
const validIntent = x => exact(x, ['runId','quotationId','requestId']) &&
  [x.runId,x.quotationId,x.requestId].every(identifier);
const validOrder = x => exact(x,['requestId','orderId']) && identifier(x.requestId) && identifier(x.orderId);
const validTerminal = x => exact(x,['orderId','status']) && identifier(x.orderId) && terminalStatuses.has(x.status);

// Offline, single-use journal. Requires a dedicated, existing private directory
// on a local filesystem with exclusive-create and fsync semantics.
// No network, no automatic reset, no credential or contact storage.
export function createOrderJournal(directory) {
  const stat = lstatSync(directory);
  if (!stat.isDirectory() || (stat.mode & 0o077) !== 0) throw Error('private_directory_required');
  const read = (name, validate) => {
    const path = join(directory, name);
    try {
      const st = lstatSync(path);
      if (!st.isFile() || (st.mode & 0o077) !== 0 || st.size > 2048) throw Error('unsafe_record');
      const record = JSON.parse(readFileSync(path,'utf8'));
      if (!validate(record)) throw Error('invalid_record');
      return record;
    } catch (e) {
      if (e?.code === 'ENOENT') return null;
      throw Error('journal_unreadable');
    }
  };
  const writeOnce = (name, record) => {
    // The file is never removed on error: even a partial write locks the slot.
    const fd = openSync(join(directory,name),'wx',0o600);
    try {
      writeFileSync(fd, JSON.stringify(record)+'\n');
      fsyncSync(fd);
    } finally { closeSync(fd); }
    const dirFd = openSync(directory,'r');
    try { fsyncSync(dirFd); } finally { closeSync(dirFd); }
  };
  function inspect() {
    const intent = read('intent.json',validIntent);
    const order = read('order.json',validOrder);
    const terminal = read('terminal.json',validTerminal);
    if ((!intent && (order || terminal)) || (order && order.requestId !== intent.requestId) ||
      (terminal && (!order || terminal.orderId !== order.orderId))) throw Error('journal_inconsistent');
    return { state: terminal ? 'terminal' : order ? 'order_bound' : intent ? 'creation_uncertain' : 'empty', intent, order, terminal };
  }
  function reserve(record) {
    if (!validIntent(record)) throw Error('invalid_intent');
    if (inspect().state !== 'empty') throw Error('slot_already_used');
    writeOnce('intent.json', record);
    return inspect();
  }
  function bindOrder(record) {
    const current = inspect();
    if (!validOrder(record) || current.state !== 'creation_uncertain' ||
      record.requestId !== current.intent.requestId) throw Error('binding_rejected');
    writeOnce('order.json',record);
    return inspect();
  }
  function recordTerminal(record) {
    const current = inspect();
    if (!validTerminal(record) || current.state !== 'order_bound' ||
      record.orderId !== current.order.orderId) throw Error('terminal_rejected');
    writeOnce('terminal.json',record);
    return inspect();
  }
  return Object.freeze({ inspect, reserve, bindOrder, recordTerminal });
}
