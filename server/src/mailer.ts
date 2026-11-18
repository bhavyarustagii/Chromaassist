export interface Mail {
  to: string
  subject: string
  text: string
}

/** Sends one email. Implementations throw when the message could not be handed to the provider. */
export interface Mailer {
  send(mail: Mail): Promise<void>
}

/** Development: prints the message (including any link) to the server log instead of sending it. */
export class ConsoleMailer implements Mailer {
  private readonly log: Pick<Console, 'log'>
  constructor(log: Pick<Console, 'log'> = console) {
    this.log = log
  }
  async send(mail: Mail): Promise<void> {
    this.log.log(`[mail] to=${mail.to} subject="${mail.subject}"\n${mail.text}`)
  }
}

/** Test double that keeps what was sent. */
export class MemoryMailer implements Mailer {
  readonly sent: Mail[] = []
  fail = false
  async send(mail: Mail): Promise<void> {
    if (this.fail) throw new Error('mail provider down')
    this.sent.push(mail)
  }
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/**
 * Sends through the Resend HTTP API (https://resend.com), using fetch, so no mail library and no SMTP port is needed.
 * Works on hosts that block outgoing SMTP.
 */
export class ResendMailer implements Mailer {
  private readonly apiKey: string
  private readonly from: string
  private readonly fetchFn: FetchLike

  constructor(apiKey: string, from: string, fetchFn: FetchLike = (i, init) => fetch(i, init)) {
    this.apiKey = apiKey
    this.from = from
    this.fetchFn = fetchFn
  }

  async send(mail: Mail): Promise<void> {
    const res = await this.fetchFn('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${this.apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from: this.from, to: [mail.to], subject: mail.subject, text: mail.text }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) throw new Error(`Resend answered ${res.status}`)
  }
}

export function createMailer(config: { resendApiKey: string | null; mailFrom: string }, log: Pick<Console, 'log'> = console): Mailer {
  return config.resendApiKey ? new ResendMailer(config.resendApiKey, config.mailFrom) : new ConsoleMailer(log)
}

const APP = 'ChromaAssist'

export const verifyEmailMail = (to: string, link: string): Mail => ({
  to,
  subject: `Confirm your email for ${APP}`,
  text: `Hello,\n\nConfirm this email address for your ${APP} account by opening this link:\n\n${link}\n\nThe link works for 24 hours. If you did not ask for this, ignore this message.\n`,
})

export const resetPasswordMail = (to: string, username: string, link: string): Mail => ({
  to,
  subject: `Reset your ${APP} password`,
  text: `Hello ${username},\n\nSomeone asked to reset the password for your ${APP} account. To choose a new password, open this link:\n\n${link}\n\nThe link works for 1 hour and only once. If you did not ask for this, ignore this message and your password stays the same.\n`,
})
