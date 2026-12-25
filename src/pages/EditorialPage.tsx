import { useEffect, useMemo, useRef, useState } from 'react'
import { Archive, Boxes, CalendarDays, ChevronDown, LayoutGrid, List, Plus } from 'lucide-react'
import { EditorialItemModal } from '../components/EditorialItemModal'
import { EditorialInventoryCreateModal } from '../components/EditorialInventoryCreateModal'
import { EditorialCard } from '../components/EditorialCard'
import { EditorialMonthlyBoard } from '../components/EditorialMonthlyBoard'
import { EditorialInventoryBoard } from '../components/EditorialInventoryBoard'
import { EditorialAccountLogo, PlatformPreviewIcon } from '../components/EditorialBrandIcons'
import {
  editorialAccountLabel,
  editorialPlatformLabel,
  isWhatsappMessage,
} from '../lib/editorialConfig'
import type { useEditorial } from '../hooks/useEditorial'
import type { EditorialAccount, EditorialData, EditorialItem } from '../types/editorial'
import type { Client, TeamMember } from '../types/studio'

type Actions=ReturnType<typeof useEditorial>['actions']
type View='calendar'|'monthly'|'inventory'|'archive'

const EDITORIAL_EDITOR_SESSION_KEY='4bit-editorial-editor-session-v1'

type EditorialEditorSession = {
  mode:'create'|'edit'
  itemId?:string
  date:string|null
  account?:EditorialAccount
  inventory?:boolean
}

function readEditorialEditorSession():EditorialEditorSession|null {
  try {
    const raw=sessionStorage.getItem(EDITORIAL_EDITOR_SESSION_KEY)
    if(!raw) return null
    const parsed=JSON.parse(raw) as Partial<EditorialEditorSession>
    if(parsed.mode!=='create' && parsed.mode!=='edit') return null
    return {
      mode:parsed.mode,
      itemId:typeof parsed.itemId==='string' ? parsed.itemId : undefined,
      date:typeof parsed.date==='string' ? parsed.date : null,
      account:parsed.account==='casaro' || parsed.account==='autoscuola_susa' ? parsed.account : undefined,
      inventory:parsed.inventory===true,
    }
  } catch {
    return null
  }
}

function writeEditorialEditorSession(session:EditorialEditorSession) {
  try { sessionStorage.setItem(EDITORIAL_EDITOR_SESSION_KEY,JSON.stringify(session)) } catch {}
}

function clearEditorialEditorSession() {
  try { sessionStorage.removeItem(EDITORIAL_EDITOR_SESSION_KEY) } catch {}
}

function dateKey(date:Date){
  return `${date.getFullYear()}-${String(date.getMonth()+1).padStart(2,'0')}-${String(date.getDate()).padStart(2,'0')}`
}

function calendarDaysFromToday(todayKey:string,extraMonths:number){
  const [year,month,day]=todayKey.split('-').map(Number)
  const days:Date[]=[]
  const lastCurrent=new Date(year,month,0).getDate()

  for(let value=day;value<=lastCurrent;value++) days.push(new Date(year,month-1,value))

  for(let offset=1;offset<=extraMonths;offset++){
    const first=new Date(year,month-1+offset,1)
    const last=new Date(first.getFullYear(),first.getMonth()+1,0).getDate()
    for(let value=1;value<=last;value++) days.push(new Date(first.getFullYear(),first.getMonth(),value))
  }

  return days
}

function nextMonthLabel(todayKey:string,extraMonths:number){
  const [year,month]=todayKey.split('-').map(Number)
  const date=new Date(year,month-1+extraMonths+1,1)
  return date.toLocaleDateString('it-IT',{month:'long',year:'numeric'})
}

function shouldBeInArchive(item:EditorialItem,today:string){
  if(item.status==='archived') return true
  if(item.status!=='published') return false
  if(!item.publishDate) return true
  return item.publishDate<today
}

