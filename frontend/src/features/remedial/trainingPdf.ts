import { jsPDF } from 'jspdf'
import { formatDate } from '@/lib/dates'
import { formatDateTime } from '@/lib/format'
import type { Training } from './api'
import { isLanguage, signatureSlots, subjectLabels, trainingStatusLabels } from './options'

/** Generates and downloads a clean A4 PDF summary of a remedial training record. */
export function downloadTrainingPdf(training: Training): void {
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

  const addField = (label: string, value: string | null | undefined) => {
    const text = value && value.trim() ? value.trim() : '—'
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

  // Title & student header
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(15)
  doc.setTextColor(15, 23, 42)
  doc.text(`Markaz IHRAM — ${subjectLabels[training.subject]} Training`, margin, y)
  y += 6

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(71, 85, 105)
  const metaParts = [
    `${training.student.name} (${training.student.reg_no})`,
    `Status: ${trainingStatusLabels[training.status]}`,
    training.teacher ? `Teacher: ${training.teacher.name}` : null,
    `Started: ${formatDate(training.started_on) ?? training.started_on}`,
  ].filter(Boolean)
  const metaLines = doc.splitTextToSize(metaParts.join('  ·  '), contentWidth) as string[]
  doc.text(metaLines, margin, y)
  y += metaLines.length * 4.5 + 5

  // 1. Registration
  const language = isLanguage(training.subject)
  addHeading('1. Registration')
  addField('Date of admission', formatDate(training.started_on) ?? training.started_on)
  addField('Diagnosis', training.diagnosis)
  addField('Complaints presented at the time of registration', training.complaints_at_registration)
  addField('Therapies administered', training.therapies_administered)
  addField('Improvements', training.improvements)
  if (language) {
    addField('Day of registration — Reading', training.baseline_reading)
    addField('Day of registration — Copying', training.baseline_copying)
    addField('Day of registration — Writing', training.baseline_writing)
  } else {
    addField('Day of registration — Findings', training.baseline_notes)
  }

  // 2. Therapeutic diary
  addHeading(`2. Therapeutic diary (${training.days.length} ${training.days.length === 1 ? 'day' : 'days'})`)
  if (training.days.length === 0) {
    addField('Entries', 'No diary entries yet.')
  } else {
    for (const day of training.days) {
      addField(`Day ${day.day_no} (${formatDate(day.entry_date) ?? day.entry_date})`, day.note)
    }
  }

  // 3. Summary and final report
  addHeading('3. Summary and final report')
  if (language) {
    addField('Reading (post-remedial report, last day)', training.final_reading)
    addField('Copying (post-remedial report, last day)', training.final_copying)
    addField('Writing (post-remedial report, last day)', training.final_writing)
  } else {
    addField('Post-remedial report (last day)', training.final_notes)
  }
  addField('Remarks', training.remarks)
  addField('Feedback from the parent', training.parent_feedback)

  // 4. Signatures
  addHeading('4. Signatures')
  for (const { slot, label } of signatureSlots) {
    const sig = training.signatures[slot]
    const value = sig
      ? `${sig.signer_name} (${formatDateTime(sig.signed_at) ?? sig.signed_at})`
      : 'Not signed yet'
    addField(label, value)
  }

  doc.save(`${training.student.reg_no}-${training.subject}-training.pdf`)
}
