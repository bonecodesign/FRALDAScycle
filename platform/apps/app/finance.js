import { setupWalletLogisticsExtras } from "/apps/app/action-states.js";
import { notify } from "/packages/ui/notify.js";
import "/packages/ui/iconography.js";
import { apiRequest } from "/packages/contracts/api-client.js";
import {saleSplit,deliverySplit} from "/packages/contracts/commercial-rules.js";

let activePaymentPreview=null;
let paymentSubmitting=false;

function validPaymentPreview(preview,transactionId){
  const product=preview?.product,freight=preview?.freight;
  if(!transactionId||preview?.transactionId!==transactionId||preview.currency!=='BRL'||
     preview.externalChargeCreated!==false||typeof preview.freightCheckoutBlocked!=='boolean'||
     !Number.isSafeInteger(preview.totalCents)||preview.totalCents<=0||
     !Number.isSafeInteger(product?.amountCents)||product.amountCents<=0||
     !Number.isSafeInteger(preview.wallet?.availableCents)||preview.wallet.availableCents<0||
     typeof preview.wallet.usableByThisAccount!=='boolean')return false;
  const split=saleSplit(product.amountCents);
  if(product.platformFeeCents!==split.platformCents||product.sellerCents!==split.sellerCents)return false;
  if(freight===null)return preview.totalCents===product.amountCents;
  if(!Number.isSafeInteger(freight?.partnerOrCourierCents)||freight.partnerOrCourierCents<=0||
     freight.partnerOrCourierCents>preview.totalCents)return false;
  const fee=deliverySplit(freight.partnerOrCourierCents);
  return freight.platformFeeCents===fee.platformCents && freight.customerTotalCents===fee.customerTotalCents &&
    preview.totalCents===product.amountCents+fee.customerTotalCents;
}

function currentProductCheckout(preview,transactionId){
  return validPaymentPreview(preview,transactionId)&&preview.freight===null&&
    preview.freightCheckoutBlocked===false&&sessionStorage.getItem('fc.activeTransactionId')===transactionId&&
    sessionStorage.getItem('fc.deliveryRequested')!=='true';
}

const paymentMoney=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(value??0)/100);

