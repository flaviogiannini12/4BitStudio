import { useEffect, useMemo, useRef, useState, type ChangeEvent, type PointerEvent } from 'react'
import { ArrowDownToLine, ArrowUpFromLine, CheckCircle2, ChevronLeft, ChevronRight, FileSpreadsheet, Plus, X } from 'lucide-react'
import { EditorialAccountLogo } from './EditorialBrandIcons'
import { editorialPlatformLabel, isWhatsappMessage } from '../lib/editorialConfig'
import { exportEditorialXlsx, inspectEditorialXlsx, monthKey, type CalendarExcelPreview } from '../lib/editorialExcel'
import type { useEditorial } from '../hooks/useEditorial'
import type { EditorialAccount, EditorialData, EditorialItem } from '../types/editorial'
import type { Client } from '../types/studio'
import './EditorialMonthlyBoard.css'

type Actions=ReturnType<typeof useEditorial>['actions']
type Props={
  data:EditorialData
  clients:Client[]
  actions:Actions
  onCreate:(day:string,account:EditorialAccount)=>void
  onEdit:(item:EditorialItem)=>void
}
const ACCOUNTS:{account:EditorialAccount; label:string; short:string}[]=[
  {account:'autoscuola_susa',label:'Autoscuola Susa',short:'SUSA'},
  {account:'casaro',label:'Fattorie Casaro',short:'CASARO'},
]
const WEEKDAYS=['Lun','Mar','Mer','Gio','Ven','Sab','Dom']