export function EditorialPage({
  data,
  members,
  clients,
  actions,
  createSignal,
  onCelebrate,
}:{
  data:EditorialData
  members:TeamMember[]
  clients:Client[]
  actions:Actions
  createSignal:number
  onCelebrate:()=>void
}) {
  const [view,setView]=useState<View>('calendar')
  const [overdueMobileOpen,setOverdueMobileOpen]=useState(false)
  const [search,setSearch]=useState('')
  const [editorOpen,setEditorOpen]=useState(false)
  const [inventoryCreate,setInventoryCreate]=useState(false)
  const previousCreateSignal=useRef(createSignal)
  const [deleteFromInventory,setDeleteFromInventory]=useState(false)
  const [editing,setEditing]=useState<EditorialItem|null>(null)
  const [newDate,setNewDate]=useState<string|null>(null)
  const [newAccount,setNewAccount]=useState<EditorialAccount|undefined>(undefined)
  const [dragOverDate,setDragOverDate]=useState<string|null>(null)
  const [extraMonths,setExtraMonths]=useState(()=>{
    const now=new Date()
    const last=new Date(now.getFullYear(),now.getMonth()+1,0).getDate()
    return now.getDate()>=last-7 ? 1 : 0
  })
  const editorRestoreAttempted=useRef(false)

  const [today,setToday]=useState(()=>dateKey(new Date()))
  const days=useMemo(()=>calendarDaysFromToday(today,extraMonths),[today,extraMonths])
  const nextMonth=useMemo(()=>nextMonthLabel(today,extraMonths),[today,extraMonths])

  useEffect(()=>{
    const [year,month,day]=today.split('-').map(Number)
    const last=new Date(year,month,0).getDate()
    if(day>=last-7) setExtraMonths(current=>Math.max(1,current))
  },[today])

  useEffect(()=>{
    let timer:number | null=null
    const scheduleNextDay=()=>{
      const now=new Date()
      const next=new Date(now.getFullYear(),now.getMonth(),now.getDate()+1,0,0,1,0)
      timer=window.setTimeout(()=>{
        setToday(dateKey(new Date()))
        scheduleNextDay()
      },Math.max(1000,next.getTime()-Date.now()))
    }
    scheduleNextDay()
    return ()=>{ if(timer!==null) window.clearTimeout(timer) }
  },[])

  useEffect(()=>{
    if(editorRestoreAttempted.current || editorOpen) return
    const session=readEditorialEditorSession()
    if(!session){
      editorRestoreAttempted.current=true
      return
    }

    if(session.mode==='create'){
      setEditing(null)
      setInventoryCreate(Boolean(session.inventory))
      if(session.inventory)setView('inventory')
      setNewDate(session.inventory ? null : (session.date ?? today))
      setNewAccount(session.account)
      setEditorOpen(true)
      editorRestoreAttempted.current=true
      return
    }

    if(session.itemId){
      const found=data.items.find(item=>item.id===session.itemId)
      if(found){
        setEditing(found)
        setDeleteFromInventory(Boolean(session.inventory))
        if(session.inventory)setView('inventory')
        setInventoryCreate(false)
        setNewDate(found.publishDate ?? session.date)
        setEditorOpen(true)
        editorRestoreAttempted.current=true
      }else if(data.items.length){
        clearEditorialEditorSession()
        editorRestoreAttempted.current=true
      }
    }
  },[data.items,editorOpen,today])

  const filtered=useMemo(()=>data.items.filter(item=>{
    const isArchive=shouldBeInArchive(item,today)
    if(view==='archive' ? !isArchive : isArchive) return false
    if(search.trim()){
      const q=search.trim().toLowerCase()
      const hay=[item.title,item.description,editorialAccountLabel[item.account],...item.platforms.map(value=>editorialPlatformLabel[value])].join(' ').toLowerCase()
      if(!hay.includes(q)) return false
    }
    return true
  }),[data.items,view,search,today])

  const byDate=useMemo(()=>{
    const map=new Map<string,EditorialItem[]>()
    for(const item of filtered){
      if(!item.publishDate || item.publishDate<today) continue
      const group=map.get(item.publishDate) ?? []
      group.push(item)
      map.set(item.publishDate,group)
    }
    for(const [key,items] of map){
      map.set(key,[...items].sort((a,b)=>(a.publishTime ?? '18:00').localeCompare(b.publishTime ?? '18:00') || a.sortOrder-b.sortOrder))
    }
    return map
  },[filtered,today])

  const overdueItems=useMemo(()=>[...filtered]
    .filter(item=>item.publishDate && item.publishDate<today && item.status!=='published' && item.status!=='archived')
    .sort((a,b)=>(a.publishDate ?? '').localeCompare(b.publishDate ?? '') || (a.publishTime ?? '18:00').localeCompare(b.publishTime ?? '18:00') || a.sortOrder-b.sortOrder)
  ,[filtered,today])

  const archiveItems=useMemo(()=>[...filtered].sort((a,b)=>(b.publishedAt ?? b.archivedAt ?? b.updatedAt).localeCompare(a.publishedAt ?? a.archivedAt ?? a.updatedAt)),[filtered])
  function openCreate(date:string|null,presetAccount?:EditorialAccount){
    const targetDate=date
    const inventory=view==='inventory' && targetDate===null
    setEditing(null)
    setDeleteFromInventory(false)
    setInventoryCreate(inventory)
    setNewDate(targetDate)
    setNewAccount(presetAccount)
    setEditorOpen(true)
    writeEditorialEditorSession({mode:'create',date:targetDate,account:presetAccount,inventory})
  }

  useEffect(()=>{
    if(createSignal>previousCreateSignal.current) openCreate(view==='inventory'?null:today)
    previousCreateSignal.current=createSignal
  },[createSignal])

  function openEdit(item:EditorialItem,fromInventory=false){
    setDeleteFromInventory(fromInventory)
    setInventoryCreate(false)
    setEditing(item)
    setNewDate(item.publishDate)
    setNewAccount(undefined)
    setEditorOpen(true)
    writeEditorialEditorSession({mode:'edit',itemId:item.id,date:item.publishDate,inventory:fromInventory})
  }

  function closeEditor(){
    clearEditorialEditorSession()
    setEditorOpen(false)
    setInventoryCreate(false)
    setEditing(null)
    setNewAccount(undefined)
  }

  async function moveEditorialItem(itemId:string,publishDate:string){
    setDragOverDate(null)
    const item=data.items.find(candidate=>candidate.id===itemId)
    if(!item || item.status==='published' || item.publishDate===publishDate) return
    await actions.updateItem(itemId,{publishDate,sortOrder:Date.now()})
  }

  function changeView(next:View){
    setView(next)
    setSearch('')
  }

  return <>
    <section className="todo-planner-page editorial-task-page">
      <div className="todo-planner-head editorial-planner-head">
        <div><h2>Calendario editoriale</h2></div>
      </div>

      <div className="editorial-view-mode-tabs" role="group" aria-label="Vista del piano editoriale">
        <button type="button" className={view==='calendar'?'active':''} aria-pressed={view==='calendar'} onClick={()=>changeView('calendar')}><List size={15}/> Timeline</button>
        <button type="button" className={view==='monthly'?'active':''} aria-pressed={view==='monthly'} onClick={()=>changeView('monthly')}><LayoutGrid size={15}/> Vista mensile</button>
        <button type="button" className={view==='inventory'?'active':''} aria-pressed={view==='inventory'} onClick={()=>changeView('inventory')}><Boxes size={15}/> Inventario</button>
      </div>

      {(view==='calendar' || view==='archive') && <div className="todo-toolbar editorial-task-toolbar">
        <button
          className={`editorial-view-toggle ${view==='archive'?'active':''}`}
          onClick={()=>changeView(view==='archive'?'calendar':'archive')}
        >
          {view==='archive'?<CalendarDays size={14}/>:<Archive size={14}/>}
          <span>{view==='archive'?'Calendario':'Archivio'}</span>
        </button>

        {view==='archive' && <label className="todo-filter-select editorial-archive-search">
          <span>Cerca</span>
          <input value={search} onChange={e=>setSearch(e.target.value)} placeholder="Titolo o descrizione"/>
        </label>}
      </div>}

      {view==='calendar' ? <div className="todo-calendar-panel editorial-calendar-tasklike">
        {overdueItems.length>0 && <section className={`editorial-overdue-panel ${overdueMobileOpen?'is-open':''}`}>
          <button type="button" className="editorial-overdue-mobile-toggle" aria-expanded={overdueMobileOpen} onClick={()=>setOverdueMobileOpen(open=>!open)}>
            <span className="editorial-overdue-mobile-title"><span className="editorial-overdue-dot"/>Scaduti</span>
            <span className="editorial-overdue-mobile-count">{overdueItems.filter(item=>!isWhatsappMessage(item)).length}</span>
            <ChevronDown size={17} className="editorial-overdue-mobile-chevron"/>
          </button>
          <div className="editorial-overdue-head">
            <div>
              <span className="editorial-overdue-dot"/>
              <h3>Scaduti</h3>
            </div>
            <span>{overdueItems.filter(item=>!isWhatsappMessage(item)).length}</span>
          </div>
          <div className="editorial-day-content-groups editorial-brand-columns editorial-overdue-columns">
            {(['casaro','autoscuola_susa'] as EditorialAccount[]).map(accountKey=>{
              const accountItems=overdueItems.filter(item=>item.account===accountKey)
              return <div className={`editorial-brand-column account-${accountKey}`} key={accountKey}>
                <div className="editorial-brand-column-head">
                  <EditorialAccountLogo account={accountKey} clients={clients}/>
                </div>
                <div className="editorial-brand-column-list">
                  {accountItems.map(item=><EditorialCard
                    key={item.id}
                    item={item}
                    data={data}
                    members={members}
                    clients={clients}
                    overdue
                    onClick={()=>openEdit(item)}
                    onDragStart={event=>{
                      event.dataTransfer.setData('text/4bit-editorial',item.id)
                      event.dataTransfer.effectAllowed='move'
                    }}
                    onDragEnd={()=>setDragOverDate(null)}
                    onMove={moveEditorialItem}
                    onDragHover={setDragOverDate}
                  />)}
                </div>
              </div>
            })}
          </div>
        </section>}
        {days.map(date=>{
          const key=dateKey(date)
          const items=byDate.get(key) ?? []
          const isToday=key===today
          return <section
            key={key}
            data-editorial-day={key}
            className={`todo-day-row editorial-day-tasklike ${isToday?'is-today':''} ${items.length?'':'is-empty'} ${dragOverDate===key?'is-drag-over':''}`}
            onDragOver={event=>{
              if(event.dataTransfer.types.includes('text/4bit-editorial')){
                event.preventDefault()
                event.dataTransfer.dropEffect='move'
                setDragOverDate(key)
              }
            }}
            onDragLeave={event=>{
              if(!event.currentTarget.contains(event.relatedTarget as Node)) setDragOverDate(null)
            }}
            onDrop={event=>{
              event.preventDefault()
              const itemId=event.dataTransfer.getData('text/4bit-editorial')
              if(itemId) void moveEditorialItem(itemId,key)
            }}
          >
            <div className="todo-day-date">
              <div className={`todo-day-number ${isToday?'today':''}`}>{date.getDate()}</div>
              <p>{date.toLocaleDateString('it-IT',{month:'short'}).replace('.','')}</p>
              <span>{date.toLocaleDateString('it-IT',{weekday:'long'})}</span>
              {isToday && <b>Oggi</b>}
            </div>

            <div className="todo-day-body">
              <div className="editorial-day-content-groups editorial-brand-columns">
                {(['casaro','autoscuola_susa'] as EditorialAccount[]).map(accountKey=>{
                  const accountItems=items.filter(item=>item.account===accountKey)
                  return <div className={`editorial-brand-column account-${accountKey} ${accountItems.length ? '' : '[@media(max-width:760px)]:hidden!'}`} key={accountKey}>
                    <div className="editorial-brand-column-head">
                      <EditorialAccountLogo account={accountKey} clients={clients}/>
                    </div>
                    <div className="editorial-brand-column-list">
                      {accountItems.map(item=><EditorialCard
                        key={item.id}
                        item={item}
                        data={data}
                        members={members}
                        clients={clients}
                        onClick={()=>openEdit(item)}
                        onDragStart={event=>{
                          event.dataTransfer.setData('text/4bit-editorial',item.id)
                          event.dataTransfer.effectAllowed='move'
                        }}
                        onDragEnd={()=>setDragOverDate(null)}
                        onMove={moveEditorialItem}
                        onDragHover={setDragOverDate}
                      />)}
                    </div>
                    <button
                      className="editorial-column-add [@media(max-width:760px)]:hidden!"
                      type="button"
                      title={accountKey==='casaro' ? 'Aggiungi contenuto Casaro' : 'Aggiungi contenuto Autoscuola Susa'}
                      aria-label={accountKey==='casaro' ? 'Aggiungi contenuto Casaro' : 'Aggiungi contenuto Autoscuola Susa'}
                      onClick={()=>openCreate(key,accountKey)}
                    ><Plus size={15}/></button>
                  </div>
                })}
                <button
                  className="editorial-column-add [@media(min-width:761px)]:hidden!"
                  type="button"
                  title="Aggiungi contenuto"
                  aria-label="Aggiungi contenuto"
                  onClick={()=>openCreate(key)}
                ><Plus size={15}/></button>
              </div>
            </div>
          </section>
        })}
        <div className="editorial-load-more-wrap">
          <button
            type="button"
            className="editorial-load-more-month"
            onClick={()=>setExtraMonths(current=>current+1)}
          >
            <ChevronDown size={16}/>
            <span>Mostra {nextMonth}</span>
          </button>
        </div>
      </div> : view==='monthly'
        ? <EditorialMonthlyBoard data={data} clients={clients} actions={actions} onCreate={openCreate} onEdit={openEdit}/>
        : view==='inventory'
          ? <EditorialInventoryBoard data={data} members={members} clients={clients} onCreate={accountKey=>openCreate(null,accountKey)} onEdit={item=>openEdit(item,true)} onReorder={actions.reorderInventory}/>
          : <section className="todo-completed-panel editorial-archive-tasklike">
        <div className="todo-completed-head">
          <h3>Archivio</h3>
          <span>{archiveItems.filter(item=>!isWhatsappMessage(item)).length}</span>
        </div>
        <div className="todo-completed-list">
          {archiveItems.map(item=><EditorialArchiveRow key={item.id} item={item} clients={clients} onClick={()=>openEdit(item)}/>)}
          {!archiveItems.length && <div className="empty-page-mini">Nessun contenuto pubblicato con questi filtri.</div>}
        </div>
      </section>}
    </section>

    <EditorialInventoryCreateModal
      open={editorOpen && inventoryCreate && editing===null}
      initialAccount={newAccount}
      clients={clients}
      actions={actions}
      onClose={closeEditor}
    />
    <EditorialItemModal
      open={editorOpen && !inventoryCreate}
      item={editing}
      allowDelete={deleteFromInventory}
      initialDate={newDate}
      initialAccount={newAccount}
      data={data}
      members={members}
      clients={clients}
      actions={actions}
      onCelebrate={onCelebrate}
      onClose={closeEditor}
    />
  </>
}

function EditorialArchiveRow({item,clients,onClick}:{item:EditorialItem;clients:Client[];onClick:()=>void}) {
  return <article className={`todo-task-card completed-task-card editorial-todo-card editorial-archive-card account-${item.account} ${isWhatsappMessage(item)?'is-whatsapp':''} is-published`}>
    <button className="todo-task-content editorial-todo-content" onClick={onClick}>
      <div className="todo-task-topline editorial-card-topline">
        <h3>{item.title}</h3>
        <EditorialAccountLogo account={item.account} clients={clients}/>
      </div>
      <div className="todo-task-meta editorial-todo-meta">
        {item.platforms.map(value=><PlatformPreviewIcon key={value} platform={value}/>)}
        <span className="editorial-status-chip published">Pubblicato</span>
      </div>
    </button>
  </article>
}
