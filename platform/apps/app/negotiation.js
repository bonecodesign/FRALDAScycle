import { notify } from "/packages/ui/notify.js";
import "/packages/ui/iconography.js";
import { detectProhibitedContent } from '/packages/contracts/content-moderation.js';
import { apiRequest } from "/packages/contracts/api-client.js";


function blockedChatContent(value) {
  const reasons=detectProhibitedContent(value,{chat:true});
  const messages={qr_code:'QR Codes não podem ser compartilhados no chat.',phone:'Telefones não podem ser compartilhados no chat.',email:'E-mails não podem ser compartilhados no chat.',external_link:'Links externos não podem ser compartilhados no chat.',external_contact:'Perfis de redes sociais não podem ser compartilhados no chat.',chat_conditions:'O preço e as condições não podem ser alterados pelo chat.'};
  return reasons.length?(messages[reasons[0]]||'Possível contato externo.')+' O servidor registrará o bloqueio para correção ou contestação.':'';
}

async function setupProtectedChat() {
  const form = document.getElementById("chat-form");
  if (!form) return;
  const input = document.getElementById("msg");
  const error = document.getElementById("chat-error");
  const gate = document.getElementById("chat-payment-gate");
  const submit = form.querySelector('button[type="submit"]');
  const transactionId = sessionStorage.getItem("fc.activeTransactionId");
  let chatAllowed = false;
  let reason = transactionId ? 'unavailable' : 'no_transaction';
  input.disabled = true;
  submit.disabled = true;
  if (gate) gate.textContent = "Verificando a autorização do chat…";
  if (transactionId) {
    try {
      const access = await apiRequest(`/v1/transactions/${encodeURIComponent(transactionId)}/chat-access`);
      chatAllowed = access.allowed === true;
      reason = access.reason;
    } catch {
      chatAllowed = false;
    }
  }
  if (gate && !chatAllowed) {
    const explanation = {
      no_transaction: "Abra uma operação para acessar a conversa.",
      payment_not_confirmed: "Aguarde a confirmação do pagamento.",
      institutional_acceptance_pending: "Aguarde o aceite da instituição para combinar a retirada.",
      transaction_closed: "Esta operação foi encerrada.",
    };
    gate.textContent = "Chat bloqueado. " + (Object.hasOwn(explanation, reason)
      ? explanation[reason] : "Não foi possível verificar o acesso. Tente novamente.");
  }

  // A sale may still allow consent revocation during a dispute. The separate
  // authorization endpoint decides eligibility, independently of chat access.
  const canCheckContact = (chatAllowed && reason === 'payment_confirmed')
    || (!chatAllowed && reason === 'payment_not_confirmed');
  const contactReady = canCheckContact ? setupSaleContact(transactionId) : null;

  let ownerId=null;
  const messages=document.getElementById('message-list');
  async function reloadMessages() {
    const result=await apiRequest(`/v1/transactions/${encodeURIComponent(transactionId)}/messages`);
    messages.replaceChildren();
    for(const item of result.items) { const row=document.createElement('div');row.className=item.author_id===ownerId?'message me':'message';row.textContent=item.body;messages.append(row); }
    if(!result.items.length)messages.textContent='Ainda não há mensagens nesta operação.';
  }
  if(chatAllowed) {
    try {
      ownerId=(await apiRequest('/v1/auth/session')).user.id;
      await reloadMessages();
      if (gate) {
        gate.textContent = reason === 'institutional_pickup_confirmed'
          ? 'A instituição aceitou a doação. Combine a retirada institucional pelo chat.'
          : reason === 'payment_confirmed'
            ? 'Pagamento confirmado. Combine a preparação e a entrega pelo chat.'
            : 'Chat disponível para combinar os detalhes da operação.';
      }
    } catch (problem) {
      chatAllowed = false;
      if (gate) gate.textContent = 'Chat indisponível. Não foi possível carregar a conversa.';
      error.textContent = problem.message;
    }
  }
  let retryKey=null, retryBody=null;
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!chatAllowed||submit.disabled)return;
    const draft=input.value;
    const message=draft.trim();
    if(!message) { error.textContent='Digite uma mensagem para enviar.';return; }
    if(message!==retryBody){retryBody=message;retryKey=crypto.randomUUID();}
    error.textContent=blockedChatContent(message);submit.disabled=true;
    try {
      await apiRequest(`/v1/transactions/${encodeURIComponent(transactionId)}/messages`,{method:'POST',body:{body:message,idempotencyKey:retryKey}});
      if(input.value===draft)input.value='';
      retryKey=null;retryBody=null;error.textContent='';await reloadMessages();notify('Mensagem operacional registrada');
    } catch(problem) {error.textContent=problem.message;}
    finally {submit.disabled=false;}
  });
  input.disabled=!chatAllowed;submit.disabled=!chatAllowed;
  await contactReady;
}