function setupPaymentFlow(){
  const content=document.getElementById('payment-content');
  if(content){const options=[...content.querySelectorAll('input[name="pay"]')],detail=document.getElementById('payment-method-detail'),error=document.getElementById('payment-error'),submit=document.getElementById('payment-submit');const contribution=()=>{const wallet=activePaymentPreview?.wallet;if(!wallet?.usableByThisAccount||wallet.availableCents<=0)return'';const maximum=Math.min(wallet.availableCents,activePaymentPreview.totalCents);return `<div class="form-group wallet-contribution"><label>Usar saldo da carteira</label><input class="input" name="walletAmount" type="number" min="0" max="${maximum}" step="1" value="${maximum}"><small>Valor em centavos, até ${paymentMoney(maximum)}. O restante seguirá no método escolhido.</small></div>`};const draw=method=>{if(paymentSubmitting||!activePaymentPreview)return;const wallet=activePaymentPreview?.wallet,full=wallet?.usableByThisAccount&&wallet.availableCents>=activePaymentPreview.totalCents;const views={pix:`<div class="payment-method-panel"><span class="feedback-icon success">◇</span><div><strong>Pix</strong><p>O provedor gerará somente o valor restante.</p></div></div>${contribution()}`,credit:`<div class="payment-method-panel payment-fields"><div class="form-group"><label>Número do cartão</label><input class="input" data-card-field inputmode="numeric" maxlength="19" placeholder="0000 0000 0000 0000"></div><div class="form-row"><div class="form-group"><label>Validade</label><input class="input" data-card-field maxlength="5" placeholder="MM/AA"></div><div class="form-group"><label>CVV</label><input class="input" data-card-field inputmode="numeric" maxlength="4" placeholder="000"></div></div></div>${contribution()}`,wallet:full?`<div class="payment-method-panel"><span class="feedback-icon success">▤</span><div><strong>Pagamento integral com carteira</strong><p>${paymentMoney(activePaymentPreview.totalCents)} será debitado após a confirmação.</p></div></div>`:'<div class="payment-method-panel warning-panel"><span class="feedback-icon warning">!</span><div><strong>Saldo insuficiente</strong><p>Combine o saldo disponível com PIX ou cartão.</p></div></div>'};detail.innerHTML=views[method];error.textContent='';submit.dataset.method=method;submit.disabled=!activePaymentPreview||(method==='wallet'&&!full);submit.textContent='Confirmar pagamento'};options.forEach(option=>option.addEventListener('change',()=>draw(option.value)));window.addEventListener('fc:payment-preview',()=>draw(options.find(option=>option.checked)?.value||'pix'));draw(options.find(option=>option.checked)?.value||'pix')}
  const receipt=document.getElementById('receipt-submit');
  receipt?.addEventListener('click',()=>notify('O comprovante estará disponível quando esta tela carregar uma transação real.'))
}
async function setupWallet(){
  const content=document.getElementById('wallet-content');if(!content)return;
  const open=document.getElementById('wallet-add-submit'),panel=document.getElementById('wallet-add-panel'),filter=document.getElementById('wallet-filter'),balance=document.getElementById('wallet-balance-value'),reserved=document.getElementById('wallet-reserved-value'),transactions=document.getElementById('wallet-transactions');
  const money=value=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(Number(value??0)/100);
  const creditKinds=new Set(['delivery_credit','purchase_refund','withdrawal_return']);
  filter?.addEventListener('change',()=>{content.querySelectorAll('[data-kind]').forEach(row=>row.hidden=filter.value!=='all'&&row.dataset.kind!==filter.value)});
  try{const [summary,result]=await Promise.all([apiRequest('/v1/courier/wallet'),apiRequest('/v1/courier/wallet/activity')]);balance.textContent=money(summary.wallet.availableCents);reserved.textContent=`Saldo reservado: ${money(summary.wallet.reservedCents)}`;open.hidden=summary.wallet.availableCents<2000;transactions.replaceChildren();for(const entry of result.activity.entries){const incoming=creditKinds.has(entry.kind),row=document.createElement('article');row.className='phone-card';row.dataset.kind=incoming?'credit':'debit';row.innerHTML=`<div><strong>${incoming?'Entrada':'Saída'}</strong><small>${new Date(entry.createdAt).toLocaleDateString('pt-BR')}</small></div><strong>${incoming?'+':'−'} ${money(entry.amountCents)}</strong>`;transactions.append(row)}if(!result.activity.entries.length)transactions.innerHTML='<div class="ui-state empty-state"><div class="state-icon">○</div><h2>Nenhuma movimentação</h2><p>Os lançamentos confirmados aparecerão aqui.</p></div>'}catch(cause){balance.textContent='Indisponível';reserved.textContent='Não foi possível consultar a carteira.';transactions.innerHTML=`<div class="ui-state error-state"><h2>Carteira indisponível</h2><p>${cause.message||'Tente novamente em instantes.'}</p></div>`}
  open?.addEventListener('click',()=>{panel.innerHTML='<form class="wallet-add-card" id="wallet-withdraw-form"><h2>Solicitar PIX</h2><p>Valor mínimo de R$ 20,00. Uma solicitação a cada sete dias.</p><label>Valor em reais<input class="input" name="amount" inputmode="decimal" required></label><label class="checkbox-row"><input type="checkbox" name="confirmed" required> Confirmo a solicitação</label><button class="button primary" type="submit">Solicitar</button><small class="field-error" role="alert"></small></form>';open.hidden=true;panel.querySelector('form').addEventListener('submit',async event=>{event.preventDefault();const form=event.currentTarget,error=form.querySelector('[role="alert"]'),amountCents=Math.round(Number(form.elements.amount.value.replace(',','.'))*100),key=sessionStorage.getItem('fc.walletWithdrawalKey')||crypto.randomUUID();sessionStorage.setItem('fc.walletWithdrawalKey',key);try{await apiRequest('/v1/courier/wallet/withdrawals',{method:'POST',body:{amountCents,idempotencyKey:key,confirmed:form.elements.confirmed.checked}});form.innerHTML='<h2>Solicitação registrada</h2><p>O pedido seguirá as aprovações internas antes do envio ao provedor.</p>';notify('Solicitação de PIX registrada')}catch(cause){error.textContent=cause.message||'Não foi possível solicitar o PIX.'}})});
  document.querySelectorAll('[data-action="edit-ad"]').forEach(button=>button.addEventListener('click',()=>notify('Edição do anúncio aberta')));
}

