const path = require('path');
const fs = require('fs');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatDate(date = new Date()) {
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function wrapText(text, font, fontSize, maxWidth) {
  const words = String(text || '').split(/\s+/);
  const lines = [];
  let current = '';
  for (const word of words) {
    const test = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(test, fontSize) <= maxWidth) {
      current = test;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines;
}

/**
 * Generates the official PEC Cybersecurity & Blockchain Domain confirmation letter as a PDF Buffer.
 * Uses pdf-lib (pure JS, zero external font file dependencies — safe for Vercel Serverless).
 */
async function generateConfirmationPdfBuffer(student) {
  const pdfDoc = await PDFDocument.create();
  const page = pdfDoc.addPage([595.28, 841.89]); // A4
  const { width, height } = page.getSize();

  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const maroon = rgb(0.545, 0.102, 0.102);
  const darkSlate = rgb(0.059, 0.09, 0.165);
  const bodyColor = rgb(0.118, 0.161, 0.231);
  const muted = rgb(0.392, 0.455, 0.545);
  const teal = rgb(0.059, 0.298, 0.361);

  const leftX = 48;
  const rightX = width - 48;
  const contentWidth = rightX - leftX;

  // 1. Official Logo (if available)
  try {
    const logoPath = path.join(__dirname, '..', 'public', 'assets', 'pec-logo.jpg');
    if (fs.existsSync(logoPath)) {
      const logoBytes = fs.readFileSync(logoPath);
      const logoImg = await pdfDoc.embedJpg(logoBytes);
      page.drawImage(logoImg, { x: leftX, y: height - 106, width: 66, height: 66 });
    }
  } catch (err) {
    console.warn('Logo embed skipped:', err.message);
  }

  // College Header
  page.drawText('PRATHYUSHA', {
    x: leftX + 76,
    y: height - 58,
    size: 19,
    font: fontBold,
    color: maroon,
  });
  page.drawText('ENGINEERING COLLEGE', {
    x: leftX + 76,
    y: height - 76,
    size: 13,
    font: fontBold,
    color: maroon,
  });
  page.drawText('An Autonomous Institution', {
    x: leftX + 76,
    y: height - 93,
    size: 11,
    font: fontRegular,
    color: darkSlate,
  });

  // Vertical Divider
  page.drawLine({
    start: { x: leftX + 274, y: height - 40 },
    end: { x: leftX + 274, y: height - 102 },
    thickness: 0.8,
    color: muted,
  });

  // Accreditation Lines
  const accredLines = [
    'Approved by AICTE, New Delhi',
    'Affiliated to Anna University, Chennai',
    'An ISO 9001:2015 Certified Institution',
    'Accredited by NBA',
    "NAAC Accredited 'A' Grade",
  ];
  accredLines.forEach((line, idx) => {
    page.drawText(line, {
      x: leftX + 284,
      y: height - 48 - idx * 12,
      size: 8.2,
      font: fontRegular,
      color: muted,
    });
  });

  // Double Maroon Line
  page.drawLine({
    start: { x: leftX, y: height - 114 },
    end: { x: rightX, y: height - 114 },
    thickness: 2.2,
    color: maroon,
  });
  page.drawLine({
    start: { x: leftX, y: height - 118 },
    end: { x: rightX, y: height - 118 },
    thickness: 0.8,
    color: maroon,
  });

  // 2. Domain Title (centered)
  const titleText = 'CYBERSECURITY AND BLOCKCHAIN DOMAIN';
  const titleWidth = fontBold.widthOfTextAtSize(titleText, 13.5);
  page.drawText(titleText, {
    x: (width - titleWidth) / 2,
    y: height - 148,
    size: 13.5,
    font: fontBold,
    color: darkSlate,
  });

  const subText = 'Prathyusha Engineering College (Autonomous)';
  const subWidth = fontRegular.widthOfTextAtSize(subText, 10);
  page.drawText(subText, {
    x: (width - subWidth) / 2,
    y: height - 165,
    size: 10,
    font: fontRegular,
    color: muted,
  });

  // 3. From & Date
  let curY = height - 204;
  page.drawText('From', { x: leftX, y: curY, size: 11, font: fontRegular, color: bodyColor });
  const dateStr = `Date: ${formatDate(new Date())}`;
  const dateW = fontRegular.widthOfTextAtSize(dateStr, 11);
  page.drawText(dateStr, {
    x: rightX - dateW,
    y: curY,
    size: 11,
    font: fontRegular,
    color: bodyColor,
  });

  page.drawText('Cybersecurity and Blockchain Domain Team', {
    x: leftX,
    y: curY - 18,
    size: 11,
    font: fontRegular,
    color: bodyColor,
  });
  page.drawText('Prathyusha Engineering College (Autonomous)', {
    x: leftX,
    y: curY - 36,
    size: 11,
    font: fontRegular,
    color: bodyColor,
  });

  // 4. To
  curY -= 76;
  page.drawText('To', { x: leftX, y: curY, size: 11, font: fontRegular, color: bodyColor });
  page.drawText(String(student.name || ''), {
    x: leftX,
    y: curY - 18,
    size: 11,
    font: fontBold,
    color: darkSlate,
  });
  page.drawText(`${student.registerNumber}  |  ${student.department} - ${student.year}`, {
    x: leftX,
    y: curY - 34,
    size: 10,
    font: fontRegular,
    color: muted,
  });

  // 5. Subject
  curY -= 68;
  page.drawText('Subject: Official Member Confirmation - Cybersecurity and Blockchain Domain', {
    x: leftX,
    y: curY,
    size: 11,
    font: fontBold,
    color: darkSlate,
  });

  // 6. Body
  curY -= 36;
  page.drawText(`Dear ${student.name},`, {
    x: leftX,
    y: curY,
    size: 11,
    font: fontRegular,
    color: bodyColor,
  });

  curY -= 26;
  const p1 =
    'We are pleased to acknowledge the receipt of your registration and officially confirm you as a member of the Cybersecurity and Blockchain Domain.';
  for (const line of wrapText(p1, fontRegular, 11, contentWidth)) {
    page.drawText(line, { x: leftX, y: curY, size: 11, font: fontRegular, color: bodyColor });
    curY -= 17;
  }

  curY -= 10;
  const p2 =
    'We warmly welcome you to our domain and look forward to your active participation, innovative ideas, and valuable contributions to our upcoming technical initiatives.';
  for (const line of wrapText(p2, fontRegular, 11, contentWidth)) {
    page.drawText(line, { x: leftX, y: curY, size: 11, font: fontRegular, color: bodyColor });
    curY -= 17;
  }

  // 7. Signatures
  curY -= 32;
  page.drawText('Best regards,', {
    x: leftX,
    y: curY,
    size: 11,
    font: fontRegular,
    color: bodyColor,
  });

  curY -= 42;
  page.drawText('Kalaimani .M', {
    x: leftX,
    y: curY,
    size: 11,
    font: fontBold,
    color: darkSlate,
  });
  page.drawText('FACULTY DOMAIN LEADER', {
    x: leftX,
    y: curY - 17,
    size: 10.5,
    font: fontRegular,
    color: bodyColor,
  });

  curY -= 54;
  page.drawText('Student Champion - Jesin Milesh .M (7418431480)', {
    x: leftX,
    y: curY,
    size: 10.5,
    font: fontRegular,
    color: bodyColor,
  });
  page.drawText('Assistant Student Champion - Jeshwanth.V (7200355299)', {
    x: leftX,
    y: curY - 18,
    size: 10.5,
    font: fontRegular,
    color: bodyColor,
  });

  // 8. Bottom Accent Bars
  page.drawRectangle({ x: 0, y: 8, width, height: 8, color: maroon });
  page.drawRectangle({ x: 0, y: 0, width, height: 8, color: teal });

  const pdfBytes = await pdfDoc.save();
  return Buffer.from(pdfBytes);
}

function buildConfirmationHtml(student) {
  return `
  <!DOCTYPE html>
  <html>
  <head>
    <meta charset="UTF-8" />
    <title>Official Member Confirmation — PEC Cybersecurity &amp; Blockchain Domain</title>
  </head>
  <body style="margin:0; padding:0; background-color:#f4f6f9; font-family: Arial, Helvetica, sans-serif; color:#1e293b;">
    <table width="100%" cellpadding="0" cellspacing="0" style="padding: 28px 16px;">
      <tr>
        <td align="center">
          <table width="620" cellpadding="0" cellspacing="0" style="background:#ffffff; border-radius:12px; overflow:hidden; border:1px solid #e2e8f0;">
            <tr>
              <td style="background:#0b1120; padding:26px 32px; text-align:center; border-bottom:3px solid #00e5ff;">
                <div style="color:#fbbf24; font-size:12px; font-weight:bold; letter-spacing:1.4px; text-transform:uppercase;">
                  Prathyusha Engineering College (An Autonomous Institution)
                </div>
                <h1 style="color:#ffffff; margin:8px 0 4px; font-size:21px;">
                  Cybersecurity &amp; Blockchain Domain
                </h1>
                <div style="color:#00e5ff; font-size:13px;">
                  Learn. Build. Defend.
                </div>
              </td>
            </tr>
            <tr>
              <td style="padding:30px 32px; line-height:1.65; font-size:15px;">
                <p style="margin-top:0;">Dear <strong>${escapeHtml(student.name)}</strong>,</p>
                <p>
                  Welcome to the <strong>Cybersecurity and Blockchain Domain</strong> at Prathyusha Engineering College!
                  We are pleased to acknowledge your registration and officially confirm you as a member of our domain.
                </p>
                <p>
                  Your <strong>Official Member Confirmation Letter (PDF)</strong> is attached to this email for your records.
                </p>

                <table width="100%" cellpadding="10" cellspacing="0" style="background:#f8fafc; border:1px solid #cbd5e1; border-radius:8px; margin:20px 0; font-size:14px;">
                  <tr>
                    <td style="color:#64748b; width:40%;"><strong>Unique Member ID</strong></td>
                    <td style="color:#0284c7; font-weight:bold;">${escapeHtml(student.passId)}</td>
                  </tr>
                  <tr>
                    <td style="color:#64748b;"><strong>Register Number</strong></td>
                    <td>${escapeHtml(student.registerNumber)}</td>
                  </tr>
                  <tr>
                    <td style="color:#64748b;"><strong>Department &amp; Year</strong></td>
                    <td>${escapeHtml(student.department)} — ${escapeHtml(student.year)}</td>
                  </tr>
                  <tr>
                    <td style="color:#64748b;"><strong>Phone Number</strong></td>
                    <td>${escapeHtml(student.phoneNumber)}</td>
                  </tr>
                </table>

                <p>
                  Use your <strong>Unique Member ID</strong> (<strong>${escapeHtml(student.passId)}</strong>) and your registered <strong>Mail ID</strong> to log in to the <strong>Member Portal</strong> and submit your hackathon participation details and certificates.
                </p>

                <p>
                  We look forward to your active participation, innovative ideas, and collaboration in our upcoming workshops, CTF challenges, and hackathon!
                </p>
                <p style="margin-bottom:0;">
                  Best regards,<br />
                  <strong>Kalaimani .M</strong> — Faculty Domain Leader<br />
                  <span style="font-size:13px; color:#475569;">
                    Student Champion: Jesin Milesh .M (7418431480)<br />
                    Assistant Student Champion: Jeshwanth.V (7200355299)
                  </span>
                </p>
              </td>
            </tr>
          </table>
        </td>
      </tr>
    </table>
  </body>
  </html>`;
}

async function sendConfirmationEmail(student) {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName =
    process.env.BREVO_SENDER_NAME || 'PEC Cybersecurity and Blockchain';

  if (!apiKey || !senderEmail) {
    console.warn(
      '⚠️  Brevo not configured (missing BREVO_API_KEY or BREVO_SENDER_EMAIL). Skipping email.'
    );
    return { sent: false, reason: 'Brevo credentials not configured' };
  }

  const pdfBuffer = await generateConfirmationPdfBuffer(student);
  const safeReg = String(student.registerNumber || student.passId).replace(/[^a-zA-Z0-9_-]/g, '');

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: student.mailId, name: student.name }],
      subject: 'Official Member Confirmation — PEC Cybersecurity & Blockchain Domain',
      htmlContent: buildConfirmationHtml(student),
      attachment: [
        {
          content: pdfBuffer.toString('base64'),
          name: `PEC-Confirmation-${safeReg}.pdf`,
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error('Brevo API error:', response.status, errText);
    return { sent: false, reason: `Brevo error ${response.status}` };
  }

  const data = await response.json();
  return { sent: true, messageId: data.messageId };
}

async function sendOtpEmail(mailId, code, purpose = 'register') {
  const apiKey = process.env.BREVO_API_KEY;
  const senderEmail = process.env.BREVO_SENDER_EMAIL;
  const senderName =
    process.env.BREVO_SENDER_NAME || 'PEC Cybersecurity and Blockchain';

  if (!apiKey || !senderEmail) {
    console.warn('⚠️  Brevo not configured. Cannot send OTP.');
    return { sent: false, reason: 'Brevo credentials not configured' };
  }

  const label =
    purpose === 'portal' ? 'Member Portal Login' : 'Domain Registration';

  const htmlContent = `
  <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden;">
    <div style="background: #0b1120; padding: 20px 24px; text-align: center; border-bottom: 3px solid #00e5ff;">
      <div style="color: #fbbf24; font-size: 11px; font-weight: bold; letter-spacing: 1.2px; text-transform: uppercase;">Prathyusha Engineering College</div>
      <h2 style="color: #ffffff; margin: 6px 0 0; font-size: 18px;">Cybersecurity &amp; Blockchain Domain</h2>
    </div>
    <div style="padding: 26px 24px; color: #1e293b; line-height: 1.6;">
      <p style="margin-top: 0;">Your verification code for <strong>${escapeHtml(label)}</strong> is:</p>
      <div style="background: #f1f5f9; border: 1px dashed #0284c7; border-radius: 10px; padding: 16px; text-align: center; margin: 18px 0;">
        <span style="font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #0284c7; font-family: monospace;">${escapeHtml(code)}</span>
      </div>
      <p style="font-size: 13px; color: #64748b; margin-bottom: 0;">This code expires in 10 minutes. If you did not request this, you can ignore this email.</p>
    </div>
  </div>`;

  const response = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: {
      accept: 'application/json',
      'content-type': 'application/json',
      'api-key': apiKey,
    },
    body: JSON.stringify({
      sender: { name: senderName, email: senderEmail },
      to: [{ email: mailId }],
      subject: `${code} is your PEC ${label} Verification Code`,
      htmlContent,
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error('Brevo OTP API error:', response.status, errText);
    return { sent: false, reason: `Brevo error ${response.status}` };
  }

  return { sent: true };
}

module.exports = { sendConfirmationEmail, generateConfirmationPdfBuffer, sendOtpEmail };
