const axios = require('axios');

async function sendOtpEmail({ email, name, otp, purpose }) {
  const subject = purpose === 'verify' ? 'ShareKaro email verification' : 'ShareKaro password reset';
  const heading = purpose === 'verify' ? 'Verify your ShareKaro email' : 'Reset your ShareKaro password';
  const hindiHeading = purpose === 'verify' ? 'ShareKaro ईमेल सत्यापित करें' : 'ShareKaro पासवर्ड रीसेट करें';
  const htmlContent = `
    <div style="font-family:Arial,sans-serif;color:#252552;max-width:560px">
      <h2>${heading} / ${hindiHeading}</h2>
      <p>Hello ${escapeHtml(name || 'there')},</p>
      <p>Your one-time code / आपका एक बार इस्तेमाल होने वाला कोड:</p>
      <p style="font-size:28px;font-weight:bold;letter-spacing:6px;color:#ff7a1a">${otp}</p>
      <p>This code expires in 10 minutes. / यह कोड 10 मिनट में समाप्त हो जाएगा।</p>
      <p>If you did not request this, you can ignore this email. / यदि आपने अनुरोध नहीं किया, तो इस ईमेल को अनदेखा करें।</p>
    </div>`;

  if (!process.env.BREVO_API_KEY) {
    console.log(`[local OTP] ${email}: ${otp} (${purpose})`);
    return;
  }
  await sendEmail({ email, name, subject, htmlContent });
}

async function sendRequestStatusEmail({ email, name, itemTitle, status }) {
  const accepted = status === 'accepted';
  const subject = accepted ? 'Your ShareKaro request was accepted' : 'Your ShareKaro request was declined';
  const english = accepted ? 'Your borrowing request was accepted.' : 'Your borrowing request was declined.';
  const hindi = accepted ? 'आपका उधार अनुरोध मंज़ूर हो गया है।' : 'आपका उधार अनुरोध स्वीकार नहीं किया गया।';
  return sendEmail({
    email, name, subject,
    htmlContent: `<div style="font-family:Arial,sans-serif"><h2>${english} / ${hindi}</h2><p>Hello ${escapeHtml(name)},</p><p>${escapeHtml(itemTitle)}</p><p>${accepted ? 'Open ShareKaro to review the price and pay. / कीमत देखकर भुगतान करने के लिए ShareKaro खोलें।' : 'You can find another item in ShareKaro. / ShareKaro पर कोई दूसरी चीज़ खोजें।'}</p></div>`,
  });
}

async function sendReceiptEmail({ email, name, title, amount, requestId }) {
  return sendEmail({
    email, name, subject: 'ShareKaro payment receipt',
    htmlContent: `<div style="font-family:Arial,sans-serif"><h2>Payment confirmed / भुगतान की पुष्टि</h2><p>Hello ${escapeHtml(name)},</p><p>${escapeHtml(title)}</p><p>Total / कुल: ₹${Number(amount).toFixed(2)}</p><p>Request / अनुरोध: ${Number(requestId)}</p><p>Your receipt is available in Payment History. / आपकी रसीद भुगतान इतिहास में उपलब्ध है।</p></div>`,
  });
}

async function sendEmail({ email, name, subject, htmlContent }) {
  if (!process.env.BREVO_API_KEY) return;
  const sender = parseSender(process.env.EMAIL_FROM || 'ShareKaro <no-reply@example.com>');
  await axios.post(
    'https://api.brevo.com/v3/smtp/email',
    { sender, to: [{ email, name: name || email }], subject, htmlContent },
    { headers: { 'api-key': process.env.BREVO_API_KEY, 'content-type': 'application/json' }, timeout: 10000 },
  );
}

function parseSender(value) {
  const match = value.match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  return match ? { name: match[1], email: match[2] } : { name: 'ShareKaro', email: value.trim() };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]);
}

module.exports = { sendOtpEmail, sendRequestStatusEmail, sendReceiptEmail };