function setupRealPaymentCases(){
  const intentId=sessionStorage.getItem('fc.paymentIntentId');
  const submitCase=async(kind,reason,details,button,error,onSuccess)=>{if(!intentId){error.textContent='Pagamento não identificado. Abra esta opção pelo histórico da carteira.';return}const keyName='fc.paymentCase.'+kind+'.'+intentId;const idempotencyKey=sessionStorage.getItem(keyName)||crypto.randomUUID();sessionStorage.setItem(keyName,idempotencyKey);const original=button.textContent;button.disabled=true;button.innerHTML='<span class="inline-spinner"></span> Enviando...';error.textContent='';try{await apiRequest('/v1/payments/'+intentId+'/'+(kind==='refund'?'refunds':'disputes'),{method:'POST',body:{idempotencyKey,reason,details}});onSuccess()}catch(cause){error.textContent=cause.message||'Não foi possível registrar a solicitação.';button.disabled=false;button.textContent=original}};
  const refundButton=document.getElementById('refund-submit');const refundDetails=document.getElementById('refund-description');const refundError=document.getElementById('refund-error');const refundContent=document.getElementById('refund-content');
  refundButton?.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();const details=refundDetails.value.trim();if(details.length<10){refundError.textContent='Descreva a situação com pelo menos 10 caracteres.';return}void submitCase('refund','customer_request',details,refundButton,refundError,()=>{refundContent.innerHTML='<a class="back-link-inline" href="/app/wallet">← Carteira</a><div class="ui-state success-state"><div class="state-icon success">✓</div><span class="eyebrow">Solicitação recebida</span><h1>Reembolso em análise</h1><p>Registramos sua solicitação e você receberá atualizações no app.</p><div class="notice">Prazo médio: até 7 dias úteis.</div><a class="button primary block" href="/app/wallet">Voltar para a carteira</a></div>';notify('Solicitação enviada com sucesso')})},true);
  const disputeButton=document.getElementById('dispute-submit');const disputeReason=document.getElementById('dispute-reason');const disputeDetails=document.getElementById('dispute-details');const disputeError=document.getElementById('dispute-error');const disputeContent=document.getElementById('dispute-content');
  disputeButton?.addEventListener('click',event=>{event.preventDefault();event.stopImmediatePropagation();const reason=disputeReason.value;const details=disputeDetails.value.trim();if(!reason||details.length<10){disputeError.textContent='Selecione o motivo e descreva o ocorrido com pelo menos 10 caracteres.';return}void submitCase('dispute',reason,details,disputeButton,disputeError,()=>{disputeContent.innerHTML='<a class="back-link-inline" href="/app/wallet">← Carteira</a><div class="ui-state success-state"><div class="state-icon success">✓</div><span class="eyebrow">Mediação iniciada</span><h1>Disputa registrada</h1><p>O valor permanece protegido enquanto a equipe analisa as evidências.</p><div class="notice">Retorno estimado em até 2 dias úteis.</div><a class="button primary block" href="/app/wallet">Voltar à carteira</a></div>';notify('Disputa enviada para mediação')})},true)
}

async function loadPaymentSdk(tokenization){
  const existing=document.querySelector('script[data-payment-provider-sdk]');
  if(existing){if(existing.dataset.ready==='true')return;await new Promise((resolve,reject)=>{existing.addEventListener('load',resolve,{once:true});existing.addEventListener('error',reject,{once:true})});return}
  await new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=tokenization.sdkUrl;script.integrity=tokenization.sdkIntegrity;script.crossOrigin='anonymous';script.dataset.paymentProviderSdk='true';script.addEventListener('load',()=>{script.dataset.ready='true';resolve()},{once:true});script.addEventListener('error',()=>reject(new Error('SDK de pagamento indisponível.')),{once:true});document.head.append(script)})
}

