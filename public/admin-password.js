(() => {
  const button = document.createElement('button');
  button.type = 'button'; button.className = 'admin-password-open'; button.textContent = 'Minha senha'; button.hidden = true;
  document.getElementById('logout').before(button);
  const rows = document.getElementById('userRows');
  const updateOwnActions = () => {
    let username;
    try { username = typeof currentAdmin !== 'undefined' ? currentAdmin?.username : null; } catch {}
    if (!username) return;
    button.hidden = username === 'admin';
    rows.querySelectorAll('tr').forEach(row => {
      const name = row.querySelector('td b')?.textContent;
      const edit = row.querySelector('.action:not(.delete)'), remove = row.querySelector('.delete');
      if (name === 'admin') { if (edit) edit.hidden = true; if (remove) remove.hidden = true; return; }
      if (name !== username) return;
      if (edit) { edit.textContent = 'Alterar senha'; edit.onclick = () => button.click(); }
      if (remove) remove.hidden = true;
    });
  };
  new MutationObserver(updateOwnActions).observe(rows,{childList:true});
  updateOwnActions();
  const dialog = document.createElement('dialog');
  dialog.className = 'admin-password-dialog';
  dialog.setAttribute('aria-labelledby','passwordTitle');
  dialog.innerHTML = '<form><div class="password-head"><div><p class="password-eyebrow">MINHA CONTA</p><h2 id="passwordTitle">Alterar minha senha</h2><p>Confirme a senha atual e escolha uma nova. Depois, entre novamente.</p></div><button type="button" class="password-close" aria-label="Fechar">×</button></div><label>Senha atual<input name="current" type="password" autocomplete="current-password" required maxlength="1024"></label><label>Nova senha<input name="next" type="password" autocomplete="new-password" required minlength="5" maxlength="1024"><small>Use pelo menos 5 caracteres.</small></label><label>Confirmar nova senha<input name="confirm" type="password" autocomplete="new-password" required minlength="5" maxlength="1024"></label><p class="password-message" role="status" aria-live="polite"></p><div class="password-actions"><button type="button" class="password-cancel">Cancelar</button><button type="submit" class="password-save">Alterar senha</button></div></form>';
  document.body.append(dialog);
  const form=dialog.querySelector('form'),message=dialog.querySelector('.password-message'),save=dialog.querySelector('.password-save');
  button.onclick=()=>{form.reset();message.textContent='';dialog.showModal()};
  dialog.querySelector('.password-close').onclick=dialog.querySelector('.password-cancel').onclick=()=>dialog.close();
  form.onsubmit=async event=>{event.preventDefault();message.textContent='';const current=form.elements.current.value,next=form.elements.next.value,confirm=form.elements.confirm.value;
    if(next!==confirm){message.textContent='As novas senhas não coincidem.';form.elements.confirm.focus();return}
    save.disabled=true;
    try{const response=await fetch('/api/admin/change-password',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({currentPassword:current,newPassword:next})});const result=await response.json();if(!response.ok)throw Error(result.error||'Não foi possível alterar a senha.');location.href='/loginadm?senha=alterada'}catch(error){message.textContent=error.message||'Não foi possível alterar a senha.'}finally{save.disabled=false}
  };
})();
