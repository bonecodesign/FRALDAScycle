import { ServiceError } from "./service-error.js";
import { hasSectorScope as hasScope, requireSectorScope as requireScope } from "./authorization.js";
import { institutionReceiptReadiness } from "../../packages/contracts/institution-receipt-readiness.js";
import { sellerSettlementReadiness } from "../../packages/contracts/settlement-readiness.js";
import { prepareFreightLinkedPayout } from "../../packages/contracts/freight-payout-link.js";
import { pilotBhLocation, pilotBhPostalCode } from "./pilot-bh.js";
export class LogisticsError extends ServiceError {
  constructor(code, status, message) {
    super(code, status, message);
  }
}
const MODES=new Set(["partner"]);
const ELIGIBLE=new Set(["paid","in_delivery"]);
function publicShipment(row){return {
  id:row.id,transactionId:row.transaction_id,mode:row.mode,insured:row.insured,
  status:row.status,estimatedDeliveryAt:row.estimated_delivery_at??null,events:row.events??[],
  logisticsResponsibility:row.logistics_payer_id===row.buyer_id?'buyer':null,
  freightCents:null,freightChargeAvailable:false,
}}
export function createLogisticsService(repository,provider,mediaProvider,{pilotBh=null,courierOffersRequired=false,addressGeocoder=null}={}){
  return Object.freeze({
    async courierPage(actor,{history=false,page='1'}={}) {
      if (!['courier','admin'].includes(actor?.role)) throw new LogisticsError('forbidden',403,'Use a conta do entregador para consultar suas operações.');
      if (!/^[1-9][0-9]{0,5}$/.test(String(page)) || Number(page)>100000) throw new LogisticsError('invalid_page',400,'Informe uma página válida.');
      const number=Number(page),options={limit:51,offset:(number-1)*50};
      const rows=history?await repository.courierHistory(actor.id,options):await repository.courierShipments(actor.id,options);
      const items=rows.slice(0,50).map(row=>history
        ? {id:row.id,status:row.status,mode:row.mode,updatedAt:row.updated_at}
        : {id:row.id,status:row.status,mode:row.mode,insured:row.insured,estimatedDeliveryAt:row.estimated_delivery_at??null});
      return {items,page:number,hasMore:rows.length>50};
    },
    async courierHistory(actor) {
      if (!['courier','admin'].includes(actor?.role)) throw new LogisticsError('forbidden',403,'Use a conta do entregador para consultar seu histórico.');
      const rows = await repository.courierHistory(actor.id);
      return rows.map(row => ({id:row.id,status:row.status,mode:row.mode,updatedAt:row.updated_at}));
    },
    async courierShipments(actor) {
      if (!['courier','admin'].includes(actor?.role)) throw new LogisticsError('forbidden',403,'Use a conta do entregador para consultar suas entregas.');
      const rows = await repository.courierShipments(actor.id);
      return rows.map(row => ({id:row.id,status:row.status,mode:row.mode,insured:row.insured,estimatedDeliveryAt:row.estimated_delivery_at??null}));
    },
    ownAddresses(userId) { return repository.ownAddresses(userId); },
    async createAddress(userId,input) {
      const address={};
      for(const field of ["label","street","number","district","city"]) {
        address[field]=String(input?.[field]??"").trim();
        if(address[field].length<1||address[field].length>150)throw new LogisticsError("invalid_address",422,"Preencha os campos do endereço.");
      }
      address.postalCode=String(input?.postalCode??"").replace(/\D/g,"");
      address.state=String(input?.state??"").trim().toUpperCase();
      address.complement=String(input?.complement??"").trim()||null;
      if(!/^\d{8}$/.test(address.postalCode)||
        !["AC","AL","AP","AM","BA","CE","DF","ES","GO","MA","MT","MS","MG","PA","PB","PR","PE","PI","RJ","RN","RS","RO","RR","SC","SP","SE","TO"].includes(address.state)||
        (address.complement&&address.complement.length>150))throw new LogisticsError("invalid_address",422,"Informe CEP, estado e complemento válidos.");
      if(!pilotBhLocation(pilotBh,address.city,address.state)||!pilotBhPostalCode(pilotBh,address.postalCode))throw new LogisticsError("pilot_outside_bh",403,"O piloto aceita somente endereços de Belo Horizonte, MG, com CEP da capital.");
      if(addressGeocoder){const geocode=await addressGeocoder.geocodeBh([address.street,address.number,address.district,address.city,address.state,address.postalCode].filter(Boolean).join(', '));if(geocode.partialMatch)throw new LogisticsError('address_geocode_partial',422,'Confirme um endereço completo e exato.');Object.assign(address,{latitude:geocode.latitude,longitude:geocode.longitude,geocodeVerifiedAt:new Date().toISOString(),geocodeProvider:geocode.provider});}
      return repository.createAddress(userId,address);
    },
    async shareAddress(userId,shipmentId,input) {
      if(input?.confirmed!==true||input?.noticeVersion!=="FC-ADDRESS-1")throw new LogisticsError("address_consent_required",422,"Confirme o aviso de compartilhamento do endereço.");
      const addressId=String(input?.addressId??"");
      if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(addressId))throw new LogisticsError("invalid_address",422,"Selecione seu endereço.");
      return repository.shareAddress({actorId:userId,shipmentId,addressId});
    },
    sharedAddresses(userId,shipmentId) { return repository.sharedAddresses({userId,shipmentId}); },
    async settlementStatus(actor, shipmentId) {
      const proof = await repository.receiptEvidence({ userId: actor.id, shipmentId,
        reviewer: hasScope(actor, "admin:deliveries:validate") });
      if (!proof) throw new LogisticsError("receipt_not_found", 404, "Recebimento não encontrado.");
      return proof.kind==='donation'?institutionReceiptReadiness(proof):sellerSettlementReadiness(proof);
    },
    async sellerPayoutStatus(actor,shipmentId){const row=await repository.sellerPayoutStatus({actorId:actor.id,shipmentId,reviewer:hasScope(actor,'admin:deliveries:validate')});if(!row)throw new LogisticsError('seller_payout_not_found',404,'Repasse do vendedor não encontrado.');const financial=prepareFreightLinkedPayout(row,'seller');const blockers=[...financial.blockers];if(row.kind!=='sale')blockers.push('unsupported_transaction_kind');if(row.shipment_status!=='delivered'||!row.proof_id)blockers.push('delivery_proof_pending');if(row.transaction_status!=='in_delivery')blockers.push('transaction_not_eligible');if(row.paid_count!==1||row.payment_status!=='paid'||!row.payment_provider_reference)blockers.push('payment_not_confirmed');if(row.financial_case_pending!==false)blockers.push('financial_case_pending');if(!row.approved_at)blockers.push('receiver_approval_pending');if(!row.validated_at)blockers.push('proof_validation_pending');return {eligible:blockers.length===0,blockers,status:row.payout_status??'not_prepared',grossProductCents:financial.grossProductCents??null,platformFeeCents:financial.productPlatformFeeCents??null,sellerAmountCents:financial.sellerAmountCents??null,preparedAt:row.prepared_at??null,payoutAllowed:false};},
    async prepareSellerPayout(actor,shipmentId,input){requireScope(actor,'admin:deliveries:validate');if(input?.confirmed!==true)throw new LogisticsError('explicit_payout_preparation_required',422,'Confirme a preparação da obrigação de repasse.');return repository.prepareSellerPayout({actorId:actor.id,shipmentId});},
    async courierPayoutStatus(actor,shipmentId){
      const row=await repository.courierPayoutStatus({actorId:actor.id,shipmentId,reviewer:hasScope(actor,'admin:deliveries:validate')});
      if(!row)throw new LogisticsError('courier_payout_not_found',404,'Repasse do entregador não encontrado.');
      const sale=row.kind==='sale',exchange=row.kind==='exchange';const financial=sale?prepareFreightLinkedPayout(row,'courier'):null;const blockers=[...(financial?.blockers??[])];
      if(!sale)blockers.push(exchange?'exchange_freight_not_configured':'unsupported_transaction_kind');
      if(row.shipment_status!=='delivered'||!row.proof_id)blockers.push('delivery_proof_pending');
      if(row.transaction_status!=='in_delivery')blockers.push('transaction_not_eligible');
      if(sale){
        if(row.paid_count!==1||row.payment_status!=='paid'||!row.payment_provider_reference)blockers.push('payment_not_confirmed');
      }
      if(row.financial_case_pending!==false)blockers.push('financial_case_pending');
      if(!row.approved_at)blockers.push('receiver_approval_pending');
      if(!row.validated_at)blockers.push('proof_validation_pending');
      if(!row.courier_id)blockers.push('courier_not_assigned');
      return {eligible:blockers.length===0,blockers,status:sale?row.payout_status??'not_prepared':'not_prepared',freightCents:sale?financial.freightCents??null:null,platformFeeCents:sale?(row.payout_status?row.payout_platform_fee_cents:null):null,courierAmountCents:sale?(row.payout_status?row.courier_amount_cents:null):null,preparedAt:sale?row.prepared_at??null:null,payoutAllowed:false};
    },
    async prepareCourierPayout(actor,shipmentId,input){requireScope(actor,'admin:deliveries:validate');if(input?.confirmed!==true)throw new LogisticsError('explicit_payout_preparation_required',422,'Confirme a preparação da obrigação de repasse.');return repository.prepareCourierPayout({actorId:actor.id,shipmentId});},
    async proofPhoto(actor, shipmentId) {
      const proof = await repository.receiptEvidence({ userId: actor.id, shipmentId,
        reviewer: hasScope(actor, "admin:deliveries:validate") });
      if (!proof) throw new LogisticsError("receipt_not_found", 404, "Comprovante não encontrado.");
      if (!mediaProvider) throw new LogisticsError("provider_not_configured", 503, "A leitura privada da foto ainda não foi configurada.");
      return mediaProvider.signedProofRead(actor.id, proof.media_key);
    },
    async receiptEvidence(actor, shipmentId) {
      const proof = await repository.receiptEvidence({
        userId: actor.id, shipmentId, reviewer: hasScope(actor, "admin:deliveries:validate"),
      });
      if (!proof) throw new LogisticsError("receipt_not_found", 404, "Comprovante não encontrado.");
      return {
        id: proof.id, courierId: proof.courier_id, operationKind: proof.kind,
        createdAt: proof.created_at, approvedAt: proof.approved_at ?? null,
        validatedAt: proof.validated_at ?? null, payoutStatus: "not_configured",
      };
    },
    async approveReceipt(actorId, shipmentId, input) {
      if (input?.approved !== true) throw new LogisticsError("explicit_approval_required", 422, "Confirme explicitamente que recebeu e verificou o produto.");
      return repository.recordReceiptDecision({ actorId, shipmentId });
    },
    async validateProof(actor, shipmentId, input) {
      requireScope(actor, "admin:deliveries:validate");
      const reason = String(input?.reason ?? "").trim();
      if (input?.validated !== true || reason.length < 10 || reason.length > 1000) {
        throw new LogisticsError("invalid_proof_validation", 422, "Confirme a validação e registre sua justificativa.");
      }
      return repository.recordReceiptDecision({ actorId: actor.id, shipmentId, validation: true, reason });
    },
    async completeInstitutionalReceipt(actor,shipmentId,input) {
      requireScope(actor,'admin:deliveries:validate');
      if(input?.confirmed!==true||Object.keys(input).some(key=>key!=='confirmed'))throw new LogisticsError('explicit_institutional_completion_required',422,'Confirme explicitamente a conclusão do recebimento institucional.');
      return repository.completeInstitutionalReceipt({actorId:actor.id,shipmentId});
    },
    async processWebhook(event){
      const result=await repository.processWebhook(event);
      if(result.missing)throw new LogisticsError("shipment_not_found",404,"Entrega não encontrada.");
      return {accepted:true,duplicate:Boolean(result.duplicate),ignored:Boolean(result.ignored),status:result.status??null};
    },
    async create(buyerId,input){
      const transactionId=String(input?.transactionId??"");const mode=String(input?.mode??"");
      const idempotencyKey=String(input?.idempotencyKey??"").trim();const insured=Boolean(input?.insured);
      if(!/^[0-9a-f-]{36}$/i.test(transactionId))throw new LogisticsError("invalid_transaction",422,"Transação inválida.");
      if(!MODES.has(mode))throw new LogisticsError("invalid_shipment_mode",422,"Modalidade de entrega inválida.");
      if(idempotencyKey.length<16||idempotencyKey.length>128)throw new LogisticsError("invalid_idempotency_key",422,"Chave de idempotência inválida.");
      const context=await repository.context({buyerId,transactionId,idempotencyKey,mode,insured});
      if(context.existing){
        const existing=context.shipment;
        if(existing.buyer_id!==buyerId||existing.transaction_id!==transactionId||existing.mode!==mode||existing.insured!==insured)throw new LogisticsError('shipment_idempotency_conflict',409,'Chave de idempotência já utilizada para outra solicitação.');
        return {shipment:publicShipment(existing),reused:true};
      }
      const transaction=context.transaction;if(!transaction)throw new LogisticsError("transaction_not_found",404,"Transação não encontrada.");
      if(transaction.kind==='donation')throw new LogisticsError("donation_institutional_pickup_only",409,"Doações permitem somente retirada combinada pela instituição.");
      if(!ELIGIBLE.has(transaction.status))throw new LogisticsError("shipment_not_allowed",409,"Esta transação ainda não permite entrega.");
      // Coverage is unavailable until a separate insurance homologation.
      // Keep historical idempotent reads above, but never create new insured shipments.
      if(insured)throw new LogisticsError("shipment_insurance_unavailable",409,"Seguro indisponível até contratação e homologação.");
      const created=await repository.createShipment({transactionId,buyerId,sellerId:transaction.seller_id,mode,insured,idempotencyKey});
      if(created.reused)return {shipment:publicShipment(created),reused:true};
      const remote=await provider.createShipment({shipmentId:created.id,transactionId,mode,insured,idempotencyKey});
      const attached=await repository.attachProvider({shipmentId:created.id,...remote});
      return {shipment:publicShipment(attached),reused:false};
    },
    async collect(courierId,shipmentId,input){
      if(input?.confirmed!==true||input?.noticeVersion!=='FC-COLLECTION-1'||Object.keys(input).some(key=>!['confirmed','noticeVersion'].includes(key)))throw new LogisticsError('explicit_collection_required',422,'Confirme explicitamente a coleta da entrega atribuída.');
      return repository.collect({courierId,shipmentId});
    },
    async courierContact(actor,shipmentId){
      if(actor?.role!=='courier')throw new LogisticsError('forbidden',403,'Somente o entregador atribuído pode consultar o contato logístico.');
      return repository.courierContact({courierId:actor.id,shipmentId});
    },
    async assign(courierId,shipmentId,input={}){
      let shipment;
      if(courierOffersRequired){if(input?.confirmed!==true||Object.keys(input).some(key=>!['offerId','confirmed'].includes(key))||!/^[0-9a-f-]{36}$/i.test(String(input.offerId??'')))throw new LogisticsError('courier_offer_required',422,'Aceite a oferta de entrega vigente.');shipment=await repository.acceptCourierOffer({courierId,shipmentId,offerId:input.offerId});}
      else shipment=await repository.assignCourier({courierId,shipmentId});
      if(!shipment)throw new LogisticsError("shipment_not_available",409,"Entrega não está disponível.");
      return publicShipment(shipment);
    },
    async detail(userId,shipmentId){
      const shipment=await repository.detail({userId,shipmentId});
      if(!shipment)throw new LogisticsError("shipment_not_found",404,"Entrega não encontrada.");
      return publicShipment(shipment);
    },
    async proof(courierId,shipmentId,input){
      const mediaKey=typeof input?.mediaKey==="string"?input.mediaKey.trim():"";
      const recipientName=typeof input?.recipientName==="string"?input.recipientName.trim():"";
      // Accept only coordinates actually supplied as numbers; null, blank strings,
      // booleans and arrays must never become an apparent GPS location.
      const latitude=input?.latitude;const longitude=input?.longitude;
      if(!/^[a-zA-Z0-9/_-]{8,512}$/.test(mediaKey))throw new LogisticsError("invalid_proof_media",422,"Envie uma foto válida.");
      if(recipientName.length<2||recipientName.length>100)throw new LogisticsError("invalid_recipient",422,"Informe quem recebeu.");
      if(!Number.isFinite(latitude)||latitude< -90||latitude>90||!Number.isFinite(longitude)||longitude< -180||longitude>180)throw new LogisticsError("invalid_location",422,"Localização da entrega inválida.");
      const proof=await repository.addProof({courierId,shipmentId,mediaKey,recipientName,latitude,longitude});
      if(!proof)throw new LogisticsError("shipment_not_assigned",403,"Entrega não atribuída a este entregador.");
      return proof;
    },
  })
}

