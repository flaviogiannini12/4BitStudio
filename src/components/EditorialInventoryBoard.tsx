import { useMemo } from 'react'
import { Plus } from 'lucide-react'
import { EditorialAccountLogo } from './EditorialBrandIcons'
import { EditorialCard } from './EditorialCard'
import type { EditorialAccount, EditorialData, EditorialItem } from '../types/editorial'
import type { Client, TeamMember } from '../types/studio'
import './EditorialInventoryBoard.css'

type Props = {
  data: EditorialData
  members: TeamMember[]
  clients: Client[]
  onCreate: (account:EditorialAccount)=>void
  onEdit: (item:EditorialItem)=>void
}

const ACCOUNTS: {key:EditorialAccount; label:string}[] = [
  {key:'casaro',label:'Fattorie Casaro'},
  {key:'autoscuola_susa',label:'Autoscuola Susa'},
]

export function EditorialInventoryBoard({data,members,clients,onCreate,onEdit}:Props) {
  // A single editorial record lives in exactly one view: unscheduled inventory or calendar.
  const unscheduled=useMemo(()=>data.items
    .filter(item=>!item.publishDate && item.status!=='published' && item.status!=='archived')
    .sort((a,b)=>a.sortOrder-b.sortOrder || b.updatedAt.localeCompare(a.updatedAt))
  ,[data.items])

  return <section className="editorial-stock-shell editorial-inventory-shell" aria-label="Inventario contenuti senza data">
    <div className="editorial-day-content-groups editorial-brand-columns editorial-inventory-columns">
      {ACCOUNTS.map(({key,label})=>{
        const items=unscheduled.filter(item=>item.account===key)
        return <div className={`editorial-brand-column editorial-inventory-column account-${key}`} key={key}>
          <div className="editorial-brand-column-head">
            <EditorialAccountLogo account={key} clients={clients}/>
            <span className="editorial-inventory-brand-label">{label}</span>
            <span className="editorial-inventory-count" aria-label={`${items.length} contenuti`}>{items.length}</span>
          </div>
          <div className="editorial-brand-column-list editorial-inventory-list">
            {items.map(item=><EditorialCard key={item.id} item={item} data={data} members={members} clients={clients} allowDrag={false} onClick={()=>onEdit(item)}/>)}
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