async function setupRealPayments(){
  const submit=document.getElementById('payment-submit');
  const detail=document.getElementById('payment-method-detail');
  const error=document.getElementById('payment-error');
  if(!submit||!detail||!error)return;
  const transactionId=sessionStorage.getItem('fc.activeTransactionId');
  const ensureBillingCpf=()=>{
    if(!activePaymentPreview||submit.dataset.method!=='credit'||detail.querySelector('[name="billingCpf"]'))return;
    const wrapper=document.createElement('div');wrapper.className='form-group billing-identity';
    wrapper.innerHTML='<label>CPF da cobrança</label><input class="input" name="billingCpf" inputmode="numeric" autocomplete="off" maxlength="14" placeholder="000.000.000-00"><small>Deve coincidir com o CPF cadastrado. Isso não comprova a titularidade do cartão.</small>';
    detail.append(wrapper);
  };
  document.querySelectorAll('input[name="pay"]').forEach(option=>option.addEventListener('change',ensureBillingCpf));
  const choices=[...document.querySelectorAll('input[name="pay"]')];
  const block=message=>{
    activePaymentPreview=null;
    submit.disabled=true;
    choices.forEach(choice=>{choice.disabled=true});
    submit.textContent='Pagamento indisponível';
    detail.textContent='';
    error.textContent=message;
  };
  const changed='O pedido ou a entrega mudou. Confira o resumo novamente antes de pagar.';
  activePaymentPreview=null;
  submit.disabled=true;
  if(transactionId){
    try{
      const preview=await apiRequest('/v1/transactions/'+encodeURIComponent(transactionId)+'/payment-breakdown');
      if(!validPaymentPreview(preview,transactionId))throw new Error('Resumo do pagamento inválido. Consulte o pedido novamente.');
      if(transactionId!==sessionStorage.getItem('fc.activeTransactionId'))throw new Error(changed);
      const freight=preview.freight;
      document.getElementById('payment-product-value').textContent=paymentMoney(preview.product.amountCents);
      document.getElementById('payment-freight-row').textContent=freight?
        'Entrega '+paymentMoney(freight.partnerOrCourierCents)+' + comissão logística '+paymentMoney(freight.platformFeeCents)+' = '+paymentMoney(freight.customerTotalCents):
        'Sem frete cobrado nesta etapa';
      document.getElementById('payment-total-value').textContent=freight?'Subtotal '+paymentMoney(preview.totalCents)+' · Tarifa de processamento do frete a confirmar. Total final indisponível.':'Total '+paymentMoney(preview.totalCents);
      const walletOption=document.querySelector('input[name="pay"][value="wallet"]');
      const label=document.getElementById('payment-wallet-label');
      const usable=preview.wallet.usableByThisAccount;
      label.textContent=usable?paymentMoney(preview.wallet.availableCents)+' disponível':'Disponível somente para entregador titular';
      if(!currentProductCheckout(preview,transactionId)){
        block(freight||preview.freightCheckoutBlocked?
          'O pagamento com frete ainda está indisponível. Nenhuma cobrança foi enviada.':changed);
      }else{
        activePaymentPreview=preview;
        walletOption.disabled=!usable||preview.wallet.availableCents<preview.totalCents;
        submit.disabled=false;
        window.dispatchEvent(new Event('fc:payment-preview'));
        ensureBillingCpf();
      }
    }catch(cause){
      block(cause.message||'Não foi possível carregar o pedido.');
    }
  }else{
    block('Retorne à negociação e selecione o pedido que deseja pagar.');
  }
  submit.addEventListener('click',async event=>{
    const method=submit.dataset.method;
    event.preventDefault();event.stopImmediatePropagation();
    if(paymentSubmitting)return;
    if(!activePaymentPreview){submit.disabled=true;return}
    if(!currentProductCheckout(activePaymentPreview,transactionId)){block(changed);return}
    if(submit.disabled||!['pix','credit','wallet'].includes(method))return;
    const paymentOptions=[...document.querySelectorAll('input[name="pay"]')];
    const previousOptionStates=paymentOptions.map(option=>option.disabled);
    paymentSubmitting=true;
    paymentOptions.forEach(option=>{option.disabled=true});
    const original=submit.textContent;submit.disabled=true;submit.innerHTML='<span class="inline-spinner"></span> Preparando pagamento...';error.textContent='';
    try{
      const selectedWallet=method==='wallet'?activePaymentPreview?.totalCents:Number(detail.querySelector('[name="walletAmount"]')?.value??0);
      const maximumWallet=Math.min(activePaymentPreview?.wallet?.availableCents??0,activePaymentPreview?.totalCents??0);
      if(!Number.isSafeInteger(selectedWallet)||selectedWallet<0||selectedWallet>maximumWallet)throw new Error('Informe um valor válido do saldo da carteira.');
      if(method!=='wallet'&&selectedWallet===activePaymentPreview.totalCents)throw new Error('Selecione Saldo FraldaCycle para pagar integralmente com a carteira.');
      const walletAmountCents=selectedWallet;
      if(walletAmountCents>0&&!activePaymentPreview.wallet.usableByThisAccount)throw new Error('Saldo da carteira indisponível para esta conta.');
      const deliveryRequested=sessionStorage.getItem('fc.deliveryRequested')==='true';
      let paymentMethodToken,billingCpf;
      if(method==='credit'){
        ensureBillingCpf();
        const fields=[...detail.querySelectorAll('[data-card-field]')];
        const cpfField=detail.querySelector('[name="billingCpf"]');
        if(fields.length!==3||fields.some(field=>!field.value.trim())||!cpfField?.value.trim())throw new Error('Preencha os dados do cartão e o CPF da cobrança.');
        billingCpf=cpfField.value;
        const cardFields={pan:fields[0].value,expires:fields[1].value,securityCode:fields[2].value};
        const session=await apiRequest('/v1/payments/tokenization-sessions',{method:'POST'});await loadPaymentSdk(session.tokenization);
        const sdk=window.FraldaCyclePaymentProvider;if(!sdk?.tokenizeCard)throw new Error('Tokenização de cartão indisponível.');
        const tokenized=await sdk.tokenizeCard({clientToken:session.tokenization.clientToken,...cardFields});
        if(typeof tokenized?.token!=='string')throw new Error('Não foi possível tokenizar o cartão.');
        paymentMethodToken=tokenized.token;
      }
      // Tokenization can finish after the user switched orders.
      if(!currentProductCheckout(activePaymentPreview,transactionId)){
        paymentSubmitting=false;block(changed);return;
      }
      const keyName='fc.paymentIdempotency.'+transactionId;const idempotencyKey=sessionStorage.getItem(keyName)||crypto.randomUUID();sessionStorage.setItem(keyName,idempotencyKey);
      const result=await apiRequest('/v1/payments/intents',{method:'POST',body:{transactionId,idempotencyKey,method,paymentMethodToken,billingCpf,walletAmountCents,deliveryRequested}});
      if(typeof result.intent?.id!=='string'||!result.intent.id.trim()||result.intent.transactionId!==transactionId)throw new Error('Resposta do pagamento inválida. Consulte a operação antes de tentar novamente.');
      sessionStorage.setItem('fc.paymentIntentId',result.intent.id);window.location.assign('/app/payment-success');
    }catch(cause){
      paymentSubmitting=false;
      if(!currentProductCheckout(activePaymentPreview,transactionId)){block(changed);return}
      error.textContent=cause.message||'Não foi possível concluir o pagamento.';
      paymentOptions.forEach((option,i)=>{option.disabled=previousOptionStates[i]});
      submit.disabled=!activePaymentPreview;submit.textContent=original;
    }
  },true)
}

