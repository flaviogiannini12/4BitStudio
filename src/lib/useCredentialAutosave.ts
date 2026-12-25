import { useEffect, useRef, useState } from 'react'
import { formSnapshot } from './closeAutosave'

/** Vault forms: keep secrets only in the live form and save serially through the existing RPC. */
export function useCredentialAutosave(
  open:boolean,
  id:string|null,
  persist:(id:string|null,fields:FormData)=>Promise<string>,
  onClose:()=>void,
  onError:(message:string|null)=>void,
  onSaved:()=>Promise<void>,
){
  const formRef=useRef<HTMLFormElement>(null)
  const [saving,setSaving]=useState(false)
  const recordId=useRef<string|null>(null)
  const lastSaved=useRef('')
  const timer=useRef<number|null>(null)
  const queue=useRef<Promise<void>>(Promise.resolve())
  const closing=useRef(false)
  const generation=useRef(0)
  const callbacks=useRef({persist,onClose,onError,onSaved})
  callbacks.current={persist,onClose,onError,onSaved}
  function stopTimer(){if(timer.current!==null){window.clearTimeout(timer.current);timer.current=null}}
  useEffect(()=>{
    if(!open)return
    generation.current++
    recordId.current=id
    lastSaved.current=formSnapshot(formRef.current)
    closing.current=false
    setSaving(false)
    return stopTimer
  },[open,id])

  async function save(close=false){
    stopTimer()
    const form=formRef.current
    if(!form || closing.current) return
    const snapshot=formSnapshot(form)
    if(close && snapshot!==lastSaved.current && !form.reportValidity()) return
    if(!close && !form.checkValidity()) return
    if(close)closing.current=true
    const fields=new FormData(form)
    const context=callbacks.current
    const version=generation.current
    const task=queue.current.catch(()=>{}).then(async()=>{
      if(version!==generation.current)return
      if(snapshot!==lastSaved.current){
        if(!String(fields.get('service')??'').trim()) throw new Error('Inserisci il nome del servizio.')
        setSaving(true)
        callbacks.current.onError(null)
        const savedId=await context.persist(recordId.current,fields)
        if(version!==generation.current)return
        recordId.current=savedId
        lastSaved.current=snapshot
        await context.onSaved()
      }
      if(close && version===generation.current)callbacks.current.onClose()
    })
    queue.current=task
    try{await task}
    catch(cause){if(version===generation.current)callbacks.current.onError(cause instanceof Error?cause.message:'Salvataggio automatico non riuscito.')}
    finally{if(version===generation.current){setSaving(false);if(close)closing.current=false}}
  }
  function schedule(){
    stopTimer()
    if(!closing.current)timer.current=window.setTimeout(()=>void save(),850)
  }
  return {formRef,saving,schedule,save}
}
