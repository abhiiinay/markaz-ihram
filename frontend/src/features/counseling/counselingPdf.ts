import { jsPDF } from 'jspdf'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import type { Client, CounselingSession } from './api'
import {
  caseHistorySections,
  caseStatusLabels,
  consentByLabels,
  genderLabels,
  maritalStatusLabels,
} from './options'

/** Generates and downloads a clean A4 PDF summary of a counseling client file and sessions. */
export function downloadCounselingPdf(client: Client, sessions: CounselingSession[]): void {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const pageWidth = doc.internal.pageSize.getWidth()
  const pageHeight = doc.internal.pageSize.getHeight()
  const margin = 15
  const contentWidth = pageWidth - margin * 2
  let y = 18

  const ensureSpace = (needed: number) => {
    if (y + needed > pageHeight - 16) {
      doc.addPage()
      y = 18
    }
  }

  const addHeading = (title: string) => {
    ensureSpace(12)
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(12)
    doc.setTextColor(15, 23, 42)
    doc.text(title, margin, y)
    y += 2
    doc.setDrawColor(203, 213, 225)
    doc.line(margin, y, pageWidth - margin, y)
    y += 5
  }

  const addField = (label: string, value: string | number | null | undefined) => {
    const text = value !== null && value !== undefined && String(value).trim() ? String(value).trim() : '—'
    doc.setFont('helvetica', 'bold')
    doc.setFontSize(9.5)
    const lines = doc.splitTextToSize(text, contentWidth) as string[]
    ensureSpace(6 + lines.length * 4.5)
    doc.setTextColor(71, 85, 105)
    doc.text(label, margin, y)
    y += 4.5
    doc.setFont('helvetica', 'normal')
    doc.setFontSize(10)
    doc.setTextColor(15, 23, 42)
    doc.text(lines, margin, y)
    y += lines.length * 4.5 + 3
  }

  // Header
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.setTextColor(15, 23, 42)
  doc.text(`Markaz IHRAM — Counseling File`, margin, y)
  y += 6

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(71, 85, 105)
  const meta = [
    `${client.name} (${client.file_no})`,
    `Status: ${caseStatusLabels[client.status]}`,
    `Psychologist: ${client.psychologist.name}`,
    `Enrolled: ${formatDate(client.enrolled_on) ?? client.enrolled_on}`,
  ].join('  ·  ')
  const metaLines = doc.splitTextToSize(meta, contentWidth) as string[]
  doc.text(metaLines, margin, y)
  y += metaLines.length * 4.5 + 5

  // Client & Family details
  addHeading('Client Details')
  addField('Gender / Age', `${genderLabels[client.gender]}, ${client.age}`)
  addField('Phone', client.phone)
  addField('Address', client.address)
  addField('Informant', client.informant_name)
  addField('Marital status', client.marital_status ? maritalStatusLabels[client.marital_status] : null)
  addField('Religion', client.religion)
  addField('Education', client.education)
  addField('Occupation', client.occupation)
  addField('Referred to', client.referred_to)
  addField('Consent', `${consentByLabels[client.consent_by]} (${client.consent_name}), ${formatDateTime(client.consent_at) ?? client.consent_at}`)

  // Case History
  for (const section of caseHistorySections) {
    addHeading(section.title)
    for (const field of section.fields) {
      addField(field.label, client[field.name])
    }
  }

  // Sessions (oldest first for reading)
  const ordered = [...sessions].sort((a, b) => a.day_no - b.day_no)
  addHeading(`Counseling Sessions (${ordered.length})`)
  if (ordered.length === 0) {
    addField('Sessions', 'No counseling sessions recorded yet.')
  } else {
    for (const s of ordered) {
      const details = [
        s.notes,
        s.next_followup_on ? `Next follow-up: ${formatDate(s.next_followup_on) ?? s.next_followup_on}` : null,
        s.written_by ? `Written by: ${s.written_by.name}` : null,
      ]
        .filter(Boolean)
        .join('\n')
      addField(`Day ${s.day_no} — ${formatDate(s.held_on) ?? s.held_on}`, details)
    }
  }

  doc.save(`${client.file_no}-counseling.pdf`)
}