// Loading a result route is never proof of settlement. Server authorization
// remains the source of truth for chat and all subsequent actions.

async function setupPaymentStatus(){
  const panel=document.getElementById('payment-success-content');
  if(!panel)return;
  const message=document.getElementById('payment-status-message');
  const amount=document.getElementById('payment-status-amount');
  const refresh=document.getElementById('payment-status-refresh');
  if(!message||!amount||!refresh)return;
  const labels=Object.freeze({
    provider_pending:'Solicitação registrada. Aguardando envio ao provedor.',
    pending:'Pagamento pendente. Aguarde a confirmação.',
    authorized:'Pagamento autorizado. A confirmação financeira ainda está pendente.',
    paid:'Pagamento confirmado pelo servidor.',
    failed:'Pagamento não confirmado. Consulte o suporte antes de tentar novamente.',
    cancelled:'Pagamento cancelado.',
    refunded:'Pagamento reembolsado.',
    disputed:'Pagamento em contestação.',
  });
  const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  let busy=false;
  async function load(){
    if(busy)return;
    busy=true;refresh.disabled=true;panel.setAttribute('aria-busy','true');
    message.textContent='Consultando a situação do pagamento…';amount.textContent='';
    try{
      const tx=sessionStorage.getItem('fc.activeTransactionId'),id=sessionStorage.getItem('fc.paymentIntentId');
      if(!uuid.test(tx??'')||!uuid.test(id??''))throw Error('missing');
      const {payment}=await apiRequest('/v1/transactions/'+encodeURIComponent(tx)+'/payments/'+encodeURIComponent(id)+'/status');
      if(payment?.id!==id.toLowerCase()||payment.transactionId!==tx.toLowerCase()||payment.currency!=='BRL'||
        !Object.hasOwn(labels,payment.status)||!Number.isSafeInteger(payment.amountCents)||payment.amountCents<0||
        sessionStorage.getItem('fc.activeTransactionId')!==tx||sessionStorage.getItem('fc.paymentIntentId')!==id)throw Error('invalid');
      message.textContent=labels[payment.status];
      if(payment.status==='paid')amount.textContent='Valor confirmado: '+paymentMoney(payment.amountCents);
    }catch{message.textContent='Não foi possível confirmar a situação do pagamento. Atualize a consulta ou procure o suporte.';}
    finally{busy=false;refresh.disabled=false;panel.setAttribute('aria-busy','false');}
  }
  refresh.addEventListener('click',load);
  await load();
}

setupPaymentFlow();
void setupRealPayments();
void setupPaymentStatus();
void setupWallet();
setupRealPaymentCases();
setupWalletLogisticsExtras();

