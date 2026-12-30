import { useState } from 'react'
import { ChevronDown } from 'lucide-react'
import type { CSSProperties } from 'react'
import type { Client } from '../types/studio'
import { clientChipStyle } from '../lib/clientTone'

function pickerStyle(client:Client,clients:Client[]) {
  const name=client.name.trim().toLowerCase()
  if(name.includes('casaro')) return {
    '--client-chip-bg':'rgba(255,214,50,.22)',
    '--client-chip-ink':'#6B5400',
    '--client-chip-accent':'#FFD632',
    '--comp-client-selected-ink':'#050505',
  } as CSSProperties
  if(name.includes('autoscuola susa')) return {
    '--client-chip-bg':'rgba(11,111,159,.12)',
    '--client-chip-ink':'#07577E',
    '--client-chip-accent':'#0B6F9F',
    '--comp-client-selected-ink':'#fff',
  } as CSSProperties
  return clientChipStyle(client.id,clients)
}
export function FinanceClientPicker({clients,value,onChange,multiple=false,allowInternal=false,name='clientId'}:{
  clients:Client[];value:string[];onChange:(ids:string[])=>void;multiple?:boolean;allowInternal?:boolean;name?:string
}) {
  const [expanded,setExpanded]=useState(false)
  const ordered=[...clients].filter(client=>value.includes(client.id) || (client.status!=='archived' && client.status!=='lead')).sort((a,b)=>(a.sortOrder??0)-(b.sortOrder??0))
  const choices=[...ordered.filter(client=>value.includes(client.id)),...ordered.filter(client=>!value.includes(client.id))]
  const limit=Math.max(multiple?3:4,value.length)
  const shown=expanded?choices:choices.slice(0,limit)
  return <section className="compensation-picker-card finance-client-picker">
    <span className="compensation-picker-label">{multiple?'Lavori / clienti':'Cliente / lavoro'}</span>
    {!multiple && <input type="hidden" name={name} value={value[0]??''}/>}
    <div className="compensation-client-chips" role="group" aria-label={multiple?'Seleziona uno o più clienti':'Seleziona cliente'}>
      {allowInternal && <button type="button" className={`compensation-client-chip internal ${value.length===0?'selected':''}`} aria-pressed={value.length===0} onClick={()=>onChange([])}><span className="compensation-client-dot"/>4Bit Studio / Interno</button>}
      {shown.map(client=>{
        const selected=value.includes(client.id)
        return <button type="button" key={client.id} style={pickerStyle(client,clients)} className={`compensation-client-chip ${selected?'selected':''}`} aria-pressed={selected} onClick={()=>onChange(multiple?(selected?value.filter(id=>id!==client.id):[...value,client.id]):[client.id])}><span className="compensation-client-dot"/>{client.name}</button>
      })}
      {choices.length>limit && <button type="button" className="compensation-more-clients" aria-expanded={expanded} onClick={()=>setExpanded(old=>!old)}>{expanded?'Mostra meno':`+${choices.length-limit} altre`}<ChevronDown size={14}/></button>}
    </div>
  </section>
}