async function setupSaleContact(transactionId) {
  const panel = document.getElementById('contact-panel');
  const authorizationForm = document.getElementById('contact-authorization');
  const contactButton = document.getElementById('transaction-contact');
  const contactResult = document.getElementById('transaction-contact-result');
  if (!panel || !authorizationForm || !contactButton || !contactResult) return;
  const authorizationSubmit = authorizationForm.querySelector('button[type="submit"]');
  const authorizationError = authorizationForm.querySelector('[role="alert"]');
  const fields = authorizationForm.elements;
  const operation = `/v1/transactions/${encodeURIComponent(transactionId)}`;
  let authorizationVersion;
  try {
    const {authorization} = await apiRequest(`${operation}/contact-authorization`);
    if (!Number.isSafeInteger(authorization?.version) || authorization.version < 0
        || typeof authorization.emailAllowed !== 'boolean' || typeof authorization.phoneAllowed !== 'boolean') {
      throw new Error('Autorização indisponível.');
    }
    authorizationVersion = authorization.version;
    fields.emailAllowed.checked = authorization.emailAllowed;
    fields.phoneAllowed.checked = authorization.phoneAllowed;
    fields.confirmed.checked = false;
  } catch (problem) {
    if (problem.code !== 'contact_authorization_not_available') {
      authorizationForm.hidden = true;
      contactButton.hidden = true;
      panel.hidden = false;
      contactResult.textContent = 'Não foi possível consultar suas permissões de contato. Recarregue para tentar novamente.';
    }
    return;
  }
  authorizationForm.addEventListener('submit', async event => {
    event.preventDefault();
    if (authorizationSubmit.disabled) return;
    authorizationSubmit.disabled = true;
    authorizationError.textContent = '';
    try {
      const {authorization} = await apiRequest(`${operation}/contact-authorization`, {
        method:'PUT',
        body: {emailAllowed:fields.emailAllowed.checked, phoneAllowed:fields.phoneAllowed.checked,
          confirmed:fields.confirmed.checked, expectedVersion:authorizationVersion},
      });
      authorizationVersion = authorization.version;
      fields.confirmed.checked = false;
      notify(authorization.revoked ? 'Autorização revogada' : 'Autorização atualizada');
    } catch (problem) {
      authorizationError.textContent = problem.message;
    } finally {
      authorizationSubmit.disabled = false;
    }
  });
  contactButton.addEventListener('click', async () => {
    if (contactButton.disabled) return;
    contactButton.disabled = true;
    contactResult.textContent = 'Consultando…';
    try {
      const {contact} = await apiRequest(`${operation}/contact`);
      contactResult.textContent = [contact.displayName, contact.phone, contact.email].filter(Boolean).join(' · ');
      notify('Contato verificado consultado');
    } catch (problem) {
      contactResult.textContent = problem.message;
      contactButton.disabled = false;
    }
  });
  contactButton.disabled = false;
  authorizationSubmit.disabled = false;
  panel.hidden = false;
}

function setupSafetyActions() {
  const content = document.getElementById("safety-content");
  if (!content) return;
  const form = document.getElementById("safety-form");
  const reason = document.getElementById("safety-reason");
  const details = document.getElementById("safety-details");
  const error = document.getElementById("safety-error");
  let key=null;
  form?.addEventListener('submit',async event=>{
    event.preventDefault();
    if(!reason.value||details.value.trim().length<10){error.textContent='Selecione o motivo e descreva o ocorrido com pelo menos 10 caracteres.';return;}
    const submit=form.querySelector('button[type=submit]');submit.disabled=true;key??=crypto.randomUUID();
    try {
      const result=await apiRequest('/v1/support/tickets',{method:'POST',body:{category:'general',subject:'Denúncia: '+reason.value,details:details.value.trim(),transactionId:sessionStorage.getItem('fc.activeTransactionId')||null,idempotencyKey:key}});
      error.textContent='Denúncia registrada. Protocolo FC-S-'+result.ticket.protocol+'. Acompanhe em Ajuda.';
      form.reset();key=null;notify('Denúncia registrada no suporte');
    }catch(problem){error.textContent=problem.message;}
    finally{submit.disabled=false;}
  });
}

void setupProtectedChat();
setupSafetyActions();


