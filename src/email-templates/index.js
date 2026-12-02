const fs = require('fs')
const path = require('path')
const Mustache = require('mustache')

// HTML email templates rendered here (Mustache) rather than as SendGrid
// dynamic templates, so they live in version control. `{{x}}` HTML-escapes
// the value — student-written text is always passed that way. Subjects are
// plain text, so they use `{{{x}}}` (no escaping).
const read = (name) => fs.readFileSync(path.join(__dirname, name), 'utf8')
const layout = read('layout.html')

const templates = {
  FLAGGED_CONTENT: {
    file: read('flagged_content.html'),
    subject: 'Flagged message from {{{rollNumber}}} ({{{studentName}}}) needs review',
    required: ['recipientName', 'studentName', 'message', 'reason', 'reviewUrl'],
  },
  PENDING_DOUBTS: {
    file: read('pending_doubts.html'),
    subject: '{{{totalPending}}} pending doubt(s) on DoubtHub',
    required: ['teacherName', 'totalPending', 'batches', 'doubthubUrl'],
  },
}

module.exports.names = Object.keys(templates)

module.exports.render = (name, data) => {
  const t = templates[name]
  if (!t) throw new Error(`Unknown email template ${name}`)
  const missing = t.required.filter((k) => data[k] === undefined || data[k] === null || data[k] === '')
  if (missing.length) {
    const err = new Error(`Missing template data: ${missing.join(', ')}`)
    err.code = 'MISSING_TEMPLATE_DATA'
    throw err
  }
  const subject = Mustache.render(t.subject, data)
  const content = Mustache.render(t.file, data)
  const html = Mustache.render(layout, { subject, content })
  const text = content
    .replace(/<a\s[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
    .replace(/<(br|\/p|\/tr|\/h3|\/div)\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&middot;/g, '·').replace(/&rsaquo;/g, '>').replace(/&rarr;/g, '->')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t]+/g, ' ')
    .replace(/\n\s*\n\s*/g, '\n\n')
    .trim()
  return { subject, html, text }
}