function dateKey(year:number,month:number,day:number):string{
  return year+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0')
}
function monthDays(month:string):(string|null)[]{
  const [year,m]=month.split('-').map(Number)
  const first=new Date(year,m-1,1)
  const leading=(first.getDay()+6)%7
  const days=new Date(year,m,0).getDate()
  const trailing=(7-(leading+days)%7)%7
  return [...Array(leading).fill(null),...Array.from({length:days},(_,i)=>dateKey(year,m,i+1)),...Array(trailing).fill(null)]
}
function shiftMonth(month:string,step:number):string{
  const [year,m]=month.split('-').map(Number)
  const next=new Date(year,m-1+step,1)
  return monthKey(next)
}
function monthDisplay(month:string):string{
  const [year,m]=month.split('-').map(Number)
  const text=new Date(year,m-1,1).toLocaleDateString('it-IT',{month:'long',year:'numeric'})
  return text.charAt(0).toUpperCase()+text.slice(1)
}
export function EditorialMonthlyBoard({data,clients,actions,onCreate,onEdit}:Props){
  const [month,setMonth]=useState(monthKey())
  const [importPreview,setImportPreview]=useState<CalendarExcelPreview|null>(null)
  const [loading,setLoading]=useState(false)
  const [applying,setApplying]=useState(false)
  const [progress,setProgress]=useState({done:0,total:0})
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const inputRef=useRef<HTMLInputElement>(null)
  const [dragTarget,setDragTarget]=useState<string|null>(null)
  const moving=useRef(false)

  async function move(item:EditorialItem,date:string){
    setDragTarget(null)
    if(moving.current || item.status==='published' || item.status==='archived' || item.publishDate===date) return
    moving.current=true
    setError('')
    try { await actions.updateItem(item.id,{publishDate:date,sortOrder:Date.now()}) }
    catch(e){setError(e instanceof Error?e.message:'Impossibile spostare il contenuto. Riprova.')}
    finally{moving.current=false}
  }

  const slots=useMemo(()=>monthDays(month),[month])
  const grouped=useMemo(()=>{
    const map=new Map<string,EditorialItem[]>()
    for(const item of data.items){
      if(!item.publishDate?.startsWith(month)||item.status==='archived')continue
      const key=item.account+'|'+item.publishDate
      const list=map.get(key)??[]
      list.push(item)
      map.set(key,list)
    }
    for(const [key,list] of map){
      map.set(key,list.sort((a,b)=>(a.publishTime??'').localeCompare(b.publishTime??'')||a.sortOrder-b.sortOrder))
    }
    return map
  },[data.items,month])
  const counts=useMemo(()=>Object.fromEntries(ACCOUNTS.map(({account})=>[
    account,data.items.filter(item=>item.account===account&&item.publishDate?.startsWith(month)&&item.status!=='archived'&&!isWhatsappMessage(item)).length,
  ])) as Record<EditorialAccount,number>,[data.items,month])

  async function exportFile(){
    setError('');setNotice('')
    try { await exportEditorialXlsx(month,data.items) }
    catch (e){setError(e instanceof Error?e.message:'Impossibile esportare il file Excel.')}
  }
  async function receiveFile(event:ChangeEvent<HTMLInputElement>){
    const file=event.target.files?.[0]
    event.target.value=''
    if(!file)return
    setLoading(true);setError('');setNotice('');setImportPreview(null)
    try{
      const result=await inspectEditorialXlsx(file,month,data.items)
      setImportPreview(result)
    }catch(e){setError(e instanceof Error?e.message:'File Excel non leggibile.')}
    finally{setLoading(false)}
  }
  async function applyImport(){
    const preview=importPreview
    if(!preview||preview.errors.length||!preview.changes.length||applying)return
    setApplying(true);setError('');setProgress({done:0,total:preview.changes.length})
    try{
      const count=await actions.importCalendarRows(preview.changes,(done,total)=>setProgress({done,total}))
      setImportPreview(null)
      setNotice('Importazione completata: '+count+' contenuti '+(count===1?'aggiornato o creato.':'aggiornati o creati.')+' Gli stati delle lavorazioni restano gestiti dal CRM.')
    }catch(e){
      setImportPreview(null)
      setError(e instanceof Error?e.message:'Importazione non riuscita. Riesporta il file prima di riprovare.')
    }finally{setApplying(false)}
  }
  return <section className="editorial-monthly-shell" aria-label="Vista mensile dei piani editoriali">
    <div className="editorial-monthly-toolbar">
      <div className="editorial-monthly-controls">
        <div className="editorial-month-pager">
          <button type="button" aria-label="Mese precedente" onClick={()=>{setMonth(x=>shiftMonth(x,-1));setError('');setNotice('');setImportPreview(null)}}><ChevronLeft size={17}/></button>
          <label aria-label="Mese da visualizzare"><span>{monthDisplay(month)}</span><input type="month" value={month} onChange={e=>{if(e.target.value){setMonth(e.target.value);setImportPreview(null);setNotice('');setError('')}}}/></label>
          <button type="button" aria-label="Mese successivo" onClick={()=>{setMonth(x=>shiftMonth(x,1));setError('');setNotice('');setImportPreview(null)}}><ChevronRight size={17}/></button>
        </div>
        <div className="editorial-excel-buttons">
          <button type="button" className="editorial-excel-button export" onClick={()=>void exportFile()}><ArrowDownToLine size={16}/> <span>Esporta Excel</span></button>
          <button type="button" className="editorial-excel-button import" disabled={loading||applying} onClick={()=>inputRef.current?.click()}><ArrowUpFromLine size={16}/> <span>{loading?'Lettura…':'Importa Excel'}</span></button>
          <input ref={inputRef} className="editorial-hidden-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={event=>void receiveFile(event)}/>
        </div>
      </div>
    </div>

    {error && <div className="editorial-monthly-feedback error" role="alert">{error}</div>}
    {notice && <div className="editorial-monthly-feedback success" role="status"><CheckCircle2 size={16}/>{notice}</div>}

    <div className="editorial-monthly-duo">
      {ACCOUNTS.map(({account,label,short})=><section key={account} className={'editorial-month-panel brand-'+account}>
        <div className="editorial-month-brand-header">
          <div className="editorial-month-brand-identity">
            <EditorialAccountLogo account={account} clients={clients}/>
            <div><h4>{label}</h4><small>{monthDisplay(month)}</small></div>
          </div>
          <span className="editorial-month-count">{counts[account]} {counts[account]===1?'contenuto':'contenuti'}</span>
        </div>
        <div className="editorial-month-weekday-row" aria-hidden="true">
          {WEEKDAYS.map(day=><span key={day}>{day}</span>)}
        </div>
        <div className="editorial-month-day-grid">
          {slots.map((date,index)=>{
            if(!date)return <div key={'empty-'+index} className="editorial-month-day outside" aria-hidden="true"/>
            const items=grouped.get(account+'|'+date)??[]
            const today=date===dateKey(new Date().getFullYear(),new Date().getMonth()+1,new Date().getDate())
            const weekend=index%7>=5
            return <div key={date} data-monthly-date={date} data-monthly-account={account} className={'editorial-month-day '+(dragTarget===account+'|'+date?'is-month-drop-target ':'')+(today?'today ':'')+(weekend?'weekend ':'')+(items.length?'has-items':'')}>
              <div className="editorial-month-day-top">
                <span className="editorial-month-day-number">{Number(date.slice(-2))}</span>
                <button type="button" aria-label={'Nuovo contenuto '+label+' il '+date} title="Aggiungi contenuto" onClick={()=>onCreate(date,account)}><Plus size={13}/></button>
              </div>
              <div className="editorial-month-day-events">
                {items.map(item=><MonthlyEvent key={item.id} item={item} onEdit={()=>onEdit(item)} onHover={setDragTarget} onMove={date=>void move(item,date)}/>)}
              </div>
            </div>
          })}
        </div>
        <div className="editorial-month-brand-footer">
          <span>Tocca per modificare · trascina per spostare</span>
          <button type="button" onClick={()=>onCreate(month+'-01',account)}><Plus size={13}/> Nuovo</button>
        </div>
      </section>)}
    </div>

    {importPreview && <div className="editorial-excel-overlay" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget&&!applying)setImportPreview(null)}}>
      <section role="dialog" aria-modal="true" aria-label="Controllo importazione Excel" className="editorial-excel-dialog">
        <div className="editorial-excel-dialog-head">
          <div><span className="editorial-excel-kicker"><FileSpreadsheet size={14}/> IMPORTAZIONE CONTROLLATA</span><h3>Verifica il piano prima di importarlo</h3><p>File relativo a {monthDisplay(importPreview.month)}</p></div>
          <button type="button" aria-label="Chiudi" disabled={applying} onClick={()=>setImportPreview(null)}><X size={20}/></button>
        </div>
        <div className="editorial-excel-review-counters">
          <div><strong>{importPreview.changes.filter(x=>x.kind==='create').length}</strong><span>Nuovi</span></div>
          <div><strong>{importPreview.changes.filter(x=>x.kind==='update').length}</strong><span>Da aggiornare</span></div>
          <div><strong>{importPreview.unchanged}</strong><span>Invariati</span></div>
          <div className={importPreview.errors.length?'has-errors':''}><strong>{importPreview.errors.length}</strong><span>Errori</span></div>
        </div>
        {!!importPreview.errors.length && <div className="editorial-excel-review-errors" role="alert">
          <strong>Correggi questi errori nel file Excel prima di importarlo:</strong>
          {importPreview.errors.slice(0,12).map((text,index)=><p key={index}>{text}</p>)}
          {importPreview.errors.length>12&&<small>Altri {importPreview.errors.length-12} errori non mostrati.</small>}
        </div>}
        {!!importPreview.warnings.length && <div className="editorial-excel-review-warnings">
          {importPreview.warnings.slice(0,4).map((text,index)=><p key={index}>{text}</p>)}
        </div>}
        <div className="editorial-excel-review-list">
          {importPreview.changes.slice(0,9).map((change,index)=><div key={index}>
            <span className={'editorial-excel-review-action '+change.kind}>{change.kind==='create'?'Nuovo':'Aggiorna'}</span>
            <div><strong>{change.input.title}</strong><small>{change.account==='casaro'?'Casaro':'Susa'} · {change.input.publishDate} · {change.input.platforms.map(x=>editorialPlatformLabel[x]).join(', ')}</small></div>
          </div>)}
          {importPreview.changes.length>9&&<small className="editorial-excel-review-more">E altre {importPreview.changes.length-9} modifiche…</small>}
          {!importPreview.changes.length&&!importPreview.errors.length&&<p className="editorial-excel-no-changes">Nessuna variazione da applicare: il file corrisponde al CRM.</p>}
        </div>
        {applying&&<div className="editorial-excel-progress" role="status">Salvataggio nel CRM: {progress.done} / {progress.total}<div><span style={{width:(progress.total?Math.round(progress.done/progress.total*100):0)+'%'}}/></div></div>}
        <div className="editorial-excel-dialog-actions">
          <button type="button" disabled={applying} onClick={()=>setImportPreview(null)}>Annulla</button>
          <button type="button" className="primary-button" disabled={applying||importPreview.errors.length>0||importPreview.changes.length===0} onClick={()=>void applyImport()}>
            {applying?'Importazione…':'Applica '+importPreview.changes.length+' modifiche'}
          </button>
        </div>
      </section>
    </div>}
  </section>
}

