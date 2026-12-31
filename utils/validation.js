const ALLOWED_YEARS = ['1st Year', '2nd Year', '3rd Year', '4th Year'];
const ALLOWED_DEPARTMENTS = [
  'CSE',
  'CSE (Cyber Security)',
  'IT',
  'AIDS',
  'CSE (AIML)',
  'CSBS',
  'ECE',
  'EEE',
  'MECH',
];

function isPlainString(val, min = 1, max = 200) {
  return (
    typeof val === 'string' &&
    val.trim().length >= min &&
    val.trim().length <= max &&
    !val.includes('\0')
  );
}

function validateRegistrationInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid request payload.' };
  }

  const { name, year, department, registerNumber, phoneNumber, mailId } = body;

  if (!isPlainString(name, 2, 100) || !/^[a-zA-Z0-9 .'\-]{2,100}$/.test(name.trim())) {
    return { valid: false, error: 'Please enter a valid Name (2–100 characters).' };
  }

  if (!ALLOWED_YEARS.includes(year)) {
    return { valid: false, error: 'Please select a valid Year.' };
  }

  if (!ALLOWED_DEPARTMENTS.includes(department)) {
    return { valid: false, error: 'Please select a valid Department.' };
  }

  const cleanRegNo = isPlainString(registerNumber, 4, 24)
    ? registerNumber.trim().toUpperCase()
    : '';
  if (!/^[A-Z0-9\-]{4,24}$/.test(cleanRegNo)) {
    return { valid: false, error: 'Please enter a valid College Register Number.' };
  }

  const cleanPhone = isPlainString(phoneNumber, 10, 16) ? phoneNumber.trim() : '';
  if (!/^[0-9+\s\-]{10,16}$/.test(cleanPhone)) {
    return { valid: false, error: 'Please enter a valid Phone Number (10–15 digits).' };
  }

  const cleanMail = isPlainString(mailId, 5, 160) ? mailId.trim().toLowerCase() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanMail)) {
    return { valid: false, error: 'Please enter a valid Mail ID.' };
  }

  return {
    valid: true,
    data: {
      name: name.trim(),
      year,
      department,
      registerNumber: cleanRegNo,
      phoneNumber: cleanPhone,
      mailId: cleanMail,
    },
  };
}

function validateHackathonInput(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { valid: false, error: 'Invalid request payload.' };
  }

  const {
    hackathonName,
    hackathonVenue,
    hackathonDate,
    certificateName,
    certificateType,
    certificateData,
  } = body;

  if (!isPlainString(hackathonName, 2, 140)) {
    return { valid: false, error: 'Please enter a valid Hackathon Name (2–140 characters).' };
  }

  if (!isPlainString(hackathonVenue, 2, 140)) {
    return { valid: false, error: 'Please enter a valid Hackathon Venue (2–140 characters).' };
  }

  if (!isPlainString(hackathonDate, 10, 10) || !/^\d{4}-\d{2}-\d{2}$/.test(hackathonDate.trim())) {
    return { valid: false, error: 'Please enter a valid Hackathon Date (YYYY-MM-DD).' };
  }

  const certValidation = validateCertificateUpload({
    certificateName,
    certificateType,
    certificateData,
  });
  if (!certValidation.valid) {
    return certValidation;
  }

  return {
    valid: true,
    data: {
      hackathonName: hackathonName.trim(),
      hackathonVenue: hackathonVenue.trim(),
      hackathonDate: hackathonDate.trim(),
      certificateName: certValidation.safeName,
      certificateType: certValidation.mimeType,
      certificateData: certValidation.normalizedDataUrl,
    },
  };
}

/**
 * Validates file extension, MIME type, size (<= 3 MB), and binary magic bytes.
 * Rejects executables, HTML, SVG, scripts, and disguised files.
 */
function validateCertificateUpload({ certificateName, certificateType, certificateData }) {
  if (!isPlainString(certificateData, 20, 4.5 * 1024 * 1024)) {
    return { valid: false, error: 'Certificate file is missing or exceeds 3 MB.' };
  }

  const match = String(certificateData).match(
    /^data:(application\/pdf|image\/png|image\/jpeg);base64,([A-Za-z0-9+/=]+)$/
  );
  if (!match) {
    return {
      valid: false,
      error: 'Only PDF, PNG, or JPG/JPEG certificate files are allowed.',
    };
  }

  const declaredMime = match[1];
  const base64Body = match[2];
  const buffer = Buffer.from(base64Body, 'base64');

  if (buffer.length < 8 || buffer.length > 3 * 1024 * 1024) {
    return { valid: false, error: 'Certificate size must be between 8 bytes and 3 MB.' };
  }

  // Magic byte verification
  const isPdf = buffer.slice(0, 5).toString('ascii') === '%PDF-';
  const isPng =
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;

  let detectedMime = null;
  if (isPdf && declaredMime === 'application/pdf') detectedMime = 'application/pdf';
  else if (isPng && declaredMime === 'image/png') detectedMime = 'image/png';
  else if (isJpeg && declaredMime === 'image/jpeg') detectedMime = 'image/jpeg';

  if (!detectedMime) {
    return {
      valid: false,
      error: 'File content signature does not match an allowed PDF, PNG, or JPG certificate.',
    };
  }

  // Sanitize filename and check extension
  const rawName = String(certificateName || 'certificate').replace(/[^a-zA-Z0-9._-]/g, '_');
  const extMatch = rawName.toLowerCase().match(/\.(pdf|png|jpe?g)$/);
  const ext = extMatch ? extMatch[1] : detectedMime === 'application/pdf' ? 'pdf' : 'png';
  const safeName = rawName.slice(0, 80).replace(/\.(pdf|png|jpe?g)$/i, '') + '.' + ext;

  if (certificateType && certificateType !== detectedMime && !(certificateType === 'image/jpg' && detectedMime === 'image/jpeg')) {
    return { valid: false, error: 'Certificate MIME type mismatch.' };
  }

  return {
    valid: true,
    safeName,
    mimeType: detectedMime,
    normalizedDataUrl: `data:${detectedMime};base64,${buffer.toString('base64')}`,
  };
}

module.exports = {
  ALLOWED_YEARS,
  ALLOWED_DEPARTMENTS,
  validateRegistrationInput,
  validateHackathonInput,
  validateCertificateUpload,
};
