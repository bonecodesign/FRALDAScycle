import { notify } from "/packages/ui/notify.js";
import "/packages/ui/iconography.js";
import { publishListing, uploadListingMedia, geocodeLocation, readListingPhoto } from "/packages/contracts/marketplace-ui.js";
import { DIAPER_CATEGORIES, catalogOptions } from "/packages/contracts/diaper-catalog.js";

import { parsePrice, listingPrice } from "/packages/contracts/commercial-rules.js";
import { mountDonationInstitutionPicker } from "/packages/contracts/donation-institution-picker.js";
import { publicationText, renderPublicationReview, bindPublicationPrice } from "/packages/contracts/publication-review.js";
import { approximatePublicationLocation, publicationLocationFields, mountPublicationPhoto } from "/packages/contracts/publication-draft-assets.js";
import { validatePublicationDraft, renderPublicationIssues } from "/packages/contracts/publication-validation.js";
import { mountPublicationUpload } from "/packages/contracts/publication-upload.js";
import { preparePublicationAttempt, publicationAttemptFailed, pendingPublicationSource } from "/packages/contracts/publication-attempt.js";

const DRAFT_KEY = "fc.publishDraft";
let reviewPhoto=null;
function readDraft(){try{const draft=JSON.parse(sessionStorage.getItem(DRAFT_KEY));return draft&&typeof draft==='object'&&!Array.isArray(draft)?draft:{}}catch{return {}}}
function saveDraft(patch){const next={...readDraft(),...patch};sessionStorage.setItem(DRAFT_KEY,JSON.stringify(next));return next}

