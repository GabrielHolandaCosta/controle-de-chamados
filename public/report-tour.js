(() => {
  'use strict';
  const trigger=document.getElementById('reportHelpButton');
  if(!trigger)return;
  const panel=document.createElement('section');panel.className='report-guide';panel.hidden=true;panel.setAttribute('role','region');panel.setAttribute('aria-label','Guia dos relatórios');
  panel.innerHTML='<div class="guide-top"><span>GUIA DOS RELATÓRIOS</span><button type="button" class="guide-close" aria-label="Fechar ajuda">×</button></div><p class="guide-progress" aria-live="polite"></p><h2 class="guide-title"></h2><p class="guide-description"></p><p class="guide-note"></p><div class="guide-actions"><button type="button" class="guide-prev">‹ <span>Voltar</span></button><button type="button" class="guide-next"><span>Próximo</span> <b aria-hidden="true">›</b></button></div>';
  document.body.append(panel);
  const q=selector=>panel.querySelector(selector),steps=[
    {title:'Escolha a pessoa',text:'Pesquise pelo nome ou selecione Todos os usuários para consultar a equipe.',target:'#userPickerButton'},
    {title:'Escolha o tipo',text:'Selecione Chamados ou Plantão para consultar e exportar cada tipo separadamente.',target:'#reportType'},
    {title:'Defina o período',text:'Escolha um dia, mês, ano, intervalo ou todas as datas. Preencha a data quando necessário.',target:'#mode'},
    {title:'Consulta automática',text:'Ao escolher o usuário e um período completo, o relatório é atualizado automaticamente.',target:'.filters'},
    {title:'Entenda os totais',text:'Confira a quantidade de chamados e a soma dos horários registrados. Esse tempo não mede necessariamente a jornada.',target:'.metrics',fallback:'.filters',note:'Para ver os totais, selecione um usuário e um período.'},
    {title:'Veja os detalhes',text:'Os chamados aparecem por dia. Use o botão ao lado da OS para abri-la no Verdana, inclusive na outra tela quando permitido. Chamados vinculados aparecem para cada participante.',target:'#resultsTitle',fallback:'.filters',note:'Selecione um usuário e um período para exibir os chamados.'},
    {title:'Exporte para Excel',text:'Escolha usuário, tipo e período. Para chamados, escolha resumo, detalhes ou a planilha por mês; para plantão, baixe a planilha oficial de sobreaviso.',target:'#export'},
    {title:'Planilha de sobreaviso',text:'O arquivo reúne os períodos de plantão encontrados e seus atendimentos. Se faltar um período, ele precisa ser reservado na escala.',target:'#export'},
    {title:'Volte ao início',text:'Ao descer a página, toque na seta no canto inferior esquerdo para voltar ao topo.',target:'#backToTop',fallback:'#export',note:'A seta aparece quando você desce a página.'},
    {title:'Tema e ajuda',text:'Alterne entre claro e escuro no cabeçalho. Para rever este guia, clique em Ajuda.',target:'#themeToggle'}
  ];
  let index=0,highlighted=null;
  const visible=node=>node&&node.getClientRects().length&&!node.closest('[hidden]');
  function show(){if(highlighted)highlighted.classList.remove('guide-highlight');const step=steps[index];let target=document.querySelector(step.target),fallback=false;if(!visible(target)){target=step.fallback?document.querySelector(step.fallback):null;fallback=true}q('.guide-progress').textContent=`Passo ${index+1} de ${steps.length}`;q('.guide-title').textContent=step.title;q('.guide-description').textContent=step.text;q('.guide-note').textContent=fallback?(step.note||'Este item não está disponível agora.'):'';q('.guide-prev').disabled=index===0;q('.guide-next span').textContent=index===steps.length-1?'Concluir':'Próximo';highlighted=visible(target)?target:null;if(highlighted){highlighted.classList.add('guide-highlight');const rect=highlighted.getBoundingClientRect(),top=Math.max(0,window.scrollY+rect.top-80);window.scrollTo({top,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}}
  function close(){if(highlighted)highlighted.classList.remove('guide-highlight');highlighted=null;panel.hidden=true;window.scrollTo({top:0,behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});trigger.focus({preventScroll:true})}
  trigger.addEventListener('click',()=>{index=0;panel.hidden=false;show();q('.guide-close').focus({preventScroll:true})});q('.guide-close').addEventListener('click',close);q('.guide-prev').addEventListener('click',()=>{if(index>0){index--;show()}});q('.guide-next').addEventListener('click',()=>{if(index===steps.length-1)close();else{index++;show()}});document.addEventListener('keydown',event=>{if(!panel.hidden&&event.key==='Escape'){event.preventDefault();close()}});
})();
