import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type InputHTMLAttributes } from 'react'
import { ChevronDown, ImagePlus, Trash2, X } from 'lucide-react'
import { Modal } from './Modal'
import { closeWithAutosave, formSnapshot } from '../lib/closeAutosave'
import type {
  Client, Compensation, Debt, Deadline, LedgerEntry, MaintenancePeriod, Payment, Recurrence, StudioData, TeamMember,
} from '../types/studio'
import type { useStudio } from '../hooks/useStudio'
import { imageFileToDataUrl } from '../lib/image'
import { isMobileClientReadOnly } from '../lib/mobileReadOnly'
import { clientChipStyle } from '../lib/clientTone'
import { memberToneClass } from '../lib/memberTone'

type Actions = ReturnType<typeof useStudio>['actions']
type Kind = 'client' | 'payment' | 'recurrence' | 'ledger' | 'deadline' | 'compensation' | 'debt' | 'maintenance' | 'member'
type RecordType = Client | Payment | Recurrence | LedgerEntry | Deadline | Compensation | Debt | MaintenancePeriod | TeamMember | null

export function RecordEditorModal({
  kind,
  record,
  data,
  actions,
  onClose,
  presetClientId,
}: {
  kind: Kind
  record: RecordType
  data: StudioData
  actions: Actions
  onClose: () => void
  presetClientId?: string | null
}) {
  const [saving,setSaving] = useState(false)
  const [error,setError] = useState<string | null>(null)
  const [logoUrl,setLogoUrl] = useState(() => kind === 'client' ? ((record as Client | null)?.logoUrl ?? '') : '')
  const [servicesValue,setServicesValue] = useState(() => kind === 'client' ? (((record as Client | null)?.services ?? []).join(', ')) : '')
  const [invoiceEnabled,setInvoiceEnabled] = useState(() => (kind === 'payment' || kind === 'recurrence') ? Boolean((record as Payment | Recurrence | null)?.invoiced) : false)
  const [invoiceAmount,setInvoiceAmount] = useState(() => (kind === 'payment' || kind === 'recurrence') ? Number((record as Payment | Recurrence | null)?.amount ?? 0) : 0)
  const [debtCreditor,setDebtCreditor] = useState(() => kind === 'debt' ? ((record as Debt | null)?.creditor ?? '') : '')
  const [ledgerDirection,setLedgerDirection] = useState<LedgerEntry['direction']>(() => kind === 'ledger' ? ((record as LedgerEntry | null)?.direction ?? 'expense') : 'expense')
  const compensationRecord = kind === 'compensation' ? (record as Compensation | null) : null
  const [compensationMemberId,setCompensationMemberId] = useState(() =>
    compensationRecord?.memberId ?? data.members.find(member => member.active)?.id ?? ''
  )
  const [compensationClientIds,setCompensationClientIds] = useState<string[]>(() =>
    compensationRecord?.clientIds?.length
      ? compensationRecord.clientIds
      : compensationRecord?.clientId
        ? [compensationRecord.clientId]
        : presetClientId
          ? [presetClientId]
          : []
  )
  const [compensationType,setCompensationType] = useState<Compensation['compensationType']>(() =>
    compensationRecord?.compensationType ?? 'one_off'
  )
  const [compensationStatus,setCompensationStatus] = useState(() =>
    compensationRecord?.status && ['pagato','paid','saldato'].includes(compensationRecord.status.trim().toLowerCase())
      ? 'Pagato'
      : 'Da pagare'
  )
  const [showAllCompensationClients,setShowAllCompensationClients] = useState(false)

  const orderedCompensationClients = useMemo(
    () => [...data.clients]
      .filter(client => client.status !== 'archived' && client.status !== 'lead')
      .sort((a,b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0)),
    [data.clients],
  )

  const compensationClientChoices = useMemo(() => {
    const selected=orderedCompensationClients.filter(client=>compensationClientIds.includes(client.id))
    const remaining=orderedCompensationClients.filter(client=>!compensationClientIds.includes(client.id))
    return [...selected,...remaining]
  },[orderedCompensationClients,compensationClientIds])

  const visibleCompensationClients = showAllCompensationClients
    ? compensationClientChoices
    : compensationClientChoices.slice(0,3)
  const hiddenCompensationClients = Math.max(0,compensationClientChoices.length-visibleCompensationClients.length)

  const compensationClientStyle = (client: Client) => {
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
    return clientChipStyle(client.id,data.clients)
  }
  const invoiceContribution = invoiceAmount * .04
  const invoiceGross = invoiceAmount + invoiceContribution + 2
  const invoiceNet = invoiceGross * .40
  const title = useMemo(() => ({
    client: record ? 'Modifica cliente' : 'Nuovo cliente',
    payment: record ? 'Modifica pagamento' : 'Nuovo pagamento',
    recurrence: record ? 'Modifica ricorrenza' : 'Nuova ricorrenza',
    ledger: record ? 'Modifica movimento' : 'Nuovo movimento',
    deadline: record ? 'Modifica scadenza' : 'Nuova scadenza',
    compensation: record ? 'Modifica compenso' : 'Nuovo compenso',
    debt: record ? 'Modifica debito' : 'Nuovo debito',
    maintenance: record ? 'Modifica manutenzione' : 'Nuova manutenzione',
    member: record ? 'Modifica persona' : 'Nuova persona',
  })[kind], [kind,record])

  const v = (name: string) => {
    const anyRecord = record as any
    if (!record) {
      if (name === 'clientId') return presetClientId ?? ''
      return ''
    }
    const value = anyRecord[name]
    if (Array.isArray(value)) return value.join(', ')
    if (value == null) return ''
    return String(value)
  }

  const formRef=useRef<HTMLFormElement>(null)
  const baseline=useRef('')
  const saveLock=useRef(false)
  const snapshot=()=>formSnapshot(formRef.current,[logoUrl,servicesValue,invoiceEnabled,ledgerDirection,compensationMemberId,compensationClientIds,compensationType,compensationStatus])
  useEffect(()=>{baseline.current=snapshot()},[kind,record?.id])
  function closeEditor(){
    if(saveLock.current || saving) return
    if(record && isMobileClientReadOnly()){onClose();return}
    closeWithAutosave(formRef.current,baseline.current,snapshot(),onClose)
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (record && isMobileClientReadOnly()) {
      setError('Le modifiche ai dati esistenti sono disponibili da desktop.')
      return
    }
    if(saveLock.current || saving) return
    saveLock.current=true
    const fd = new FormData(event.currentTarget)
    const s = (name:string) => String(fd.get(name) ?? '').trim()
    const n = (name:string) => Number(s(name) || 0)
    const nullable = (name:string) => s(name) || null
    setSaving(true); setError(null)
    try {
      if (kind === 'client') {
        const payload = {
          name:s('name'),
          status:(s('status') === 'in_progress' ? 'active' : s('status')) as Client['status'],
          website:s('website'),
          contactName:s('contactName'),
          email:(record as Client | null)?.email ?? '',
          phone:(record as Client | null)?.phone ?? '',
          services:servicesValue.split(',').map(x=>x.trim()).filter(Boolean),
          notes:s('notes'),
          yearAcquired:s('yearAcquired') ? n('yearAcquired') : null,
          analyticsEnabled:(record as Client | null)?.analyticsEnabled ?? false,
          leadSector:(record as Client | null)?.leadSector ?? '',
          leadSource:(record as Client | null)?.leadSource ?? '',
          leadStage:(record as Client | null)?.leadStage ?? '',
          nextAction:(record as Client | null)?.nextAction ?? '',
          lastContact:(record as Client | null)?.lastContact ?? null,
          logoUrl,
        }
        if (record) await actions.updateClient(record.id,payload)
        else await actions.createClient(payload)
      }

      if (kind === 'payment') {
        const payload = { clientId:s('clientId'), label:s('label'), amount:n('amount'), dueDate:s('dueDate'), invoiced:invoiceEnabled, notes:s('notes') }
        if (record) {
          await actions.updatePayment(record.id,{...payload,status:s('status') as Payment['status'],paidAt:s('status') === 'paid' ? ((record as Payment).paidAt ?? new Date().toISOString()) : null})
        } else await actions.createPayment(payload)
      }

      if (kind === 'recurrence') {
        const payload = { clientId:s('clientId'), label:s('label'), amount:n('amount'), intervalMonths:n('intervalMonths'), nextDueDate:s('nextDueDate'), dueDay:null, invoiced:invoiceEnabled, notes:s('notes') }
        if (record) await actions.updateRecurrence(record.id,{...payload,active:fd.get('active') === 'on'})
        else await actions.createRecurrence(payload)
      }

      if (kind === 'ledger') {
        const payload = {
          entryDate:nullable('entryDate'),
          direction:ledgerDirection,
          clientId:nullable('clientId'),
          description:s('description'),
          amount:n('amount'),
          status:ledgerDirection === 'income' ? 'Incassato' : 'Pagato',
          category:'',
          notes:s('notes'),
        }
        if (record) await actions.updateLedger(record.id,payload)
        else await actions.createLedger(payload)
      }

      if (kind === 'deadline') {
        const payload = { clientId:nullable('clientId'), service:s('service'), provider:s('provider'), dueDate:s('dueDate'), cost:s('cost') ? n('cost') : null, status:s('status'), notes:s('notes') }
        if (record) await actions.updateDeadline(record.id,payload)
        else await actions.createDeadline(payload)
      }

      if (kind === 'compensation') {
        const memberId = compensationMemberId || null
        const memberName = data.members.find(m => m.id === memberId)?.name ?? compensationRecord?.memberName ?? 'Collaboratore'
        const description = s('description') || (compensationType === 'salary_recurring' ? 'Stipendio ricorrente' : 'Compenso')
        const payload = {
          entryDate:nullable('entryDate'),
          memberId,
          memberName,
          clientId:compensationClientIds[0] ?? null,
          clientIds:compensationClientIds,
          compensationType,
          description,
          amount:n('amount'),
          status:compensationStatus,
          notes:s('notes'),
        }
        if (record) await actions.updateCompensation(record.id,payload)
        else await actions.createCompensation(payload)
      }

      if (kind === 'debt') {
        const status = s('status') as Debt['status']
        const payload = {
          creditor:s('creditor'),
          description:s('description'),
          amount:n('amount'),
          dueDate:nullable('dueDate'),
          status,
          paidAt:status === 'paid' ? ((record as Debt | null)?.paidAt ?? new Date().toISOString()) : null,
          notes:s('notes'),
        }
        if (record) await actions.updateDebt(record.id,payload)
        else await actions.createDebt(payload)
      }

      if (kind === 'maintenance') {
        const payload = { clientId:nullable('clientId'), service:s('service'), periodicity:s('periodicity'), amount:n('amount'), periodFrom:s('periodFrom'), periodTo:s('periodTo'), status:s('status'), notes:s('notes') }
        if (record) await actions.updateMaintenance(record.id,payload)
        else await actions.createMaintenance(payload)
      }

      if (kind === 'member') {
        const payload = { name:s('name'), role:s('role') || 'Team' }
        if (record) await actions.updateMember(record.id,{...payload,active:fd.get('active') === 'on'})
        else await actions.createMember(payload)
      }

      onClose()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Salvataggio non riuscito')
    } finally {
      saveLock.current=false
      setSaving(false)
    }
  }

  async function remove() {
    if (!record || isMobileClientReadOnly()) return
    const message=kind === 'member'
      ? `Eliminare definitivamente ${(record as TeamMember).name} dal team? Questa operazione non è reversibile.`
      : 'Eliminare definitivamente questo dato?'
    if (!window.confirm(message)) return
    setSaving(true)
    setError(null)
    try {
      if (kind === 'client') await actions.deleteClient(record.id)
      if (kind === 'payment') await actions.deletePayment(record.id)
      if (kind === 'recurrence') await actions.deleteRecurrence(record.id)
      if (kind === 'ledger') await actions.deleteLedger(record.id)
      if (kind === 'deadline') await actions.deleteDeadline(record.id)
      if (kind === 'compensation') await actions.deleteCompensation(record.id)
      if (kind === 'debt') await actions.deleteDebt(record.id)
      if (kind === 'maintenance') await actions.deleteMaintenance(record.id)
      if (kind === 'member') await actions.deleteMember(record.id)
      onClose()
    } catch(err) {
      setError(err instanceof Error ? err.message : 'Eliminazione non riuscita')
    } finally { setSaving(false) }
  }

  return <Modal title={title} onClose={closeEditor} wide>
    <form ref={formRef} className="modal-form editable-record-form" onSubmit={submit}>
      {kind === 'client' && <>
        <label className="logo-upload-field">
          <input type="file" accept="image/*" onChange={async e => {
            const file = e.target.files?.[0]
            if (!file) return
            try {
              setError(null)
              setLogoUrl(await imageFileToDataUrl(file))
            } catch (err) {
              setError(err instanceof Error ? err.message : 'Logo non valido')
            }
          }}/>
          <div className="logo-upload-preview">{logoUrl ? <img src={logoUrl} alt="Anteprima logo cliente"/> : <ImagePlus size={22}/>}</div>
          <div><strong>{logoUrl ? 'Logo cliente' : 'Logo cliente (facoltativo)'}</strong><span>{logoUrl ? 'Puoi sostituirlo oppure rimuoverlo' : 'PNG, JPG o WebP'}</span></div>
          {logoUrl && <button type="button" className="logo-remove-button" title="Rimuovi logo" onClick={event => { event.preventDefault(); event.stopPropagation(); setLogoUrl('') }}><X size={14}/></button>}
        </label>
        <div className="field-grid two"><Field name="name" label="Nome" defaultValue={v('name')} required/><Select name="status" label="Stato" defaultValue={v('status') || 'active'} options={[['active','Attivo'],['paused','In pausa'],['lead','Lead'],['archived','Archivio']]}/></div>
        <div className="field-grid two"><Field name="website" label="Dominio / sito" defaultValue={v('website')}/><Field name="yearAcquired" label="Anno acquisizione" type="number" defaultValue={v('yearAcquired') || (!record ? String(new Date().getFullYear()) : '')}/></div>
        <Field name="contactName" label="Contatto" defaultValue={v('contactName') || v('email') || v('phone')}/>
        <ServiceField value={servicesValue} onChange={setServicesValue}/>
        <TextArea name="notes" label="Note" defaultValue={v('notes')}/>
      </>}

      {kind === 'payment' && <>
        <ClientSelect data={data} defaultValue={v('clientId') || presetClientId || ''}/>
        <div className="field-grid two"><Field name="label" label="Voce" defaultValue={v('label')} required/><Field name="amount" label="Importo base €" type="number" step="0.01" defaultValue={v('amount')} required onChange={e => setInvoiceAmount(Number(e.currentTarget.value || 0))}/></div>
        <div className="field-grid two"><Field name="dueDate" label="Scadenza" type="date" defaultValue={v('dueDate')} required/><Select name="status" label="Stato" defaultValue={v('status') || 'pending'} options={[['pending','Da incassare'],['paid','Pagato']]}/></div>
        <InvoiceToggle checked={invoiceEnabled} onChange={setInvoiceEnabled} amount={invoiceAmount} contribution={invoiceContribution} gross={invoiceGross} net={invoiceNet}/>
        <TextArea name="notes" label="Note" defaultValue={v('notes')}/>
      </>}

      {kind === 'recurrence' && <>
        <ClientSelect data={data} defaultValue={v('clientId') || presetClientId || ''}/>
        <div className="field-grid two"><Field name="label" label="Voce" defaultValue={v('label')} required/><Field name="amount" label="Importo base €" type="number" step="0.01" defaultValue={v('amount')} required onChange={e => setInvoiceAmount(Number(e.currentTarget.value || 0))}/></div>
        <div className="field-grid two"><Select name="intervalMonths" label="Frequenza" defaultValue={v('intervalMonths') || '3'} options={[['1','Mensile'],['2','Ogni 2 mesi'],['3','Trimestrale'],['6','Semestrale'],['12','Annuale']]}/><Field name="nextDueDate" label="Prossima scadenza" type="date" defaultValue={v('nextDueDate')} required/></div>
        <div className="invoice-toggle-stack">
          <label className="checkbox-field"><input type="checkbox" name="active" defaultChecked={record ? Boolean((record as Recurrence).active) : true}/><span>Ricorrenza attiva</span></label>
          <InvoiceToggle checked={invoiceEnabled} onChange={setInvoiceEnabled} amount={invoiceAmount} contribution={invoiceContribution} gross={invoiceGross} net={invoiceNet}/>
        </div>
        <TextArea name="notes" label="Note" defaultValue={v('notes')}/>
      </>}

      {kind === 'ledger' && <>
        <div className="ledger-form-type">
          <span className="editorial-choice-label">Tipo movimento</span>
          <div className="ledger-type-chips">
            <button type="button" className={`ledger-type-chip expense ${ledgerDirection === 'expense' ? 'active' : ''}`} onClick={() => setLedgerDirection('expense')}>− Uscita</button>
            <button type="button" className={`ledger-type-chip income ${ledgerDirection === 'income' ? 'active' : ''}`} onClick={() => setLedgerDirection('income')}>+ Entrata extra</button>
          </div>
        </div>
        <div className="field-grid two">
          <Field name="amount" label="Importo €" type="number" step="0.01" defaultValue={v('amount')} required/>
          <Field name="entryDate" label="Data" type="date" defaultValue={v('entryDate') || new Date().toLocaleDateString('en-CA')}/>
        </div>
        <Field name="description" label="Descrizione" defaultValue={v('description')} placeholder={ledgerDirection === 'expense' ? 'Es. fotografo, hosting, pranzo…' : 'Es. rimborso, quota team…'} required/>
        <ClientSelect data={data} defaultValue={v('clientId') || presetClientId || ''} allowEmpty/>
        <TextArea name="notes" label="Note (facoltative)" defaultValue={v('notes')}/>
      </>}

      {kind === 'deadline' && <>
        <ClientSelect data={data} defaultValue={v('clientId') || presetClientId || ''} allowEmpty/>
        <div className="field-grid two"><Field name="service" label="Servizio" defaultValue={v('service')} required/><Field name="provider" label="Provider" defaultValue={v('provider')}/></div>
        <div className="field-grid two"><Field name="dueDate" label="Scadenza" type="date" defaultValue={v('dueDate')} required/><Field name="cost" label="Costo €" type="number" step="0.01" defaultValue={v('cost')}/></div>
        <Field name="status" label="Stato" defaultValue={v('status')}/>
        <TextArea name="notes" label="Note" defaultValue={v('notes')}/>
      </>}

      {kind === 'compensation' && <div className="compensation-editor">
        <section className="compensation-picker-card">
          <span className="compensation-picker-label">Tipo compenso</span>
          <div className="compensation-type-chips">
            <button
              type="button"
              className={`compensation-type-chip ${compensationType === 'salary_recurring' ? 'selected' : ''}`}
              onClick={()=>setCompensationType('salary_recurring')}
            >Stipendio ricorrente</button>
            <button
              type="button"
              className={`compensation-type-chip ${compensationType === 'one_off' ? 'selected' : ''}`}
              onClick={()=>setCompensationType('one_off')}
            >Compenso</button>
          </div>
        </section>

        <div className="compensation-picker-grid">
          <section className="compensation-picker-card">
            <span className="compensation-picker-label">Collaboratore</span>
            <div className="compensation-team-chips" role="group" aria-label="Seleziona collaboratore">
              {data.members.filter(member=>member.active || member.id===compensationMemberId).map(member=>{
                const selected=compensationMemberId===member.id
                return <button
                  type="button"
                  key={member.id}
                  className={`compensation-team-chip ${memberToneClass(member.name)} ${selected ? 'selected' : ''}`}
                  aria-pressed={selected}
                  onClick={()=>setCompensationMemberId(member.id)}
                >
                  <span className="compensation-team-avatar">{member.name.slice(0,1).toUpperCase()}</span>
                  <span>{member.name}</span>
                </button>
              })}
            </div>
          </section>

          <section className="compensation-picker-card">
            <span className="compensation-picker-label">Lavori / clienti</span>
            <div className="compensation-client-chips" role="group" aria-label="Seleziona uno o più lavori">
              <button
                type="button"
                className={`compensation-client-chip internal ${compensationClientIds.length===0 ? 'selected' : ''}`}
                aria-pressed={compensationClientIds.length===0}
                onClick={()=>setCompensationClientIds([])}
              >
                <span className="compensation-client-dot"/>4Bit Studio / Interno
              </button>
              {visibleCompensationClients.map(client=>{
                const selected=compensationClientIds.includes(client.id)
                return <button
                  type="button"
                  key={client.id}
                  style={compensationClientStyle(client)}
                  className={`compensation-client-chip ${selected ? 'selected' : ''}`}
                  aria-pressed={selected}
                  onClick={()=>setCompensationClientIds(selected
                    ? compensationClientIds.filter(id=>id!==client.id)
                    : [...compensationClientIds,client.id]
                  )}
                >
                  <span className="compensation-client-dot"/>{client.name}
                </button>
              })}
            </div>
            {compensationClientChoices.length>3 && <button
              type="button"
              className="compensation-more-clients"
              aria-expanded={showAllCompensationClients}
              onClick={()=>setShowAllCompensationClients(value=>!value)}
            >
              {showAllCompensationClients ? 'Mostra meno' : `+${hiddenCompensationClients} altre`}
              <ChevronDown size={14}/>
            </button>}
          </section>
        </div>

        <Field name="description" label="Descrizione (facoltativa)" defaultValue={v('description')} placeholder={compensationType === 'salary_recurring' ? 'Es. stipendio ottobre' : 'Es. shooting, sito, montaggio…'}/>

        <div className="field-grid two">
          <Field name="amount" label="Importo €" type="number" step="0.01" defaultValue={v('amount')} required/>
          <Field name="entryDate" label="Data" type="date" defaultValue={v('entryDate') || new Date().toLocaleDateString('en-CA')}/>
        </div>

        <section className="compensation-picker-card compact">
          <span className="compensation-picker-label">Stato</span>
          <div className="compensation-status-chips">
            <button
              type="button"
              className={`compensation-status-chip ${compensationStatus === 'Da pagare' ? 'selected' : ''}`}
              onClick={()=>setCompensationStatus('Da pagare')}
            >Da pagare</button>
            <button
              type="button"
              className={`compensation-status-chip paid ${compensationStatus === 'Pagato' ? 'selected' : ''}`}
              onClick={()=>setCompensationStatus('Pagato')}
            >Pagato</button>
          </div>
        </section>

        <TextArea name="notes" label="Note (facoltative)" defaultValue={v('notes')}/>
      </div>}

      {kind === 'debt' && <>
        <label className="form-field debt-creditor-field">
          <span>A chi dobbiamo restituire</span>
          <input className="field" name="creditor" value={debtCreditor} onChange={e => setDebtCreditor(e.currentTarget.value)} required/>
          {!!data.members.filter(member => member.active).length && <div className="debt-team-chips" aria-label="Seleziona una persona del team">
            {data.members.filter(member => member.active).map(member => {
              const selected = debtCreditor.trim().toLowerCase() === member.name.trim().toLowerCase()
              return <button
                type="button"
                key={member.id}
                className={`debt-team-chip ${selected ? 'selected' : ''}`}
                aria-pressed={selected}
                onClick={() => setDebtCreditor(member.name)}
              >
                <span className="debt-team-chip-avatar">{member.name.trim().charAt(0).toUpperCase()}</span>
                <span>{member.name}</span>
              </button>
            })}
          </div>}
        </label>
        <Field name="description" label="Motivo / descrizione" defaultValue={v('description')} placeholder="Es. Anticipo, rimborso, prestito…"/>
        <div className="field-grid two"><Field name="amount" label="Importo €" type="number" step="0.01" defaultValue={v('amount')} required/><Field name="dueDate" label="Da restituire entro" type="date" defaultValue={v('dueDate')}/></div>
        <Select name="status" label="Stato" defaultValue={v('status') || 'open'} options={[['open','Da restituire'],['paid','Restituito']]}/>
        <TextArea name="notes" label="Note" defaultValue={v('notes')}/>
      </>}

      {kind === 'maintenance' && <>
        <ClientSelect data={data} defaultValue={v('clientId') || presetClientId || ''} allowEmpty/>
        <div className="field-grid two"><Field name="service" label="Servizio" defaultValue={v('service')} required/><Field name="periodicity" label="Periodicità" defaultValue={v('periodicity')}/></div>
        <div className="field-grid two"><Field name="periodFrom" label="Da" type="date" defaultValue={v('periodFrom')} required/><Field name="periodTo" label="A" type="date" defaultValue={v('periodTo')} required/></div>
        <div className="field-grid two"><Field name="amount" label="Importo €" type="number" step="0.01" defaultValue={v('amount')} required/><Field name="status" label="Stato" defaultValue={v('status')}/></div>
        <TextArea name="notes" label="Note" defaultValue={v('notes')}/>
      </>}

      {kind === 'member' && <>
        <div className="field-grid two"><Field name="name" label="Nome" defaultValue={v('name')} required/><Field name="role" label="Ruolo" defaultValue={v('role')}/></div>
        <label className="checkbox-field"><input type="checkbox" name="active" defaultChecked={record ? Boolean((record as TeamMember).active) : true}/><span>Persona attiva</span></label>
      </>}

      {error && <div className="alert error">{error}</div>}
      <div className="modal-actions split">
        {record ? <button type="button" className="danger-button" disabled={saving} onClick={() => void remove()}><Trash2 size={14}/> Elimina</button> : <span/>}
        <div className="editor-save-group"><button type="button" className="secondary-button" disabled={saving} onClick={closeEditor}>{saving?'Salvataggio…':'Chiudi'}</button></div>
      </div>
    </form>
  </Modal>
}

