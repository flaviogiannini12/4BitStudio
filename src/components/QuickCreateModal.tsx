import { useEffect, useMemo, useRef, useState, type FormEvent, type InputHTMLAttributes } from 'react'
import { CalendarClock, CheckSquare2, CircleDollarSign, ImagePlus, UserPlus, UsersRound } from 'lucide-react'
import { Modal } from './Modal'
import { closeWithAutosave, formSnapshot } from '../lib/closeAutosave'
import type { ClientStatus, StudioData } from '../types/studio'
import type { useStudio } from '../hooks/useStudio'
import { todayISO } from '../lib/date'
import { imageFileToDataUrl } from '../lib/image'
import { FinanceClientPicker } from './FinanceClientPicker'
import './FinanceForms.css'

type Actions = ReturnType<typeof useStudio>['actions']
type Kind = 'client' | 'task' | 'payment' | 'recurrence' | 'member'

const kinds = [
  { id: 'client' as const, label: 'Cliente', icon: UsersRound },
  { id: 'task' as const, label: 'Task', icon: CheckSquare2 },
  { id: 'payment' as const, label: 'Pagamento', icon: CircleDollarSign },
  { id: 'recurrence' as const, label: 'Ricorrenza', icon: CalendarClock },
  { id: 'member' as const, label: 'Team', icon: UserPlus },
]

