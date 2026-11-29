import { env } from '../config/env.js';

const eventContent = {
  welcome: {
    subject: 'Welcome to MediMitra',
    heading: 'Welcome to MediMitra',
    portalPath: '/login',
  },
  appointment_requested_patient: {
    subject: 'Appointment request received',
    heading: 'Appointment request received',
    portalPath: '/appointments',
  },
  appointment_requested_doctor: {
    subject: 'New appointment request',
    heading: 'New appointment request',
    portalPath: '/doctor',
  },
  appointment_approved: {
    subject: 'Your appointment is approved',
    heading: 'Your appointment is approved',
    portalPath: '/appointments',
  },
  appointment_rejected: {
    subject: 'Appointment update',
    heading: 'Appointment request declined',
    portalPath: '/appointments',
  },
  appointment_cancelled: {
    subject: 'Appointment cancelled',
    heading: 'Appointment cancelled',
    portalPath: '/appointments',
  },
  lab_booking_requested_patient: {
    subject: 'Lab booking request received',
    heading: 'Lab booking request received',
    portalPath: '/lab-bookings',
  },
  lab_booking_requested_staff: {
    subject: 'New lab booking request',
    heading: 'New lab booking request',
    portalPath: '/lab-dashboard',
  },
  lab_booking_status: {
    subject: 'Lab booking status update',
    heading: 'Lab booking status update',
    portalPath: '/lab-bookings',
  },
  lab_report_ready: {
    subject: 'Your lab report is ready',
    heading: 'Your lab report is ready',
    portalPath: '/lab-bookings',
  },
  reservation_status: {
    subject: 'Medicine reservation update',
    heading: 'Medicine reservation update',
    portalPath: '/reservations/my',
  },
  reservation_requested_staff: {
    subject: 'New medicine reservation request',
    heading: 'New medicine reservation request',
    portalPath: '/pharmacy/inventory',
  },
  prescription_available: {
    subject: 'A prescription is available',
    heading: 'A prescription is available',
    portalPath: '/prescriptions',
  },
};

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function createEmailContent(job) {
  const content = eventContent[job.eventType];
  if (!content) {
    throw new Error('Unsupported transactional email event');
  }

  const details = job.data.details
    .map(({ label, value }) => (
      `<tr><td style="padding:8px 12px;color:#52616b">${escapeHtml(label)}</td>` +
      `<td style="padding:8px 12px;color:#172b35;font-weight:600">${escapeHtml(value)}</td></tr>`
    ))
    .join('');
  const portalUrl = new URL(content.portalPath, env.CLIENT_ORIGIN).toString();

  return {
    subject: content.subject,
    html: `<!doctype html>
<html lang="en">
  <body style="margin:0;background:#f3f7f6;font-family:Arial,sans-serif;color:#172b35">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="padding:32px 12px">
      <tr><td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fff;border-radius:12px;overflow:hidden">
          <tr><td style="background:#087f72;padding:22px 28px;color:#fff;font-size:22px;font-weight:700">MediMitra</td></tr>
          <tr><td style="padding:28px">
            <h1 style="margin:0 0 16px;font-size:22px">${content.heading}</h1>
            <p style="margin:0 0 12px">Hello ${escapeHtml(job.data.recipientName)},</p>
            <p style="margin:0 0 18px;line-height:1.6">${escapeHtml(job.data.message)}</p>
            ${details ? `<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="border-collapse:collapse;background:#f7faf9;margin-bottom:22px">${details}</table>` : ''}
            <a href="${escapeHtml(portalUrl)}" style="display:inline-block;background:#087f72;color:#fff;text-decoration:none;padding:12px 18px;border-radius:6px">Open MediMitra</a>
            <p style="margin:24px 0 0;color:#61717a;font-size:13px;line-height:1.5">Sign in to your MediMitra portal to view your account. For your privacy, this email does not include medical records.</p>
          </td></tr>
          <tr><td style="padding:16px 28px;background:#f7faf9;color:#61717a;font-size:12px">MediMitra notifications</td></tr>
        </table>
      </td></tr>
    </table>
  </body>
</html>`,
  };
}
