const path = require('path');
const fs = require('fs');
const PDFDocument = require('pdfkit');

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

/**
 * Generates the official PEC Cybersecurity & Blockchain Domain confirmation letter as a PDF Buffer.
 */
function generateConfirmationPdfBuffer(student) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    const chunks = [];

    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const pageHeight = doc.page.height;
    const leftX = 48;
    const rightX = pageWidth - 48;

    // 1. Official Header: Logo + College Name + Accreditation Details
    const logoPath = path.join(__dirname, '..', 'public', 'assets', 'pec-logo.jpg');
    if (fs.existsSync(logoPath)) {
      doc.image(logoPath, leftX, 38, { width: 68, height: 68 });
    }

    // College Title
    doc
      .fillColor('#8B1A1A')
      .font('Helvetica-Bold')
      .fontSize(20)
      .text('PRATHYUSHA', leftX + 78, 40, { lineBreak: false });
    doc
      .font('Helvetica-Bold')
      .fontSize(13.5)
      .text('ENGINEERING COLLEGE', leftX + 78, 63, { lineBreak: false });
    doc
      .fillColor('#1E293B')
      .font('Helvetica')
      .fontSize(11.5)
      .text('An ', leftX + 78, 82, { continued: true })
      .fillColor('#8B1A1A')
      .text('Autonomous', { continued: true })
      .fillColor('#1E293B')
      .text(' Institution');

    // Vertical Divider
    doc
      .moveTo(leftX + 278, 38)
      .lineTo(leftX + 278, 102)
      .lineWidth(0.8)
      .strokeColor('#94A3B8')
      .stroke();

    // Accreditation Text
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(8.2)
      .text(
        "Approved by AICTE, New Delhi\nAffiliated to Anna University, Chennai\nAn ISO 9001:2015 Certified Institution\nAccredited by NBA\nNAAC Accredited 'A' Grade",
        leftX + 288,
        40,
        { lineGap: 2.2 }
      );

    // Double Maroon Horizontal Line
    doc
      .moveTo(leftX, 114)
      .lineTo(rightX, 114)
      .lineWidth(2.2)
      .strokeColor('#8B1A1A')
      .stroke();
    doc
      .moveTo(leftX, 118)
      .lineTo(rightX, 118)
      .lineWidth(0.8)
      .strokeColor('#8B1A1A')
      .stroke();

    // 2. Domain Heading
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(13.5)
      .text('CYBERSECURITY AND BLOCKCHAIN DOMAIN', leftX, 136, {
        width: rightX - leftX,
        align: 'center',
      });
    doc
      .fillColor('#64748B')
      .font('Helvetica')
      .fontSize(10)
      .text('Prathyusha Engineering College (Autonomous)', leftX, 155, {
        width: rightX - leftX,
        align: 'center',
      });

    // 3. From & Date
    const dateStr = formatDate(new Date());
    doc
      .fillColor('#1E293B')
      .font('Helvetica')
      .fontSize(11)
      .text('From', leftX, 192)
      .text('Cybersecurity and Blockchain Domain Team', leftX, 210)
      .text('Prathyusha Engineering College (Autonomous)', leftX, 228);

    doc
      .font('Helvetica')
      .fontSize(11)
      .text(`Date: ${dateStr}`, rightX - 180, 192, {
        width: 180,
        align: 'right',
      });

    // 4. To
    doc
      .font('Helvetica')
      .fontSize(11)
      .text('To', leftX, 268)
      .font('Helvetica-Bold')
      .text(`${student.name}`, leftX, 286)
      .font('Helvetica')
      .fontSize(10)
      .fillColor('#475569')
      .text(
        `${student.registerNumber}  |  ${student.department} — ${student.year}`,
        leftX,
        302
      );

    // 5. Subject
    doc
      .fillColor('#0F172A')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(
        'Subject: Official Member Confirmation - Cybersecurity and Blockchain Domain',
        leftX,
        336
      );

    // 6. Letter Body
    doc
      .fillColor('#1E293B')
      .font('Helvetica')
      .fontSize(11)
      .text(`Dear ${student.name},`, leftX, 372);

    doc.text(
      'We are pleased to acknowledge the receipt of your registration and officially confirm you as a member of the Cybersecurity and Blockchain Domain.',
      leftX,
      400,
      { width: rightX - leftX, lineGap: 5 }
    );

    doc.text(
      'We warmly welcome you to our domain and look forward to your active participation, innovative ideas, and valuable contributions to our upcoming technical initiatives.',
      leftX,
      452,
      { width: rightX - leftX, lineGap: 5 }
    );

    // Pass ID Note
    doc
      .fillColor('#0369A1')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(`Domain Pass ID: ${student.passId}`, leftX, 510);

    // 7. Sign-off & Signatures
    doc
      .fillColor('#1E293B')
      .font('Helvetica')
      .fontSize(11)
      .text('Best regards,', leftX, 550);

    doc
      .font('Helvetica-Bold')
      .fontSize(11)
      .text('Kalaimani .M', leftX, 594)
      .font('Helvetica')
      .fontSize(10.5)
      .text('FACULTY DOMAIN LEADER', leftX, 612);

    doc
      .font('Helvetica')
      .fontSize(10.5)
      .text('Student Champion - Jesin Milesh .M (7418431480)', leftX, 650)
      .text('Assistant Student Champion - Jeshwanth.V (7200355299)', leftX, 668);

    // 8. Bottom Accent Bars (matching official letter)
    doc.rect(0, pageHeight - 16, pageWidth, 8).fill('#8B1A1A');
    doc.rect(0, pageHeight - 8, pageWidth, 8).fill('#0F4C5C');

    doc.end();
  });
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
                    <td style="color:#64748b; width:40%;"><strong>Domain Pass ID</strong></td>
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
      subject: `Official Member Confirmation — PEC Cybersecurity & Blockchain Domain (${student.passId})`,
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

module.exports = { sendConfirmationEmail, generateConfirmationPdfBuffer };
