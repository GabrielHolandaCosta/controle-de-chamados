/* Abre a OS no outro monitor quando o navegador oferece essa opção. */
(() => {
  'use strict';
  function openNormally(url){const link=document.createElement('a');link.href=url;link.target='_blank';link.rel='noopener noreferrer';document.body.append(link);link.click();link.remove()}
  window.openOsOnOtherScreen=function(url){
    const canManage=typeof window.getScreenDetails==='function';
    if(!canManage||('isExtended' in window.screen&&!window.screen.isExtended)){openNormally(url);return}
    let detailsPromise;try{detailsPromise=window.getScreenDetails()}catch{openNormally(url);return}
    let popup;try{popup=window.open('about:blank','_blank','popup,width=900,height=700')}catch{popup=null}
    if(!popup){Promise.resolve(detailsPromise).catch(()=>{});openNormally(url);return}
    try{popup.opener=null}catch{}
    Promise.resolve(detailsPromise).then(details=>{
      if(popup.closed)return;
      const other=details.screens.find(screen=>screen!==details.currentScreen);
      if(other){try{popup.moveTo(other.availLeft,other.availTop);popup.resizeTo(other.availWidth,other.availHeight);popup.moveTo(other.availLeft,other.availTop)}catch{}}
    }).catch(()=>{}).finally(()=>{try{if(!popup.closed)popup.location.replace(url)}catch{}});
  };
})();
