const messages = {
  INVALID_INPUT: {
    en: 'Please check the information and try again.',
    hi: 'कृपया जानकारी जाँचें और फिर कोशिश करें।',
  },
  EMAIL_IN_USE: { en: 'An account with this email already exists.', hi: 'इस ईमेल से खाता पहले से मौजूद है।' },
  ACCOUNT_CREATED: { en: 'Account created. Check your email for the verification code.', hi: 'खाता बन गया है। सत्यापन कोड के लिए अपना ईमेल देखें।' },
  OTP_SENT: { en: 'If the account is eligible, a code has been sent.', hi: 'यदि खाता योग्य है, तो कोड भेज दिया गया है।' },
  OTP_COOLDOWN: { en: 'Please wait before requesting another code.', hi: 'दूसरा कोड माँगने से पहले कृपया प्रतीक्षा करें।' },
  OTP_INVALID: { en: 'That code is not valid. Check it and try again.', hi: 'यह कोड सही नहीं है। जाँचकर फिर कोशिश करें।' },
  OTP_EXPIRED: { en: 'That code has expired. Request a new one.', hi: 'इस कोड की अवधि समाप्त हो गई है। नया कोड माँगें।' },
  OTP_ATTEMPTS: { en: 'Too many incorrect attempts. Request a new code.', hi: 'कई बार गलत कोशिश हुई। नया कोड माँगें।' },
  EMAIL_VERIFIED: { en: 'Email verified. You can now sign in.', hi: 'ईमेल सत्यापित है। अब आप लॉग इन कर सकते हैं।' },
  INVALID_CREDENTIALS: { en: 'Email or password is incorrect.', hi: 'ईमेल या पासवर्ड गलत है।' },
  EMAIL_NOT_VERIFIED: { en: 'Verify your email before signing in.', hi: 'लॉग इन करने से पहले अपना ईमेल सत्यापित करें।' },
  AUTH_REQUIRED: { en: 'Please sign in to continue.', hi: 'आगे बढ़ने के लिए लॉग इन करें।' },
  PASSWORD_UPDATED: { en: 'Password updated successfully.', hi: 'पासवर्ड सफलतापूर्वक बदल दिया गया।' },
  CURRENT_PASSWORD_WRONG: { en: 'Your current password is incorrect.', hi: 'आपका मौजूदा पासवर्ड गलत है।' },
  NOT_FOUND: { en: 'The requested page was not found.', hi: 'माँगा गया पेज नहीं मिला।' },
  CORS_DENIED: { en: 'This website is not allowed to access the API.', hi: 'इस वेबसाइट को API इस्तेमाल करने की अनुमति नहीं है।' },
  RATE_LIMITED: { en: 'Too many requests. Please wait and try again.', hi: 'बहुत अधिक अनुरोध हुए। कृपया प्रतीक्षा करके फिर कोशिश करें।' },
  SERVICE_UNAVAILABLE: { en: 'The service is temporarily unavailable. Please try again soon.', hi: 'सेवा अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद फिर कोशिश करें।' },
  ADMIN_REQUIRED: { en: 'This page is for admins.', hi: 'यह पेज केवल एडमिन के लिए है।' },
  ITEM_NOT_FOUND: { en: 'This item could not be found.', hi: 'यह सामान नहीं मिला।' },
  OWNER_ONLY: { en: 'Only the item owner can do that.', hi: 'यह काम केवल सामान का मालिक कर सकता है।' },
  REQUEST_NOT_FOUND: { en: 'This request could not be found.', hi: 'यह अनुरोध नहीं मिला।' },
  DATES_INVALID: { en: 'Choose a valid date range.', hi: 'सही तारीख़ें चुनें।' },
  DATES_UNAVAILABLE: { en: 'Those dates are already requested.', hi: 'उन तारीख़ों में पहले से अनुरोध है।' },
  REQUEST_STATE: { en: 'This request can no longer be changed.', hi: 'इस अनुरोध में अब बदलाव नहीं हो सकता।' },
  PAYMENT_CONFIG: { en: 'Payments are not configured yet. Use UPI manual verification or contact the owner.', hi: 'भुगतान अभी सेट नहीं है। UPI मैन्युअल जाँच चुनें या मालिक से संपर्क करें।' },
  PAYMENT_INVALID: { en: 'Payment could not be verified. Please try again.', hi: 'भुगतान की पुष्टि नहीं हुई। फिर कोशिश करें।' },
  PAYMENT_NOT_FOUND: { en: 'This payment could not be found.', hi: 'यह भुगतान नहीं मिला।' },
  REPORT_SENT: { en: 'Report sent to our safety team.', hi: 'आपकी शिकायत सुरक्षा टीम को भेजी गई।' },
  USER_BLOCKED: { en: 'This member is blocked. Review your block list before continuing.', hi: 'यह सदस्य ब्लॉक है। आगे बढ़ने से पहले अपनी ब्लॉक सूची जाँचें।' },
  SERVER_ERROR: { en: 'Something went wrong. Please try again.', hi: 'कुछ गलत हुआ। कृपया फिर कोशिश करें।' },
};

function languageFrom(req) {
  const requested = req.get('x-language') || req.body?.language || req.query?.language || 'en';
  return String(requested).toLowerCase().startsWith('hi') ? 'hi' : 'en';
}

function sendError(res, status, code, req, extra = {}) {
  const pair = messages[code] || messages.SERVER_ERROR;
  const language = languageFrom(req);
  return res.status(status).json({ code, message: pair[language], messages: pair, ...extra });
}

function sendSuccess(res, status, code, req, data = {}) {
  const pair = messages[code] || { en: code, hi: code };
  return res.status(status).json({ code, message: pair[languageFrom(req)], ...data });
}

module.exports = { messages, sendError, sendSuccess };