function InvoiceToggle({checked,onChange,amount,contribution,gross,net}:{checked:boolean;onChange:(value:boolean)=>void;amount:number;contribution:number;gross:number;net:number}) {
  const eur = (value:number) => new Intl.NumberFormat('it-IT',{style:'currency',currency:'EUR'}).format(value || 0)
  return <div className={`invoice-toggle-card ${checked ? 'active' : ''}`}>
    <label className="invoice-toggle-control">
      <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)}/>
      <span className="invoice-check-box">{checked ? '✓' : ''}</span>
      <span><strong>Fatturato</strong><small>Applica 4% + €2 marca da bollo e calcola il netto al 40%</small></span>
    </label>
    {checked && <div className="invoice-live-breakdown">
      <div><span>Base</span><strong>{eur(amount)}</strong></div>
      <div><span>4%</span><strong>+ {eur(contribution)}</strong></div>
      <div><span>Bollo</span><strong>+ {eur(2)}</strong></div>
      <div className="gross"><span>Lordo</span><strong>{eur(gross)}</strong></div>
      <div className="net"><span>Netto 40%</span><strong>{eur(net)}</strong></div>
    </div>}
  </div>
}

function Field(props: InputHTMLAttributes<HTMLInputElement> & {name:string;label:string}) {
  const {label,...rest}=props
  return <label className="form-field"><span>{label}</span><input className="field" {...rest}/></label>
}
function TextArea({name,label,defaultValue}:{name:string;label:string;defaultValue?:string}) {
  return <label className="form-field"><span>{label}</span><textarea className="field" rows={3} name={name} defaultValue={defaultValue}/></label>
}
function Select({name,label,defaultValue,options}:{name:string;label:string;defaultValue:string;options:string[][]}) {
  return <label className="form-field"><span>{label}</span><select className="field" name={name} defaultValue={defaultValue}>{options.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label>
}
function ClientSelect({data,defaultValue,allowEmpty=false}:{data:StudioData;defaultValue:string;allowEmpty?:boolean}) {
  const clients = [...data.clients]
    .filter(c => c.status !== 'archived' && c.status !== 'lead')
    .sort((a,b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))
  return <label className="form-field"><span>Cliente / lavoro</span><select className="field" name="clientId" defaultValue={defaultValue}>{allowEmpty && <option value="">4Bit Studio / Nessun cliente</option>}{!allowEmpty && <option value="" disabled>Seleziona…</option>}{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
}
function MemberSelect({data,defaultValue}:{data:StudioData;defaultValue:string}) {
  return <label className="form-field"><span>Collaboratore</span><select className="field" name="memberId" defaultValue={defaultValue}><option value="">Nessuno</option>{data.members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select></label>
}


const SERVICE_SUGGESTIONS = ['Sito','Gestione Social','Produzione contenuti','WhatsApp','Hosting','Branding','ADV']

function ServiceField({value,onChange}:{value:string;onChange:(value:string)=>void}) {
  function add(service:string) {
    const current = value.split(',').map(x => x.trim()).filter(Boolean)
    if (current.some(item => item.toLowerCase() === service.toLowerCase())) return
    onChange([...current,service].join(', '))
  }
  return <label className="form-field service-field">
    <span>Servizi</span>
    <input className="field" name="services" value={value} onChange={e => onChange(e.target.value)} placeholder="Sito, Gestione Social, Produzione contenuti…"/>
    <div className="service-suggestions">
      {SERVICE_SUGGESTIONS.map(service => <button type="button" key={service} onClick={() => add(service)}>{service}</button>)}
    </div>
  </label>
}
