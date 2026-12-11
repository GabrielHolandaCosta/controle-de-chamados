'use strict';
const assert = require('node:assert/strict');
const { test } = require('node:test');
const fs = require('node:fs');
const vm = require('node:vm');
const ExcelJS = require('C:/Users/gabrielcosta/Desktop/Mapa de Salas/node_modules/exceljs');

test('planilha oficial preserva períodos completos e soma atendimentos', async () => {
  const weeks = [{startDate:'2026-11-28',endDate:'2026-12-04',userId:2,username:'ana'},
    {startDate:'2026-12-05',endDate:'2026-12-11',userId:3,username:'bia'}];
  const calls = [{date:'2026-11-30',userId:2,service:'VPN',start:'23:00',end:'01:00',os:'2026110987'},
    {date:'2026-12-06',userId:3,service:'Impressora',start:'09:00',end:'10:00',os:'2026110988'}];
  let workbook, downloaded=false;
  class Workbook extends ExcelJS.Workbook { constructor(){super();workbook=this;} }
  const queries=[];
  const context={
    URLSearchParams, Blob, setTimeout:fn=>fn(),
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}},
    document:{createElement:()=>({click(){downloaded=true;}})},
    window:{ExcelJS:{Workbook}},ExcelJS:{Workbook},
    duration:row=>{const [a,b]=row.start.split(':').map(Number),[c,d]=row.end.split(':').map(Number);return (c*60+d-a*60-b+1440)%1440;},
    fetch:async url=>{queries.push(url);return {ok:true,json:async()=>url.startsWith('/api/plantao/weeks')?{weeks}:{entries:calls}};}
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('public/report-official.js','utf8'),context);
  await context.exportOfficialPlantao({from:'2026-12-01',to:'2026-12-31',user:''});
  assert(downloaded);
  assert.match(queries[1],/from=2026-11-28/);
  assert.match(queries[1],/to=2026-12-31/);
  const sheet=workbook.getWorksheet('Dezembro de 2026');
  assert.match(sheet.getCell('C2').value,/28\/11 A 04\/12 - ana/);
  assert.equal(sheet.getColumn(4).width,79.14);
  assert.equal(sheet.getCell('C2').font.size,30);
  assert.notEqual(sheet.getCell('C2').font.bold,true);
  assert.equal(sheet.getCell('G5').alignment.wrapText,true);
  assert.equal(sheet.getRow(5).height,31);
  assert(sheet.getColumn(8).width >= 12);
  assert(sheet.getColumn(9).width >= 12);
  assert(sheet.getColumn(11).width >= 16);
  const rows=sheet.getSheetValues().filter(Boolean);
  const vpn=rows.find(row=>row[4]==='VPN');
  assert.equal(vpn[8],23/24);
  assert.equal(vpn[9],1/24);
  assert.equal(vpn[10].text,'2026110987');
  assert.equal(vpn[10].hyperlink,'https://medradius.verdanadesk.com/front/ticket.form.php?id=2026110987');
  assert.equal(vpn[11].result,2/24);
  assert.match(vpn[11].formula,/^MOD\(I\d+-H\d+,1\)$/);
  assert(rows.some(row=>row[4]==='SEM ATENDIMENTOS'));
  const totals=rows.filter(row=>row[10]==='TOTAL');
  assert.deepEqual(totals.map(row=>row[11].result),[2/24,1/24]);
  assert(rows.some(row=>row[4]==='Impressora'));
  const saved = await workbook.xlsx.writeBuffer();
  const reopened = new ExcelJS.Workbook();
  await reopened.xlsx.load(saved);
  const reopenedRows = reopened.getWorksheet('Dezembro de 2026').getSheetValues().filter(Boolean);
  const reopenedVpn = reopenedRows.find(row=>row[4] === 'VPN');
  assert.equal(reopenedVpn[10].text, '2026110987');
  assert.equal(reopenedVpn[10].hyperlink, 'https://medradius.verdanadesk.com/front/ticket.form.php?id=2026110987');
  weeks.push({startDate:'2026-10-27',endDate:'2026-11-03',userId:2,username:'ana'});
  calls.push({date:'2026-10-30',userId:2,service:'Outro mês',start:'10:00',end:'11:00'});
  await context.exportOfficialPlantao({from:'2026-10-01',to:'2026-12-31',user:''});
  assert.deepEqual(workbook.worksheets.map(item=>item.name),['Novembro de 2026','Dezembro de 2026']);
  assert.match(workbook.worksheets[0].getCell('C2').value,/27\/10 A 03\/11/);
  assert.match(workbook.worksheets[1].getCell('C2').value,/28\/11 A 04\/12/);
  assert(workbook.worksheets[0].getSheetValues().some(row=>row?.[4]==='Outro mês'));
  assert(!workbook.worksheets[1].getSheetValues().some(row=>row?.[4]==='Outro mês'));
  calls.push({date:'2026-12-12',userId:2,service:'Sem escala',start:'12:00',end:'13:00'});
  await assert.rejects(context.exportOfficialPlantao({from:'2026-12-01',to:'2026-12-31',user:''}),/sem período/);
});

test('período histórico de byrons é incluído sem alterar a escala', async () => {
  const weeks = [{startDate:'2026-12-04',endDate:'2026-12-11',userId:3,username:'outro'}];
  const calls = [{date:'2026-12-10',userId:2,username:'byrons',displayName:'Byron Medeiros',service:'VPN',start:'22:27',end:'02:16',_continuationGapMinutes:1}];
  let workbook;
  class Workbook extends ExcelJS.Workbook { constructor() { super(); workbook=this; } }
  const queries=[];
  const context={
    URLSearchParams, Blob, setTimeout:fn=>fn(),
    URL:{createObjectURL:()=> 'blob:test',revokeObjectURL:()=>{}},
    document:{createElement:()=>({click(){}})}, window:{ExcelJS:{Workbook}},ExcelJS:{Workbook},
    duration:()=>228,
    fetch:async url=>{queries.push(url);return {ok:true,json:async()=>url.startsWith('/api/plantao/weeks')?{weeks}:{entries:calls}};}
  };
  vm.createContext(context);
  vm.runInContext(fs.readFileSync('public/report-official.js','utf8'),context);
  await context.exportOfficialPlantao({from:'2026-12-10',to:'2026-12-10',user:'2'});
  assert.match(queries[0],/from=2026-12-04/);
  assert.match(queries[1],/to=2026-12-11/);
  assert.match(workbook.getWorksheet('Dezembro de 2026').getCell('C2').value,/04\/12 A 11\/12 - Byron Medeiros/);
  const merged = workbook.getWorksheet('Dezembro de 2026').getSheetValues().find(row => row?.[4] === 'VPN');
  assert.equal(merged[11].result, 228 / 1440);
  assert.match(merged[11].formula, /-1\/1440$/);
  assert.equal(weeks.length,1);
  await context.exportOfficialPlantao({from:'2026-12-01',to:'2026-12-31',user:''});
  assert.equal(workbook.getWorksheet('Dezembro de 2026').getSheetValues().filter(row=>row && row[10] === 'TOTAL').length,2);
  weeks.push({startDate:'2026-12-08',endDate:'2026-12-11',userId:2,username:'byrons'});
  await assert.rejects(context.exportOfficialPlantao({from:'2026-12-10',to:'2026-12-10',user:'2'}),/parcialmente sobreposto/);
});
