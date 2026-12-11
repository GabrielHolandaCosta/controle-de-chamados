'use strict';

async function exportOfficialPlantao(filters) {
  const legacyStart = '2026-12-04', legacyEnd = '2026-12-11';
  const includesLegacy = (!filters.from || filters.from <= legacyEnd) && (!filters.to || filters.to >= legacyStart);
  const query = new URLSearchParams();
  if (filters.from) query.set('from', includesLegacy && filters.from > legacyStart ? legacyStart : filters.from);
  if (filters.to) query.set('to', includesLegacy && filters.to < legacyEnd ? legacyEnd : filters.to);
  const response = await fetch('/api/plantao/weeks?' + query, {cache:'no-store'});
  if (!response.ok) throw new Error('Não foi possível consultar os períodos de plantão.');
  let weeks = [...(await response.json()).weeks];
  if (filters.user) weeks = weeks.filter(week => String(week.userId) === filters.user);
  // A period that touches the requested month is exported in full.
  const from = weeks.reduce((value, week) => !value || week.startDate < value ? week.startDate : value, includesLegacy ? legacyStart : filters.from);
  const to = weeks.reduce((value, week) => !value || week.endDate > value ? week.endDate : value, includesLegacy ? legacyEnd : filters.to);
  const report = new URLSearchParams({type:'plantao'});
  if (filters.from) report.set('from', from && from < filters.from ? from : filters.from);
  if (filters.to) report.set('to', to && to > filters.to ? to : filters.to);
  if (filters.user) report.set('user', filters.user);
  const callsResponse = await fetch('/api/admin/report?' + report, {cache:'no-store'});
  if (!callsResponse.ok) throw new Error('Não foi possível carregar os atendimentos de plantão.');
  const calls = (await callsResponse.json()).entries;
  if (includesLegacy) {
    const legacyCalls = calls.filter(call => call.username === 'byrons' && call.date >= legacyStart && call.date <= legacyEnd);
    const legacyIds = [...new Set(legacyCalls.map(call => String(call.userId)))];
    if (legacyIds.length === 1) {
      const id = legacyIds[0];
      const overlap = weeks.filter(week => String(week.userId) === id && week.startDate <= legacyEnd && week.endDate >= legacyStart);
      const exact = overlap.some(week => week.startDate === legacyStart && week.endDate === legacyEnd);
      if (!exact && overlap.length) throw new Error('O plantão histórico de byrons tem um período cadastrado parcialmente sobreposto. Ajuste a escala antes de exportar.');
      if (!exact) {
        const call = legacyCalls[0];
        weeks.push({startDate:legacyStart,endDate:legacyEnd,userId:call.userId,username:call.username,displayName:call.displayName});
      }
    }
  }
  weeks = weeks.filter(week => (!filters.from || week.endDate >= filters.from) && (!filters.to || week.startDate <= filters.to));
  if (!weeks.length) throw new Error('Nenhum período de plantão encontrado para a seleção.');
  weeks.sort((a,b) => a.startDate.localeCompare(b.startDate));
  const unassigned = calls.filter(call => (!filters.from || call.date >= filters.from) && (!filters.to || call.date <= filters.to) && !weeks.some(week => String(week.userId) === String(call.userId) && call.date >= week.startDate && call.date <= week.endDate));
  if (unassigned.length) throw new Error(`${unassigned.length} atendimento(s) sem período de plantão correspondente. Cadastre os períodos antes de exportar.`);

  return downloadOfficialPlantao(weeks,calls,'sobreaviso-ti.xlsx');
}

async function exportPersonalOfficialPlantao(from,to) {
  await persist();const response=await fetch('/api/plantao/preview',{cache:'no-store'});if(!response.ok)throw Error('Não foi possível consultar os plantões.');const data=await response.json();
  const weeks=(data.weeks||[]).filter(w=>String(w.userId)===String(currentUser.id)&&(!from||w.endDate>=from)&&(!to||w.startDate<=to));
  if(!weeks.length)throw Error('Nenhum período da sua escala foi encontrado para essas datas.');
  const personal=window.mergePlantaoContinuations(Object.entries(records).flatMap(([date,rows])=>Array.isArray(rows)?rows.map(row=>({...row,date})):[]));
  const missing=personal.filter(row=>(!from||row.date>=from)&&(!to||row.date<=to)&&!weeks.some(w=>row.date>=w.startDate&&row.date<=w.endDate));
  if(missing.length)throw Error('Há atendimentos sem período de escala nessas datas. Confira sua escala antes de exportar.');
  const entries=weeks.flatMap(w=>(w.entries||[]).map(row=>({...row,userId:w.userId})));
  return downloadOfficialPlantao(weeks,entries,`sobreaviso-${from||'todos'}${to&&to!==from?'-a-'+to:''}.xlsx`);
}