function setupPublishValidation(){
  const content=document.getElementById('publish-content');
  if(!content)return;
  window.addEventListener('pageshow',event=>{if(event.persisted)location.reload()});
  const step=Number(content.dataset.publishStep);const next=document.getElementById('publish-next');const error=content.querySelector('.publish-error');
  const draft=readDraft();
  // Focus the existing alert. Its next Tab stop takes the user back to the
  // invalid field. Keep any original descriptions, including the price hint.
  error.tabIndex=-1;
  const stepBody=content.querySelector('.publish-step');
  let clearFieldError=null;
  function clearError(){
    clearFieldError?.();
    clearFieldError=null;
    error.replaceChildren();
    stepBody?.classList.remove('has-error');
  }
  function showError(message,field){
    clearError();
    stepBody?.classList.add('has-error');
    const detail=document.createElement('span');
    detail.id='publish-error-message';
    detail.textContent=message;
    error.append(detail);
    if(field && !field.disabled){
      const description=field.getAttribute('aria-describedby');
      field.setAttribute('aria-invalid','true');
      field.setAttribute('aria-describedby',[description,detail.id].filter(Boolean).join(' '));
      const correction=document.createElement('a');
      correction.href='#'+field.id;
      correction.textContent='Corrigir campo';
      correction.addEventListener('click',event=>{event.preventDefault();field.focus()});
      error.append(' ',correction);
      clearFieldError=()=>{
        field.removeAttribute('aria-invalid');
        if(description)field.setAttribute('aria-describedby',description);
        else field.removeAttribute('aria-describedby');
        field.removeEventListener('input',clearError);
        field.removeEventListener('change',clearError);
      };
      field.addEventListener('input',clearError);
      field.addEventListener('change',clearError);
    }
    error.focus();
  }
  const badge=content.querySelector('.screen-title-row .badge');if(badge)badge.textContent='Rascunho nesta aba';
  let institutionPicker=null;
  if(step===4&&draft.kind==='donation'){
    const host=document.createElement('section');content.querySelector('.publish-step').append(host);
    institutionPicker=mountDonationInstitutionPicker(host,{
      selectedId:draft.institutionId,
      getCondition:()=>content.querySelector('input[name="condition"]:checked')?.value||'sealed',
      onChange:item=>saveDraft({institutionId:item?.id||null,institutionName:item?.public_name||null}),
    });
    host.querySelector('select').id='publish-institution';
    content.querySelectorAll('input[name="condition"]').forEach(input=>input.addEventListener('change',()=>institutionPicker.refresh()));
  }
  if(step===1){const choices=[...content.querySelectorAll('input[name="kind"]')];const selected=choices.find(item=>item.value===(draft.kind||'sale'))||choices[0];if(selected){selected.checked=true;saveDraft({kind:selected.value})}choices.forEach(item=>item.addEventListener('change',()=>saveDraft({kind:item.value,packageCondition:'sealed',openPackageAttested:false})))}
  if(step===2){const category=document.getElementById('app-diaper-category');const model=document.getElementById('app-diaper-model');const size=document.getElementById('app-diaper-size');const quantity=document.getElementById('app-diaper-quantity');quantity.previousElementSibling.textContent='Fraldas por pacote';const stockGroup=document.createElement('label');stockGroup.className='form-group';stockGroup.innerHTML='<span>Pacotes iguais neste anúncio</span><select class="input" id="app-stock-units"><option value="1">1 pacote</option><option value="2">2 pacotes</option><option value="3">3 pacotes</option><option value="4">4 pacotes · Premium</option><option value="5">5 pacotes · Premium</option></select><small>Gratuito: até 3. Premium: até 5. Conta como um único anúncio.</small>';quantity.closest('.form-row').after(stockGroup);const stockUnits=stockGroup.querySelector('select');const selectedCategory=draft.category||'infant';category.innerHTML=DIAPER_CATEGORIES.map(item=>`<option value="${item.value}">${item.label}</option>`).join('');category.value=selectedCategory;const fillModels=()=>{const previous=readDraft().model;model.innerHTML=catalogOptions(category.value,previous);if(!model.value)model.selectedIndex=0;const selected=model.selectedOptions[0];saveDraft({category:category.value,brand:selected?.dataset.brand,model:model.value})};fillModels();category.addEventListener('change',fillModels);model.addEventListener('change',()=>saveDraft({brand:model.selectedOptions[0]?.dataset.brand,model:model.value}));size.value=draft.size||'M';size.addEventListener('change',()=>saveDraft({size:size.value}));quantity.value=draft.quantity??'';quantity.addEventListener('input',()=>saveDraft({quantity:quantity.value}));stockUnits.value=String(draft.stockUnits??1);stockUnits.addEventListener('change',()=>saveDraft({stockUnits:Number(stockUnits.value)}));saveDraft({size:size.value,quantity:quantity.value,stockUnits:Number(stockUnits.value)})}
  if(step===4){const kind=draft.kind||'sale';const openOption=document.getElementById('app-open-package-option');const attestation=document.getElementById('app-open-package-attestation');openOption.hidden=kind!=='donation';const conditions=[...content.querySelectorAll('input[name="condition"]')];const selected=kind==='donation'&&draft.packageCondition==='open'?'open':'sealed';const selectedInput=conditions.find(item=>item.value===selected);if(selectedInput)selectedInput.checked=true;const syncCondition=()=>{const value=conditions.find(item=>item.checked)?.value||'sealed';attestation.hidden=value!=='open';saveDraft({packageCondition:value,openPackageAttested:value==='open'&&attestation.querySelector('input').checked})};conditions.forEach(item=>item.addEventListener('change',syncCondition));attestation.querySelector('input').checked=Boolean(draft.openPackageAttested);attestation.querySelector('input').addEventListener('change',syncCondition);syncCondition();const description=content.querySelector('textarea');description.value=draft.description||'';description.addEventListener('input',()=>saveDraft({description:description.value}))}
  if(step===5){
    const price=content.querySelector('.proposal-value');
    const sale=(draft.kind||'sale')==='sale';
    price.disabled=!sale;
    price.value=sale?(draft.priceCents?new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(draft.priceCents/100):''):'';
    price.placeholder=sale?'Informe o valor':'Sem preço de venda';
    price.addEventListener('input',()=>saveDraft({priceCents:parsePrice(price.value)}));
    bindPublicationPrice(price,document.getElementById('publish-price-preview'),draft.kind||'sale');
  }
  if(step===8){
    renderPublicationReview(content.querySelector('.publish-step'),{...draft,location:[draft.neighborhood,draft.city,draft.state].filter(Boolean).join(' — ')},{hasPhoto:Boolean(sessionStorage.getItem('fc.publishMediaKey'))});
    const key=sessionStorage.getItem('fc.publishMediaKey');
    if(key){const host=document.createElement('div');content.querySelector('.publish-step').append(host);reviewPhoto=mountPublicationPhoto(host,key,readListingPhoto);window.addEventListener('pagehide',()=>reviewPhoto?.dispose(),{once:true});}
    document.querySelector('#publish-submit').textContent='Enviar para revisão';
    try{listingPrice(draft)}catch(problem){error.textContent=problem.message;document.querySelector('#publish-submit').disabled=true;}
    const pending=pendingPublicationSource(sessionStorage,'fc.publishAttempt');
    if(pending){const restore=document.createElement('button');restore.type='button';restore.className='button secondary';restore.textContent='Retomar os dados do envio pendente';restore.addEventListener('click',()=>{sessionStorage.setItem(DRAFT_KEY,JSON.stringify(pending.draft));sessionStorage.setItem('fc.publishMediaKey',pending.mediaKey);location.reload()});content.querySelector('.publish-step').append(restore);}
  }
  if(step===4){
    const expiry=document.getElementById('publish-expiry');
    expiry.value=draft.expiry||'';
    // Numeric mobile keyboards may not have a slash key.
    const formattedExpiry=()=>expiry.value.trim().replace(/^(\d{2})(\d{4})$/,'$1/$2');
    expiry.addEventListener('input',()=>saveDraft({expiry:formattedExpiry()}));
    expiry.addEventListener('blur',()=>{expiry.value=formattedExpiry()});
    document.querySelector('#app-open-package-attestation input').id='publish-attestation';
  }
  if(step===6){
    const choices=[...content.querySelectorAll('input[name="delivery"]')];
    choices.forEach(input=>{input.value='Entrega por parceiro';input.checked=true;input.addEventListener('change',()=>saveDraft({delivery:input.value}))});
    saveDraft({delivery:'Entrega por parceiro'});
  }
  if(step===7){
    const inputs=content.querySelectorAll('.form-group input');
    for(const [index,key] of ['postalCode','neighborhood'].entries()){inputs[index].value=draft[key]||'';inputs[index].addEventListener('input',()=>saveDraft({[key]:inputs[index].value.trim()}))}
    const fields={};
    for(const [key,labelText] of [['city','Cidade'],['state','UF']]){
      const label=document.createElement('label');label.className='form-group';label.textContent=labelText;
      const input=document.createElement('input');input.className='input';input.id='publish-'+key;input.value=draft[key]||'';input.maxLength=key==='city'?120:2;input.required=true;label.append(input);content.querySelector('.publish-step').append(label);fields[key]=input;
      input.addEventListener('input',()=>saveDraft({[key]:key==='state'?input.value.toUpperCase():input.value.trim(),resolvedLocation:null}));
    }
    const map=content.querySelector('.delivery-map');const status=document.createElement('small');status.setAttribute('role','status');status.textContent=draft.city&&draft.state?`${draft.city} — ${draft.state}`:'Consulte o CEP ou informe cidade e UF manualmente.';map?.replaceChildren(status);
    const consult=document.createElement('button');consult.type='button';consult.className='button secondary';consult.textContent='Consultar cidade e UF pelo CEP';content.querySelector('.publish-step').append(consult);
    let generation=0;
    window.addEventListener('pagehide',()=>{generation++},{once:true});
    const invalidate=()=>{generation++;saveDraft({resolvedLocation:null});status.textContent='Região alterada. Consulte novamente ou informe cidade e UF.'};
    [...inputs,...Object.values(fields)].forEach(input=>input.addEventListener('input',invalidate));
    consult.addEventListener('click',async()=>{
      const currentDraft=readDraft(),address=`${currentDraft.postalCode}|${currentDraft.neighborhood}`;
      if((currentDraft.postalCode||'').replace(/\D/g,'').length!==8||!currentDraft.neighborhood){status.textContent='Informe um CEP válido e o bairro.';return}
      const current=++generation;consult.disabled=true;status.textContent='Consultando cidade e UF...';
      try{
        const result=await geocodeLocation(`${currentDraft.postalCode}, ${currentDraft.neighborhood}`);
        if(current!==generation)return;
        if(!result)throw new Error('Consulta de CEP indisponível. Informe cidade e UF manualmente.');
        const location=approximatePublicationLocation(result);clearError();fields.city.value=location.city;fields.state.value=location.state;
        saveDraft({...location,resolvedLocation:{...location,address}});status.textContent=`${location.city} — ${location.state}. Posição aproximada.`;
      }catch(problem){if(current===generation){saveDraft({resolvedLocation:null});status.textContent=problem.message}}
      finally{consult.disabled=false}
    });
  }
  const upload=content.querySelector('.upload-zone');
  if(step===3&&upload){
    const mounted=mountPublicationUpload(upload,{
      storageKey:sessionStorage.getItem('fc.publishMediaKey'),upload:uploadListingMedia,readPhoto:readListingPhoto,
      onUploaded:key=>{sessionStorage.setItem('fc.publishMediaKey',key);error.textContent=''},
      onReady:ready=>{upload.dataset.ready=String(ready);upload.classList.toggle('ready',ready);next.disabled=!ready},
    });
    window.addEventListener('pagehide',()=>mounted.dispose(),{once:true});
  }
  if(!next)return;
  next.addEventListener('click',()=>{
    if(step===3 && upload?.dataset.ready!=='true')return showError('Adicione pelo menos uma foto do produto.');
    if(institutionPicker && !institutionPicker.validate()){
      return showError('Escolha uma instituição habilitada que aceite a condição do pacote.',stepBody.querySelector('select'));
    }
    if([2,4,5,7].includes(step)){
      const current=readDraft();
      current.kind??='sale';
      // Use the same checks as review, but only for the current step.
      // Delivery text is included in the final description length.
      current.delivery='Entrega por parceiro';
      if(step===5 && current.kind==='sale')current.priceCents=parsePrice(document.getElementById('publish-price').value);
      const problems=validatePublicationDraft(current).filter(item=>item.step===step);
      // In the app the title is derived from the product controls.
      const issue=problems.find(item=>item.code!=='title')||problems[0];
      if(issue){
        const city=typeof current.city==='string'?current.city.trim():'';
        const fieldIds={
          model:'app-diaper-model', size:'app-diaper-size', quantity:'app-diaper-quantity',
          stockUnits:'app-stock-units', expiry:'publish-expiry', description:'publish-description',
          attestation:'publish-attestation', price:'publish-price',
          region:String(current.postalCode||'').replace(/\D/g,'').length!==8?'publish-postcode':'publish-neighborhood',
          city:city.length<2 || city.length>120?'publish-city':'publish-state',
        };
        const hints={
          price:'Informe o valor do anúncio em reais, por exemplo, 37,90.',
          expiry:'Informe a validade com mês e ano, por exemplo, 08/2027.',
          region:fieldIds.region==='publish-postcode'?'Informe um CEP válido com 8 dígitos.':'Informe o bairro.',
          city:fieldIds.city==='publish-city'?'Informe a cidade.':'Informe uma UF brasileira válida, por exemplo, MG.',
        };
        const id=fieldIds[issue.code];
        return showError(hints[issue.code]||issue.message,id && document.getElementById(id));
      }
    }
    clearError();
    next.disabled=true;
    next.innerHTML='<span class="inline-spinner"></span> Salvando...';
    setTimeout(()=>{location.pathname=`/app/publish-${step+1}`},400);
  });
}


