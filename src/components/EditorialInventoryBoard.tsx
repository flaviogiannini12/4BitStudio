import { useMemo } from 'react'
import { ArrowUpRight, CalendarPlus, CheckCheck, ChevronRight, Lightbulb, Plus } from 'lucide-react'
import { EditorialAccountLogo, PlatformPreviewIcon } from './EditorialBrandIcons'
import type { EditorialAccount, EditorialData, EditorialItem } from '../types/editorial'
import type { Client } from '../types/studio'
import './EditorialInventoryBoard.css'

type Props = {
  data: EditorialData
  clients: Client[]
  onCreate: (account:EditorialAccount)=>void
  onEdit: (item:EditorialItem)=>void
}

const ACCOUNTS: {key:EditorialAccount; label:string; note:string}[] = [
  {key:'autoscuola_susa',label:'Autoscuola Susa',note:'Piano contenuti Susa'},
  {key:'casaro',label:'Fattorie Casaro',note:'Piano contenuti Casaro'},
]

function isReady(item:EditorialItem) {
  return item.status === 'ready' || item.status === 'scheduled'
}

function InventoryCard({item,onEdit}:{item:EditorialItem;onEdit:(item:EditorialItem)=>void}) {
  const ready=isReady(item)
  return <button type="button" className={`editorial-stock-item ${ready?'is-ready':'is-idea'}`} onClick={()=>onEdit(item)} aria-label={`Apri ${item.title} per modificare e programmare`}>
    <div className="editorial-stock-item-heading">
      <span className={`editorial-stock-item-type ${ready?'is-ready':'is-idea'}`}>
        {ready?<CheckCheck size={13}/>:<Lightbulb size={13}/>}
        {ready?'Pronto':'Da preparare'}
      </span>
      <ChevronRight size={17} className="editorial-stock-chevron" aria-hidden="true"/>
    </div>
    <strong className="editorial-stock-item-title">{item.title}</strong>
    {item.description?.trim() && <p className="editorial-stock-item-note">{item.description.trim()}</p>}
    <div className="editorial-stock-item-bottom">
      <span className="editorial-stock-platforms" aria-label="Canali di pubblicazione">
        {item.platforms.map(platform=><PlatformPreviewIcon key={platform} platform={platform}/>)}
      </span>
      <span className="editorial-stock-schedule"><CalendarPlus size={13}/> Programma <ArrowUpRight size={12}/></span>
    </div>
  </button>
}

export function EditorialInventoryBoard({data,clients,onCreate,onEdit}:Props) {
  const unscheduled=useMemo(()=>data.items
    .filter(item=>!item.publishDate && item.status!=='published' && item.status!=='archived')
    .sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt) || a.title.localeCompare(b.title))
  ,[data.items])

  const readyCount=unscheduled.filter(isReady).length
  return <div className="editorial-stock-shell">
    <div className="editorial-stock-intro">
      <div>
        <span className="editorial-stock-eyebrow">CONTENUTI IN ATTESA</span>
        <p>Idee da sviluppare e post pronti. Assegna una data dalla scheda per inserirli nel calendario.</p>
      </div>
      <div className="editorial-stock-overview" aria-label="Totali inventario">
        <span><strong>{unscheduled.length}</strong> contenuti</span>
        <span className="ready"><strong>{readyCount}</strong> pronti</span>
      </div>
    </div>

    <div className="editorial-stock-columns">
      {ACCOUNTS.map(({key,label,note})=>{
        const items=unscheduled.filter(item=>item.account===key)
        const ready=items.filter(isReady)
        const ideas=items.filter(item=>!isReady(item))
        return <section className={`editorial-stock-column account-${key}`} key={key} aria-label={`Inventario ${label}`}>
          <div className="editorial-stock-column-head">
            <EditorialAccountLogo account={key} clients={clients}/>
            <div className="editorial-stock-heading-text">
              <h3>{label}</h3>
              <p>{note}</p>
            </div>
            <span className="editorial-stock-count">{items.length}</span>
            <button type="button" className="editorial-stock-add" onClick={()=>onCreate(key)} title={`Aggiungi contenuto a ${label}`} aria-label={`Aggiungi contenuto a ${label}`}>
              <Plus size={18}/>
            </button>
          </div>
          <div className="editorial-stock-content">
            <div className="editorial-stock-list-label"><span className="editorial-stock-ready-dot"/>Pronti da pubblicare <small>{ready.length}</small></div>
            {ready.length>0
              ? <div className="editorial-stock-list">{ready.map(item=><InventoryCard key={item.id} item={item} onEdit={onEdit}/>)}</div>
              : <div className="editorial-stock-empty-section">Nessun post pronto per ora.</div>}
            <div className="editorial-stock-list-label ideas"><span className="editorial-stock-idea-dot"/>Idee e contenuti da preparare <small>{ideas.length}</small></div>
            {ideas.length>0
              ? <div className="editorial-stock-list">{ideas.map(item=><InventoryCard key={item.id} item={item} onEdit={onEdit}/>)}</div>
              : <button type="button" className="editorial-stock-empty-action" onClick={()=>onCreate(key)}>
                  <Plus size={16}/> Annota una nuova idea
                </button>}
          </div>
        </section>
      })}
    </div>
  </div>
}
