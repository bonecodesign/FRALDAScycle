const SLOT = 'sandbox-order-v1';
const identifier = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
const exact = (record, keys) => record && typeof record === 'object' && !Array.isArray(record) &&
  Object.keys(record).length === keys.length && keys.every(key => Object.hasOwn(record,key));
const terminalStates = new Set(['CANCELED','COMPLETED']);

// Offline lab adapter only. The caller provides a restricted database connection.
// No database provisioning, runtime wiring, network logistics calls or reset.
export function createPostgresOrderJournal(db) {
  if(typeof db?.query !== 'function') throw Error('database_required');
  async function inspect() {
    const result = await db.query(`SELECT i.run_id AS "runId", i.quotation_id AS "quotationId",
      i.request_id AS "requestId", o.order_id AS "orderId", t.status
      FROM fc_lalamove_sandbox_private.intent i
      LEFT JOIN fc_lalamove_sandbox_private.bound_order o ON o.request_id=i.request_id
      LEFT JOIN fc_lalamove_sandbox_private.terminal t ON t.order_id=o.order_id
      WHERE i.slot=$1`,[SLOT]);
    const record=result.rows[0];
    if(!record)return {state:'empty'};
    return {state:record.status?'terminal':record.orderId?'order_bound':'creation_uncertain',...record};
  }
  async function reserve(record) {
    if(!exact(record,['runId','quotationId','requestId']) ||
      ![record.runId,record.quotationId,record.requestId].every(identifier))throw Error('invalid_intent');
    const result=await db.query(`INSERT INTO fc_lalamove_sandbox_private.intent(slot,run_id,quotation_id,request_id)
      VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING RETURNING slot`,
      [SLOT,record.runId,record.quotationId,record.requestId]);
    if(result.rowCount!==1)throw Error('slot_already_used');
    // No automatic retry. An unknown outcome requires inspection and reconciliation.
    return {state:'creation_uncertain'};
  }
  async function bindOrder(record) {
    if(!exact(record,['requestId','orderId']) || ![record.requestId,record.orderId].every(identifier))throw Error('invalid_binding');
    const result=await db.query(`INSERT INTO fc_lalamove_sandbox_private.bound_order(request_id,order_id)
      SELECT request_id,$2 FROM fc_lalamove_sandbox_private.intent WHERE slot=$1 AND request_id=$3
      ON CONFLICT DO NOTHING RETURNING order_id`,[SLOT,record.orderId,record.requestId]);
    if(result.rowCount!==1)throw Error('binding_rejected');
    return {state:'order_bound'};
  }
  async function recordTerminal(record) {
    if(!exact(record,['orderId','status']) || !identifier(record.orderId) || !terminalStates.has(record.status))throw Error('invalid_terminal');
    const result=await db.query(`INSERT INTO fc_lalamove_sandbox_private.terminal(order_id,status)
      SELECT o.order_id,$2 FROM fc_lalamove_sandbox_private.bound_order o
      JOIN fc_lalamove_sandbox_private.intent i ON i.request_id=o.request_id
      WHERE i.slot=$1 AND o.order_id=$3 ON CONFLICT DO NOTHING RETURNING order_id`,
      [SLOT,record.status,record.orderId]);
    if(result.rowCount!==1)throw Error('terminal_rejected');
    return {state:'terminal'};
  }
  return Object.freeze({inspect,reserve,bindOrder,recordTerminal});
}
