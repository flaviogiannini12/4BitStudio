import type { EditorialAccount, EditorialItem, EditorialItemInput, EditorialMediaKind, EditorialPlatform } from '../types/editorial'

export type CalendarExcelChange = {
  kind: 'create' | 'update'
  row: number
  account: EditorialAccount
  id?: string
  input: EditorialItemInput
  workflowChanged: boolean
}

export type CalendarExcelPreview = {
  month: string
  changes: CalendarExcelChange[]
  errors: string[]
  warnings: string[]
  unchanged: number
}

const TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const HEADERS = ['ID CRM · NON MODIFICARE','Data · AAAA-MM-GG','Giorno','Titolo del contenuto','Piattaforme','Formato','Ora','Descrizione / Brief','Link definitivo','Stato · informativo']
const ACCOUNT_SHEETS: Array<{ account: EditorialAccount; name: string; display: string; tint: string }> = [
  {account:'casaro',name:'CASARO',display:'Fattorie Casaro',tint:'FFF2E7'},
  {account:'autoscuola_susa',name:'SUSA',display:'Autoscuola Susa',tint:'EDF4FF'},
]
const PLATFORM_LABELS: Record<EditorialPlatform,string> = {
  facebook:'Instagram + Facebook',instagram:'Instagram',facebook_only:'Facebook',
  tiktok:'TikTok',youtube:'YouTube',whatsapp:'WhatsApp',
}
const DAY_NAMES = ['domenica','lunedi','martedi','mercoledi','giovedi','venerdi','sabato']

