/** Snapshot editable fields, not file objects. Credentials never leave memory here. */
export function formSnapshot(form:HTMLFormElement|null,extra:unknown=null):string {
  return JSON.stringify([form ? Array.from(new FormData(form).entries()).filter(([,value])=>typeof value==='string') : [],extra])
}

/** Closing is the commit boundary for a new form. Invalid edited forms stay open. */
export function closeWithAutosave(form:HTMLFormElement|null,baseline:string,current:string,close:()=>void) {
  if(!form || current===baseline){close();return}
  if(form.reportValidity()) form.requestSubmit()
}