function MonthlyEvent({item,onEdit,onHover,onMove}:{item:EditorialItem;onEdit:()=>void;onHover:(key:string|null)=>void;onMove:(date:string)=>void}){
  const canMove=item.status!=='published' && item.status!=='archived'
  const gesture=useRef<{id:number;x:number;y:number;active:boolean;timer:number|null}|null>(null)
  const suppressClick=useRef(false)
  const [dragging,setDragging]=useState(false)
  function target(x:number,y:number){
    const cell=document.elementFromPoint(x,y)?.closest<HTMLElement>('[data-monthly-date][data-monthly-account]')
    return cell?.dataset.monthlyAccount===item.account ? cell.dataset.monthlyDate ?? null : null
  }
  function activate(){
    if(!gesture.current) return
    gesture.current.active=true
    suppressClick.current=true
    setDragging(true)
  }
  function clear(){
    if(gesture.current?.timer!=null) window.clearTimeout(gesture.current.timer)
    gesture.current=null
    setDragging(false)
    onHover(null)
  }
  useEffect(()=>()=>{if(gesture.current?.timer!=null) window.clearTimeout(gesture.current.timer)},[])
  function down(event:PointerEvent<HTMLButtonElement>){
    if(!canMove || !event.isPrimary || event.button!==0) return
    suppressClick.current=false
    event.currentTarget.setPointerCapture(event.pointerId)
    gesture.current={id:event.pointerId,x:event.clientX,y:event.clientY,active:false,timer:null}
    if(event.pointerType!=='mouse') gesture.current.timer=window.setTimeout(activate,280)
  }
  function move(event:PointerEvent<HTMLButtonElement>){
    const state=gesture.current
    if(!state || state.id!==event.pointerId) return
    if(!state.active && Math.hypot(event.clientX-state.x,event.clientY-state.y)>7){
      if(event.pointerType==='mouse') activate()
      else {suppressClick.current=true;clear();return}
    }
    if(!state.active) return
    const date=target(event.clientX,event.clientY)
    onHover(date?item.account+'|'+date:null)
  }
  function up(event:PointerEvent<HTMLButtonElement>){
    const state=gesture.current
    if(!state || state.id!==event.pointerId) return
    const date=state.active?target(event.clientX,event.clientY):null
    clear()
    if(event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
    if(date && date!==item.publishDate) onMove(date)
  }
  return <button type="button" className={'editorial-month-event '+(item.status==='published'?'is-published ':'')+(isWhatsappMessage(item)?'is-whatsapp ':'')+(canMove?'is-movable ':'')+(dragging?'is-month-dragging':'')} title={item.title}
    onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{suppressClick.current=true;clear()}} onLostPointerCapture={()=>{if(gesture.current)clear()}}
    onContextMenu={event=>{if(canMove)event.preventDefault()}}
    onClick={event=>{if(suppressClick.current && event.detail!==0){suppressClick.current=false;return} suppressClick.current=false;onEdit()}}>
    <span className="editorial-month-event-title">{item.title}</span>
  </button>
}