function xmlEscape(value: unknown): string {
  return String(value ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;')
}
function alphabeticColumn(index: number): string {
  let n=index+1, result=''
  while(n){n--;result=String.fromCharCode(65+n%26)+result;n=Math.floor(n/26)}
  return result
}
function cell(ref:string,value:unknown,style=4):string{
  return '<c r="'+ref+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xmlEscape(value)+'</t></is></c>'
}
function row(number:number, values:unknown[], styles:number[], height=29):string {
  return '<row r="'+number+'" ht="'+height+'" customHeight="1">'+values.map((value,i)=>cell(alphabeticColumn(i)+(number),value,styles[i]??4)).join('')+'</row>'
}
function allDays(month:string):string[]{
  const [y,m]=month.split('-').map(Number)
  const n=new Date(y,m,0).getDate()
  return Array.from({length:n},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))
}
function monthName(month:string):string {
  const [year,m]=month.split('-').map(Number)
  return new Date(year,m-1,1).toLocaleDateString('it-IT',{month:'long',year:'numeric'})
}
function weekday(iso:string):string{
  const [y,m,d]=iso.split('-').map(Number)
  return DAY_NAMES[new Date(y,m-1,d).getDay()]
}
function stylesXml():string {
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<fonts count="6">'+
    '<font><sz val="11"/><name val="Aptos"/><color rgb="FF20242B"/></font>'+
    '<font><b/><sz val="22"/><name val="Aptos Display"/><color rgb="FFFFFFFF"/></font>'+
    '<font><sz val="11"/><name val="Aptos"/><color rgb="FF627083"/></font>'+
    '<font><b/><sz val="10"/><name val="Aptos"/><color rgb="FFFFFFFF"/></font>'+
    '<font><b/><sz val="10"/><name val="Aptos"/><color rgb="FF23272D"/></font>'+
    '<font><b/><sz val="11"/><name val="Aptos"/><color rgb="FF0A1422"/></font>'+
    '</fonts>'+
    '<fills count="7"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill>'+
    '<fill><patternFill patternType="solid"><fgColor rgb="FF111827"/><bgColor indexed="64"/></patternFill></fill>'+
    '<fill><patternFill patternType="solid"><fgColor rgb="FFF5F7FA"/><bgColor indexed="64"/></patternFill></fill>'+
    '<fill><patternFill patternType="solid"><fgColor rgb="FFFFFFFF"/><bgColor indexed="64"/></patternFill></fill>'+
    '<fill><patternFill patternType="solid"><fgColor rgb="FFE9F7EE"/><bgColor indexed="64"/></patternFill></fill>'+
    '<fill><patternFill patternType="solid"><fgColor rgb="FFEDF3FF"/><bgColor indexed="64"/></patternFill></fill></fills>'+
    '<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border>'+
    '<border><left/><right/><top/><bottom style="hair"><color rgb="FFDDE3EC"/></bottom/><diagonal/></border></borders>'+
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'+
    '<cellXfs count="10">'+
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'+
    '<xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center"/></xf>'+
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="3" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="0" fillId="4" borderId="1" xfId="0" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="0" fillId="3" borderId="1" xfId="0" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="4" fillId="5" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="4" fillId="6" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '<xf numFmtId="0" fontId="5" fillId="4" borderId="1" xfId="0" applyFont="1" applyFill="1"><alignment vertical="center" wrapText="1"/></xf>'+
    '</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
}
function guideSheet(month:string, totalCasaro:number,totalSusa:number):string{
  const r=[
    row(1,['4BIT STUDIO  /  PIANO EDITORIALE'],[1],54),
    row(2,['File operativo · esportazione, modifica con AI e reimportazione nel CRM'],[2],33),
    row(4,['CONTROLLO FILE'],[3],29),
    row(5,['Mese del file',month],[6,9],27),
    row(6,['Formato', '4BIT-XLSX-V1'],[6,9],27),
    row(8,['COME USARE QUESTO FILE'],[3],30),
    row(9,['1. Compila i fogli CASARO e SUSA: una riga = un contenuto. Ogni giorno include una riga vuota aggiuntiva.'],[4],35),
    row(10,['2. Puoi usare ChatGPT per pianificare i contenuti. Mantieni intatti i nomi dei fogli, il mese e gli ID CRM.'],[5],35),
    row(11,['3. Puoi aggiungere più righe per lo stesso giorno: ripeti la data. Lascia ID CRM vuoto per contenuti nuovi.'],[4],35),
    row(12,['4. Non cancellare i record esistenti per eliminarli: la reimportazione non cancella mai contenuti.'],[5],35),
    row(13,['5. Inserisci date AAAA-MM-GG, ora HH:MM, formato Foto o Video; separa più piattaforme con ;'],[4],35),
    row(14,['6. Piattaforme: Instagram + Facebook; Instagram; Facebook; TikTok; YouTube; WhatsApp.'],[5],35),
    row(15,['7. Casaro non può usare YouTube; Susa non può usare WhatsApp. WhatsApp richiede Foto, YouTube Video.'],[4],35),
    row(16,['8. Conserva questo file XLSX. Il CRM mostra un riepilogo delle modifiche PRIMA di applicarle.'],[5],35),
    row(18,['INFORMAZIONI DI ESPORTAZIONE'],[3],30),
    row(19,['Mese',month],[6,9],27),
    row(20,['Contenuti Casaro',totalCasaro],[6,9],27),
    row(21,['Contenuti Susa',totalSusa],[6,9],27),
    row(23,['CAMPI GESTITI DAL CRM'],[3],30),
    row(24,['Data · Titolo · Piattaforme · Formato · Ora · Descrizione · Link definitivo. Lo stato è solo informativo.'],[4],40),
    row(25,['Le pubblicazioni storiche sono protette: non possono essere sovrascritte con un import automatico.'],[5],40),
  ];
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="23"/><cols><col min="1" max="1" width="27" customWidth="1"/><col min="2" max="2" width="21" customWidth="1"/><col min="3" max="10" width="13" customWidth="1"/></cols>'+
    '<sheetData>'+r.join('')+'</sheetData>'+
    '<mergeCells count="16">'+
    ['A1:J1','A2:J2','A4:J4','A8:J8','A9:J9','A10:J10','A11:J11','A12:J12','A13:J13','A14:J14','A15:J15','A16:J16','A18:J18','A23:J23','A24:J24','A25:J25'].map(x=>'<mergeCell ref="'+x+'"/>').join('')+
    '</mergeCells></worksheet>'
}
function accountSheet(month:string,account:EditorialAccount,items:EditorialItem[]):string{
  const definition=ACCOUNT_SHEETS.find(s=>s.account===account)!
  const arranged=items.filter(item=>item.account===account && item.publishDate?.startsWith(month) && item.status!=='archived')
    .sort((a,b)=>(a.publishDate||'').localeCompare(b.publishDate||'') || (a.publishTime||'').localeCompare(b.publishTime||''))
  const r=[
    row(1,['PIANO EDITORIALE  /  '+definition.display.toUpperCase()],[1],57),
    row(2,[monthName(month).toUpperCase()+'  ·  Edita solo le celle operative. Non modificare la colonna ID CRM.'],[2],37),
    row(3,['Mese',month,'Contenuti esportati',String(arranged.length)],[6,9,6,9],30),
    row(5,HEADERS,Array(10).fill(3),37),
  ]
  let n=6
  for(const date of allDays(month)){
    const group=arranged.filter(item=>item.publishDate===date)
    for(const item of group){
      const isPublished=item.status==='published'
      const input=[item.id,date,weekday(date),item.title,item.platforms.map(p=>PLATFORM_LABELS[p]).join('; '),
        item.mediaKind==='video'?'Video':'Foto',item.publishTime||'18:00',item.description,item.definitiveUrl,
        isPublished?'PUBBLICATO · sola lettura':item.status==='ready'?'Pronto':'In lavorazione']
      r.push(row(n,input,[6,9,6,isPublished?6:9,isPublished?6:4,4,4,4,4,isPublished?6:7],Math.max(31,item.description?.length>80?48:32)));n++
    }
    const empty=[ '',date,weekday(date),'','Instagram + Facebook','Foto','18:00','','','NUOVO · compila titolo']
    r.push(row(n,empty,[6,9,6,4,4,4,4,4,4,8],32));n++
  }
  const last=n-1
  const cols=[24,17,15,37,29,13,11,60,45,27].map((w,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+w+'" customWidth="1"/>').join('')
  const merged='<mergeCells count="2"><mergeCell ref="A1:J1"/><mergeCell ref="A2:J2"/></mergeCells>'
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'+
    '<sheetViews><sheetView workbookViewId="0" showGridLines="0"><pane ySplit="5" topLeftCell="A6" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+
    '<sheetFormatPr defaultRowHeight="25"/><cols>'+cols+'</cols><sheetData>'+r.join('')+'</sheetData>'+merged+
    '<autoFilter ref="A5:J'+last+'"/>'+
    '<dataValidations count="1"><dataValidation type="list" allowBlank="0" showErrorMessage="1" error="Usa Foto o Video" sqref="F6:F'+last+'"><formula1>"Foto,Video"</formula1></dataValidation></dataValidations>'+
    '<pageMargins left="0.35" right="0.35" top="0.5" bottom="0.5" header="0.2" footer="0.2"/>'+
    '</worksheet>'
}
function workbookXml():string{
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">'+
    '<bookViews><workbookView/></bookViews><sheets>'+
    '<sheet name="LEGGIMI" sheetId="1" r:id="rId1"/>'+
    '<sheet name="CASARO" sheetId="2" r:id="rId2"/>'+
    '<sheet name="SUSA" sheetId="3" r:id="rId3"/>'+
    '</sheets></workbook>'
}
function relationshipsXml():string{
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/>'+
    '<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/>'+
    '<Relationship Id="rId4" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'+
    '</Relationships>'
}
function contentTypesXml():string{
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'+
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
    '<Default Extension="xml" ContentType="application/xml"/>'+
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>'+
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
    '<Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+
    '</Types>'
}
export function monthKey(date=new Date()):string{
  return String(date.getFullYear())+'-'+String(date.getMonth()+1).padStart(2,'0')
}
export async function exportEditorialXlsx(month:string,items:EditorialItem[]):Promise<void>{
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new Error('Mese non valido.')
  const {zipSync,strToU8}=await import('fflate')
  const existing=(account:EditorialAccount)=>items.filter(i=>i.account===account && i.publishDate?.startsWith(month) && i.status!=='archived').length
  const source:Record<string,Uint8Array>={
    '[Content_Types].xml':strToU8(contentTypesXml()),
    '_rels/.rels':strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
    'xl/workbook.xml':strToU8(workbookXml()),
    'xl/_rels/workbook.xml.rels':strToU8(relationshipsXml()),
    'xl/styles.xml':strToU8(stylesXml()),
    'xl/worksheets/sheet1.xml':strToU8(guideSheet(month,existing('casaro'),existing('autoscuola_susa'))),
    'xl/worksheets/sheet2.xml':strToU8(accountSheet(month,'casaro',items)),
    'xl/worksheets/sheet3.xml':strToU8(accountSheet(month,'autoscuola_susa',items)),
  }
  const zipped=zipSync(source,{level:6})
  const blob=new Blob([Uint8Array.from(zipped)],{type:TYPE})
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url
  a.download='4BitStudio_Piano_Editoriale_'+month+'.xlsx'
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(()=>URL.revokeObjectURL(url),2000)
}
function xmlDocument(text:string):Document{
  const xml=new DOMParser().parseFromString(text,'application/xml')
  if(xml.querySelector('parsererror')) throw new Error('Il file Excel contiene XML non valido.')
  return xml
}
function nodes(node:Node,tag:string):Element[]{return Array.from((node as Element).getElementsByTagNameNS('*',tag))}
function firstText(node:Node,tag:string):string{return nodes(node,tag)[0]?.textContent??''}
function safeFile(files:Record<string,Uint8Array>,name:string):Document{
  const value=files[name]
  if(!value)throw new Error('File Excel incompleto: manca '+name)
  return xmlDocument(new TextDecoder().decode(value))
}
type ExcelRow={ row:number; values:Record<string,string> }
function parseSheet(xml:Document,sharedStrings:string[]):ExcelRow[]{
  const rows:ExcelRow[]=[]
  for(const element of nodes(xml,'row')){
    const number=Number(element.getAttribute('r'))
    if(!Number.isInteger(number)||number<1)continue
    const values:Record<string,string>={}
    for(const c of nodes(element,'c')){
      const col=(c.getAttribute('r')??'').match(/^[A-Z]+/)?.[0]
      if(!col)continue
      const type=c.getAttribute('t')??'n'
      let value=''
      if(type==='inlineStr')value=nodes(c,'t').map(t=>t.textContent??'').join('')
      else if(type==='s')value=sharedStrings[Number(firstText(c,'v'))]??''
      else value=firstText(c,'v')
      values[col]=value
    }
    rows.push({row:number,values})
  }
  return rows
}
function parseBook(files:Record<string,Uint8Array>):Record<string,ExcelRow[]>{
  const wb=safeFile(files,'xl/workbook.xml')
  const rel=safeFile(files,'xl/_rels/workbook.xml.rels')
  const links=new Map(nodes(rel,'Relationship').map(r=>[r.getAttribute('Id')||'',r.getAttribute('Target')||'']))
  const strings=files['xl/sharedStrings.xml']
    ? nodes(safeFile(files,'xl/sharedStrings.xml'),'si').map(si=>nodes(si,'t').map(t=>t.textContent??'').join(''))
    : []
  const result:Record<string,ExcelRow[]>={}
  for(const sh of nodes(wb,'sheet')){
    const name=sh.getAttribute('name')??''
    const id=sh.getAttribute('r:id')??sh.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships','id')??''
    const target=links.get(id)
    if(!target)continue
    const path=target.startsWith('/')?target.replace(/^\/+/,''):('xl/'+target.replace(/^(\.\.\/)+/,''))
    const filename=path.replace(/\/+/g,'/')
    result[name.toUpperCase()]=parseSheet(safeFile(files,filename),strings)
  }
  return result
}
function value(row:ExcelRow,col:string):string{return (row.values[col]??'').trim()}
function normalizeDate(raw:string):string|null{
  const v=raw.trim()
  if(/^\d{4}-\d{2}-\d{2}$/.test(v)){
    const [y,m,d]=v.split('-').map(Number)
    if(m>0&&m<=12&&d>=1&&d<=new Date(y,m,0).getDate())return v
    return null
  }
  const european=v.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/)
  if(european){
    const d=Number(european[1]),m=Number(european[2]),y=Number(european[3])
    if(m>=1&&m<=12&&d>=1&&d<=new Date(y,m,0).getDate())return String(y)+'-'+String(m).padStart(2,'0')+'-'+String(d).padStart(2,'0')
  }
  const serial=Number(v)
  if(Number.isFinite(serial)&&serial>20000&&serial<100000){
    const date=new Date(Date.UTC(1899,11,30)+Math.round(serial)*86400000)
    return date.toISOString().slice(0,10)
  }
  return null
}
function normalizeTime(raw:string):string|null{
  const v=raw.trim()
  if(!v)return '18:00'
  const m=v.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if(m){
    const hour=Number(m[1]),minutes=Number(m[2])
    if(hour<24&&minutes<60)return String(hour).padStart(2,'0')+':'+String(minutes).padStart(2,'0')
    return null
  }
  const n=Number(v)
  if(Number.isFinite(n)&&n>=0&&n<1){
    const minutes=Math.round(n*1440)%1440
    return String(Math.floor(minutes/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0')
  }
  return null
}
function parsePlatforms(raw:string):EditorialPlatform[]|null{
  const map:Record<string,EditorialPlatform>={
    'instagram + facebook':'facebook','ig + fb':'facebook','ig+fb':'facebook','fb+ig':'facebook',
    'instagram e facebook':'facebook','instagram/facebook':'facebook','meta':'facebook',
    'ig':'instagram','instagram':'instagram','solo instagram':'instagram',
    'fb':'facebook_only','facebook':'facebook_only','solo facebook':'facebook_only',
    'tiktok':'tiktok','tik tok':'tiktok','youtube':'youtube','yt':'youtube',
    'whatsapp':'whatsapp','wa':'whatsapp',
  }
  const tokens=raw.split(/[;,|]/).map(s=>s.trim().toLowerCase().replace(/\s+/g,' ')).filter(Boolean)
  if(!tokens.length)return null
  const result:EditorialPlatform[]=[]
  for(const token of tokens){
    const parsed=map[token]
    if(!parsed)return null
    if(!result.includes(parsed))result.push(parsed)
  }
  return result
}
function samePlatforms(a:EditorialPlatform[],b:EditorialPlatform[]):boolean{
  return a.length===b.length && a.every(x=>b.includes(x))
}
function summaryKey(account:EditorialAccount,date:string,title:string):string{
  return account+'|'+date+'|'+title.trim().toLocaleLowerCase('it-IT').replace(/\s+/g,' ')
}
export async function inspectEditorialXlsx(file:File,selectedMonth:string,items:EditorialItem[]):Promise<CalendarExcelPreview>{
  if(!file.name.toLowerCase().endsWith('.xlsx'))throw new Error('Carica un file .xlsx esportato dal CRM.')
  if(file.size>10*1024*1024)throw new Error('Il file supera il limite di 10 MB.')
  const {unzipSync}=await import('fflate')
  let files:Record<string,Uint8Array>
  try{files=unzipSync(new Uint8Array(await file.arrayBuffer()))}
  catch{throw new Error('Il file non è un XLSX valido oppure è danneggiato.')}
  const book=parseBook(files)
  if(!book.LEGGIMI||!book.CASARO||!book.SUSA)throw new Error('Mantieni i fogli LEGGIMI, CASARO e SUSA del template originale.')
  const guide=book.LEGGIMI
  const fileMonth=value(guide.find(x=>x.row===5)??{row:5,values:{}},'B')
  const version=value(guide.find(x=>x.row===6)??{row:6,values:{}},'B')
  if(version!=='4BIT-XLSX-V1')throw new Error('Formato del file non riconosciuto. Esporta un nuovo template dal CRM.')
  if(fileMonth!==selectedMonth)throw new Error('Questo file è di '+fileMonth+', ma il calendario aperto è '+selectedMonth+'. Seleziona il mese corretto.')
  for(const name of ACCOUNT_SHEETS){
    const header=book[name.name].find(r=>r.row===5)
    if(!header||HEADERS.some((label,index)=>value(header,alphabeticColumn(index))!==label)){
      throw new Error('Nel foglio '+name.name+' le intestazioni o l’ordine delle colonne sono cambiati. Mantieni le colonne del template originale.')
    }
    if(book[name.name].length>1200){
      throw new Error('Il foglio '+name.name+' contiene troppe righe (massimo 1.200). Suddividi il calendario in file mensili.')
    }
  }
  const changes:CalendarExcelChange[]=[]
  const errors:string[]=[]
  const warnings:string[]=[]
  let unchanged=0
  const ids=new Set<string>()
  const newKeys=new Set<string>()
  const original=new Map(items.map(item=>[item.id,item]))
  const matches=new Set(items.map(item=>summaryKey(item.account,item.publishDate||'',item.title)))
  for(const sheet of ACCOUNT_SHEETS){
    for(const r of book[sheet.name].filter(row=>row.row>=6)){
      const title=value(r,'D')
      const id=value(r,'A')
      if(!title){
        if(id)warnings.push(sheet.name+' · riga '+r.row+': titolo vuoto; record esistente ignorato (non cancellato).')
        continue
      }
      const prefix=sheet.name+' · riga '+r.row+': '
      const date=normalizeDate(value(r,'B'))
      if(!date||!date.startsWith(selectedMonth)){errors.push(prefix+'data fuori dal mese o non valida (usa AAAA-MM-GG).');continue}
      const platforms=parsePlatforms(value(r,'E'))
      if(!platforms){errors.push(prefix+'piattaforme non riconosciute. Usa i nomi indicati in LEGGIMI, separati da ;');continue}
      if(sheet.account==='casaro'&&platforms.includes('youtube')){errors.push(prefix+'Casaro non ha YouTube.');continue}
      if(sheet.account==='autoscuola_susa'&&platforms.includes('whatsapp')){errors.push(prefix+'Susa non ha WhatsApp.');continue}
      if(platforms.includes('whatsapp')&&platforms.length>1){errors.push(prefix+'WhatsApp deve essere l’unica piattaforma della riga.');continue}
      const mediaRaw=value(r,'F').toLowerCase()
      const mediaKind:EditorialMediaKind=/^(video|reel|filmato)$/.test(mediaRaw)?'video':
        /^(foto|photo|immagine|grafica)$/.test(mediaRaw)?'photo':'photo'
      if(mediaRaw&&!/^(video|reel|filmato|foto|photo|immagine|grafica)$/.test(mediaRaw)){errors.push(prefix+'formato non valido: scegli Foto o Video.');continue}
      if(platforms.includes('youtube')&&mediaKind!=='video'){errors.push(prefix+'YouTube richiede Video.');continue}
      if(platforms.includes('whatsapp')&&mediaKind!=='photo'){errors.push(prefix+'WhatsApp richiede Foto.');continue}
      const publishTime=normalizeTime(value(r,'G'))
      if(!publishTime){errors.push(prefix+'orario non valido. Usa HH:MM.');continue}
      const input:EditorialItemInput={
        account:sheet.account,publishDate:date,publishTime,title,platforms,mediaKind,
        description:value(r,'H'),definitiveUrl:value(r,'I'),
      }
      if(id){
        if(ids.has(id)){errors.push(prefix+'ID CRM ripetuto nel file: '+id);continue}
        ids.add(id)
        const found=original.get(id)
        if(!found){errors.push(prefix+'ID CRM sconosciuto. Per contenuti nuovi lascia vuota la colonna A.');continue}
        if(found.account!==sheet.account){errors.push(prefix+'il contenuto esistente appartiene a un altro account.');continue}
        const changed=found.title!==input.title || found.publishDate!==input.publishDate ||
          (found.publishTime||'18:00')!==input.publishTime || found.mediaKind!==input.mediaKind ||
          found.description!==(input.description||'') || found.definitiveUrl!==(input.definitiveUrl||'') ||
          !samePlatforms(found.platforms,input.platforms)
        if(!changed){unchanged++;continue}
        if(found.status==='published'||found.status==='archived'){errors.push(prefix+'contenuto già pubblicato o archiviato: modifica bloccata per proteggere lo storico.');continue}
        changes.push({kind:'update',row:r.row,account:sheet.account,id,
          input,workflowChanged:found.mediaKind!==mediaKind||!samePlatforms(found.platforms,platforms)})
      }else{
        const key=summaryKey(sheet.account,date,title)
        if(matches.has(key)||newKeys.has(key)){errors.push(prefix+'possibile duplicato (stesso account, giorno e titolo). Mantieni l’ID per modificare contenuti esistenti.');continue}
        newKeys.add(key)
        changes.push({kind:'create',row:r.row,account:sheet.account,input,workflowChanged:false})
      }
    }
  }
  return {month:selectedMonth,changes,errors,warnings,unchanged}
}
