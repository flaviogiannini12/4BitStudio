import type { EditorialAccount, EditorialMediaKind, EditorialPlatform, EditorialStatus } from '../types/editorial'
import type { TeamMember } from '../types/studio'

export const editorialAccountLabel: Record<EditorialAccount,string> = {
  casaro: 'Casaro',
  autoscuola_susa: 'Autoscuola Susa',
}

export const editorialPlatformLabel: Record<EditorialPlatform,string> = {
  facebook: 'Instagram + Facebook',
  instagram: 'Solo Instagram',
  facebook_only: 'Solo Facebook',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  whatsapp: 'WhatsApp',
}

export const editorialStatusLabel: Record<EditorialStatus,string> = {
  idea: 'Da produrre',
  to_produce: 'Da produrre',
  in_progress: 'Da produrre',
  review: 'Pronto da pubblicare', // solo compatibilità con i vecchi record
  ready: 'Pronto',
  scheduled: 'Pronto da pubblicare',
  published: 'Pubblicato',
  archived: 'Archiviato',
}

export const editorialStatusOrder: EditorialStatus[] = ['to_produce','ready','published','archived']

export type EditorialStepTemplate = {
  label:string
  ownerName:string
  done:boolean
  automatic?:boolean
}

function pushUnique(target: EditorialStepTemplate[], step: EditorialStepTemplate) {
  if (!target.some(existing => existing.label === step.label && existing.ownerName === step.ownerName)) target.push(step)
}

export function editorialWorkflow(
  platforms: EditorialPlatform[],
  mediaKind: EditorialMediaKind,
): EditorialStepTemplate[] {
  const steps: EditorialStepTemplate[] = []

  const socialPlatforms=platforms.some(platform=>['facebook','instagram','facebook_only','tiktok','youtube'].includes(platform))
  const hasWhatsapp=platforms.includes('whatsapp')

  if (socialPlatforms) {
    pushUnique(steps,{ label:'Ideazione / Script social', ownerName:'Flavio', done:true, automatic:true })

    if (mediaKind === 'video') {
      pushUnique(steps,{ label:'Video editing social', ownerName:'Francesco', done:false })
    } else {
      pushUnique(steps,{ label:'Photo editing / Grafiche social', ownerName:'Edoardo', done:false })
    }

    pushUnique(steps,{ label:'Pubblicazione social', ownerName:'Edoardo', done:false })
  }

  if (hasWhatsapp) {
    pushUnique(steps,{ label:'WhatsApp · Ideazione', ownerName:'Francesco', done:true, automatic:true })
    pushUnique(steps,{ label:'WhatsApp · Preparazione contenuto', ownerName:'Francesco', done:false })
    pushUnique(steps,{ label:'WhatsApp · Invio', ownerName:'Francesco', done:false })
  }

  return steps
}

export function isAutomaticEditorialStep(label:string) {
  return [
    'Ideazione / Script social',
    'WhatsApp · Ideazione',
  ].includes(label)
}

export function memberIdByName(members: TeamMember[], name: string) {
  return members.find(member => member.name.trim().toLowerCase() === name.trim().toLowerCase())?.id ?? null
}

export function legacyPlatform(platforms: EditorialPlatform[]) {
  const first = platforms[0] ?? 'facebook'
  if (['facebook','instagram','facebook_only'].includes(first)) return 'fb_ig'
  return first
}

export function statusLabelForItem(status:EditorialStatus,platforms:EditorialPlatform[]) {
  if (status === 'ready' && platforms.length === 1 && platforms[0] === 'whatsapp') return 'Pronto da inviare'
  if (status === 'ready') return 'Pronto da pubblicare'
  return editorialStatusLabel[status]
}

// WhatsApp messages remain visible but are not counted as editorial productions.
export function isWhatsappMessage(item:{platforms:EditorialPlatform[]}) {
  return item.platforms.includes('whatsapp') && item.platforms.every(platform=>platform==='whatsapp')
}