setupPublishValidation();

const publish = document.querySelector("#publish-submit");
const publishContent = document.querySelector("#publish-content");
publish?.addEventListener("click", async () => {
  if (publish.disabled) return;
  publish.disabled = true;
  publish.innerHTML = '<span class="inline-spinner"></span> Enviando para revisão...';
  try {
    const draft = readDraft();
    const mediaKey = sessionStorage.getItem("fc.publishMediaKey");
    const issues=validatePublicationDraft(draft,{mediaKeys:mediaKey?[mediaKey]:[]});
    if(issues.length){
      const step=publishContent.querySelector?.('.publish-step');
      if(step){let host=step.querySelector('#publication-issues');if(!host){host=document.createElement('section');host.id='publication-issues';step.append(host)}renderPublicationIssues(host,issues);host.tabIndex=-1;host.focus();}
      throw new Error(issues[0].message);
    }
    const text=publicationText(draft);
    const locationFields=publicationLocationFields(draft);
    const payload=await preparePublicationAttempt(sessionStorage,'fc.publishAttempt',{draft,mediaKey},async()=>({
      title:text.title,description:text.description,
      category:draft.category, brand:draft.brand, model:draft.model,
      packageCondition:draft.packageCondition, openPackageAttested:Boolean(draft.openPackageAttested),
      size:draft.size, quantity:Number(draft.quantity), stockUnits:Number(draft.stockUnits??1), kind:draft.kind,
      priceCents: listingPrice(draft),
      institutionId: draft.kind==='donation'?draft.institutionId:null,
      mediaKeys: [mediaKey],
      ...locationFields,
    }));
    const result=await publishListing(payload);
    sessionStorage.setItem("fc.lastListingId", result.listing.id);
    sessionStorage.removeItem(DRAFT_KEY);
    sessionStorage.removeItem('fc.publishMediaKey');
    sessionStorage.removeItem('fc.publishAttempt');
    reviewPhoto?.dispose();reviewPhoto=null;
    const state=document.createElement('section');state.className='ui-state success-state';
    const heading=document.createElement('h1');heading.textContent=result.listing.status==='review'?'Anúncio enviado para revisão':'Anúncio recebido';
    const explanation=document.createElement('p');explanation.textContent=result.listing.status==='review'?'Seu anúncio ainda não está visível no catálogo. Acompanhe a análise em Meus anúncios.':'Consulte o estado do anúncio em Meus anúncios.';
    const link=document.createElement('a');link.href='/app/profile-ads';link.textContent='Acompanhar meus anúncios';state.append(heading,explanation,link);publishContent.replaceChildren(state);heading.tabIndex=-1;heading.focus();
    notify(heading.textContent);
  } catch (error) {
    publicationAttemptFailed(sessionStorage,'fc.publishAttempt',error);
    notify(error.status === 401 ? "Entre na sua conta para publicar." : error.message);
    publish.disabled = false;
    publish.textContent = "Enviar para revisão";
    if(!publishContent.querySelector('#publication-issues')?.contains(document.activeElement)){
      const message=publishContent.querySelector('.publish-error');
      if(message){message.textContent=error.status===401?'Entre na sua conta para publicar.':error.message;message.focus()}
    }
    if (error.status === 401) location.pathname = "/app/login";
  }
});


