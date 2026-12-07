/* Orientação e abertura da OS no outro monitor, quando permitido. */
(() => {
  'use strict';
  let permissionState='unknown',permissionStatus=null,normalForSession=false,pendingUrl='',pendingLabel='OS',screens=null;
  if(navigator.permissions?.query)navigator.permissions.query({name:'window-management'}).then(status=>{permissionStatus=status;permissionState=status.state;status.addEventListener('change',()=>{permissionState=status.state})}).catch(()=>{});
  const dialog=document.createElement('dialog');dialog.className='monitor-dialog';dialog.setAttribute('aria-labelledby','monitorTitle');dialog.setAttribute('aria-describedby','monitorDescription');
  dialog.innerHTML='<div class="monitor-head"><span class="monitor-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="2.5" y="4.5" width="13" height="10" rx="1.5"/><path d="M6 18h6M9 14.5V18"/><rect x="16.5" y="8" width="5" height="9" rx="1"/></svg></span><div><p class="monitor-kicker">ABRIR NO OUTRO MONITOR</p><h2 id="monitorTitle">Permita o uso das telas</h2></div><button type="button" class="monitor-close" aria-label="Fechar">×</button></div><p id="monitorDescription" class="monitor-description">Para abrir esta OS no segundo monitor, o navegador precisa da sua permissão. Essa escolha fica salva no navegador.</p><div class="monitor-example" aria-label="Exemplo ilustrativo do pedido de permissão"><div class="monitor-example-label">EXEMPLO DO AVISO DO NAVEGADOR</div><div class="monitor-example-prompt"><span aria-hidden="true">▣</span><span>Permitir que este site use suas telas?</span></div><div class="monitor-example-actions"><span>Bloquear</span><strong>Permitir <span aria-hidden="true">←</span></strong></div></div><p class="monitor-hint">Na próxima mensagem do navegador, clique em <strong>Permitir</strong>. A aparência do aviso pode variar.</p><p class="monitor-status" role="status" aria-live="polite"></p><div class="monitor-actions"><button type="button" class="monitor-normal">Abrir normalmente</button><button type="button" class="monitor-primary">Continuar</button></div>';
  document.body.append(dialog);
  const title=dialog.querySelector('#monitorTitle'),description=dialog.querySelector('#monitorDescription'),example=dialog.querySelector('.monitor-example'),hint=dialog.querySelector('.monitor-hint'),status=dialog.querySelector('.monitor-status'),normal=dialog.querySelector('.monitor-normal'),primary=dialog.querySelector('.monitor-primary');
  function openNormally(url){const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';document.body.append(link);link.click();link.remove()}
  function openPlaced(url,details){
    const other=details?.screens?.find(screen=>screen!==details.currentScreen);
    if(!other){openNormally(url);return}
    let popup;try{popup=window.open('about:blank','_blank','popup,width=900,height=700')}catch{popup=null}
    if(!popup){openNormally(url);return}
    try{popup.opener=null}catch{}
    try{popup.moveTo(other.availLeft,other.availTop);popup.resizeTo(other.availWidth,other.availHeight);popup.moveTo(other.availLeft,other.availTop)}catch{}
    try{popup.location.replace(url)}catch{}
  }
  function intro(url,label){pendingUrl=url;pendingLabel=label;screens=null;title.textContent='Permita o uso das telas';description.textContent=label==='chamado'?'Para abrir o Verdana no segundo monitor, o navegador precisa da sua permissão. Essa escolha fica salva no navegador.':'Para abrir esta OS no segundo monitor, o navegador precisa da sua permissão. Essa escolha fica salva no navegador.';example.hidden=false;hint.hidden=false;status.textContent='';normal.textContent='Abrir normalmente';normal.hidden=false;primary.textContent='Continuar';primary.disabled=false;primary.dataset.step='permission';if(!dialog.open)dialog.showModal()}
  dialog.querySelector('.monitor-close').addEventListener('click',()=>dialog.close());
  normal.addEventListener('click',()=>{const url=pendingUrl;normalForSession=true;dialog.close();openNormally(url)});
  primary.addEventListener('click',()=>{
    if(primary.dataset.step==='open'){const url=pendingUrl,details=screens;dialog.close();openPlaced(url,details);return}
    primary.disabled=true;status.textContent='Aguardando sua escolha no aviso do navegador…';
    let request;try{request=window.getScreenDetails()}catch(error){request=Promise.reject(error)}
    Promise.resolve(request).then(details=>{screens=details;permissionState='granted';if(!dialog.open)return;title.textContent='Tudo pronto!';description.textContent=pendingLabel==='chamado'?'A permissão foi concedida. Agora você já pode abrir o Verdana.':'A permissão foi concedida. Agora você já pode abrir a OS.';example.hidden=true;hint.hidden=true;status.textContent='';normal.hidden=true;primary.textContent=pendingLabel==='chamado'?'Abrir chamado':'Abrir OS';primary.dataset.step='open';primary.disabled=false;primary.focus()}).catch(()=>{permissionState=permissionStatus?.state||'denied';if(!dialog.open)return;title.textContent='Não foi possível usar as telas';description.textContent='Você pode abrir o Verdana normalmente. Para usar o outro monitor depois, verifique as permissões do site no navegador.';example.hidden=true;hint.hidden=true;status.textContent='';normal.hidden=false;normal.textContent='Abrir normalmente';primary.hidden=true;normal.focus()});
  });
  window.openOsOnOtherScreen=function(url,options={}){
    if(typeof window.getScreenDetails!=='function'||window.screen.isExtended!==true||navigator.userAgentData?.mobile===true||/Android|iPhone|iPad|iPod/i.test(navigator.userAgent)||permissionState==='denied'||normalForSession){openNormally(url);return}
    primary.hidden=false;
    if(permissionState!=='granted'){intro(url,options.label||'OS');return}
    let request;try{request=window.getScreenDetails()}catch{openNormally(url);return}
    /* Abre imediatamente por causa do bloqueio de pop-ups e posiciona depois. */
    let popup;try{popup=window.open('about:blank','_blank','popup,width=900,height=700')}catch{popup=null}
    if(!popup){Promise.resolve(request).catch(()=>{});openNormally(url);return}
    try{popup.opener=null}catch{}
    Promise.resolve(request).then(details=>{if(popup.closed)return;const other=details.screens.find(screen=>screen!==details.currentScreen);if(other){try{popup.moveTo(other.availLeft,other.availTop);popup.resizeTo(other.availWidth,other.availHeight);popup.moveTo(other.availLeft,other.availTop)}catch{}}}).catch(()=>{}).finally(()=>{try{if(!popup.closed)popup.location.replace(url)}catch{}});
  };
  const createLink=document.querySelector('.verdana-access');
  if(createLink)createLink.addEventListener('click',event=>{if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;event.preventDefault();window.openOsOnOtherScreen(createLink.href,{label:'chamado'})});
})();
