import nodemailer from 'nodemailer';
import type { DownloadLinkInfo, Order } from '../src/types.ts';

function escapeHtml(input: string): string {
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export async function sendOrderConfirmationEmail(
  order: Order,
  links: DownloadLinkInfo[],
  appBaseUrl: string
): Promise<'sent' | 'queued_no_smtp' | 'failed'> {
  if (!isSmtpConfigured()) {
    return 'queued_no_smtp';
  }

  try {
    const port = Number(process.env.SMTP_PORT || 587);
    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST!.trim(),
      port,
      secure: port === 465,
      auth: {
        user: process.env.SMTP_USER!.trim(),
        pass: process.env.SMTP_PASS!.trim(),
      },
    });

    const itemsRows = order.items
      .map(
        (it) =>
          `<tr>
            <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0B1F3A;font-size:14px;">
              <strong>${escapeHtml(it.title)}</strong><br/>
              <span style="color:#64748b;font-size:12px;">${escapeHtml(it.author)} &middot; ${it.edition === 'hard_copy' ? 'Hard Copy (Printed)' : 'Digital PDF'} &times; ${it.quantity}</span>
            </td>
            <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0B1F3A;font-size:14px;text-align:right;">
              UGX ${it.lineTotalUgx.toLocaleString()}
            </td>
          </tr>`
      )
      .join('');

    const hardCopyBlock = order.hasHardCopy
      ? `<div style="margin:20px 0;padding:16px 18px;background:#f8f9fb;border:1px solid #e2e8f0;border-radius:6px;">
          <h2 style="margin:0 0 8px 0;font-size:15px;color:#0B1F3A;font-family:Georgia,serif;">Hard Copy ${order.deliveryMethod === 'pickup' ? 'Store Pickup' : 'Delivery Details'}</h2>
          <p style="margin:0;font-size:13px;line-height:1.6;color:#334155;">
            ${
              order.deliveryMethod === 'pickup'
                ? 'Your printed book(s) are being prepared for pickup at Wisdom Book Store, Kampala, Uganda. We will contact you once ready.'
                : `Shipping to: <strong>${escapeHtml(order.deliveryAddress || '')}</strong>${order.deliveryCity ? `, ${escapeHtml(order.deliveryCity)}` : ''}<br/>Contact phone: ${escapeHtml(order.customerPhone || '')}`
            }
            ${order.deliveryNotes ? `<br/>Notes: ${escapeHtml(order.deliveryNotes)}` : ''}
          </p>
        </div>`
      : '';

    const downloadBlocks = links
      .map((l) => {
        const fullUrl = l.downloadUrl.startsWith('http')
          ? l.downloadUrl
          : `${appBaseUrl.replace(/\/$/, '')}${l.downloadUrl}`;
        const expires = new Date(l.expiresAt).toUTCString();
        return `
          <div style="margin:12px 0;padding:14px 16px;background:#f8f9fb;border:1px solid #e2e8f0;border-radius:6px;">
            <p style="margin:0 0 8px 0;font-size:14px;color:#0B1F3A;font-weight:600;">${escapeHtml(l.title)}</p>
            <a href="${escapeHtml(fullUrl)}" style="display:inline-block;padding:10px 18px;background:#0B1F3A;color:#FFFFFF;text-decoration:none;border-radius:4px;font-size:13px;font-weight:600;">Download Your Book (PDF)</a>
            <p style="margin:8px 0 0 0;font-size:12px;color:#64748b;">Link expires: ${escapeHtml(expires)} &middot; Max ${l.maxDownloads} downloads</p>
          </div>`;
      })
      .join('');

    const html = `
      <!doctype html>
      <html>
      <body style="margin:0;padding:24px;background:#f1f5f9;font-family:Arial,Helvetica,sans-serif;">
        <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:8px;overflow:hidden;">
          <div style="background:#0B1F3A;padding:28px 32px;text-align:center;border-bottom:3px solid #C6973F;">
            <h1 style="margin:0;color:#ffffff;font-family:Georgia,serif;font-size:24px;letter-spacing:0.5px;">Wisdom Book Store</h1>
            <p style="margin:6px 0 0 0;color:#D8AF5E;font-size:13px;">Order Confirmation &amp; Digital Delivery</p>
          </div>
          <div style="padding:28px 32px;">
            <p style="margin:0 0 12px 0;font-size:15px;color:#0B1F3A;">Dear ${escapeHtml(order.customerName)},</p>
            <p style="margin:0 0 20px 0;font-size:14px;line-height:1.6;color:#334155;">
              Thank you for your purchase! Your payment has been verified securely on our server. Reference: <strong>${escapeHtml(order.txRef)}</strong>
            </p>
            ${
              links.length > 0
                ? `<h2 style="margin:20px 0 8px 0;font-size:16px;color:#0B1F3A;font-family:Georgia,serif;">Your Private PDF Download Links</h2>${downloadBlocks}`
                : ''
            }
            ${hardCopyBlock}
            <h2 style="margin:24px 0 8px 0;font-size:16px;color:#0B1F3A;font-family:Georgia,serif;">Order Summary</h2>
            <table style="width:100%;border-collapse:collapse;">
              ${itemsRows}
              ${
                order.deliveryFeeUgx && order.deliveryFeeUgx > 0
                  ? `<tr>
                      <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#526074;font-size:13px;">Hard Copy Delivery Fee</td>
                      <td style="padding:10px 0;border-bottom:1px solid #e2e8f0;color:#0B1F3A;font-size:13px;text-align:right;">UGX ${order.deliveryFeeUgx.toLocaleString()}</td>
                    </tr>`
                  : ''
              }
              <tr>
                <td style="padding:12px 0 0 0;font-size:15px;font-weight:700;color:#0B1F3A;">Total Paid</td>
                <td style="padding:12px 0 0 0;font-size:15px;font-weight:700;color:#0B1F3A;text-align:right;">
                  ${escapeHtml(order.currency)} ${order.chargedAmount.toLocaleString()}
                </td>
              </tr>
            </table>
            <p style="margin:24px 0 0 0;font-size:12px;line-height:1.6;color:#64748b;">
              For help with your download, call or WhatsApp:<br/>
              MTN: 0792335383 &nbsp;&middot;&nbsp; Airtel: 0759140389<br/>
              Wisdom Book Store &middot; Kampala, Uganda
            </p>
          </div>
        </div>
      </body>
      </html>
    `;

    await transporter.sendMail({
      from: process.env.SMTP_FROM?.trim() || 'Wisdom Book Store <orders@wisdombookstore.ug>',
      to: order.customerEmail,
      subject: `Your Wisdom Book Store Order (${order.txRef})`,
      html,
    });
    return 'sent';
  } catch (err) {
    console.error('Order confirmation email failed:', err);
    return 'failed';
  }
}