async function downloadOfficialPlantao(weeks,calls,filename) {
  if (!window.ExcelJS) await new Promise((resolve,reject) => {
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
    script.onload = resolve; script.onerror = reject; document.head.append(script);
  });
  const book = new ExcelJS.Workbook();
  let sheet, currentMonth='';
  const border = {style:'thin', color:{argb:'FF000000'}};
  const cellStyle = (cell, shaded) => {
    cell.font = {name:'Calibri',size:11,color:{argb:'FF000000'}};
    cell.alignment = {horizontal:'center',vertical:'middle',wrapText:true};
    cell.border = {top:border,bottom:border,left:border,right:border};
    if (shaded) cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:'FFE5E5E5'}};
  };
  const shortDate = value => value.slice(8,10) + '/' + value.slice(5,7);
  const timeValue = value => {
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value || '')) return null;
    const [hours,minutes] = value.split(':').map(Number);
    return (hours * 60 + minutes) / 1440;
  };
  let line = 2;
  for (const week of [...weeks].sort((a,b)=>a.endDate.localeCompare(b.endDate)||a.startDate.localeCompare(b.startDate))) {
    const month=week.endDate.slice(0,7);
    if(month!==currentMonth){currentMonth=month;const label=new Date(month+'-01T12:00:00Z').toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});sheet=book.addWorksheet(label.charAt(0).toLocaleUpperCase('pt-BR')+label.slice(1));sheet.pageSetup={paperSize:9,orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0};sheet.columns=[{width:9.14},{width:9.14},{width:22.43},{width:79.14},{width:28},{width:22.86},{width:18.29},{width:12},{width:12},{width:16},{width:16}];line=2;}
    const title = line;
    sheet.mergeCells(title,3,title+2,11);
    const titleCell = sheet.getCell(title,3);
    titleCell.value = `PLANTÃO MEDRADIUS - PERÍODO: ${shortDate(week.startDate)} A ${shortDate(week.endDate)} - ${week.displayName || week.username}`;
    titleCell.font = {name:'Calibri',size:30};
    titleCell.alignment = {horizontal:'center',vertical:'middle',wrapText:true};
    const header = title + 3;
    const labels = ['DIA DA SEMANA','ATENDIMENTO REALIZADOS','SOLICITANTE','SETOR SOLICITANTE','CHAMADO ABERTO','INÍCIO','FINAL','OS','TOTAL'];
    labels.forEach((label,i) => {const cell=sheet.getCell(header,i+3);cell.value=label;cellStyle(cell,false);cell.font={...cell.font,bold:true,size:i<2?13:11};});
    sheet.getRow(header).height = 31;
    let current = new Date(week.startDate+'T12:00:00Z');
    const finish = new Date(week.endDate+'T12:00:00Z');
    let rowNumber = header + 1, dayIndex = 0, subtotal = 0;
    const firstData = rowNumber;
    while (current <= finish) {
      const day = current.toISOString().slice(0,10);
      const entries = calls.filter(call => String(call.userId) === String(week.userId) && call.date === day)
        .sort((a,b) => a.start.localeCompare(b.start));
      const list = entries.length ? entries : [null];
      const firstRow = rowNumber;
      for (const entry of list) {
        for (let column=3;column<=11;column++) cellStyle(sheet.getCell(rowNumber,column),dayIndex%2===1);
        const label = `${current.toLocaleDateString('pt-BR',{weekday:'long',timeZone:'UTC'})} ${shortDate(day)}`;
        if (rowNumber === firstRow) sheet.getCell(rowNumber,3).value = label;
        if (entry) {
          const start=timeValue(entry.start), end=timeValue(entry.end);
          const values=[entry.service,entry.requester,entry.department,entry.opened,start,end,entry.os];
          values.forEach((value,i)=>{sheet.getCell(rowNumber,i+4).value=value || (value===0?0:'');});
          const os = String(entry.os || '').trim();
          if (/^\d{10}$/.test(os)) {
            const osCell = sheet.getCell(rowNumber,10);
            osCell.value = {text:os, hyperlink:`https://medradius.verdanadesk.com/front/ticket.form.php?id=${os}`, tooltip:'Abrir chamado no Verdana'};
            osCell.font = {...osCell.font, color:{argb:'FF173FA6'}, underline:true};
          }
          sheet.getCell(rowNumber,8).numFmt='h:mm';sheet.getCell(rowNumber,9).numFmt='h:mm';
          if (start!==null && end!==null) {
            const minutes=Math.round(((end-start+1)%1)*1440)-(entry._continuationGapMinutes===1?1:0);subtotal+=minutes;
            sheet.getCell(rowNumber,11).value={formula:`MOD(I${rowNumber}-H${rowNumber},1)${entry._continuationGapMinutes === 1 ? "-1/1440" : ""}`,result:minutes/1440};
            sheet.getCell(rowNumber,11).numFmt='[h]:mm:ss';
          }
          const lineCount = Math.max(
            1,
            Math.ceil(String(entry.service || '').length / 75),
            Math.ceil(String(entry.requester || '').length / 25),
            Math.ceil(String(entry.department || '').length / 20)
          );
          sheet.getRow(rowNumber).height = Math.min(150, lineCount * 15);
        } else {
          sheet.getCell(rowNumber,4).value='SEM ATENDIMENTOS';
          sheet.getRow(rowNumber).height=15;
        }
        rowNumber++;
      }
      if (rowNumber-firstRow>1) sheet.mergeCells(firstRow,3,rowNumber-1,3);
      current.setUTCDate(current.getUTCDate()+1);dayIndex++;
    }
    const totalLabel=sheet.getCell(rowNumber,10), total=sheet.getCell(rowNumber,11);
    cellStyle(totalLabel,false);cellStyle(total,false);
    totalLabel.value='TOTAL';total.value={formula:`SUM(K${firstData}:K${rowNumber-1})`,result:subtotal/1440};total.numFmt='[h]:mm:ss';
    for (const cell of [totalLabel,total]) {cell.fill={type:'pattern',pattern:'solid',fgColor:{argb:'FFFFFF00'}};cell.font={name:'Calibri',size:11,bold:true};}
    sheet.getRow(rowNumber).height=15;line=rowNumber+3;
  }
  book.calcProperties.fullCalcOnLoad = true;
  const bytes=await book.xlsx.writeBuffer();
  const url=URL.createObjectURL(new Blob([bytes],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}));
  const link=document.createElement('a');link.href=url;link.download=filename||'sobreaviso-ti.xlsx';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
