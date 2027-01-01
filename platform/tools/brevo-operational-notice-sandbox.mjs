// Brevo API sandbox only. Never attach this probe to the production outbox.
// The sandbox drop header is mandatory and cannot be overridden.
const subjects = Object.freeze({
  "payment.authorized": "Pagamento autorizado",
  "payment.paid": "Pagamento confirmado",
  "payment.failed": "Pagamento não concluído",
  "payment.refunded": "Pagamento reembolsado",
  "payment.disputed": "Pagamento em análise",
  "shipment.assigned": "Entrega atribuída",
  "shipment.picked_up": "Pedido coletado",
  "shipment.in_transit": "Pedido em trânsito",
  "shipment.delivered": "Entrega registrada",
  "shipment.failed": "Entrega não concluída",
  "shipment.cancelled": "Entrega cancelada",
  "receipt.approved": "Recebimento confirmado",
  "proof.validated": "Comprovante validado",
});

export const operationalNoticeEvents = Object.freeze(Object.keys(subjects));

export function buildOperationalNotice(event) {
  if (!Object.hasOwn(subjects, event)) throw new Error("Unsupported operational notice");
  return Object.freeze({
    subject: "FraldaCycle | " + subjects[event],
    textContent: subjects[event] + ". Consulte sua conta FraldaCycle para acompanhar os detalhes.",
  });
}

export async function probeBrevoSandbox({ event, sender, credential }, fetchImpl = fetch) {
  const notice = buildOperationalNotice(event);
  if (typeof sender !== "string" || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(sender) ||
      typeof credential !== "string" || credential.trim().length === 0) {
    throw new Error("Sandbox sender and credential required");
  }
  let response;
  try {
    response = await fetchImpl("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
      headers: { "accept": "application/json", "content-type": "application/json", "api-key": credential },
      body: JSON.stringify({
        sender: { name: "FraldaCycle", email: sender },
        to: [{ email: "recipient@example.com" }],
        headers: { "X-Sib-Sandbox": "drop" },
        ...notice,
      }),
    });
  } catch {
    throw new Error("Brevo sandbox request failed");
  }
  if (response.status !== 201) throw new Error("Brevo sandbox did not accept request");
  // Do not log or persist provider response body; sandbox acceptance is not delivery.
  return Object.freeze({ sandboxAccepted: true, delivered: false, event });
}
