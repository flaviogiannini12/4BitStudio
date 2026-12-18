import { useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { GripVertical, Plus } from 'lucide-react'
import { EditorialAccountLogo } from './EditorialBrandIcons'
import type { EditorialAccount, EditorialData, EditorialItem } from '../types/editorial'
import type { Client } from '../types/studio'
import './EditorialInventoryBoard.css'

type Props = {
  data: EditorialData
  clients: Client[]
  onCreate: (account:EditorialAccount)=>void
  onEdit: (item:EditorialItem)=>void
  onReorder: (account:EditorialAccount,ids:string[])=>Promise<void>
}

const ACCOUNTS: {key:EditorialAccount; label:string}[] = [
  {key:'casaro',label:'Fattorie Casaro'},
  {key:'autoscuola_susa',label:'Autoscuola Susa'},
]

export function EditorialInventoryBoard({data,clients,onCreate,onEdit,onReorder}:Props) {
  // A single editorial record lives in exactly one view: unscheduled inventory or calendar.
  const unscheduled=useMemo(()=>data.items
    .filter(item=>!item.publishDate && item.status!=='published' && item.status!=='archived')
    .sort((a,b)=>a.sortOrder-b.sortOrder || b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id))
  ,[data.items])

  const sourceRef=useRef<string|null>(null)
  const savingRef=useRef(false)
  const [draggedId,setDraggedId]=useState<string|null>(null)
  const [targetId,setTargetId]=useState<string|null>(null)
  const [saving,setSaving]=useState(false)
  const [error,setError]=useState<string|null>(null)

  function startDrag(id:string){
    sourceRef.current=id
    setDraggedId(id)
    setTargetId(null)
    setError(null)
  }

  function clearDrag(){
    sourceRef.current=null
    setDraggedId(null)
    setTargetId(null)
  }

  function canSwap(fromId:string|null,toId:string|null){
    if(!fromId || !toId || fromId===toId || savingRef.current) return false
    const source=unscheduled.find(item=>item.id===fromId)
    const target=unscheduled.find(item=>item.id===toId)
    return Boolean(source && target && source.account===target.account)
  }

  async function swap(fromId:string|null,toId:string|null){
    clearDrag()
    if(!canSwap(fromId,toId)) return
    const source=unscheduled.find(item=>item.id===fromId)!
    const ids=unscheduled.filter(item=>item.account===source.account).map(item=>item.id)
    const from=ids.indexOf(fromId!)
    const to=ids.indexOf(toId!)
    ;[ids[from],ids[to]]=[ids[to],ids[from]]
    savingRef.current=true
    setSaving(true)
    setError(null)
    try{
      await onReorder(source.account,ids)
    }catch(cause){
      setError(cause instanceof Error ? cause.message : 'Impossibile salvare il nuovo ordine. Riprova.')
    }finally{
      savingRef.current=false
      setSaving(false)
    }
  }

  function touchTarget(event:PointerEvent<HTMLButtonElement>){
    const target=document.elementFromPoint(event.clientX,event.clientY)?.closest<HTMLElement>('[data-inventory-item]')
    return target?.dataset.inventoryItem ?? null
  }

  function handleKeyboard(event:KeyboardEvent<HTMLButtonElement>,item:EditorialItem,items:EditorialItem[]){
    const offset=event.key==='ArrowLeft'?-1:event.key==='ArrowRight'?1:event.key==='ArrowUp'?-2:event.key==='ArrowDown'?2:0
    if(!offset) return
    event.preventDefault()
    const target=items[items.findIndex(candidate=>candidate.id===item.id)+offset]
    if(target) void swap(item.id,target.id)
  }

  return <section className="editorial-stock-shell editorial-inventory-shell" aria-label="Inventario contenuti senza data">
    {error && <div className="editorial-error" role="alert">{error}</div>}
    <div className="editorial-day-content-groups editorial-brand-columns editorial-inventory-columns">
      {ACCOUNTS.map(({key,label})=>{
        const items=unscheduled.filter(item=>item.account===key)
        return <div className={`editorial-brand-column editorial-inventory-column account-${key}`} key={key} role="region" aria-label={`Inventario ${label}`}>
          <div className="editorial-brand-column-head">
            <EditorialAccountLogo account={key} clients={clients}/>
            <span className="editorial-inventory-count" aria-label={`${items.length} contenuti`}>{items.length}</span>
          </div>
          <div className="editorial-brand-column-list editorial-inventory-list" aria-busy={saving}>
            {items.map(item=><article
              key={item.id}
              data-inventory-item={item.id}
              className={`todo-task-card editorial-todo-card inventory-card account-${item.account} ${draggedId===item.id?'is-inventory-dragging':''} ${targetId===item.id?'is-inventory-drop-target':''}`}
              onDragOver={event=>{
                if(!canSwap(sourceRef.current,item.id)) return
                event.preventDefault()
                event.dataTransfer.dropEffect='move'
                setTargetId(item.id)
              }}
              onDragLeave={event=>{
                if(!event.currentTarget.contains(event.relatedTarget as Node)) setTargetId(current=>current===item.id?null:current)
              }}
              onDrop={event=>{
                if(!canSwap(sourceRef.current,item.id)) return
                event.preventDefault()
                void swap(sourceRef.current,item.id)
              }}
            >
              <button type="button" className="todo-task-content editorial-todo-content" onClick={()=>onEdit(item)}>
                <div className="todo-task-topline editorial-card-topline">
                  <h3 title={item.title}>{item.title}</h3>
                  <EditorialAccountLogo account={item.account} clients={clients}/>
                </div>
                <span className={`editorial-inventory-media-chip media-${item.mediaKind}`}>{item.mediaKind==='video'?'Video':'Foto'}</span>
              </button>
              <button
                type="button"
                className="editorial-drag-handle"
                draggable={!saving}
                disabled={saving}
                title="Trascina per scambiare posizione"
                aria-label={`Sposta ${item.title} (trascina o usa le frecce)`}
                onKeyDown={event=>handleKeyboard(event,item,items)}
                onDragStart={event=>{
                  if(savingRef.current){event.preventDefault();return}
                  event.dataTransfer.setData('text/4bit-editorial-inventory',item.id)
                  event.dataTransfer.effectAllowed='move'
                  startDrag(item.id)
                }}
                onDragEnd={clearDrag}
                onPointerDown={event=>{
                  if(event.pointerType==='mouse' || savingRef.current) return
                  event.currentTarget.setPointerCapture(event.pointerId)
                  startDrag(item.id)
                }}
                onPointerMove={event=>{
                  if(event.pointerType==='mouse' || !event.currentTarget.hasPointerCapture(event.pointerId)) return
                  const target=touchTarget(event)
                  setTargetId(canSwap(item.id,target)?target:null)
                }}
                onPointerUp={event=>{
                  if(event.pointerType==='mouse' || !event.currentTarget.hasPointerCapture(event.pointerId)) return
                  const target=touchTarget(event)
                  event.currentTarget.releasePointerCapture(event.pointerId)
                  void swap(item.id,target)
                }}
                onPointerCancel={clearDrag}
                onLostPointerCapture={clearDrag}
              ><GripVertical size={14}/></button>
            </article>)}
          </div>
          {!items.length && <div className="editorial-inventory-empty">Nessun contenuto in inventario.</div>}
          <button type="button" className="editorial-column-add editorial-inventory-add"
            title={`Nuovo contenuto per ${label}`}
            aria-label={`Nuovo contenuto per ${label}`}
            onClick={()=>onCreate(key)}>
            <Plus size={15}/>
          </button>
        </div>
      })}
    </div>
  </section>
}
