'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const { chromium } = require('C:/Users/gabrielcosta/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');

test('escala permite reservar, mostra conflito e confirma remoção no celular e no computador', async () => {
  const js = fs.readFileSync('public/plantao-weeks.js', 'utf8');
  const css = fs.readFileSync('public/plantao-weeks.css', 'utf8');
  const browser = await chromium.launch({headless:true,executablePath:'C:/Program Files/Google/Chrome/Application/chrome.exe'});
  try {
    for (const width of [360, 1366]) {
      let weeks = [{id:1,startDate:'2026-12-01',endDate:'2026-12-07',userId:3,username:'bia'}];
      const page = await browser.newPage({viewport:{width,height:800}});
      await page.route('http://escala.test/**', async route => {
        const url = new URL(route.request().url());
        const method = route.request().method();
        if (url.pathname === '/') return route.fulfill({contentType:'text/html',body:`<!doctype html><html data-area="plantao"><head><meta charset="utf-8"><style>${css}</style></head><body><div class="plantao-actions"></div><script>${js}</script></body></html>`});
        let result;
        if (url.pathname === '/api/session') result = {user:{id:2,username:'ana',role:'user'}};
        else if (url.pathname === '/api/plantao/weeks' && method === 'GET') result = {weeks};
        else if (url.pathname === '/api/plantao/weeks' && method === 'POST') {
          const body = route.request().postDataJSON();
          if (body.startDate <= '2026-12-07') return route.fulfill({status:409,json:{error:'Esse período já está reservado.'}});
          weeks.push({id:2,...body,userId:2,username:'ana'});
          result = {ok:true};
        } else if (url.pathname === '/api/plantao/weeks/2' && method === 'DELETE') {
          weeks = weeks.filter(week => week.id !== 2);
          result = {ok:true};
        } else return route.fulfill({status:404,json:{error:'Rota inexistente'}});
        return route.fulfill({json:result});
      });
      await page.goto('http://escala.test/');
      await page.getByRole('button',{name:'Minha escala'}).click();
      await page.getByText('bia',{exact:true}).waitFor();
      await page.locator('[name=startDate]').fill('2026-12-04');
      await page.locator('[name=endDate]').fill('2026-12-10');
      await page.locator('.week-form .week-submit').click();
      await page.getByText('Esse período já está reservado.').waitFor();
      await page.locator('[name=startDate]').fill('2026-12-08');
      await page.locator('.week-form .week-submit').click();
      await page.getByText('Período reservado com sucesso.').waitFor();
      await page.getByRole('button',{name:/Remover período de 08/}).click();
      await page.getByRole('button',{name:'Sim, remover'}).click();
      await page.getByText('Período removido da escala.').waitFor();
      assert.equal(await page.getByText('ana · Seu período').count(),0);
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth > innerWidth),false);
      await page.getByRole('button',{name:'Fechar escala'}).click();
      assert.equal(await page.evaluate(()=>document.activeElement.textContent),'Minha escala');
      await page.close();
    }
  } finally { await browser.close(); }
});
