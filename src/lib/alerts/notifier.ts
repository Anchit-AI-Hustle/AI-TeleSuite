export interface AlertDispatchChannelResult {
  channel: 'email' | 'whatsapp';
  recipient: string;
  status: 'sent' | 'provider_not_configured' | 'failed';
  detail: string;
  handoffUrl?: string;
}

export async function dispatchAlertNotification(params: {
  subject: string;
  message: string;
  emailRecipients: string[];
  whatsappRecipients: string[];
}): Promise<AlertDispatchChannelResult[]> {
  const results: AlertDispatchChannelResult[] = [];

  // 1. Email dispatch via Resend or custom Email Webhook if configured
  const resendKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.ALERT_FROM_EMAIL || 'alerts@ai-telesuite.local';
  const emailWebhook = process.env.ALERT_EMAIL_WEBHOOK_URL;

  for (const email of params.emailRecipients) {
    const trimmed = email.trim();
    if (!trimmed) continue;

    if (resendKey) {
      try {
        const res = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${resendKey}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            from: fromEmail,
            to: [trimmed],
            subject: params.subject,
            text: params.message,
          }),
        });
        if (res.ok) {
          results.push({
            channel: 'email',
            recipient: trimmed,
            status: 'sent',
            detail: 'Dispatched via Resend API',
          });
        } else {
          const errText = await res.text().catch(() => res.statusText);
          results.push({
            channel: 'email',
            recipient: trimmed,
            status: 'failed',
            detail: `Resend HTTP ${res.status}: ${errText.slice(0, 140)}`,
          });
        }
      } catch (e) {
        results.push({
          channel: 'email',
          recipient: trimmed,
          status: 'failed',
          detail: e instanceof Error ? e.message : 'Email dispatch failed',
        });
      }
    } else if (emailWebhook) {
      try {
        const res = await fetch(emailWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: trimmed,
            subject: params.subject,
            message: params.message,
          }),
        });
        results.push({
          channel: 'email',
          recipient: trimmed,
          status: res.ok ? 'sent' : 'failed',
          detail: res.ok ? 'Dispatched via Email Webhook' : `Webhook HTTP ${res.status}`,
        });
      } catch (e) {
        results.push({
          channel: 'email',
          recipient: trimmed,
          status: 'failed',
          detail: e instanceof Error ? e.message : 'Webhook failed',
        });
      }
    } else {
      const mailto = `mailto:${encodeURIComponent(trimmed)}?subject=${encodeURIComponent(params.subject)}&body=${encodeURIComponent(params.message)}`;
      results.push({
        channel: 'email',
        recipient: trimmed,
        status: 'provider_not_configured',
        detail: 'Set RESEND_API_KEY or ALERT_EMAIL_WEBHOOK_URL for automatic email sending. Use manual handoff link.',
        handoffUrl: mailto,
      });
    }
  }

  // 2. WhatsApp dispatch via WhatsApp Cloud API or custom WhatsApp Webhook if configured
  const waToken = process.env.WHATSAPP_CLOUD_API_TOKEN;
  const waPhoneId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  const waWebhook = process.env.ALERT_WHATSAPP_WEBHOOK_URL;

  for (const phone of params.whatsappRecipients) {
    const trimmed = phone.trim();
    if (!trimmed) continue;
    const digitsOnly = trimmed.replace(/\D/g, '');

    if (waToken && waPhoneId) {
      try {
        const res = await fetch(
          `https://graph.facebook.com/v20.0/${encodeURIComponent(waPhoneId)}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${waToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              messaging_product: 'whatsapp',
              to: digitsOnly,
              type: 'text',
              text: { body: `${params.subject}\n\n${params.message}`.slice(0, 4000) },
            }),
          }
        );
        if (res.ok) {
          results.push({
            channel: 'whatsapp',
            recipient: trimmed,
            status: 'sent',
            detail: 'Dispatched via WhatsApp Cloud API',
          });
        } else {
          const errText = await res.text().catch(() => res.statusText);
          results.push({
            channel: 'whatsapp',
            recipient: trimmed,
            status: 'failed',
            detail: `WhatsApp API HTTP ${res.status}: ${errText.slice(0, 140)}`,
          });
        }
      } catch (e) {
        results.push({
          channel: 'whatsapp',
          recipient: trimmed,
          status: 'failed',
          detail: e instanceof Error ? e.message : 'WhatsApp dispatch failed',
        });
      }
    } else if (waWebhook) {
      try {
        const res = await fetch(waWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            to: trimmed,
            subject: params.subject,
            message: params.message,
          }),
        });
        results.push({
          channel: 'whatsapp',
          recipient: trimmed,
          status: res.ok ? 'sent' : 'failed',
          detail: res.ok ? 'Dispatched via WhatsApp Webhook' : `Webhook HTTP ${res.status}`,
        });
      } catch (e) {
        results.push({
          channel: 'whatsapp',
          recipient: trimmed,
          status: 'failed',
          detail: e instanceof Error ? e.message : 'WhatsApp webhook failed',
        });
      }
    } else {
      const waUrl = `https://wa.me/${digitsOnly}?text=${encodeURIComponent(`${params.subject}\n\n${params.message}`)}`;
      results.push({
        channel: 'whatsapp',
        recipient: trimmed,
        status: 'provider_not_configured',
        detail:
          'Set WHATSAPP_CLOUD_API_TOKEN & WHATSAPP_PHONE_NUMBER_ID (or ALERT_WHATSAPP_WEBHOOK_URL) for automatic WhatsApp alerts. Use manual handoff link.',
        handoffUrl: waUrl,
      });
    }
  }

  return results;
}
