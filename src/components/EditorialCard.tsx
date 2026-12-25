import type { DragEvent, PointerEvent } from 'react'
import { GripVertical } from 'lucide-react'
import { EditorialAccountLogo, PlatformPreviewIcon } from './EditorialBrandIcons'
import { statusLabelForItem, isWhatsappMessage } from '../lib/editorialConfig'
import { memberToneClass } from '../lib/memberTone'
import type { EditorialData, EditorialItem, EditorialStatus } from '../types/editorial'
import type { Client, TeamMember } from '../types/studio'

function statusTone(status:EditorialStatus){
  if(status==='published') return 'published'
  if(status==='ready') return 'ready'
  if(status==='review') return 'review'
  return 'produce'
}

export function EditorialCard({
  item,
  data,
  members,
  clients,
  overdue=false,
  allowDrag=true,
  onClick,
  onDragStart,
  onDragEnd,
  onMove,
  onDragHover,
}:{
  item:EditorialItem
  data:EditorialData
  members:TeamMember[]
  clients:Client[]
  overdue?:boolean
  allowDrag?:boolean
  onClick:()=>void
  onDragStart?:(event:DragEvent<HTMLSpanElement>)=>void
  onDragEnd?:()=>void
  onMove?:(itemId:string,publishDate:string)=>Promise<void>
  onDragHover?:(publishDate:string|null)=>void
}) {
  return <article className={`todo-task-card editorial-todo-card account-${item.account} ${isWhatsappMessage(item)?'is-whatsapp':''} ${item.status==='published'?'is-published':''} ${overdue?'is-overdue':''} ${!allowDrag?'inventory-card':''}`}>
    {allowDrag && item.status!=='published' && <span
      className="editorial-drag-handle"
      draggable
      title="Trascina per cambiare giorno"
      aria-label="Trascina per cambiare giorno"
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onPointerDown={(event:PointerEvent<HTMLSpanElement>)=>{
        if(event.pointerType==='mouse') return
        event.currentTarget.setPointerCapture(event.pointerId)
        document.body.classList.add('editorial-touch-dragging')
      }}
      onPointerMove={(event:PointerEvent<HTMLSpanElement>)=>{
        if(event.pointerType==='mouse' || !event.currentTarget.hasPointerCapture(event.pointerId)) return
        const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-editorial-day]') as HTMLElement | null
        onDragHover?.(target?.dataset.editorialDay ?? null)
      }}
      onPointerUp={(event:PointerEvent<HTMLSpanElement>)=>{
        if(event.pointerType==='mouse') return
        const target=document.elementFromPoint(event.clientX,event.clientY)?.closest('[data-editorial-day]') as HTMLElement | null
        const date=target?.dataset.editorialDay
        if(date) void onMove?.(item.id,date)
        onDragHover?.(null)
        document.body.classList.remove('editorial-touch-dragging')
        if(event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
      }}
      onPointerCancel={(event:PointerEvent<HTMLSpanElement>)=>{
        onDragHover?.(null)
        document.body.classList.remove('editorial-touch-dragging')
        if(event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId)
      }}
    ><GripVertical size={14}/></span>}
    <EditorialCardContent item={item} data={data} members={members} clients={clients} overdue={overdue} onClick={onClick}/>
  </article>
}


// The calendar and inventory share the title, status and pending assignee chips.
export function EditorialCardContent({item,data,members,clients,overdue=false,inventory=false,disabled=false,onClick}:{
  item:EditorialItem
  data:EditorialData
  members:TeamMember[]
  clients:Client[]
  overdue?:boolean
  inventory?:boolean
  disabled?:boolean
  onClick:()=>void
}) {
  const steps=data.steps.filter(step=>step.editorialItemId===item.id).sort((a,b)=>a.sortOrder-b.sortOrder)
  const pendingPeople=[...new Set(
    steps
      .filter(step=>!step.done)
      .map(step=>members.find(member=>member.id===step.ownerMemberId)?.name)
      .filter((name): name is string=>Boolean(name))
  )]

  return <button type="button" className="todo-task-content editorial-todo-content" onClick={onClick} disabled={disabled}>
      <div className="todo-task-topline editorial-card-topline">
        <h3 title={inventory?item.title:undefined}>{item.title}</h3>
        <EditorialAccountLogo account={item.account} clients={clients}/>
      </div>

      <div className="todo-task-meta editorial-todo-meta">
        {inventory
          ? <span className={`editorial-inventory-media-chip media-${item.mediaKind}`}>{item.mediaKind==='video'?'Video':'Foto'}</span>
          : item.platforms.map(value=><PlatformPreviewIcon key={value} platform={value}/>)}
        {overdue
          ? <span className="editorial-status-chip overdue">Scaduto{item.publishDate ? ` · ${new Date(`${item.publishDate}T12:00:00`).toLocaleDateString('it-IT',{day:'numeric',month:'short'}).replace('.','')}` : ''}</span>
          : <span className={`editorial-status-chip ${statusTone(item.status)}`}>{statusLabelForItem(item.status,item.platforms)}</span>}
      </div>


      {pendingPeople.length>0 && <div className="editorial-team-progress">
        {pendingPeople.map(name=><span key={name} className={`editorial-team-progress-chip ${memberToneClass(name)} pending`}>
          <i>{name.slice(0,1).toUpperCase()}</i><b>{name}</b>
        </span>)}
      </div>}
    </button>
}
