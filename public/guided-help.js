(() => {
  const launcher = document.getElementById('helpButton');
  if (!launcher) return;
  const admin = Boolean(document.querySelector('.admin-shell'));
  const plantao = document.documentElement.dataset.area === 'plantao';
  const steps = admin ? [
    {title:'Criar uma conta',text:'Informe nome, sobrenome, usuário sem espaços e senha. Escolha a permissão e clique em Criar usuário.',target:'.admin-form'},
    {title:'Acesso ao plantão',text:'Marque esta opção para liberar o plantão. Você também pode alterar a permissão ao editar a conta.',target:'.plantao-permission'},
    {title:'Gerenciar contas',text:'Aqui você encontra as contas cadastradas e pode editar ou excluir as contas permitidas.',target:'.user-table',fallback:'.admin-grid'},
    {title:'Consultar relatórios',text:'Abra os relatórios para consultar os atendimentos de uma pessoa por período e exportar em Excel.',target:'.admin-report-link'},
    {title:'Alterar a aparência',text:'Use este botão para escolher o tema claro ou escuro.',target:'#themeToggle'}
  ] : [
    {title:'Escolha a área',text:'Chamados e Plantão têm registros separados. O acesso ao plantão depende da permissão dada pelo administrador.',target:'.work-area-switch',fallback:'.controls',note:'O plantão aparece apenas para quem tem acesso.'},
    {title:plantao?'Registrar um plantão':'Registrar um atendimento',text:plantao?'Em Minha escala, reserve primeiro seu período de até uma semana. Depois, escolha a data e adicione o atendimento.':'Escolha a data, adicione o chamado e preencha os dados. As alterações são salvas automaticamente.',target:'.controls'},
    ...(plantao ? [{title:'Minha escala',text:'Escolha o primeiro e o último dia e reserve seu período. Datas já reservadas por outra pessoa não ficam disponíveis.',target:'.week-open',fallback:'.controls'}] : []),
    {title:'Confira a planilha',text:plantao?'Em Conferir planilha, veja os plantões registrados. Para corrigir um atendimento, feche a prévia e edite-o no site.':'Em Conferir planilha, veja seus chamados por mês. Para corrigir um atendimento, feche a prévia e edite-o no site.',target:'.preview-open',fallback:'.controls'},
    {title:'Encontre seus registros',text:'Ao entrar, você vê os atendimentos de hoje, salvo se fixar outro período. Na lupa, escolha Buscar para pesquisar em todas as datas.',target:'.global-search-open',fallback:'.controls'},
    {title:'Confira pendências',text:'Abra a lupa e escolha Pendências para conferir campos em aberto. O número no ícone mostra quantos atendimentos têm sugestões de preenchimento.',target:'.global-search-open',fallback:'.controls'},
    {title:'Filtre por data',text:'Use Hoje, escolha uma data ou abra Período para selecionar um intervalo. Você pode fixar o filtro e desfixá-lo depois.',target:'.date-range-toggle',fallback:'.controls'},
    {title:'Preencha os dados',text:'Preencha os dados disponíveis; nenhum campo adicional é obrigatório. No celular, toque no atendimento para editar.',target:'#days .day-card',fallback:'#emptyState',note:'Ainda não há atendimentos visíveis. A tabela aparecerá aqui quando você adicionar um.'},
    {title:'Proteja ou compartilhe',text:'Na linha do atendimento, use o bloqueio para evitar alterações e Vincular para compartilhar com outra pessoa. A ordem pode ser ajustada pelo ícone de arrastar.',target:'#days .call-link-button',fallback:'#days .day-card',note:'No celular, toque no atendimento para ver as opções. Se ainda não houver registros, adicione um.'},
    {title:'Organize os dias',text:'Use a seta do dia para recolher ou expandir este dia, todos, todos exceto hoje ou datas escolhidas.',target:'#days .day-toggle',fallback:'#days .day-card',note:'As opções aparecem quando há dias com atendimentos.'},
    {title:'Exporte seus atendimentos',text:plantao?'Em Exportar plantão, escolha o período para baixar seus atendimentos. O administrador exporta a planilha oficial pelos relatórios.':'Em Exportar chamados, escolha um dia, mês ou intervalo para baixar a planilha. Você também pode importar Excel.',target:'.plantao-export',fallback:'.controls'},
    ...(plantao ? [{title:'Horários após meia-noite',text:'No plantão, registre no dia em que o atendimento começou e informe o horário final. Se terminar no dia seguinte, o tempo será calculado.',target:'#days .day-card',fallback:'.controls'}] : []),
    {title:'Acesse o Verdana',text:'Use este botão para abrir o formulário no Verdana. Na OS, use o ícone ao lado do número para abrir o chamado correspondente.',target:'.verdana-access'},
    {title:'Notas e aparência',text:'Abra suas notas pelo botão no cabeçalho. Ao lado, você pode alternar entre os temas claro e escuro.',target:'.header-actions',fallback:'#notesLauncher'},
    {title:'Volte ao início',text:'Quando estiver mais abaixo na página, use a seta para voltar ao topo. Você pode abrir este guia novamente pelo botão Ajuda.',target:'#helpButton'}
  ];
  const frame=document.createElement('div');frame.className='guided-help-frame';frame.hidden=true;frame.setAttribute('aria-hidden','true');
  const panel=document.createElement('section');panel.className='guided-help';panel.hidden=true;panel.setAttribute('role','dialog');panel.setAttribute('aria-modal','false');panel.setAttribute('aria-labelledby','guidedHelpTitle');
  panel.innerHTML='<div class="guided-help-head"><span>GUIA RÁPIDO</span><button type="button" class="guided-help-close" aria-label="Fechar ajuda">×</button></div><p class="guided-help-progress" aria-live="polite"></p><h2 id="guidedHelpTitle" tabindex="-1"></h2><p class="guided-help-text"></p><p class="guided-help-note"></p><div class="guided-help-actions"><button type="button" class="guided-help-prev">‹ Voltar</button><button type="button" class="guided-help-next">Próximo ›</button></div>';
  document.body.append(frame,panel);
  const find=selector=>{const el=document.querySelector(selector);return el&&!el.closest('[hidden]')&&el.getClientRects().length?el:null};
  const q=selector=>panel.querySelector(selector);
  let index=0, target=null, account=null, seen=false, opened=false, saving=false;
  const motion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
  function position(){if(panel.hidden||!target)return;const r=target.getBoundingClientRect();if(r.bottom<0||r.top>innerHeight||r.right<0||r.left>innerWidth){frame.hidden=true;return}const left=Math.max(4,r.left-5),top=Math.max(4,r.top-5),right=Math.min(innerWidth-4,r.right+5),bottom=Math.min(innerHeight-4,r.bottom+5);Object.assign(frame.style,{left:left+'px',top:top+'px',width:Math.max(0,right-left)+'px',height:Math.max(0,bottom-top)+'px'});frame.hidden=false}
  function showStep(){const step=steps[index];target=find(step.target);const fallback=!target;if(!target&&step.fallback)target=find(step.fallback);q('.guided-help-progress').textContent=`Passo ${index+1} de ${steps.length}`;q('#guidedHelpTitle').textContent=step.title;q('.guided-help-text').textContent=step.text;q('.guided-help-note').textContent=fallback?(step.note||'Este recurso não está visível nesta tela agora.'):'';q('.guided-help-prev').disabled=index===0;q('.guided-help-next').textContent=index===steps.length-1?'Concluir':'Próximo ›';frame.hidden=true;if(target){const panelHeight=panel.getBoundingClientRect().height;const available=Math.max(130,innerHeight-panelHeight-32);const top=Math.max(0,window.scrollY+target.getBoundingClientRect().top-Math.max(20,(available-Math.min(target.offsetHeight,available))/2));window.scrollTo({top,behavior:motion()});requestAnimationFrame(position);setTimeout(position,450)}q('#guidedHelpTitle').focus({preventScroll:true})}
  async function remember(){if(!account||seen||saving)return;saving=true;try{const response=await fetch('/api/help/seen',{method:'PUT'});seen=response.ok}catch{}finally{saving=false}}
  function close(){panel.hidden=true;frame.hidden=true;target=null;window.scrollTo({top:0,behavior:motion()});launcher.focus({preventScroll:true});remember()}
  function open(){if(!panel.hidden)return;opened=true;index=0;panel.hidden=false;showStep()}
  launcher.addEventListener('click',open);q('.guided-help-close').onclick=close;q('.guided-help-prev').onclick=()=>{if(index>0){index--;showStep()}};q('.guided-help-next').onclick=()=>{if(index===steps.length-1)close();else{index++;showStep()}};
  document.addEventListener('keydown',event=>{if(!panel.hidden&&event.key==='Escape'){event.preventDefault();close()}});window.addEventListener('scroll',position,{passive:true});window.addEventListener('resize',position);
  fetch('/api/session').then(response=>response.ok?response.json():null).then(session=>{account=session?.user;seen=session?.helpSeen===true;if(!account||(account.role==='admin'&&!admin)||seen)return;if(!opened)open();else if(panel.hidden)remember()}).catch(()=>{});
})();
