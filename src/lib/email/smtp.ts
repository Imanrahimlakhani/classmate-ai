import nodemailer from "nodemailer";
import type SMTPTransport from "nodemailer/lib/smtp-transport";
import { config } from "@/lib/config";

type MailTransporter = ReturnType<typeof nodemailer.createTransport>;

let transporter: MailTransporter | null = null;

function getTransporter() {
  if (transporter) return transporter;
  const { host, port, user, pass, secure } = config.email.smtp;
  if (!host || !user || !pass) {
    throw new Error(
      "SMTP is not configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASS.",
    );
  }
  const options: SMTPTransport.Options = {
    host,
    port,
    secure: secure || port === 465,
    auth: { user, pass },
  };
  transporter = nodemailer.createTransport(options);
  return transporter;
}

export async function sendSmtpMail(input: {
  to: string;
  subject: string;
  text: string;
  html?: string;
}): Promise<void> {
  const transport = getTransporter();
  await transport.sendMail({
    from: config.email.from,
    to: input.to,
    subject: input.subject,
    text: input.text,
    html: input.html,
  });
}

export function isSmtpConfigured(): boolean {
  const { host, user, pass } = config.email.smtp;
  return Boolean(host && user && pass);
}

/** Why SMTP can't send — for API error messages (never includes the password). */
export function smtpConfigGap(): string | null {
  const { host, user, pass } = config.email.smtp;
  if (!host) return "SMTP_HOST is missing.";
  if (!user) return "SMTP_USER is missing.";
  if (!pass) return "SMTP_PASS is missing — set the Hostinger mailbox password in .env.local.";
  return null;
}