export function QuickCreateModal({ data, actions, onClose, initialKind = 'task' }: { data: StudioData; actions: Actions; onClose: () => void; initialKind?: Kind }) {
  const [kind, setKind] = useState<Kind>(initialKind)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [logoUrl, setLogoUrl] = useState('')
  const [servicesValue, setServicesValue] = useState('')
  const [financeClientId,setFinanceClientId]=useState('')
  const explicitSave=kind==='payment'||kind==='recurrence'
  const activeClients = useMemo(
    () => [...data.clients]
      .filter(c => c.status !== 'archived' && c.status !== 'lead')
      .sort((a,b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [data.clients],
  )
  const defaultFlavioId = useMemo(
    () => data.members.find(member => member.active && member.name.trim().toLowerCase() === 'flavio')?.id ?? '',
    [data.members],
  )

  const formRef=useRef<HTMLFormElement>(null)
  const baseline=useRef('')
  const saveLock=useRef(false)
  const snapshot=()=>formSnapshot(formRef.current,[logoUrl,servicesValue])
  useEffect(()=>{baseline.current=snapshot()},[kind])
  function closeEditor(){
    if(saveLock.current || saving) return
    if(explicitSave){
      if(snapshot()===baseline.current || window.confirm('Chiudere senza salvare le modifiche?')) onClose()
      return
    }
    closeWithAutosave(formRef.current,baseline.current,snapshot(),onClose)
  }

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if(saveLock.current || saving) return
    saveLock.current=true
    const fd = new FormData(e.currentTarget)
    const val = (name: string) => String(fd.get(name) ?? '').trim()
    const nullable = (name: string) => val(name) || null
    if(explicitSave && !val('clientId')){setError('Seleziona un cliente.');saveLock.current=false;return}
    setSaving(true)
    setError(null)

    try {
      if (kind === 'client') {
        await actions.createClient({
          name: val('name'),
          status: (val('status') || 'active') as ClientStatus,
          website: val('website'),
          contactName: val('contactName'),
          email: '',
          phone: '',
          logoUrl,
          services: servicesValue.split(',').map(x => x.trim()).filter(Boolean),
          notes: val('notes'),
          yearAcquired: val('yearAcquired') ? Number(val('yearAcquired')) : new Date().getFullYear(),
          analyticsEnabled: false,
        })
      } else if (kind === 'member') {
        await actions.createMember({ name: val('name'), role: val('role') || 'Team' })
      } else if (kind === 'task') {
        await actions.createTask({
          title: val('title'),
          clientId: nullable('clientId'),
          assigneeId: nullable('assigneeId'),
          dueDate: nullable('dueDate'),
          status: 'todo',
          description: val('description'),
        })
      } else if (kind === 'payment') {
        await actions.createPayment({
          clientId: val('clientId'),
          label: val('label'),
          amount: Number(val('amount')),
          dueDate: val('dueDate'),
          notes: val('notes'),
        })
      } else {
        await actions.createRecurrence({
          clientId: val('clientId'),
          label: val('label'),
          amount: Number(val('amount')),
          intervalMonths: Number(val('intervalMonths')),
          nextDueDate: val('nextDueDate'),
          dueDay: null,
          notes: val('notes'),
        })
      }
      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Salvataggio non riuscito')
    } finally {
      saveLock.current=false
      setSaving(false)
    }
  }

  async function chooseLogo(file?: File) {
    if (!file) return
    try {
      setError(null)
      setLogoUrl(await imageFileToDataUrl(file))
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Logo non valido')
    }
  }

  return (
    <Modal title="Crea nuovo" onClose={closeEditor} wide>
      <div className="kind-grid kind-grid-five">
        {kinds.map(item => {
          const Icon = item.icon
          return <button type="button" key={item.id} className={`kind-choice ${kind === item.id ? 'selected' : ''}`} onClick={() => {if(!saving && item.id!==kind){if(snapshot()!==baseline.current){setError(explicitSave?'Salva o annulla i dati inseriti prima di cambiare tipo.':'Chiudi la scheda per registrare i dati inseriti prima di cambiare tipo.');return} setError(null);setFinanceClientId('');setKind(item.id)}}}><Icon size={17}/>{item.label}</button>
        })}
      </div>

      <form ref={formRef} key={kind} className={`modal-form ${explicitSave?'finance-record-form':''}`} onSubmit={submit}>
        {kind === 'client' && <>
          <label className="logo-upload-field">
            <input type="file" accept="image/*" onChange={e => void chooseLogo(e.target.files?.[0])}/>
            <div className="logo-upload-preview">{logoUrl ? <img src={logoUrl} alt="Anteprima logo cliente"/> : <ImagePlus size={22}/>}</div>
            <div><strong>{logoUrl ? 'Logo inserito' : 'Logo cliente (facoltativo)'}</strong><span>PNG, JPG o WebP · verrà ottimizzato automaticamente</span></div>
          </label>
          <div className="field-grid two"><Field label="Nome cliente" name="name" required/><Field label="Dominio / sito" name="website" placeholder="es. cliente.it"/></div>
          <div className="field-grid two">
            <Field label="Anno acquisizione" name="yearAcquired" type="number" min="2000" max="2100" defaultValue={new Date().getFullYear()}/>
            <Select name="status" label="Stato" options={[["active","Attivo"],["paused","In pausa"],["lead","Lead"],["archived","Archivio"]]}/>
          </div>
          <Field label="Contatto" name="contactName"/>
          <QuickServiceField value={servicesValue} onChange={setServicesValue}/>
          <TextArea label="Note" name="notes"/>
        </>}

        {kind === 'member' && <div className="field-grid two"><Field label="Nome" name="name" required/><Field label="Ruolo" name="role" placeholder="Team"/></div>}

        {kind === 'task' && <>
          <Field label="Task" name="title" required/>
          <div className="field-grid two"><SelectClient data={activeClients} allowEmpty/><Select name="assigneeId" label="Assegnata a" options={data.members.filter(x => x.active).map(x => [x.id, x.name])} allowEmpty defaultValue={defaultFlavioId}/></div>
          <Field label="Scadenza" name="dueDate" type="date"/>
          <TextArea label="Descrizione" name="description"/>
        </>}

        {kind === 'payment' && <>
          <FinanceClientPicker clients={data.clients} value={financeClientId?[financeClientId]:[]} onChange={ids=>setFinanceClientId(ids[0]??'')}/>
          <div className="field-grid two"><Field label="Voce" name="label" required/><Field label="Importo €" name="amount" type="number" step="0.01" required/></div>
          <Field label="Scadenza" name="dueDate" type="date" required defaultValue={todayISO()}/>
          <TextArea label="Note" name="notes"/>
        </>}

        {kind === 'recurrence' && <>
          <FinanceClientPicker clients={data.clients} value={financeClientId?[financeClientId]:[]} onChange={ids=>setFinanceClientId(ids[0]??'')}/>
          <div className="field-grid two"><Field label="Voce ricorrente" name="label" required/><Field label="Importo €" name="amount" type="number" step="0.01" required/></div>
          <div className="field-grid two"><Select name="intervalMonths" label="Frequenza" options={[["1","Mensile"],["2","Ogni 2 mesi"],["3","Trimestrale"],["6","Semestrale"],["12","Annuale"]]}/><Field label="Prima / prossima scadenza" name="nextDueDate" type="date" required defaultValue={todayISO()}/></div>
          <TextArea label="Note" name="notes"/>
        </>}

        {error && <div className="alert error">{error}</div>}
        <div className="modal-actions"><button type="button" className="secondary-button" disabled={saving} onClick={closeEditor}>{explicitSave?'Annulla':saving?'Salvataggio…':'Chiudi'}</button>{explicitSave && <button type="submit" className="primary-button" disabled={saving}>{saving?'Salvataggio…':'Salva'}</button>}</div>
      </form>
    </Modal>
  )
}

function Field({ label, name, hint, ...props }: { label: string; name: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  return <label className="form-field"><span>{label}</span><input className="field" name={name} {...props}/>{hint && <small>{hint}</small>}</label>
}

function TextArea({ label, name }: { label: string; name: string }) {
  return <label className="form-field"><span>{label}</span><textarea className="field" name={name} rows={3}/></label>
}

function SelectClient({ data, allowEmpty = false }: { data: StudioData['clients']; allowEmpty?: boolean }) {
  return <Select name="clientId" label="Cliente" options={data.map(x => [x.id, x.name])} allowEmpty={allowEmpty}/>
}

function Select({ label, name, options, allowEmpty = false, defaultValue = '' }: { label: string; name: string; options: string[][]; allowEmpty?: boolean; defaultValue?: string }) {
  return <label className="form-field"><span>{label}</span><select className="field" name={name} defaultValue={defaultValue}>{allowEmpty && <option value="">Nessuno</option>}{!allowEmpty && <option value="" disabled>Seleziona…</option>}{options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}</select></label>
}


const QUICK_SERVICE_SUGGESTIONS = ['Sito','Gestione Social','Produzione contenuti','WhatsApp','Hosting','Branding','ADV']

function QuickServiceField({value,onChange}:{value:string;onChange:(value:string)=>void}) {
  function add(service:string) {
    const current = value.split(',').map(x => x.trim()).filter(Boolean)
    if (current.some(item => item.toLowerCase() === service.toLowerCase())) return
    onChange([...current,service].join(', '))
  }
  return <label className="form-field service-field">
    <span>Servizi</span>
    <input className="field" name="services" value={value} onChange={e => onChange(e.target.value)} placeholder="Sito, Gestione Social, Produzione contenuti…"/>
    <div className="service-suggestions">
      {QUICK_SERVICE_SUGGESTIONS.map(service => <button type="button" key={service} onClick={() => add(service)}>{service}</button>)}
    </div>
  </label>
}
